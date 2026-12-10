use aiken/crypto.{VerificationKeyHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{Transaction}
use cardano/transaction as tx
use jobsafe/utils.{signed_by}

/// Licence and job-order tokens. Only SLBFE can mint or burn.
validator jobsafe_tokens(slbfe: VerificationKeyHash) {
  mint(_redeemer: Data, _policy_id: PolicyId, self: Transaction) {
    signed_by(self.extra_signatories, slbfe)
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

const policy: ByteArray =
  #"70707070707070707070707070707070707070707070707070707070"

fn mint_tx(sigs: List<ByteArray>) -> Transaction {
  Transaction {
    ..tx.placeholder,
    mint: assets.from_asset(policy, "JS-LIC-1001", 1),
    extra_signatories: sigs,
  }
}

test mint_signed_by_slbfe_ok() {
  jobsafe_tokens.mint(slbfe_pkh, Void, policy, mint_tx([slbfe_pkh]))
}

test mint_without_slbfe_fails() {
  !jobsafe_tokens.mint(
    slbfe_pkh,
    Void,
    policy,
    mint_tx([#"c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3"]),
  )
}
