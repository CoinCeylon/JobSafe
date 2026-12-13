import { randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import {
  buildFund,
  buildRefund,
  buildReleaseDeparture,
  buildReleaseVisa,
  buildResolve,
  pkhOf,
} from "../chain/builders.js";
import type { Escrow } from "../chain/data.js";
import { explorer, findEscrow } from "../chain/read.js";
import type { Deps } from "../deps.js";
import type { EscrowRow } from "../db/types.js";
import { HttpError, notFound, walletBody } from "../http.js";
import { jobState } from "./verify.js";

const DAY = 86_400_000;
export const VISA_SHARE_BPS = 3000;

const toEscrow = (e: EscrowRow): Escrow => ({
  id: e.id,
  workerPkh: e.worker_pkh,
  agencyPkh: e.agency_pkh,
  jobOrder: e.job_order_id,
  fee: Number(e.fee),
  visaShareBps: e.visa_share_bps,
  deadline: Number(e.deadline),
});

export function escrowRoutes(deps: Deps) {
  const r = Router();
  const { repo } = deps;

  async function live(id: string) {
    const row = await repo.get("escrows", id);
    if (!row) throw notFound("Escrow");
    const chain = deps.chain();
    const found = await findEscrow(chain, id);
    if (!found) throw new HttpError(409, "Escrow is not on-chain (not confirmed yet, or already closed)");
    // The datum on-chain is the truth; the DB row is only a cache.
    return { row, chain, utxo: found.utxo, escrow: found.datum };
  }

  async function agencyAddress(row: EscrowRow) {
    const job = await repo.get("job_orders", row.job_order_id);
    const agency = job && (await repo.get("agencies", job.licence_no));
    if (!agency?.address) throw new HttpError(409, "Agency payout address unknown");
    return agency.address;
  }

  r.get("/escrows", async (req, res) => {
    const q = z.object({ worker_pkh: z.string().optional(), job_order_id: z.string().optional(), stage: z.string().optional() }).parse(req.query);
    res.json(await repo.list("escrows", Object.fromEntries(Object.entries(q).filter(([, v]) => v))));
  });

  r.get("/escrows/:id", async (req, res) => {
    const row = await repo.get("escrows", req.params.id);
    if (!row) throw notFound("Escrow");
    res.json({
      ...row,
      refund_opens_at: Number(row.deadline) + 60_000,
      links: row.tx_hashes.map((t) => ({ ...t, url: explorer.tx(t.txHash) })),
    });
  });

  r.post("/escrows/build-fund", async (req, res) => {
    const b = walletBody
      .extend({
        job_order_id: z.string(),
        // Made in the browser, because the anonymous-complaint commitment is computed over it first.
        escrow_id: z.string().regex(/^ESC-[0-9A-F]{8}$/).optional(),
        commitment: z.string().regex(/^[0-9a-f]{64}$/i).optional(),
        deadline: z.number().int().optional(),
      })
      .parse(req.body);
    const job = await repo.get("job_orders", b.job_order_id);
    if (!job) throw notFound("Job order");
    const s = await jobState(deps, job);
    if (s.status !== "Active") throw new HttpError(409, `Job is not SLBFE-approved (${s.status})`);
    const agency = await repo.get("agencies", job.licence_no);
    if (!agency?.pkh) throw new HttpError(409, "Agency has no payout key");
    const id = b.escrow_id ?? `ESC-${randomBytes(4).toString("hex").toUpperCase()}`;
    if (await repo.get("escrows", id)) throw new HttpError(409, "Escrow id already used");
    const row: EscrowRow = {
      id,
      job_order_id: job.id,
      worker_pkh: pkhOf(b.changeAddress),
      worker_address: b.changeAddress,
      agency_pkh: agency.pkh,
      fee: Number(job.fee_lovelace),
      visa_share_bps: VISA_SHARE_BPS,
      deadline: b.deadline ?? deps.now() + 14 * DAY,
      stage: "Pending",
      commitment: b.commitment ?? null,
      midnight_tx: null,
      utxo_ref: null,
      tx_hashes: [],
    };
    const unsignedTx = await buildFund(deps.chain(), toEscrow(row), b);
    await repo.insert("escrows", row);
    res.json({ unsignedTx, escrow_id: row.id });
  });

  r.post("/escrows/:id/build-visa", async (req, res) => {
    const w = walletBody.parse(req.body);
    const l = await live(req.params.id);
    if (l.escrow.stage !== "Funded") throw new HttpError(409, "Visa already recorded");
    res.json({ unsignedTx: await buildReleaseVisa(l.chain, l.utxo, l.escrow, await agencyAddress(l.row), w) });
  });

  r.post("/escrows/:id/build-departure", async (req, res) => {
    const w = walletBody.parse(req.body);
    const l = await live(req.params.id);
    if (l.escrow.stage !== "VisaIssued") throw new HttpError(409, "Record the visa first");
    res.json({ unsignedTx: await buildReleaseDeparture(l.chain, l.utxo, l.escrow, await agencyAddress(l.row), w) });
  });

  r.post("/escrows/:id/build-refund", async (req, res) => {
    const w = walletBody.parse(req.body);
    const l = await live(req.params.id);
    res.json({ unsignedTx: await buildRefund(l.chain, l.utxo, l.escrow, w, deps.now()) });
  });

  r.post("/escrows/:id/build-resolve", async (req, res) => {
    const b = walletBody.extend({ to_worker: z.number().int().min(0) }).parse(req.body);
    const l = await live(req.params.id);
    const tx = await buildResolve(
      l.chain,
      l.utxo,
      l.escrow,
      b.to_worker,
      { worker: l.row.worker_address, agency: await agencyAddress(l.row) },
      b,
    );
    res.json({ unsignedTx: tx });
  });

  return r;
}
