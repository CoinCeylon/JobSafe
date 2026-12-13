import { addVKeyWitnessSetToTransaction } from "@meshsdk/core-cst";
import { Router } from "express";
import { z } from "zod";
import { recordActivity, type Action } from "../activity.js";
import { need } from "../auth.js";
import { findEscrow } from "../chain/read.js";
import type { Deps } from "../deps.js";
import { HttpError, notFound, txHash } from "../http.js";
import { wasPrepared } from "../prepared.js";
import { invalidate } from "../services/status.js";
import { RED_FLAGS } from "../verdict.js";
import { complaintCount, evaluate } from "./verify.js";

const ESCROW_STAGE: Record<string, string> = {
  fund: "Funded",
  visa: "VisaIssued",
  departure: "Departed",
  refund: "Refunded",
  resolve: "Resolved",
};

const ESCROW_ACTION = { fund: "fee_locked", visa: "visa_recorded", departure: "departure_recorded", refund: "fee_returned", resolve: "dispute_settled" } as const satisfies Record<string, Action>;
const STATUS_ACTION = { Active: "suspension_lifted", Suspended: "licence_suspended", Revoked: "licence_revoked" } as const satisfies Record<string, Action>;

export function miscRoutes(deps: Deps) {
  const r = Router();
  const { repo } = deps;

  r.get("/config", (_req, res) => {
    res.json({ network: "preprod", ...deps.publicConfig });
  });

  // A CIP-30 wallet returns only its signature; the wallet submits the full signed transaction.
  r.post("/tx/assemble", async (req, res) => {
    const cbor = z.string().regex(/^([0-9a-f]{2})+$/i).max(40_000);
    const b = z.object({ unsignedTx: cbor, witnessSet: cbor }).parse(req.body);
    try {
      res.json({ signedTx: addVKeyWitnessSetToTransaction(b.unsignedTx, b.witnessSet) });
    } catch {
      throw new HttpError(400, "The wallet signature does not fit this transaction");
    }
  });

  // Polled after submitting, so the app says "Done" only when the chain agrees.
  r.get("/tx/:hash/status", async (req, res) => {
    const hash = txHash.parse(req.params.hash);
    const { fetcher } = deps.chain();
    const confirmed = await fetcher!.fetchTxInfo(hash).then(() => true, () => false);
    res.json({ confirmed });
  });

  // Frontend reports a submitted tx so the DB cache follows the chain.
  r.post("/tx/submitted", async (req, res) => {
    const b = z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("licence"), id: z.string(), txHash }),
        z.object({ kind: z.literal("licence_status"), id: z.string(), txHash, status: z.enum(["Active", "Suspended", "Revoked"]) }),
        z.object({ kind: z.literal("job"), id: z.string(), txHash }),
        z.object({ kind: z.literal("escrow"), id: z.string(), txHash, action: z.enum(["fund", "visa", "departure", "refund", "resolve"]) }),
        // Midnight tx ids are not Cardano hashes
        z.object({ kind: z.literal("midnight_register"), id: z.string(), txHash: z.string().min(8).max(200) }),
      ])
      .parse(req.body);
    const at = new Date(deps.now()).toISOString();
    const byWorker = b.kind === "escrow" && (b.action === "fund" || b.action === "refund");
    const who = byWorker ? null : need(res, "slbfe");
    if (b.kind !== "midnight_register") {
      const what = b.kind === "escrow" ? `escrow:${b.id}:${b.action}` : b.kind === "licence_status" ? `licence_status:${b.id}:${b.status}` : `${b.kind}:${b.id}`;
      if (!wasPrepared(deps, b.txHash, what)) throw new HttpError(409, "This transaction was not prepared here");
    }
    const log = (action: Action, licence_no: string | null) => recordActivity(deps, who, { action, subject: b.id, licence_no, tx_hash: b.txHash });
    const licenceOf = async (jobId: string) => (await repo.get("job_orders", jobId))?.licence_no ?? null;
    if (b.kind === "licence") {
      if (!(await repo.get("agencies", b.id))) throw notFound("Licence");
      await repo.update("agencies", b.id, { status: "Active", tx_hash: b.txHash });
      await log("licence_issued", b.id);
    } else if (b.kind === "licence_status") {
      await repo.update("agencies", b.id, { status: b.status, tx_hash: b.txHash });
      await log(STATUS_ACTION[b.status], b.id);
    } else if (b.kind === "job") {
      const job = await repo.get("job_orders", b.id);
      if (!job) throw notFound("Job order");
      await repo.update("job_orders", b.id, { status: "Active", tx_hash: b.txHash });
      await log("job_approved", job.licence_no);
    } else if (b.kind === "midnight_register") {
      const e = await repo.get("escrows", b.id);
      if (!e) throw notFound("Escrow");
      if (!e.commitment) throw new HttpError(409, "Escrow has no Midnight commitment");
      await repo.update("escrows", b.id, { midnight_tx: b.txHash });
      await log("reports_on", await licenceOf(e.job_order_id));
    } else {
      const e = await repo.get("escrows", b.id);
      if (!e) throw notFound("Escrow");
      if (e.tx_hashes.some((x) => x.txHash === b.txHash)) return void res.json({ ok: true }); // told twice
      // Anyone can ask for a refund transaction to be built, so "refunded" counts only when the money has left the contract.
      if (b.action === "refund" && (await findEscrow(deps.chain(), b.id))) throw new HttpError(409, "The network has not confirmed this refund yet");
      const utxo_ref = b.action === "fund" ? `${b.txHash}#0` : b.action === "visa" ? `${b.txHash}#1` : null;
      await repo.update("escrows", b.id, {
        stage: ESCROW_STAGE[b.action],
        utxo_ref,
        tx_hashes: [...e.tx_hashes, { action: b.action, txHash: b.txHash, at }],
      });
      await log(ESCROW_ACTION[b.action], await licenceOf(e.job_order_id));
    }
    invalidate(b.id);
    res.json({ ok: true });
  });

  r.post("/complaints", async (req, res) => {
    const b = z
      .object({
        licence_no: z.string(),
        category: z.enum(["overcharging", "fake_job", "contract_changed", "abuse", "no_refund", "other"]),
        body: z.string().min(10).max(2000),
        // Proof that the Midnight contract accepted it. Without one, anybody could inflate the count.
        midnight_tx: z.string().min(8).max(200),
      })
      .parse(req.body);
    if (!(await repo.get("agencies", b.licence_no))) throw notFound("Agency");
    if ((await repo.list("complaints", { midnight_tx: b.midnight_tx })).length) throw new HttpError(409, "This complaint is already filed");
    const row = await repo.insert("complaints", b);
    res.status(201).json({ id: row.id, complaints: await complaintCount(deps, b.licence_no) });
  });

  r.get("/agencies/:no/score", async (req, res) => {
    const agency = await repo.get("agencies", req.params.no);
    if (!agency) throw notFound("Agency");
    const jobs = await repo.list("job_orders", { licence_no: agency.licence_no });
    const escrows = (await Promise.all(jobs.map((j) => repo.list("escrows", { job_order_id: j.id })))).flat();
    res.json({
      licence_no: agency.licence_no,
      name: agency.name,
      status: agency.status,
      complaints: await complaintCount(deps, agency.licence_no),
      job_orders: jobs.length,
      escrows: escrows.filter((e) => e.stage !== "Pending").length,
      departed: escrows.filter((e) => e.stage === "Departed").length,
      refunds: escrows.filter((e) => e.stage === "Refunded").length,
    });
  });

  // AI service sends the extracted ad; web and bot share the same verdict rule.
  r.post("/bot/check", async (req, res) => {
    const ad = z
      .object({
        agency_name: z.string().nullish(),
        licence_no: z.string().nullish(),
        job_order_id: z.string().nullish(),
        country: z.string().nullish(),
        job_title: z.string().nullish(),
        salary: z.number().nullish(),
        currency: z.string().nullish(),
        contact_phone: z.string().nullish(),
        fee_demanded: z.number().nullish(),
        payment_method: z.string().nullish(),
        language: z.enum(["en", "si", "ta"]).default("en"),
        red_flags: z.array(z.enum(RED_FLAGS)).default([]),
      })
      .parse(req.body);
    const e = await evaluate(deps, ad);
    // Store only the verdict and the non-personal fields (no phone numbers).
    const { contact_phone: _drop, ...extracted } = ad;
    await repo.insert("bot_checks", { verdict: e.verdict, extracted });
    res.json({
      verdict: e.verdict,
      reasons: e.reasons,
      reason_codes: e.reason_codes,
      language: ad.language,
      licence: e.agency && { licence_no: e.agency.licence_no, name: e.agency.name, status: e.lic?.status, expires_at: e.lic?.expiresAt ?? e.agency.expires_at },
      job: e.job && { id: e.job.id, job_title: e.job.job_title, country: e.job.country },
      verify_url: e.job ? `${deps.frontendUrl}/verify/${e.job.id}` : null,
    });
  });

  r.use((_req, _res, next) => next(new HttpError(404, "No such endpoint")));
  return r;
}
