import { Router } from "express";
import { z } from "zod";
import { buildMintRecord, buildUpdateRecord, pkhOf } from "../chain/builders.js";
import { detailsHash } from "../chain/hash.js";
import { findRecord } from "../chain/read.js";
import type { Deps } from "../deps.js";
import type { JobOrderRow } from "../db/types.js";
import { HttpError, notFound, walletBody } from "../http.js";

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
    res.json(await repo.list("agencies"));
  });

  r.post("/licences", async (req, res) => {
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
    res.json({ unsignedTx, licence_no: b.licence_no });
  });

  r.patch("/licences/:no/status", async (req, res) => {
    const b = walletBody.extend({ status: z.enum(["Active", "Suspended", "Revoked"]) }).parse(req.body);
    const chain = deps.chain();
    const rec = await findRecord(chain, req.params.no);
    if (!rec) throw notFound("Licence on-chain record");
    const unsignedTx = await buildUpdateRecord(chain, rec.utxo, { ...rec.datum, status: b.status }, b);
    res.json({ unsignedTx });
  });

  // ---- Job orders (agency submits, SLBFE approves) ----
  r.get("/job-orders", async (req, res) => {
    const q = z.object({ licence_no: z.string().optional(), status: z.string().optional() }).parse(req.query);
    const where = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined));
    res.json(await repo.list("job_orders", where));
  });

  r.get("/job-orders/:id", async (req, res) => {
    const job = await repo.get("job_orders", req.params.id);
    if (!job) throw notFound("Job order");
    res.json(job);
  });

  r.post("/job-orders", async (req, res) => {
    const b = z
      .object({
        id: recordId.optional(),
        licence_no: z.string(),
        employer: z.string().min(2).max(120),
        country: z.string().min(2).max(60),
        job_title: z.string().min(2).max(120),
        salary: z.number().positive(),
        currency: z.string().length(3).toUpperCase(),
        fee_cap: z.number().nonnegative(),
        fee_lovelace: z.number().int().min(10_000_000).default(10_000_000),
      })
      .parse(req.body);
    const agency = await repo.get("agencies", b.licence_no);
    if (!agency) throw notFound("Agency licence");
    const id = b.id ?? `JOB-${new Date(deps.now()).getUTCFullYear()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    if (await repo.get("job_orders", id)) throw new HttpError(409, "Job order id already used");
    const base = { ...b, id };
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
    res.status(201).json(row);
  });

  r.post("/job-orders/:id/approve", async (req, res) => {
    const b = walletBody.extend({ valid_days: z.number().int().min(1).max(730).default(180) }).parse(req.body);
    const job = await repo.get("job_orders", req.params.id);
    if (!job) throw notFound("Job order");
    if (job.status === "Active") throw new HttpError(409, "Job order already approved");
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
    res.json({ unsignedTx, job_order_id: job.id });
  });

  return r;
}
