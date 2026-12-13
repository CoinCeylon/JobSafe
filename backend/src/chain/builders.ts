import {
  deserializeAddress,
  MeshTxBuilder,
  SLOT_CONFIG_NETWORK,
  unixTimeToEnclosingSlot,
  type IFetcher,
  type UTxO,
} from "@meshsdk/core";
import {
  assetName,
  escrowDatum,
  redeemer,
  registryDatum,
  type Escrow,
  type RegistryRecord,
} from "./data.js";
import type { Scripts } from "./scripts.js";

/** What the frontend sends with every build request (CIP-30 wallet state). */
export type WalletCtx = {
  utxos: UTxO[];
  changeAddress: string;
  collateral?: UTxO;
};

export type ChainCtx = { scripts: Scripts; fetcher?: IFetcher };

/** Minimum fee so that every output stays above min-ADA (plan: ≥ 10 test ADA). */
export const MIN_FEE_LOVELACE = 10_000_000;
export const RECORD_LOVELACE = "2000000";

export class BuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BuildError";
  }
}

// Scripts are evaluated locally (Mesh 2 default: Scalus) — no Blockfrost evaluate calls.
const newTx = (ctx: ChainCtx) => new MeshTxBuilder({ fetcher: ctx.fetcher, network: "preprod" });

const lovelaceOf = (u: UTxO) =>
  Number(u.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? 0);

const COLLATERAL = 5_000_000;

/**
 * The wallet's own collateral coin if it offers one, else its smallest plain-ADA coin that is big enough.
 * At most 5 ADA of it is ever at stake: the transaction itself sends the rest back (see `finish`).
 */
function pickCollateral(w: WalletCtx): UTxO {
  if (w.collateral) return w.collateral;
  const coin = w.utxos
    .filter((u) => u.output.amount.length === 1 && (lovelaceOf(u) === COLLATERAL || lovelaceOf(u) >= COLLATERAL + 1_000_000))
    .sort((x, y) => lovelaceOf(x) - lovelaceOf(y))[0];
  if (!coin) throw new BuildError("The wallet needs a coin of at least 6 ADA without tokens, as collateral");
  return coin;
}

/** Payment key hash of a key address; throws for script addresses. */
export function pkhOf(address: string): string {
  const { pubKeyHash } = deserializeAddress(address);
  if (!pubKeyHash) throw new BuildError("Address must be a normal wallet (key) address");
  return pubKeyHash;
}

function spendEscrow(tx: MeshTxBuilder, ctx: ChainCtx, utxo: UTxO, r: object) {
  return tx
    .spendingPlutusScriptV3()
    .txIn(utxo.input.txHash, utxo.input.outputIndex, utxo.output.amount, utxo.output.address)
    .txInInlineDatumPresent()
    .txInRedeemerValue(r)
    .txInScript(ctx.scripts.escrow.cbor);
}

function finish(tx: MeshTxBuilder, w: WalletCtx, signer: string) {
  const c = pickCollateral(w);
  tx.requiredSignerHash(signer).txInCollateral(c.input.txHash, c.input.outputIndex, c.output.amount, c.output.address);
  if (lovelaceOf(c) > COLLATERAL) tx.setTotalCollateral(String(COLLATERAL)).setCollateralReturnAddress(w.changeAddress);
  return tx.changeAddress(w.changeAddress).selectUtxosFrom(w.utxos).complete();
}

// ---------------- Escrow ----------------

/** Worker locks the fee at the escrow script. Escrow output is index 0. */
export async function buildFund(ctx: ChainCtx, e: Escrow, w: WalletCtx) {
  if (e.fee < MIN_FEE_LOVELACE) throw new BuildError("Fee must be at least 10 test ADA");
  if (e.visaShareBps < 0 || e.visaShareBps > 10_000) throw new BuildError("visaShareBps must be 0–10000");
  return newTx(ctx)
    .txOut(ctx.scripts.escrow.address, [{ unit: "lovelace", quantity: String(e.fee) }])
    .txOutInlineDatumValue(escrowDatum(e))
    .changeAddress(w.changeAddress)
    .selectUtxosFrom(w.utxos)
    .complete();
}

/** SLBFE records the visa: agency gets the visa share, rest stays locked (output index 1). */
export async function buildReleaseVisa(
  ctx: ChainCtx,
  utxo: UTxO,
  e: Escrow,
  agencyAddress: string,
  w: WalletCtx,
) {
  if (pkhOf(agencyAddress) !== e.agencyPkh) throw new BuildError("Agency address does not match escrow");
  const visa = Math.floor((e.fee * e.visaShareBps) / 10_000);
  const locked = lovelaceOf(utxo);
  const tx = spendEscrow(newTx(ctx), ctx, utxo, redeemer.visa)
    .txOut(agencyAddress, [{ unit: "lovelace", quantity: String(visa) }])
    .txOut(ctx.scripts.escrow.address, [{ unit: "lovelace", quantity: String(locked - visa) }])
    .txOutInlineDatumValue(escrowDatum(e, "VisaIssued"));
  return finish(tx, w, ctx.scripts.slbfePkh);
}

/** SLBFE records departure: agency gets everything still locked. */
export async function buildReleaseDeparture(
  ctx: ChainCtx,
  utxo: UTxO,
  e: Escrow,
  agencyAddress: string,
  w: WalletCtx,
) {
  if (pkhOf(agencyAddress) !== e.agencyPkh) throw new BuildError("Agency address does not match escrow");
  const tx = spendEscrow(newTx(ctx), ctx, utxo, redeemer.departure).txOut(agencyAddress, [
    { unit: "lovelace", quantity: String(lovelaceOf(utxo)) },
  ]);
  return finish(tx, w, ctx.scripts.slbfePkh);
}

/** Worker takes back everything still locked, only after the deadline. */
export async function buildRefund(ctx: ChainCtx, utxo: UTxO, e: Escrow, w: WalletCtx, now = Date.now()) {
  const from = now - 60_000;
  if (from <= e.deadline) {
    throw new BuildError(`Refund opens after ${new Date(e.deadline).toISOString()}`);
  }
  if (pkhOf(w.changeAddress) !== e.workerPkh) throw new BuildError("Only the worker who paid can refund");
  const tx = spendEscrow(newTx(ctx), ctx, utxo, redeemer.refund)
    .txOut(w.changeAddress, [{ unit: "lovelace", quantity: String(lovelaceOf(utxo)) }])
    .invalidBefore(unixTimeToEnclosingSlot(from, SLOT_CONFIG_NETWORK.preprod));
  return finish(tx, w, e.workerPkh);
}

/** SLBFE settles a dispute: `toWorker` lovelace to the worker, the rest to the agency. */
export async function buildResolve(
  ctx: ChainCtx,
  utxo: UTxO,
  e: Escrow,
  toWorker: number,
  addresses: { worker: string; agency: string },
  w: WalletCtx,
) {
  const locked = lovelaceOf(utxo);
  if (toWorker < 0 || toWorker > locked) throw new BuildError("toWorker must be between 0 and the locked amount");
  if (pkhOf(addresses.worker) !== e.workerPkh || pkhOf(addresses.agency) !== e.agencyPkh) {
    throw new BuildError("Addresses do not match escrow");
  }
  let tx = spendEscrow(newTx(ctx), ctx, utxo, redeemer.resolve(toWorker));
  if (toWorker > 0) tx = tx.txOut(addresses.worker, [{ unit: "lovelace", quantity: String(toWorker) }]);
  if (locked - toWorker > 0) {
    tx = tx.txOut(addresses.agency, [{ unit: "lovelace", quantity: String(locked - toWorker) }]);
  }
  return finish(tx, w, ctx.scripts.slbfePkh);
}

// ---------------- Registry ----------------

/** SLBFE mints a licence / job-order token and parks it at the registry with its datum. */
export async function buildMintRecord(ctx: ChainCtx, r: RegistryRecord, w: WalletCtx) {
  const { tokens, registry } = ctx.scripts;
  const name = assetName(r.refId);
  if (name.length > 64) throw new BuildError("Record id must be at most 32 bytes");
  const tx = newTx(ctx)
    .mintPlutusScriptV3()
    .mint("1", tokens.hash, name)
    .mintingScript(tokens.cbor)
    .mintRedeemerValue(redeemer.unit)
    .txOut(registry.address, [
      { unit: "lovelace", quantity: RECORD_LOVELACE },
      { unit: tokens.hash + name, quantity: "1" },
    ])
    .txOutInlineDatumValue(registryDatum(r));
  return finish(tx, w, ctx.scripts.slbfePkh);
}

/** SLBFE changes a record (e.g. suspend): same token, same address, new datum. */
export async function buildUpdateRecord(ctx: ChainCtx, utxo: UTxO, r: RegistryRecord, w: WalletCtx) {
  const { registry } = ctx.scripts;
  const tx = newTx(ctx)
    .spendingPlutusScriptV3()
    .txIn(utxo.input.txHash, utxo.input.outputIndex, utxo.output.amount, utxo.output.address)
    .txInInlineDatumPresent()
    .txInRedeemerValue(redeemer.unit)
    .txInScript(registry.cbor)
    .txOut(registry.address, utxo.output.amount)
    .txOutInlineDatumValue(registryDatum(r));
  return finish(tx, w, ctx.scripts.slbfePkh);
}
