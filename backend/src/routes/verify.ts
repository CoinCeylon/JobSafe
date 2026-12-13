import { Router } from "express";
import { z } from "zod";
import { detailsHash } from "../chain/hash.js";
import { explorer } from "../chain/read.js";
import type { Deps } from "../deps.js";
import type { AgencyRow, JobOrderRow } from "../db/types.js";
import { notFound } from "../http.js";
import { recordState, type RecordState } from "../services/status.js";
import { reasonText, verdict, type JobAd, type ReasonCode } from "../verdict.js";

const STATE_REASON: Record<string, ReasonCode> = {
  Tampered: "record_tampered",
  Expired: "approval_expired",
  Suspended: "licence_suspended",
  Revoked: "licence_revoked",
  NotApproved: "not_in_registry",
};

const links = (s: RecordState) =>
  s.onChain ? { tx: explorer.tx(s.txHash!), token: explorer.token(s.unit!) } : null;

export async function licenceState(deps: Deps, agency: AgencyRow) {
  return recordState(deps, agency.licence_no, agency.status, agency.details_json ? detailsHash(agency.details_json) : null);
}

export async function jobState(deps: Deps, job: JobOrderRow) {
  return recordState(deps, job.id, job.status, detailsHash(job.details_json));
}

export async function complaintCount(deps: Deps, licenceNo: string) {
  return (await deps.repo.list("complaints", { licence_no: licenceNo })).length;
}

/** Shared by the verify page and the bot. */
export async function evaluate(deps: Deps, ad: JobAd) {
  const agency = ad.licence_no ? await deps.repo.get("agencies", ad.licence_no) : null;
  const job = ad.job_order_id ? await deps.repo.get("job_orders", ad.job_order_id) : null;
  const lic = agency ? await licenceState(deps, agency) : null;
  const jobS = job && job.licence_no === agency?.licence_no ? await jobState(deps, job) : null;
  const result = verdict(
    ad,
    agency && lic ? { licence_no: agency.licence_no, status: lic.status } : null,
    job && jobS ? { id: job.id, status: jobS.status, country: job.country, salary: job.salary, fee_cap: job.fee_cap } : null,
  );
  for (const s of [lic, jobS]) {
    const code = s && STATE_REASON[s.status];
    if (code) result.codes.push(code);
  }
  const codes = [...new Set(result.codes)];
  return { verdict: result.verdict, reason_codes: codes, reasons: codes.map(reasonText), agency, job, lic, jobS };
}

export function verifyRoutes(deps: Deps) {
  const r = Router();

  r.get("/verify/job/:id", async (req, res) => {
    const job = await deps.repo.get("job_orders", req.params.id);
    if (!job) throw notFound("Job");
    const e = await evaluate(deps, { licence_no: job.licence_no, job_order_id: job.id });
    res.json({
      verdict: e.verdict,
      reasons: e.reasons,
      reason_codes: e.reason_codes,
      job: {
        id: job.id,
        employer: job.employer,
        country: job.country,
        job_title: job.job_title,
        salary: job.salary,
        currency: job.currency,
        fee_cap: job.fee_cap,
        fee_lovelace: job.fee_lovelace,
        status: e.jobS?.status ?? job.status,
        expires_at: e.jobS?.expiresAt ?? job.expires_at,
      },
      licence: e.agency && {
        licence_no: e.agency.licence_no,
        name: e.agency.name,
        status: e.lic?.status ?? e.agency.status,
        expires_at: e.lic?.expiresAt ?? e.agency.expires_at,
      },
      complaints: await complaintCount(deps, job.licence_no),
      advanced: {
        source: e.jobS?.source ?? "db",
        job: e.jobS && { ...e.jobS, links: links(e.jobS) },
        licence: e.lic && { ...e.lic, links: links(e.lic) },
        details_hash: detailsHash(job.details_json),
      },
    });
  });

  r.get("/verify/licence/:no", async (req, res) => {
    const agency = await deps.repo.get("agencies", z.string().parse(req.params.no));
    if (!agency) throw notFound("Licence");
    const s = await licenceState(deps, agency);
    res.json({
      licence_no: agency.licence_no,
      name: agency.name,
      status: s.status,
      expires_at: s.expiresAt ?? agency.expires_at,
      complaints: await complaintCount(deps, agency.licence_no),
      advanced: { ...s, links: links(s) },
    });
  });

  return r;
}
