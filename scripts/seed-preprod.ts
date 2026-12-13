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
import { BlockfrostProvider, KoiosProvider, MeshWallet, deserializeAddress, type UTxO } from "@meshsdk/core";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is missing in .env (see docs/phase0-setup-guide.md)`);
  return v;
};
const API = process.env.BACKEND_URL ?? "http://localhost:4000";
const provider =
  process.env.CHAIN_PROVIDER === "blockfrost"
    ? new BlockfrostProvider(need("BLOCKFROST_PROJECT_ID"))
    : new KoiosProvider("preprod", (process.env.KOIOS_API_TOKEN || undefined) as string); // not "": that is sent as a blank login and every address looks empty
const words = need("SLBFE_TEST_MNEMONIC").trim().split(/\s+/);
const seed = JSON.parse(readFileSync(new URL("./seed-data.json", import.meta.url), "utf8"));
const scan = (h: string) => `https://preprod.cardanoscan.io/transaction/${h}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => console.log("•", ...a);

type Actor = { name: string; wallet: MeshWallet; address: string; pkh: string };

async function account(name: string, accountIndex: number): Promise<Actor> {
  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: "mnemonic", words },
    accountIndex,
  });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  return { name, wallet, address, pkh: deserializeAddress(address).pubKeyHash };
}

async function api(method: string, path: string, body?: object) {
  const res = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as any;
  return { status: res.status, json };
}

async function awaitTx(hash: string) {
  for (let i = 0; i < 60; i++) {
    try {
      await provider.fetchTxInfo(hash);
      return;
    } catch {
      await sleep(5_000);
    }
  }
  throw new Error(`Tx ${hash} not confirmed after 5 minutes`);
}

const lovelace = (u: UTxO) => Number(u.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? 0);
const pureAda = (u: UTxO) => u.output.amount.length === 1;

/** Wallet state as the browser would send it; keeps a 5 ADA collateral UTxO apart. */
async function walletCtx(a: Actor) {
  const utxos = await a.wallet.getUtxos();
  const collateral = utxos.find((u) => pureAda(u) && lovelace(u) === 5_000_000);
  return { utxos: utxos.filter((u) => u !== collateral), changeAddress: a.address, collateral };
}

async function sendAda(from: Actor, to: string, amounts: number[]) {
  const { MeshTxBuilder } = await import("@meshsdk/core");
  const tx = new MeshTxBuilder({ fetcher: provider, network: "preprod" });
  for (const a of amounts) tx.txOut(to, [{ unit: "lovelace", quantity: String(a) }]);
  const unsigned = await tx.changeAddress(from.address).selectUtxosFrom(await from.wallet.getUtxos()).complete();
  const hash = await from.wallet.submitTx(await from.wallet.signTx(unsigned, false));
  log(`${from.name} → ${amounts.map((a) => a / 1e6).join(" + ")} ADA to ${to.slice(0, 20)}…`, scan(hash));
  await awaitTx(hash);
}

async function ensureCollateral(a: Actor) {
  if ((await a.wallet.getUtxos()).some((u) => pureAda(u) && lovelace(u) === 5_000_000)) return;
  await sendAda(a, a.address, [5_000_000]);
}

/** build (API) → sign → submit → wait → report. */
async function act(who: Actor, method: string, path: string, body: object, report: (r: any) => object) {
  const built = await api(method, path, { ...body, ...(await walletCtx(who)) });
  if (built.status !== 200) throw new Error(`${method} ${path} → ${built.status} ${JSON.stringify(built.json)}`);
  const hash = await who.wallet.submitTx(await who.wallet.signTx(built.json.unsignedTx, true));
  log(`${who.name}: ${method} ${path}`, scan(hash));
  await awaitTx(hash);
  const s = await api("POST", "/api/tx/submitted", { ...report(built.json), txHash: hash });
  if (s.status !== 200) throw new Error(`tx/submitted → ${s.status} ${JSON.stringify(s.json)}`);
  return { ...built.json, txHash: hash };
}

async function main() {
  const health = await api("GET", "/health").catch(() => null);
  if (!health || health.status !== 200) throw new Error(`Backend not reachable at ${API}. Start it: pnpm dev:backend`);

  const slbfe = await account("SLBFE", 0);
  const agencies = [await account("Blue Lotus", 1), await account("Golden Gate", 2)];
  const worker = await account("Worker", 3);
  if (slbfe.pkh !== process.env.SLBFE_PKH) {
    throw new Error(`SLBFE_PKH in .env (${process.env.SLBFE_PKH}) is not account 0 of the mnemonic (${slbfe.pkh})`);
  }
  log("SLBFE  ", slbfe.address);
  log("Worker ", worker.address, "(Lace: same wallet, account 3)");

  // Money: SLBFE pays fees; the demo worker needs ADA for two escrows + collateral.
  await ensureCollateral(slbfe);
  const workerAda = (await worker.wallet.getUtxos()).reduce((s, u) => s + lovelace(u), 0);
  if (workerAda < 40_000_000) await sendAda(slbfe, worker.address, [40_000_000, 5_000_000]);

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

  // 2. Job orders (approved ones are minted; Pending stays off-chain)
  for (const j of seed.job_orders) {
    const { status, fee_currency: _c, ...body } = j;
    const created = await api("POST", "/api/job-orders", { ...body, fee_lovelace: 10_000_000 });
    if (created.status !== 201 && created.status !== 409) throw new Error(`job ${j.id}: ${JSON.stringify(created.json)}`);
    const v = await api("GET", `/api/verify/job/${j.id}`);
    if (status === "Active" && !v.json.advanced?.job?.onChain) {
      await act(slbfe, "POST", `/api/job-orders/${j.id}/approve`, {}, () => ({ kind: "job", id: j.id }));
    } else {
      log(`job ${j.id}: ${v.json.job?.status ?? status}`);
    }
  }

  // 3. Escrows for the demo
  await ensureCollateral(worker);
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
