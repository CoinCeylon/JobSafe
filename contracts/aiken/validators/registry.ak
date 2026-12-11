use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Address}
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Transaction, find_input,
}
use jobsafe/types.{Active, JobOrder, RegistryDatum, Suspended}
use jobsafe/utils.{signed_by}

/// Holds licence / job-order tokens with their status datum.
/// Only SLBFE can update a record, and the token must stay at the registry.
validator registry(slbfe: VerificationKeyHash) {
  spend(
    datum: Option<RegistryDatum>,
    _redeemer: Data,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(_) = datum
    expect Some(own_input) = find_input(self.inputs, own_ref)
    let tokens = assets.without_lovelace(own_input.output.value)
    let token_stays = list.any(
      self.outputs,
      fn(o) {
        o.address == own_input.output.address && assets.without_lovelace(
          o.value,
        ) == tokens
      },
    )
    and {
      signed_by(self.extra_signatories, slbfe),
      token_stays,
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

const other_pkh: ByteArray =
  #"c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3"

const policy: ByteArray =
  #"70707070707070707070707070707070707070707070707070707070"

fn registry_address() -> Address {
  address.from_script(
    #"abababababababababababababababababababababababababababab",
  )
}

fn own_ref() -> OutputReference {
  OutputReference {
    transaction_id: #"1111111111111111111111111111111111111111111111111111111111111111",
    output_index: 0,
  }
}

fn record(status) -> RegistryDatum {
  RegistryDatum {
    kind: JobOrder,
    ref_id: "JOB-2026-001",
    agency_licence: "JS-LIC-1001",
    status,
    expires_at: 1_800_000_000_000,
    details_hash: #"00",
  }
}

fn token_value() {
  assets.from_lovelace(2_000_000)
    |> assets.add(policy, "JOB-2026-001", 1)
}

fn record_output(addr: Address, value, status) -> Output {
  Output {
    address: addr,
    value,
    datum: InlineDatum(record(status)),
    reference_script: None,
  }
}

fn run(outputs: List<Output>, sigs: List<ByteArray>) -> Bool {
  let input = Input {
    output_reference: own_ref(),
    output: record_output(registry_address(), token_value(), Active),
  }
  let tx = Transaction {
    ..transaction.placeholder,
    inputs: [input],
    outputs,
    extra_signatories: sigs,
  }
  registry.spend(slbfe_pkh, Some(record(Active)), Void, own_ref(), tx)
}

test suspend_by_slbfe_ok() {
  run(
    [record_output(registry_address(), token_value(), Suspended)],
    [slbfe_pkh],
  )
}

test suspend_without_slbfe_fails() {
  !run(
    [record_output(registry_address(), token_value(), Suspended)],
    [other_pkh],
  )
}

test token_leaves_registry_fails() {
  !run(
    [
      record_output(
        address.from_verification_key(other_pkh),
        token_value(),
        Suspended,
      ),
    ],
    [slbfe_pkh],
  )
}

test token_dropped_fails() {
  !run(
    [
      record_output(
        registry_address(),
        assets.from_lovelace(2_000_000),
        Suspended,
      ),
    ],
    [slbfe_pkh],
  )
}
