// Shared by seed-preprod.ts and e2e-preprod.ts: test accounts, and build → sign → submit → report through the API.
import { BlockfrostProvider, KoiosProvider, MeshWallet, deserializeAddress, type UTxO } from "@meshsdk/core";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is missing in .env (see docs/phase0-setup-guide.md)`);
  return v;
};
export const API = process.env.BACKEND_URL ?? "http://localhost:4000";
export const provider =
  process.env.CHAIN_PROVIDER === "blockfrost"
    ? new BlockfrostProvider(need("BLOCKFROST_PROJECT_ID"))
    : new KoiosProvider("preprod", (process.env.KOIOS_API_TOKEN || undefined) as string); // not "": that is sent as a blank login and every address looks empty
const words = need("SLBFE_TEST_MNEMONIC").trim().split(/\s+/);
export const scan = (h: string) => `https://preprod.cardanoscan.io/transaction/${h}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const log = (...a: unknown[]) => console.log("•", ...a);

export type Actor = { name: string; wallet: MeshWallet; address: string; pkh: string };

export async function account(name: string, accountIndex: number): Promise<Actor> {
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

/** Sessions by role. The scripts sign in with the test accounts, exactly like a person with a wallet. */
const cookies = new Map<Actor, string>();

export async function api(method: string, path: string, body?: object, who?: Actor) {
  const res = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", ...(who && cookies.has(who) && { cookie: cookies.get(who)! }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as any;
  const cookie = res.headers.get("set-cookie")?.split(";")[0];
  if (who && cookie) cookies.set(who, cookie);
  return { status: res.status, json };
}

export async function signIn(who: Actor) {
  const c = await api("POST", "/api/auth/challenge", { address: who.address });
  const r = await api("POST", "/api/auth/sign-in", { nonce: c.json.nonce, ...(await who.wallet.signData(c.json.message, who.address)) }, who);
  if (r.status !== 200) throw new Error(`Sign-in as ${who.name} → ${r.status} ${JSON.stringify(r.json)}`);
  log(`${who.name} signed in as ${r.json.role}`);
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

export const lovelace = (u: UTxO) => Number(u.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? 0);
const pureAda = (u: UTxO) => u.output.amount.length === 1;

/** Wallet state as the browser would send it; keeps a 5 ADA collateral UTxO apart. */
async function walletCtx(a: Actor) {
  const utxos = await a.wallet.getUtxos();
  const collateral = utxos.find((u) => pureAda(u) && lovelace(u) === 5_000_000);
  return { utxos: utxos.filter((u) => u !== collateral), changeAddress: a.address, collateral };
}

export async function sendAda(from: Actor, to: string, amounts: number[]) {
  const { MeshTxBuilder } = await import("@meshsdk/core");
  const tx = new MeshTxBuilder({ fetcher: provider, network: "preprod" });
  for (const a of amounts) tx.txOut(to, [{ unit: "lovelace", quantity: String(a) }]);
  const unsigned = await tx.changeAddress(from.address).selectUtxosFrom(await from.wallet.getUtxos()).complete();
  const hash = await from.wallet.submitTx(await from.wallet.signTx(unsigned, false));
  log(`${from.name} → ${amounts.map((a) => a / 1e6).join(" + ")} ADA to ${to.slice(0, 20)}…`, scan(hash));
  await awaitTx(hash);
}

export async function ensureCollateral(a: Actor) {
  if ((await a.wallet.getUtxos()).some((u) => pureAda(u) && lovelace(u) === 5_000_000)) return;
  await sendAda(a, a.address, [5_000_000]);
}

/** build (API) → sign → submit → wait → report. `session`: whose sign-in to use, when it is not the signer's. */
export async function act(who: Actor, method: string, path: string, body: object, report: (r: any) => object, session = who) {
  const built = await api(method, path, { ...body, ...(await walletCtx(who)) }, session);
  if (built.status !== 200) throw new Error(`${method} ${path} → ${built.status} ${JSON.stringify(built.json)}`);
  const hash = await who.wallet.submitTx(await who.wallet.signTx(built.json.unsignedTx, true));
  log(`${who.name}: ${method} ${path}`, scan(hash));
  await awaitTx(hash);
  const s = await api("POST", "/api/tx/submitted", { ...report(built.json), txHash: hash }, session);
  if (s.status !== 200) throw new Error(`tx/submitted → ${s.status} ${JSON.stringify(s.json)}`);
  return { ...built.json, txHash: hash };
}

/** SLBFE, both agencies and the demo worker, with enough test ADA and collateral to sign. */
export async function actors() {
  const health = await api("GET", "/health").catch(() => null);
  if (!health || health.status !== 200) throw new Error(`Backend not reachable at ${API}. Start it: pnpm dev:backend`);
  const slbfe = await account("SLBFE", 0);
  const agencies = [await account("Blue Lotus", 1), await account("Golden Gate", 2)] as const;
  const worker = await account("Worker", 3);
  if (slbfe.pkh !== process.env.SLBFE_PKH) {
    throw new Error(`SLBFE_PKH in .env (${process.env.SLBFE_PKH}) is not account 0 of the mnemonic (${slbfe.pkh})`);
  }
  await signIn(slbfe);
  // Money: SLBFE pays fees; the demo worker needs ADA for two escrows + collateral.
  await ensureCollateral(slbfe);
  const workerAda = (await worker.wallet.getUtxos()).reduce((s, u) => s + lovelace(u), 0);
  if (workerAda < 40_000_000) await sendAda(slbfe, worker.address, [40_000_000, 5_000_000]);
  await ensureCollateral(worker);
  return { slbfe, agencies, worker };
}
