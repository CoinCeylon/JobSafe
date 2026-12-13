// Seed Cardano Preprod with the demo registry and escrows from scripts/seed-data.json.
//
// It talks to the running backend exactly like the frontend does (build → sign → submit →
// /api/tx/submitted), signing with accounts of the shared TEST wallet:
//   account 0 = SLBFE · 1 = Blue Lotus (agency) · 2 = Golden Gate (agency) · 3 = demo worker
//
// Needs in .env: SLBFE_TEST_MNEMONIC, SLBFE_PKH (= account 0), BACKEND_URL. Chain data via Koios (no key).
// Run:  pnpm dev:backend   (other terminal)   then   pnpm seed
// Re-runnable: licences and job orders already on-chain are skipped; each run adds two fresh demo escrows.
import { readFileSync } from "node:fs";
import { API, act, actors, api, log, signIn } from "./preprod.js";

const seed = JSON.parse(readFileSync(new URL("./seed-data.json", import.meta.url), "utf8"));

async function main() {
  const { slbfe, agencies, worker } = await actors();
  log("SLBFE  ", slbfe.address);
  log("Worker ", worker.address, "(Lace: same wallet, account 3)");

  // 1. Licences
  for (const [i, l] of seed.licences.entries()) {
    const cur = await api("GET", `/api/verify/licence/${l.licence_no}`);
    if (cur.status === 200 && cur.json.advanced?.onChain) {
      log(`licence ${l.licence_no} already on-chain (${cur.json.status})`);
    } else {
      await act(slbfe, "POST", "/api/licences", { licence_no: l.licence_no, name: l.name, address: agencies[i]!.address, valid_days: l.valid_days }, () => ({ kind: "licence", id: l.licence_no }));
    }
    if (l.status !== "Active") {
      const now = await api("GET", `/api/verify/licence/${l.licence_no}`);
      if (now.json.status !== l.status) {
        await act(slbfe, "PATCH", `/api/licences/${l.licence_no}/status`, { status: l.status }, () => ({ kind: "licence_status", id: l.licence_no, status: l.status }));
      }
    }
  }

  await signIn(agencies[0]); // job orders can come only from the agency itself

  // 2. Job orders (approved ones are minted; Pending stays off-chain)
  for (const j of seed.job_orders) {
    const { status, fee_currency: _c, ...body } = j;
    const created = await api("POST", "/api/job-orders", { ...body, fee_lovelace: 10_000_000 }, agencies[0]);
    if (created.status !== 201 && created.status !== 409) throw new Error(`job ${j.id}: ${JSON.stringify(created.json)}`);
    const v = await api("GET", `/api/verify/job/${j.id}`);
    if (status === "Active" && !v.json.advanced?.job?.onChain) {
      await act(slbfe, "POST", `/api/job-orders/${j.id}/approve`, {}, () => ({ kind: "job", id: j.id }));
    } else {
      log(`job ${j.id}: ${v.json.job?.status ?? status}`);
    }
  }

  // 3. Escrows for the demo
  const job = seed.job_orders[0].id;
  const fund = (deadline: number) =>
    act(worker, "POST", "/api/escrows/build-fund", { job_order_id: job, deadline }, (r) => ({ kind: "escrow", id: r.escrow_id, action: "fund" }));

  // a) already past its deadline → "Get my money back" works live
  const expired = await fund(Date.now() - 10 * 60_000);
  log(`escrow ${expired.escrow_id}: past deadline, ready for refund`);

  // b) funded, then visa share released → "Record departure" works live
  const live = await fund(Date.now() + 14 * 86_400_000);
  await act(slbfe, "POST", `/api/escrows/${live.escrow_id}/build-visa`, {}, () => ({ kind: "escrow", id: live.escrow_id, action: "visa" }));
  log(`escrow ${live.escrow_id}: visa recorded, 30% paid to agency`);

  console.log(`\nDone. Try:\n  ${API}/api/verify/job/${job}\n  ${API}/api/escrows/${expired.escrow_id}\n  ${API}/api/escrows/${live.escrow_id}`);
}

main().catch((e) => {
  console.error("Seed failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
