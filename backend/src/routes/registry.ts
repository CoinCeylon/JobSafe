import { Router } from "express";
import { z } from "zod";
import { addActivity, recordActivity } from "../activity.js";
import { need, sessionOf } from "../auth.js";
import { buildMintRecord, buildUpdateRecord, pkhOf } from "../chain/builders.js";
import { detailsHash } from "../chain/hash.js";
import { findRecord } from "../chain/read.js";
import type { Deps } from "../deps.js";
import type { JobOrderRow } from "../db/types.js";
import { HttpError, notFound, walletBody } from "../http.js";
import { prepared } from "../prepared.js";

const DAY = 86_400_000;
const recordId = z.string().min(3).max(32).regex(/^[A-Za-z0-9._-]+$/);

export const agencyDetails = (a: { licence_no: string; name: string; pkh: string | null }) => ({
  licence_no: a.licence_no,
  name: a.name,
  agency_pkh: a.pkh,
});

export const jobDetails = (j: Omit<JobOrderRow, "details_json" | "details_hash" | "status" | "expires_at" | "token_unit" | "tx_hash">) => ({
  id: j.id,
  licence_no: j.licence_no,
  employer: j.employer,
  country: j.country,
  job_title: j.job_title,
  salary: j.salary,
  currency: j.currency,
  fee_cap: j.fee_cap,
  fee_lovelace: j.fee_lovelace,
});

export function registryRoutes(deps: Deps) {
  const r = Router();
  const { repo } = deps;

  // ---- Licences (SLBFE) ----
  r.get("/licences", async (_req, res) => {
    const rows = await repo.list("agencies");
    // Everybody may see who has a licence. Payout keys and addresses are for SLBFE.
    if (sessionOf(res)?.role === "slbfe") res.json(rows);
    else res.json(rows.map(({ licence_no, name, status, expires_at, tx_hash }) => ({ licence_no, name, status, expires_at, tx_hash })));
  });

  r.post("/licences", async (req, res) => {
    need(res, "slbfe");
    const b = walletBody
      .extend({
        licence_no: recordId,
        name: z.string().min(2).max(120),
        address: z.string().startsWith("addr_test"),
        valid_days: z.number().int().min(1).max(3650).default(365),
      })
      .parse(req.body);
    const existing = await repo.get("agencies", b.licence_no);
    if (existing && existing.status !== "Pending") throw new HttpError(409, "Licence already issued");
    const row = {
      licence_no: b.licence_no,
      name: b.name,
      pkh: pkhOf(b.address),
      address: b.address,
      status: "Pending",
      expires_at: deps.now() + b.valid_days * DAY,
      token_unit: null,
      tx_hash: null,
    };
    const details_json = agencyDetails(row);
    const full = { ...row, details_json, details_hash: detailsHash(details_json) };
    if (existing) await repo.update("agencies", b.licence_no, full);
    else await repo.insert("agencies", full);
    const unsignedTx = await buildMintRecord(
      deps.chain(),
      {
        kind: "Licence",
        refId: b.licence_no,
        agencyLicence: b.licence_no,
        status: "Active",
        expiresAt: full.expires_at,
        detailsHash: full.details_hash,
      },
      b,
    );
    prepared(deps, unsignedTx, `licence:${b.licence_no}`);
    res.json({ unsignedTx, licence_no: b.licence_no });
  });

  r.patch("/licences/:no/status", async (req, res) => {
    need(res, "slbfe");
    const b = walletBody.extend({ status: z.enum(["Active", "Suspended", "Revoked"]) }).parse(req.body);
    const chain = deps.chain();
    const rec = await findRecord(chain, req.params.no);
    if (!rec) throw notFound("Licence on-chain record");
    const unsignedTx = await buildUpdateRecord(chain, rec.utxo, { ...rec.datum, status: b.status }, b);
    prepared(deps, unsignedTx, `licence_status:${req.params.no}:${b.status}`);
    res.json({ unsignedTx });
  });

  // ---- Job orders (agency submits, SLBFE approves) ----
  r.get("/job-orders", async (req, res) => {
    const q = z.object({ licence_no: z.string().optional(), status: z.string().optional() }).parse(req.query);
    const where = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined));
    const rows = await repo.list("job_orders", where);
    const s = sessionOf(res);
    if (s?.role === "slbfe") return void res.json(rows);
    // Agencies also see their own waiting and rejected jobs, with the reason. Everybody else sees decided jobs only.
    const mine = (j: JobOrderRow) => !!s && j.licence_no === s.licence_no;
    res.json(rows.filter((j) => mine(j) || (j.status !== "Pending" && j.status !== "Rejected")).map((j) => (mine(j) ? j : { ...j, review_note: undefined })));
  });

  r.get("/job-orders/:id", async (req, res) => {
    const job = await repo.get("job_orders", req.params.id);
    if (!job) throw notFound("Job order");
    const s = sessionOf(res);
    res.json(s && (s.role === "slbfe" || s.licence_no === job.licence_no) ? job : { ...job, review_note: undefined });
  });

  r.post("/job-orders", async (req, res) => {
    const s = need(res, "agency");
    const b = z
      .object({
        id: recordId.optional(),
        employer: z.string().min(2).max(120),
        country: z.string().min(2).max(60),
        job_title: z.string().min(2).max(120),
        salary: z.number().positive(),
        currency: z.string().length(3).toUpperCase(),
        fee_cap: z.number().nonnegative(),
        fee_lovelace: z.number().int().min(10_000_000).default(10_000_000),
      })
      .parse(req.body);
    // The licence comes from the sign-in, so nobody can send a job in another agency's name.
    const licence_no = s.licence_no!;
    if (!(await repo.get("agencies", licence_no))) throw notFound("Agency licence");
    const id = b.id ?? `JOB-${new Date(deps.now()).getUTCFullYear()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    if (await repo.get("job_orders", id)) throw new HttpError(409, "Job order id already used");
    const base = { ...b, licence_no, id };
    const details_json = jobDetails(base);
    const row = await repo.insert("job_orders", {
      ...base,
      details_json,
      details_hash: detailsHash(details_json),
      status: "Pending",
      expires_at: null,
      token_unit: null,
      tx_hash: null,
    });
    await recordActivity(deps, s, { action: "job_submitted", subject: id, licence_no });
    res.status(201).json(row);
  });

  // Off-chain on purpose: a job that SLBFE never signed is already "not approved" on-chain.
  r.post("/job-orders/:id/reject", async (req, res) => {
    const s = need(res, "slbfe");
    const { reason } = z.object({ reason: z.string().trim().min(5).max(500) }).parse(req.body);
    const job = await repo.get("job_orders", req.params.id);
    if (!job) throw notFound("Job order");
    if (job.status !== "Pending") throw new HttpError(409, "Only a waiting job can be rejected");
    const row = await repo.update("job_orders", job.id, { status: "Rejected", review_note: reason });
    await addActivity(deps, s, { action: "job_rejected", subject: job.id, licence_no: job.licence_no, note: reason });
    res.json(row);
  });

  r.post("/job-orders/:id/approve", async (req, res) => {
    need(res, "slbfe");
    const b = walletBody.extend({ valid_days: z.number().int().min(1).max(730).default(180) }).parse(req.body);
    const job = await repo.get("job_orders", req.params.id);
    if (!job) throw notFound("Job order");
    if (job.status === "Active") throw new HttpError(409, "Job order already approved");
    if (job.status === "Rejected") throw new HttpError(409, "This job order was rejected. The agency can send a new one.");
    const agency = await repo.get("agencies", job.licence_no);
    if (!agency || agency.status !== "Active") throw new HttpError(409, "Agency licence is not active");
    const expiresAt = Math.min(agency.expires_at ?? Infinity, deps.now() + b.valid_days * 86_400_000);
    await repo.update("job_orders", job.id, { expires_at: expiresAt });
    const unsignedTx = await buildMintRecord(
      deps.chain(),
      {
        kind: "JobOrder",
        refId: job.id,
        agencyLicence: job.licence_no,
        status: "Active",
        expiresAt,
        detailsHash: job.details_hash,
      },
      b,
    );
    prepared(deps, unsignedTx, `job:${job.id}`);
    res.json({ unsignedTx, job_order_id: job.id });
  });

  return r;
}
