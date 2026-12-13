// Who did what, and when. Rows are only ever added. Each row carries the hash of the row before it,
// so a changed or deleted row breaks the chain and the officer desk shows it.
import { createHash } from "node:crypto";
import { Router } from "express";
import { need, sessionOf, type Session } from "./auth.js";
import type { ActivityRow, Repo } from "./db/types.js";
import type { Deps } from "./deps.js";
import { HttpError } from "./http.js";

export type Action =
  | "signed_in"
  | "licence_issued"
  | "licence_suspended"
  | "suspension_lifted"
  | "licence_revoked"
  | "job_submitted"
  | "job_approved"
  | "job_rejected"
  | "fee_locked"
  | "visa_recorded"
  | "departure_recorded"
  | "fee_returned"
  | "dispute_settled"
  | "reports_on";

/** Shown to everybody: what SLBFE decided about agencies and jobs. Nothing about workers or payments. */
const PUBLIC: string[] = ["licence_issued", "licence_suspended", "suspension_lifted", "licence_revoked", "job_approved"] satisfies Action[];

type Entry = { action: Action; subject: string; licence_no?: string | null; note?: string | null; tx_hash?: string | null };
type LogDeps = Pick<Deps, "repo" | "now">;

export const hashRow = (r: Omit<ActivityRow, "hash">) =>
  createHash("sha256")
    .update(JSON.stringify([r.n, Number(r.at), r.actor_role, r.actor_pkh, r.action, r.subject, r.licence_no, r.note, r.tx_hash, r.prev_hash]))
    .digest("hex");

const readAll = async (repo: Repo) => (await repo.list("activity")).sort((a, b) => a.n - b.n);

/** First line that does not fit, or null when the whole log is as it was written. */
export function firstBroken(rows: ActivityRow[]): number | null {
  let prev = "";
  for (const [i, r] of rows.entries()) {
    if (r.n !== i + 1 || r.prev_hash !== prev || r.hash !== hashRow(r)) return i + 1;
    prev = r.hash;
  }
  return null;
}

// Writes wait for each other, because every row needs the hash of the one before.
const tails = new WeakMap<Repo, Promise<ActivityRow | undefined>>();

export async function addActivity({ repo, now }: LogDeps, who: Session | null, e: Entry): Promise<void> {
  const write = (last: ActivityRow | undefined) => {
    const row = {
      n: (last?.n ?? 0) + 1,
      at: now(),
      actor_role: who?.role ?? "worker",
      actor_pkh: who?.pkh || null,
      action: e.action,
      subject: e.subject,
      licence_no: e.licence_no ?? null,
      note: e.note ?? null,
      tx_hash: e.tx_hash ?? null,
      prev_hash: last?.hash ?? "",
    };
    return repo.insert("activity", { ...row, hash: hashRow(row) });
  };
  const last = async () => (await readAll(repo)).at(-1);
  const next = (tails.get(repo) ?? last())
    .catch(last)
    // Another server may have written in between: read the end again and try once more.
    .then((tail) => write(tail).catch(async () => write(await last())));
  tails.set(repo, next);
  next.catch(() => tails.delete(repo));
  await next;
}

/** For things that already happened on-chain: a log problem must not look like a failed payment. */
export async function recordActivity(deps: LogDeps, who: Session | null, e: Entry) {
  await addActivity(deps, who, e).catch((err) => console.error("Activity log:", err instanceof Error ? err.message : err));
}

export function activityRoutes(deps: Deps) {
  const r = Router();
  const names = async () => new Map((await deps.repo.list("agencies")).map((a) => [a.licence_no, a.name]));
  const nameOf = (names: Map<string, string>, licenceNo: string | null) => (licenceNo && names.get(licenceNo)) || null;

  r.get("/activity", async (_req, res) => {
    const s = sessionOf(res);
    if (!s) throw new HttpError(401, "Please sign in with your wallet first");
    const [rows, name] = await Promise.all([readAll(deps.repo), names()]);
    const mine = s.role === "slbfe" ? rows : rows.filter((x) => x.licence_no === s.licence_no);
    res.json({
      total: mine.length,
      broken_at: firstBroken(rows),
      entries: mine
        .slice(-300)
        .reverse()
        .map(({ prev_hash: _p, ...x }) => ({ ...x, at: Number(x.at), agency: nameOf(name, x.licence_no) })),
    });
  });

  r.get("/activity/public", async (_req, res) => {
    const [rows, name] = await Promise.all([readAll(deps.repo), names()]);
    const shown = rows.filter((x) => PUBLIC.includes(x.action) && x.tx_hash);
    res.json(
      shown
        .slice(-50)
        .reverse()
        .map(({ n, at, action, subject, licence_no, tx_hash }) => ({ n, at: Number(at), action, subject, licence_no, tx_hash, agency: nameOf(name, licence_no) })),
    );
  });

  // The text of anonymous reports: for SLBFE only. Nothing in it says who sent it.
  r.get("/complaints", async (_req, res) => {
    need(res, "slbfe");
    const [rows, name] = await Promise.all([deps.repo.list("complaints"), names()]);
    res.json(
      rows
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .map(({ id, licence_no, category, body, created_at }) => ({ id, licence_no, category, body, created_at, agency: name.get(licence_no) ?? licence_no })),
    );
  });

  return r;
}
