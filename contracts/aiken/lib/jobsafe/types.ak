use aiken/crypto.{VerificationKeyHash}

/// What a registry token represents.
pub type Kind {
  Licence
  JobOrder
}

pub type Status {
  Active
  Suspended
  Revoked
}

/// Datum held next to each licence / job-order token at the registry script.
/// Job details live off-chain; `details_hash` makes tampering visible.
pub type RegistryDatum {
  kind: Kind,
  ref_id: ByteArray,
  agency_licence: ByteArray,
  status: Status,
  expires_at: Int,
  details_hash: ByteArray,
}

pub type Stage {
  Funded
  VisaIssued
}

pub type EscrowDatum {
  escrow_id: ByteArray,
  worker: VerificationKeyHash,
  agency: VerificationKeyHash,
  job_order: ByteArray,
  fee: Int,
  visa_share_bps: Int,
  stage: Stage,
  /// POSIX time in milliseconds after which the worker may refund.
  deadline: Int,
}

pub type EscrowRedeemer {
  ReleaseVisa
  ReleaseDeparture
  Refund
  Resolve { to_worker: Int }
}
