use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval
use cardano/address.{Address, Inline, Script, VerificationKey}
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, find_input,
}
use jobsafe/types.{
  EscrowDatum, EscrowRedeemer, Funded, Refund, ReleaseDeparture, ReleaseVisa,
  Resolve, VisaIssued,
}
use jobsafe/utils.{inputs_at, paid_to, signed_by}

/// Agency-fee escrow: visa share on visa, rest on departure, full refund of
/// whatever is still locked after the deadline.
validator escrow(slbfe: VerificationKeyHash) {
  spend(
    datum: Option<EscrowDatum>,
    redeemer: EscrowRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(d) = datum
    expect Some(own_input) = find_input(self.inputs, own_ref)
    let script_address = own_input.output.address
    let locked = assets.lovelace_of(own_input.output.value)
    let sigs = self.extra_signatories
    let single_input = inputs_at(self.inputs, script_address.payment_credential) == 1

    when redeemer is {
      ReleaseVisa -> {
        let visa_amount = d.fee * d.visa_share_bps / 10000
        let next: Data = EscrowDatum { ..d, stage: VisaIssued }
        let continues = list.any(
          self.outputs,
          fn(o) {
            and {
              o.address == script_address,
              o.datum == InlineDatum(next),
              assets.lovelace_of(o.value) >= locked - visa_amount,
            }
          },
        )
        and {
          single_input,
          d.stage == Funded,
          signed_by(sigs, slbfe),
          paid_to(self.outputs, d.agency) >= visa_amount,
          continues,
        }
      }

      ReleaseDeparture -> and {
          single_input,
          d.stage == VisaIssued,
          signed_by(sigs, slbfe),
          paid_to(self.outputs, d.agency) >= locked,
        }

      Refund -> and {
          single_input,
          interval.is_entirely_after(self.validity_range, d.deadline),
          signed_by(sigs, d.worker),
          paid_to(self.outputs, d.worker) >= locked,
        }

      Resolve { to_worker } -> and {
          single_input,
          signed_by(sigs, slbfe),
          to_worker >= 0,
          to_worker <= locked,
          paid_to(self.outputs, d.worker) >= to_worker,
          paid_to(self.outputs, d.agency) >= locked - to_worker,
        }
    }
  }

  else(_) {
    fail
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

const slbfe_pkh: ByteArray =
  #"5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b"

const worker_pkh: ByteArray =
  #"a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1"

const agency_pkh: ByteArray =
  #"c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3"

const script_hash: ByteArray =
  #"ecececececececececececececececececececececececececececec"

const fee: Int = 10_000_000

const deadline: Int = 1_000_000

fn escrow_address() -> Address {
  address.from_script(script_hash)
}

fn own_ref() -> OutputReference {
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: 0,
  }
}

fn datum(stage) -> EscrowDatum {
  EscrowDatum {
    escrow_id: "ESC-1",
    worker: worker_pkh,
    agency: agency_pkh,
    job_order: "JOB-2026-001",
    fee,
    visa_share_bps: 3000,
    stage,
    deadline,
  }
}

fn escrow_input(
  ref: OutputReference,
  addr: Address,
  d: EscrowDatum,
  amount: Int,
) {
  Input {
    output_reference: ref,
    output: Output {
      address: addr,
      value: assets.from_lovelace(amount),
      datum: InlineDatum(d),
      reference_script: None,
    },
  }
}

fn pay(key: ByteArray, amount: Int) -> Output {
  Output {
    address: address.from_verification_key(key),
    value: assets.from_lovelace(amount),
    datum: NoDatum,
    reference_script: None,
  }
}

fn to_escrow(d: EscrowDatum, amount: Int) -> Output {
  Output {
    address: escrow_address(),
    value: assets.from_lovelace(amount),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

fn run(
  d: EscrowDatum,
  locked: Int,
  r: EscrowRedeemer,
  outputs: List<Output>,
  sigs: List<ByteArray>,
  range,
) -> Bool {
  let tx = Transaction {
    ..transaction.placeholder,
    inputs: [escrow_input(own_ref(), escrow_address(), d, locked)],
    outputs,
    extra_signatories: sigs,
    validity_range: range,
  }
  escrow.spend(slbfe_pkh, Some(d), r, own_ref(), tx)
}

fn visa_outputs() -> List<Output> {
  [pay(agency_pkh, 3_000_000), to_escrow(datum(VisaIssued), 7_000_000)]
}

// Plan table: ReleaseVisa signed by SLBFE, agency paid 30%, datum -> VisaIssued
test visa_release_ok() {
  run(
    datum(Funded),
    fee,
    ReleaseVisa,
    visa_outputs(),
    [slbfe_pkh],
    interval.everything,
  )
}

test visa_release_without_slbfe_signature_fails() {
  !run(datum(Funded), fee, ReleaseVisa, visa_outputs(), [], interval.everything)
}

test visa_release_agency_underpaid_fails() {
  !run(
    datum(Funded),
    fee,
    ReleaseVisa,
    [pay(agency_pkh, 2_999_999), to_escrow(datum(VisaIssued), 7_000_001)],
    [slbfe_pkh],
    interval.everything,
  )
}

test visa_release_changing_fee_fails() {
  let tampered = EscrowDatum { ..datum(VisaIssued), fee: 1 }
  !run(
    datum(Funded),
    fee,
    ReleaseVisa,
    [pay(agency_pkh, 3_000_000), to_escrow(tampered, 7_000_000)],
    [slbfe_pkh],
    interval.everything,
  )
}

test visa_release_changing_worker_fails() {
  let tampered = EscrowDatum { ..datum(VisaIssued), worker: agency_pkh }
  !run(
    datum(Funded),
    fee,
    ReleaseVisa,
    [pay(agency_pkh, 3_000_000), to_escrow(tampered, 7_000_000)],
    [slbfe_pkh],
    interval.everything,
  )
}

test visa_release_twice_fails() {
  !run(
    datum(VisaIssued),
    7_000_000,
    ReleaseVisa,
    [pay(agency_pkh, 3_000_000), to_escrow(datum(VisaIssued), 4_000_000)],
    [slbfe_pkh],
    interval.everything,
  )
}

test departure_release_ok() {
  run(
    datum(VisaIssued),
    7_000_000,
    ReleaseDeparture,
    [pay(agency_pkh, 7_000_000)],
    [slbfe_pkh],
    interval.everything,
  )
}

// Plan table: ReleaseDeparture when stage = Funded
test departure_release_when_funded_fails() {
  !run(
    datum(Funded),
    fee,
    ReleaseDeparture,
    [pay(agency_pkh, fee)],
    [slbfe_pkh],
    interval.everything,
  )
}

// Plan table: Refund before deadline
test refund_before_deadline_fails() {
  !run(
    datum(Funded),
    fee,
    Refund,
    [pay(worker_pkh, fee)],
    [worker_pkh],
    interval.after(deadline - 1),
  )
}

test refund_at_deadline_fails() {
  !run(
    datum(Funded),
    fee,
    Refund,
    [pay(worker_pkh, fee)],
    [worker_pkh],
    interval.after(deadline),
  )
}

test refund_without_validity_range_fails() {
  !run(
    datum(Funded),
    fee,
    Refund,
    [pay(worker_pkh, fee)],
    [worker_pkh],
    interval.everything,
  )
}

// Plan table: Refund after deadline, signed by worker
test refund_after_deadline_ok() {
  run(
    datum(Funded),
    fee,
    Refund,
    [pay(worker_pkh, fee)],
    [worker_pkh],
    interval.after(deadline + 1),
  )
}

test refund_after_visa_returns_remainder_ok() {
  run(
    datum(VisaIssued),
    7_000_000,
    Refund,
    [pay(worker_pkh, 7_000_000)],
    [worker_pkh],
    interval.after(deadline + 1),
  )
}

// Plan table: Refund signed by agency
test refund_signed_by_agency_fails() {
  !run(
    datum(Funded),
    fee,
    Refund,
    [pay(worker_pkh, fee)],
    [agency_pkh],
    interval.after(deadline + 1),
  )
}

test refund_paid_to_someone_else_fails() {
  !run(
    datum(Funded),
    fee,
    Refund,
    [pay(agency_pkh, fee)],
    [worker_pkh],
    interval.after(deadline + 1),
  )
}

// Plan table: Resolve split 60/40 signed by SLBFE
test resolve_60_40_ok() {
  run(
    datum(Funded),
    fee,
    Resolve { to_worker: 6_000_000 },
    [pay(worker_pkh, 6_000_000), pay(agency_pkh, 4_000_000)],
    [slbfe_pkh],
    interval.everything,
  )
}

test resolve_without_slbfe_fails() {
  !run(
    datum(Funded),
    fee,
    Resolve { to_worker: fee },
    [pay(worker_pkh, fee)],
    [worker_pkh],
    interval.everything,
  )
}

test resolve_more_than_locked_fails() {
  !run(
    datum(Funded),
    fee,
    Resolve { to_worker: fee + 1 },
    [pay(worker_pkh, fee + 1)],
    [slbfe_pkh],
    interval.everything,
  )
}

// Plan table: two escrow inputs in one tx
test two_escrow_inputs_fails() {
  let d = datum(VisaIssued)
  let other_ref = OutputReference { ..own_ref(), output_index: 1 }
  let tx = Transaction {
    ..transaction.placeholder,
    inputs: [
      escrow_input(own_ref(), escrow_address(), d, 7_000_000),
      escrow_input(other_ref, escrow_address(), d, 7_000_000),
    ],
    outputs: [pay(agency_pkh, 7_000_000)],
    extra_signatories: [slbfe_pkh],
  }
  !escrow.spend(slbfe_pkh, Some(d), ReleaseDeparture, own_ref(), tx)
}

// Same script, different stake key is still the same escrow: one input only.
test two_escrow_inputs_different_stake_fails() {
  let d = datum(Funded)
  let other_ref = OutputReference { ..own_ref(), output_index: 1 }
  let staked = Address {
    payment_credential: Script(script_hash),
    stake_credential: Some(Inline(VerificationKey(worker_pkh))),
  }
  let tx = Transaction {
    ..transaction.placeholder,
    inputs: [
      escrow_input(own_ref(), escrow_address(), d, fee),
      escrow_input(other_ref, staked, d, fee),
    ],
    outputs: [pay(worker_pkh, fee)],
    extra_signatories: [worker_pkh],
    validity_range: interval.after(deadline + 1),
  }
  !escrow.spend(slbfe_pkh, Some(d), Refund, own_ref(), tx)
}
