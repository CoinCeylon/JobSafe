// The demo script (plan, Phase 6) against real Preprod: every step is sent through the running backend and then
// checked, on-chain where money moves. Same accounts and needs as seed-preprod.ts; run `pnpm seed` once before.
// Run:  pnpm e2e     (about 10 minutes, uses 10 test ADA plus fees)
//
// Not covered, because it needs a person: clicking in Lace, Telegram itself, and the Midnight steps (5 and 9).
// The two ads need the AI service (`pnpm dev:ai`); without it they are skipped.
import { API, type Actor, act, actors, api, lovelace, provider, signIn } from "./preprod.js";

const JOB = "JOB-2026-001";
const LICENCE = "JS-LIC-1001";
const AI = "http://localhost:8000";
const FEE = 10_000_000;
const results: [boolean | null, string][] = [];

function check(ok: boolean | null, what: string) {
  results.push([ok, what]);
  console.log(ok === null ? "⏭️  skipped:" : ok ? "✅" : "❌", what);
}
const verdict = async () => (await api("GET", `/api/verify/job/${JOB}`)).json;
const stage = async (id: string) => (await api("GET", `/api/escrows/${id}`)).json.stage;
/** Did this transaction pay exactly `amount` to `to`? Read from the chain, not from our backend. */
async function paid(hash: string, to: Actor, amount: number) {
  const outputs = await provider.fetchUTxOs(hash);
  return outputs.some((u) => u.output.address === to.address && lovelace(u) === amount);
}

async function main() {
  const { slbfe, agencies, worker } = await actors();
  const agency = agencies[0];
  const fund = (deadline: number) =>
    act(worker, "POST", "/api/escrows/build-fund", { job_order_id: JOB, deadline }, (r) => ({ kind: "escrow", id: r.escrow_id, action: "fund" }));
  const step = (who: Actor, id: string, action: "visa" | "departure" | "refund", session = who) =>
    act(who, "POST", `/api/escrows/${id}/build-${action}`, {}, () => ({ kind: "escrow", id, action }), session);
  /** Must fail, and for the right reason: a network error is not a refusal. */
  const refused = async (what: string, why: RegExp, run: () => Promise<unknown>) => {
    const answer = await run().then(() => "it was accepted", (err) => (err instanceof Error ? err.message : JSON.stringify(err) ?? String(err)));
    check(why.test(answer), why.test(answer) ? what : `${what}. Answer: ${answer.slice(0, 600)}`);
  };

  console.log("\n2. Job ads");
  const ask = async (text: string) => {
    const res = await fetch(`${AI}/check`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    return (await res.json()) as { verdict: string; reply: string };
  };
  if (await fetch(`${AI}/docs`).then((r) => r.ok, () => false)) {
    const fake = await ask("URGENT!! Dubai hotel jobs, no experience, visa in 3 days. Pay Rs. 250,000 today by eZ Cash to 077 123 4567. Agency: Lucky Star Travels.");
    check(fake.verdict === "HIGH_RISK", `fake ad → ${fake.verdict}`);
    const real = await ask(`Blue Lotus Overseas Employment (Pvt) Ltd, licence ${LICENCE}. Hotel Room Attendant in Qatar, QAR 1800 per month. Job order ${JOB}.`);
    check(real.verdict === "VERIFIED" && real.reply.includes(JOB), `real ad → ${real.verdict}, with a link to the job`);
  } else check(null, "ads (start the AI service with `pnpm dev:ai`)");

  console.log("\n3. Verify page");
  const v = await verdict();
  check(v.verdict === "VERIFIED", `${JOB} → ${v.verdict}`);
  check(v.advanced.job.onChain && v.advanced.licence.onChain, "job and licence are read from the chain");

  console.log("\n3b. Sign-in");
  check((await api("GET", "/api/escrows")).status === 401, "without signing in, the payment list is closed");
  check((await api("GET", "/api/escrows", undefined, slbfe)).status === 200, "the SLBFE wallet opens it");
  await signIn(agency);
  check((await api("POST", `/api/job-orders/${JOB}/reject`, { reason: "not allowed" }, agency)).status === 403, "an agency cannot decide about jobs");

  console.log("\n4. Worker pays the fee");
  const e = await fund(Date.now() + 14 * 86_400_000);
  check((await stage(e.escrow_id)) === "Funded", `${e.escrow_id} is Funded`);
  await refused("a worker cannot record a visa: our server says no", / 401 /, () => step(worker, e.escrow_id, "visa"));
  // As if somebody had stolen an officer's session, but not the wallet.
  await refused("...and with an officer's session but without the wallet, the network says no", /MissingVKeyWitnesses|missing.*(witness|signator)/i, () => step(worker, e.escrow_id, "visa", slbfe));
  await refused("no refund before the deadline", / 400 /, () => step(worker, e.escrow_id, "refund"));

  console.log("\n6. SLBFE records the visa");
  const visa = await step(slbfe, e.escrow_id, "visa");
  check(await paid(visa.txHash, agency, FEE * 0.3), "the agency got 30% (3 ADA)");

  console.log("\n7. SLBFE records the departure");
  const departure = await step(slbfe, e.escrow_id, "departure");
  check(await paid(departure.txHash, agency, FEE * 0.7), "the agency got the rest (7 ADA)");
  check((await stage(e.escrow_id)) === "Departed", `${e.escrow_id} is Departed`);

  console.log("\n8. Worker takes the money back after the deadline");
  const late = await fund(Date.now() - 10 * 60_000);
  const refund = await step(worker, late.escrow_id, "refund");
  check(await paid(refund.txHash, worker, FEE), "the worker got all 10 ADA back");
  check((await stage(late.escrow_id)) === "Refunded", `${late.escrow_id} is Refunded`);

  console.log("\n10. SLBFE suspends the agency");
  const setLicence = (status: string) => act(slbfe, "PATCH", `/api/licences/${LICENCE}/status`, { status }, () => ({ kind: "licence_status", id: LICENCE, status }));
  await setLicence("Suspended");
  try {
    check((await verdict()).verdict === "HIGH_RISK", "the verify page warns at once");
  } finally {
    await setLicence("Active"); // always put the demo data back
  }
  check((await verdict()).verdict === "VERIFIED", "after lifting the suspension it is verified again");

  console.log("\n11. Activity log");
  const activity = (await api("GET", "/api/activity", undefined, slbfe)).json;
  const mine = activity.entries.filter((x: { subject: string }) => x.subject === e.escrow_id).map((x: { action: string }) => x.action);
  check(["fee_locked", "visa_recorded", "departure_recorded"].every((a) => mine.includes(a)), "the log has every step of the payment");
  check(activity.broken_at === null, `no line of the log has been changed (${activity.total} lines)`);
}

main()
  .catch((err) => check(false, `stopped: ${err instanceof Error ? err.message : err}`))
  .finally(() => {
    const failed = results.filter(([ok]) => ok === false).length;
    console.log(`\n${results.filter(([ok]) => ok).length} passed, ${failed} failed, ${results.filter(([ok]) => ok === null).length} skipped. Backend: ${API}`);
    process.exit(failed ? 1 : 0);
  });
