import {
  deserializeDatum,
  hexToString,
  mConStr0,
  mConStr1,
  mConStr2,
  mConStr3,
  stringToHex,
} from "@meshsdk/core";

export const STAGES = ["Funded", "VisaIssued"] as const;
export const STATUSES = ["Active", "Suspended", "Revoked"] as const;
export const KINDS = ["Licence", "JobOrder"] as const;
export type Stage = (typeof STAGES)[number];
export type Status = (typeof STATUSES)[number];
export type Kind = (typeof KINDS)[number];

const con = (i: number) => [mConStr0, mConStr1, mConStr2][i]!([]);
export const stage = (s: Stage) => con(STAGES.indexOf(s));
export const status = (s: Status) => con(STATUSES.indexOf(s));
export const kind = (k: Kind) => con(KINDS.indexOf(k));

export type Escrow = {
  id: string;
  workerPkh: string;
  agencyPkh: string;
  jobOrder: string;
  fee: number; // lovelace
  visaShareBps: number;
  deadline: number; // POSIX ms
};

export const escrowDatum = (e: Escrow, s: Stage = "Funded") =>
  mConStr0([
    stringToHex(e.id),
    e.workerPkh,
    e.agencyPkh,
    stringToHex(e.jobOrder),
    e.fee,
    e.visaShareBps,
    stage(s),
    e.deadline,
  ]);

export type RegistryRecord = {
  kind: Kind;
  refId: string;
  agencyLicence: string;
  status: Status;
  expiresAt: number; // POSIX ms
  detailsHash: string; // hex
};

export const registryDatum = (r: RegistryRecord) =>
  mConStr0([
    kind(r.kind),
    stringToHex(r.refId),
    stringToHex(r.agencyLicence),
    status(r.status),
    r.expiresAt,
    r.detailsHash,
  ]);

export const redeemer = {
  visa: mConStr0([]),
  departure: mConStr1([]),
  refund: mConStr2([]),
  resolve: (toWorker: number) => mConStr3([toWorker]),
  unit: mConStr0([]),
};

// ---- decoding inline datums (CBOR hex) ----

type PD = { constructor?: number | bigint; fields?: PD[]; bytes?: string; int?: number | bigint };
const ctor = (d: PD) => Number(d.constructor);
const int = (d: PD) => Number(d.int);
const bytes = (d: PD) => d.bytes ?? "";

export function decodeEscrowDatum(cbor: string): Escrow & { stage: Stage } {
  const f = deserializeDatum<PD>(cbor).fields!;
  return {
    id: hexToString(bytes(f[0]!)),
    workerPkh: bytes(f[1]!),
    agencyPkh: bytes(f[2]!),
    jobOrder: hexToString(bytes(f[3]!)),
    fee: int(f[4]!),
    visaShareBps: int(f[5]!),
    stage: STAGES[ctor(f[6]!)]!,
    deadline: int(f[7]!),
  };
}

export function decodeRegistryDatum(cbor: string): RegistryRecord {
  const f = deserializeDatum<PD>(cbor).fields!;
  return {
    kind: KINDS[ctor(f[0]!)]!,
    refId: hexToString(bytes(f[1]!)),
    agencyLicence: hexToString(bytes(f[2]!)),
    status: STATUSES[ctor(f[3]!)]!,
    expiresAt: int(f[4]!),
    detailsHash: bytes(f[5]!),
  };
}

/** Asset name for a licence / job-order token = the record id itself (D1.4). */
export const assetName = (refId: string) => stringToHex(refId);
