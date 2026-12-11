import { findRecord } from "../chain/read.js";
import { ChainNotConfigured, type Deps } from "../deps.js";

export type RecordState = {
  source: "chain" | "db";
  /** Active | Suspended | Revoked | Expired | Tampered | NotApproved | Pending (db) */
  status: string;
  onChain: boolean;
  txHash?: string;
  unit?: string;
  expiresAt?: number;
  hashMatches?: boolean;
};

const TTL_MS = 20_000;
const cache = new Map<string, { at: number; v: RecordState }>();
export const invalidate = (refId: string) => cache.delete(refId);

/** Status of a licence / job order as SLBFE signed it on-chain (DB fallback when chain is off). */
export async function recordState(deps: Deps, refId: string, dbStatus: string, expectedHash: string | null) {
  let chain;
  try {
    chain = deps.chain();
  } catch (e) {
    if (e instanceof ChainNotConfigured) return { source: "db", status: dbStatus, onChain: false } as RecordState;
    throw e;
  }
  const hit = cache.get(refId);
  if (hit && deps.now() - hit.at < TTL_MS) return hit.v;

  const rec = await findRecord(chain, refId);
  let v: RecordState;
  if (!rec) {
    v = { source: "chain", status: "NotApproved", onChain: false };
  } else {
    const hashMatches = expectedHash !== null && rec.datum.detailsHash === expectedHash;
    v = {
      source: "chain",
      onChain: true,
      status: !hashMatches ? "Tampered" : rec.datum.expiresAt < deps.now() ? "Expired" : rec.datum.status,
      txHash: rec.utxo.input.txHash,
      unit: rec.unit,
      expiresAt: rec.datum.expiresAt,
      hashMatches,
    };
  }
  cache.set(refId, { at: deps.now(), v });
  return v;
}
