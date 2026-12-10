use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Credential, VerificationKey}
use cardano/assets
use cardano/transaction.{Input, Output}

pub fn signed_by(
  signatories: List<VerificationKeyHash>,
  key: VerificationKeyHash,
) -> Bool {
  list.has(signatories, key)
}

/// Total lovelace sent to outputs whose payment key is `key` (any stake part).
pub fn paid_to(outputs: List<Output>, key: VerificationKeyHash) -> Int {
  list.foldl(
    outputs,
    0,
    fn(o, acc) {
      if o.address.payment_credential == VerificationKey(key) {
        acc + assets.lovelace_of(o.value)
      } else {
        acc
      }
    },
  )
}

/// Number of inputs locked by the same payment credential (script), whatever
/// their stake part. Used to allow only one escrow input per transaction.
pub fn inputs_at(inputs: List<Input>, payment: Credential) -> Int {
  list.count(inputs, fn(i) { i.output.address.payment_credential == payment })
}
