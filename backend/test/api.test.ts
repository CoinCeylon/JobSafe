// Full API flow over HTTP against a simulated Preprod: transactions are built by the
// real endpoints, the real Aiken scripts are evaluated, signed by throwaway wallets,
// and their outputs are "confirmed" into an offline fetcher.
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MeshWallet, OfflineFetcher, resolveTxHash, type IFetcher, type UTxO } from "@meshsdk/core";
import { BaseAddress, checkSignature, deserializeAddress, deserializeTx, toTxUnspentOutput } from "@meshsdk/core-cst";
import { createApp } from "../src/app.js";
import { sessions, signedBy } from "../src/auth.js";
import { makeScripts } from "../src/chain/scripts.js";
import { memoryRepo } from "../src/db/memory.js";
import { ChainNotConfigured, type Deps } from "../src/deps.js";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const seed = read("../../scripts/seed-data.json");
const ads = read("../../ai-bot/fixtures/ads.json");
const hex64 = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");

// ---- simulated chain ----
const offline = new OfflineFetcher("preprod");
const spent = new Set<string>();
const fetcher: IFetcher = new Proxy(offline, {
  get(target, prop, recv) {
    if (prop === "fetchAddressUTxOs") {
      return async (address: string, asset?: string) =>
        (await target.fetchAddressUTxOs(address, asset)).filter((u) => !spent.has(`${u.input.txHash}#${u.input.outputIndex}`));
    }
    const v = Reflect.get(target, prop, recv);
    return typeof v === "function" ? v.bind(target) : v;
  },
});

function confirm(tx: string) {
  const hash = resolveTxHash(tx);
  const body = deserializeTx(tx).body();
  for (const i of body.inputs().values()) spent.add(`${i.transactionId()}#${Number(i.index())}`);
  const utxos: UTxO[] = body.outputs().map((o, outputIndex) => {
    const amount = [{ unit: "lovelace", quantity: o.amount().coin().toString() }];
    for (const [assetId, q] of o.amount().multiasset() ?? new Map()) amount.push({ unit: String(assetId), quantity: q.toString() });
    const d = o.datum()?.asInlineData();
    return {
      input: { txHash: hash, outputIndex },
      output: { address: o.address().toBech32(), amount, ...(d ? { plutusData: d.toCbor() } : {}) },
    };
  });
  offline.addUTxOs(utxos);
  return hash;
}

type Actor = { wallet: MeshWallet; address: string; body: () => object; cookie?: string };
async function actor(): Promise<Actor> {
  const wallet = new MeshWallet({ networkId: 0, key: { type: "mnemonic", words: MeshWallet.brew() as string[] } });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  const funds: UTxO = { input: { txHash: hex64(), outputIndex: 0 }, output: { address, amount: [{ unit: "lovelace", quantity: "2000000000" }] } };
  const collateral: UTxO = { input: { txHash: hex64(), outputIndex: 0 }, output: { address, amount: [{ unit: "lovelace", quantity: "5000000" }] } };
  offline.addUTxOs([funds, collateral]);
  return { wallet, address, body: () => ({ utxos: [funds], changeAddress: address, collateral }) };
}

// ---- app ----
let clock = Date.now();
let chainOn = true;
let base = "";
let close = () => {};
let slbfe: Actor, agency1: Actor, agency2: Actor, worker: Actor;
const repo = memoryRepo();

async function call(method: string, path: string, body?: object, who?: Actor) {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(who?.cookie && { cookie: who.cookie }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: (await res.json()) as any, cookie: res.headers.get("set-cookie") };
}

async function signIn(who: Actor) {
  const { nonce, message } = (await call("POST", "/api/auth/challenge", { address: who.address })).json;
  const r = await call("POST", "/api/auth/sign-in", { nonce, ...(await who.wallet.signData(message, who.address)) });
  who.cookie = r.cookie?.split(";")[0];
  return r;
}

/** Build via API → sign with the actor's wallet → confirm → report to /tx/submitted. */
async function act(who: Actor, method: string, path: string, body: object, report: object) {
  const r = await call(method, path, { ...body, ...who.body() }, who);
  expect(r.status, JSON.stringify(r.json)).toBe(200);
  await who.wallet.signTx(r.json.unsignedTx, true);
  const txHash = confirm(r.json.unsignedTx);
  const s = await call("POST", "/api/tx/submitted", { ...report, txHash }, who);
  expect(s.status, JSON.stringify(s.json)).toBe(200);
  return r.json;
}

beforeAll(async () => {
  [slbfe, agency1, agency2, worker] = await Promise.all([actor(), actor(), actor(), actor()]);
  const pkh = (await import("../src/chain/builders.js")).pkhOf(slbfe.address);
  const deps: Deps = {
    repo,
    chain: () => {
      if (!chainOn) throw new ChainNotConfigured("off");
      return { scripts: makeScripts(pkh), fetcher };
    },
    now: () => clock,
    frontendUrl: "http://localhost:5173",
    publicConfig: { slbfe_pkh: pkh },
  };
  const server = createApp(deps).listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
afterAll(() => close());

const job1 = seed.job_orders[0];
const tick = () => (clock += 30_000); // step past the 20 s verify cache

describe("sign-in", () => {
  it("knows the SLBFE officer by the wallet signature", async () => {
    expect((await call("GET", "/api/auth/me")).json).toEqual({ session: null, demo: false });
    const r = await signIn(slbfe);
    expect(r.json).toMatchObject({ role: "slbfe", licence_no: null });
    expect(r.cookie).toMatch(/HttpOnly; SameSite=Strict/);
    expect((await call("GET", "/api/auth/me", undefined, slbfe)).json.session.role).toBe("slbfe");
  });

  it("lets nobody else in, and takes each code once", async () => {
    expect((await signIn(worker)).status).toBe(403);
    const { nonce, message } = (await call("POST", "/api/auth/challenge", { address: slbfe.address })).json;
    const wrongKey = await worker.wallet.signData(message, worker.address);
    expect((await call("POST", "/api/auth/sign-in", { nonce, ...wrongKey })).status).toBe(401);
    const right = await slbfe.wallet.signData(message, slbfe.address);
    expect((await call("POST", "/api/auth/sign-in", { nonce, ...right })).status).toBe(401);
  });

  it("is not fooled by SLBFE's payment key joined to the attacker's own stake key", async () => {
    const attackerStake = deserializeAddress(worker.address).asBase()!.getStakeCredential();
    const payment = deserializeAddress(slbfe.address).asBase()!.getPaymentCredential();
    const mixed = String(BaseAddress.fromCredentials(0, payment, attackerStake).toAddress().toBech32());
    expect(mixed).not.toBe(slbfe.address);
    const signed = await worker.wallet.signData("hello", (await worker.wallet.getRewardAddresses())[0]!);
    expect(await checkSignature("hello", signed, mixed)).toBe(true); // why signedBy() compares the key itself
    expect(await signedBy("hello", mixed, signed)).toBe(false);
  });

  it("refuses a changed or old session", async () => {
    const box = sessions("x".repeat(32));
    const token = box.seal({ role: "agency", pkh: "", licence_no: "JS-LIC-1", name: "A", exp: 1000 });
    expect(box.open(token, 999)?.role).toBe("agency");
    expect(box.open(token, 1000)).toBeNull();
    const forged = Buffer.from(JSON.stringify({ role: "slbfe", exp: 9e15 })).toString("base64url");
    expect(box.open(`${forged}.${token.split(".")[1]}`, 1)).toBeNull();
    expect(sessions("y".repeat(32)).open(token, 999)).toBeNull();
  });

  it("keeps the officer's steps and lists for the officer", async () => {
    for (const path of ["/api/licences", "/api/job-orders/X/approve", "/api/job-orders/X/reject", "/api/escrows/X/build-visa", "/api/escrows/X/build-departure", "/api/escrows/X/build-resolve"])
      expect((await call("POST", path, worker.body())).status, path).toBe(401);
    expect((await call("PATCH", "/api/licences/X/status", worker.body())).status).toBe(401);
    for (const path of ["/api/escrows", "/api/activity", "/api/complaints"]) expect((await call("GET", path)).status, path).toBe(401);
    expect((await call("POST", "/api/tx/submitted", { kind: "job", id: "X", txHash: hex64() })).status).toBe(401);
    expect((await call("POST", "/api/auth/demo", { role: "slbfe" })).status).toBe(404);
  });
});

describe("SLBFE registry", () => {
  it("issues licences and suspends one", async () => {
    const [l1, l2] = seed.licences;
    await act(slbfe, "POST", "/api/licences", { licence_no: l1.licence_no, name: l1.name, address: agency1.address }, { kind: "licence", id: l1.licence_no });
    await act(slbfe, "POST", "/api/licences", { licence_no: l2.licence_no, name: l2.name, address: agency2.address }, { kind: "licence", id: l2.licence_no });
    await act(slbfe, "PATCH", `/api/licences/${l2.licence_no}/status`, { status: "Suspended" }, { kind: "licence_status", id: l2.licence_no, status: "Suspended" });
    tick();
    expect((await call("GET", `/api/verify/licence/${l1.licence_no}`)).json.status).toBe("Active");
    expect((await call("GET", `/api/verify/licence/${l2.licence_no}`)).json.status).toBe("Suspended");
  });

  it("an agency signs in and can send jobs only in its own name", async () => {
    expect((await signIn(agency1)).json).toMatchObject({ role: "agency", licence_no: "JS-LIC-1001" });
    await signIn(agency2);
    const jo = { employer: "X Co", country: "UAE", job_title: "Driver", salary: 2500, currency: "AED", fee_cap: 250000 };
    expect((await call("POST", "/api/job-orders", jo)).status).toBe(401);
    expect((await call("POST", "/api/job-orders", jo, slbfe)).status).toBe(403);
    const sent = await call("POST", "/api/job-orders", { ...jo, id: "JOB-NAME-1", licence_no: "JS-LIC-1001" }, agency2);
    expect(sent.json.licence_no).toBe("JS-LIC-1002");
    expect((await call("PATCH", "/api/licences/JS-LIC-1002/status", { status: "Active", ...agency2.body() }, agency2)).status).toBe(403);
  });

  it("SLBFE rejects a job with a reason that only the agency sees", async () => {
    const id = "JOB-NAME-1";
    expect((await call("POST", `/api/job-orders/${id}/reject`, { reason: "" }, slbfe)).status).toBe(400);
    expect((await call("POST", `/api/job-orders/${id}/reject`, { reason: "The employer is not known to our embassy." }, slbfe)).json.status).toBe("Rejected");
    expect((await call("POST", `/api/job-orders/${id}/approve`, slbfe.body(), slbfe)).status).toBe(409);
    const seen = async (who?: Actor) => (await call("GET", "/api/job-orders", undefined, who)).json.find((j: { id: string }) => j.id === id);
    expect((await seen(agency2)).review_note).toMatch(/embassy/);
    expect(await seen(agency1)).toBeUndefined();
    expect(await seen()).toBeUndefined();
    expect((await call("GET", `/api/job-orders/${id}`)).json.review_note).toBeUndefined();
  });

  it("agency submits a job order, SLBFE approves it", async () => {
    const { status: _s, fee_currency: _c, ...jo } = job1;
    const created = await call("POST", "/api/job-orders", { ...jo, fee_lovelace: 10_000_000 }, agency1);
    expect(created.status).toBe(201);
    expect(created.json.status).toBe("Pending");
    tick();
    expect((await call("GET", `/api/verify/job/${job1.id}`)).json.verdict).toBe("CAUTION");
    await act(slbfe, "POST", `/api/job-orders/${job1.id}/approve`, {}, { kind: "job", id: job1.id });
  });

  it("refuses to approve a job for a suspended agency", async () => {
    await call("POST", "/api/job-orders", { id: "JOB-GG-1", licence_no: "JS-LIC-1002", employer: "X Co", country: "UAE", job_title: "Driver", salary: 2500, currency: "AED", fee_cap: 250000 }, agency2);
    const r = await call("POST", "/api/job-orders/JOB-GG-1/approve", slbfe.body(), slbfe);
    expect(r.status).toBe(409);
  });
});

describe("public verify + bot", () => {
  it("verify page shows ✅ with chain proof", async () => {
    tick();
    const v = (await call("GET", `/api/verify/job/${job1.id}`)).json;
    expect(v.verdict).toBe("VERIFIED");
    expect(v.advanced.source).toBe("chain");
    expect(v.advanced.job.hashMatches).toBe(true);
    expect(v.advanced.job.links.tx).toMatch(/^https:\/\/preprod\.cardanoscan\.io\/transaction\//);
  });

  it.each(["en-01", "si-01", "ta-01", "en-06", "en-07", "en-04"])("bot verdict for fixture %s", async (id) => {
    const ad = ads.find((a: { id: string }) => a.id === id);
    const r = await call("POST", "/api/bot/check", ad.expected);
    expect(r.status).toBe(200);
    expect(r.json.verdict).toBe(ad.expected_verdict);
    if (ad.expected_verdict === "VERIFIED") expect(r.json.verify_url).toBe(`http://localhost:5173/verify/${job1.id}`);
  });

  it("bot check returns translatable codes and keeps the red flags on a fake ad", async () => {
    const ad = ads.find((a: { id: string }) => a.id === "en-07");
    const r = (await call("POST", "/api/bot/check", ad.expected)).json;
    expect(r.reason_codes[0]).toBe("licence_not_active");
    expect(r.reason_codes).toEqual(expect.arrayContaining(ad.expected.red_flags));
    expect(r.reasons).toHaveLength(r.reason_codes.length);
    const suspended = ads.find((a: { id: string }) => a.id === "en-06");
    expect((await call("POST", "/api/bot/check", suspended.expected)).json.reason_codes).toContain("licence_suspended");
  });

  it("tampered off-chain details are caught", async () => {
    const original = (await repo.get("job_orders", job1.id))!;
    await repo.update("job_orders", job1.id, { details_json: { ...original.details_json, salary: 9999 } });
    tick();
    const v = (await call("GET", `/api/verify/job/${job1.id}`)).json;
    expect(v.verdict).toBe("CAUTION");
    expect(v.reasons).toContain("Details do not match what SLBFE signed");
    await repo.update("job_orders", job1.id, { details_json: original.details_json });
    tick();
  });
});

describe("browser wallet (raw CIP-30 data)", () => {
  const raw = (a: Actor) => {
    const b = a.body() as { utxos: UTxO[]; collateral: UTxO };
    const cbor = (u: UTxO) => String(toTxUnspentOutput(u).toCbor());
    return { utxos: b.utxos.map(cbor), collateral: cbor(b.collateral), changeAddress: String(deserializeAddress(a.address).toBytes()) };
  };

  it("builds from hex, merges the wallet's signature, and keeps the browser's escrow id", async () => {
    const built = await call("POST", "/api/escrows/build-fund", { job_order_id: job1.id, escrow_id: "ESC-0A1B2C3D", ...raw(worker) });
    expect(built.status, JSON.stringify(built.json)).toBe(200);
    expect(built.json.escrow_id).toBe("ESC-0A1B2C3D");
    expect((await repo.get("escrows", "ESC-0A1B2C3D"))!.worker_address).toBe(worker.address);
    expect((await call("GET", "/api/escrows/ESC-0A1B2C3D")).json).not.toHaveProperty("worker_address");
    const witnessSet = await worker.wallet.signTx(built.json.unsignedTx, true, false);
    const { signedTx } = (await call("POST", "/api/tx/assemble", { unsignedTx: built.json.unsignedTx, witnessSet })).json;
    expect(resolveTxHash(signedTx)).toBe(resolveTxHash(built.json.unsignedTx));
    expect(deserializeTx(signedTx).witnessSet().vkeys()!.size()).toBe(1);
    const again = await call("POST", "/api/escrows/build-fund", { job_order_id: job1.id, escrow_id: "ESC-0A1B2C3D", ...raw(worker) });
    expect(again.status).toBe(409);
  });

  it("rejects broken wallet data and mainnet addresses with a clear message", async () => {
    const w = raw(worker);
    const fund = (b: object) => call("POST", "/api/escrows/build-fund", { job_order_id: job1.id, ...w, ...b });
    expect((await fund({ utxos: ["abcd"] })).status).toBe(400);
    const mainnet = await fund({ changeAddress: `01${w.changeAddress.slice(2)}` });
    expect(mainnet.status).toBe(400);
    expect(JSON.stringify(mainnet.json)).toContain("Preprod");
    expect((await call("POST", "/api/tx/assemble", { unsignedTx: "abcd", witnessSet: "abcd" })).status).toBe(400);
  });
});

describe("escrow over the API", () => {
  let escrowId = "";

  it("fund → visa → departure", async () => {
    const built = await call("POST", "/api/escrows/build-fund", { job_order_id: job1.id, ...worker.body() });
    expect(built.status, JSON.stringify(built.json)).toBe(200);
    escrowId = built.json.escrow_id;
    await worker.wallet.signTx(built.json.unsignedTx, false);
    await call("POST", "/api/tx/submitted", { kind: "escrow", id: escrowId, action: "fund", txHash: confirm(built.json.unsignedTx) });
    expect((await call("GET", `/api/escrows/${escrowId}`)).json.stage).toBe("Funded");

    expect((await call("POST", `/api/escrows/${escrowId}/build-departure`, slbfe.body(), slbfe)).status).toBe(409);
    await act(slbfe, "POST", `/api/escrows/${escrowId}/build-visa`, {}, { kind: "escrow", id: escrowId, action: "visa" });
    await act(slbfe, "POST", `/api/escrows/${escrowId}/build-departure`, {}, { kind: "escrow", id: escrowId, action: "departure" });
    const e = (await call("GET", `/api/escrows/${escrowId}`)).json;
    expect(e.stage).toBe("Departed");
    expect(e.midnight_tx).toBeNull();
    expect(e.tx_hashes.map((t: { action: string }) => t.action)).toEqual(["fund", "visa", "departure"]);
  });

  it("refund is refused before the deadline and works after it", async () => {
    const built = await call("POST", "/api/escrows/build-fund", { job_order_id: job1.id, deadline: clock + 3_600_000, ...worker.body() });
    const id = built.json.escrow_id;
    confirm(built.json.unsignedTx);
    await call("POST", "/api/tx/submitted", { kind: "escrow", id, action: "fund", txHash: resolveTxHash(built.json.unsignedTx) });

    const early = await call("POST", `/api/escrows/${id}/build-refund`, worker.body());
    expect(early.status).toBe(400);
    expect(early.json.error).toMatch(/Refund opens/);

    clock += 2 * 3_600_000;
    // Built, but never sent: "refunded" must not be believed.
    const unsent = await call("POST", `/api/escrows/${id}/build-refund`, worker.body());
    const told = await call("POST", "/api/tx/submitted", { kind: "escrow", id, action: "refund", txHash: resolveTxHash(unsent.json.unsignedTx) });
    expect(told.status).toBe(409);
    expect((await call("POST", "/api/tx/submitted", { kind: "escrow", id, action: "refund", txHash: hex64() })).json.error).toMatch(/not prepared/);
    await act(worker, "POST", `/api/escrows/${id}/build-refund`, {}, { kind: "escrow", id, action: "refund" });
    expect((await call("GET", `/api/escrows/${id}`)).json.stage).toBe("Refunded");
  });

  it("records the SLBFE Midnight registration for an escrow with a commitment", async () => {
    const built = await call("POST", "/api/escrows/build-fund", { job_order_id: job1.id, commitment: "cd".repeat(32), ...worker.body() });
    const id = built.json.escrow_id;
    expect((await call("POST", "/api/tx/submitted", { kind: "midnight_register", id, txHash: "midnight-tx-001" }, slbfe)).status).toBe(200);
    expect((await call("GET", `/api/escrows/${id}`)).json).toMatchObject({ commitment: "cd".repeat(32), midnight_tx: "midnight-tx-001" });
  });

  it("agency score counts escrows and refunds", async () => {
    const s = (await call("GET", "/api/agencies/JS-LIC-1001/score")).json;
    expect(s).toMatchObject({ escrows: 2, departed: 1, refunds: 1 });
  });
});

describe("who sees what", () => {
  it("lists payments for SLBFE, the agency concerned and the worker's own wallet", async () => {
    const list = async (path: string, who?: Actor) => (await call("GET", path, undefined, who)).json as { id: string }[];
    const all = await list("/api/escrows", slbfe);
    expect(all.length).toBeGreaterThan(2);
    expect(await list("/api/escrows", agency1)).toHaveLength(all.length);
    expect(await list("/api/escrows", agency2)).toHaveLength(0);
    expect(JSON.stringify(all)).not.toContain(worker.address);
    const pkh = (await import("../src/chain/builders.js")).pkhOf(worker.address);
    expect(await list(`/api/escrows?worker_pkh=${pkh}`)).toHaveLength(all.length);
  });

  it("writes down who did what, shows each person their part, and notices a change", async () => {
    const log = (await call("GET", "/api/activity", undefined, slbfe)).json;
    const actions = log.entries.map((x: { action: string }) => x.action);
    expect(actions).toEqual(expect.arrayContaining(["signed_in", "licence_issued", "licence_suspended", "job_submitted", "job_rejected", "job_approved", "fee_locked", "visa_recorded", "departure_recorded", "fee_returned", "reports_on"]));
    expect(log.broken_at).toBeNull();
    const theirs = (await call("GET", "/api/activity", undefined, agency2)).json.entries;
    expect(theirs.every((x: { licence_no: string }) => x.licence_no === "JS-LIC-1002")).toBe(true);
    const open = (await call("GET", "/api/activity/public")).json;
    expect(new Set(open.map((x: { action: string }) => x.action))).toEqual(new Set(["licence_issued", "licence_suspended", "job_approved"]));
    expect(open[0]).not.toHaveProperty("note");

    const row = (await repo.get("activity", 3 as never)) ?? (await repo.list("activity"))[2]!;
    await repo.update("activity", String(row.n), { subject: "JS-LIC-9999" });
    expect((await call("GET", "/api/activity", undefined, slbfe)).json.broken_at).toBe(3);
    await repo.update("activity", String(row.n), { subject: row.subject });
    expect((await call("GET", "/api/activity", undefined, slbfe)).json.broken_at).toBeNull();
  });
});

describe("complaints and offline mode", () => {
  it("stores a complaint and counts it on the verify page", async () => {
    const r = await call("POST", "/api/complaints", { licence_no: "JS-LIC-1001", category: "overcharging", body: "Asked for extra cash at the office.", midnight_tx: "midnight-tx-900" });
    expect(r.status).toBe(201);
    tick();
    expect((await call("GET", `/api/verify/job/${job1.id}`)).json.complaints).toBe(1);
    const spam = { licence_no: "JS-LIC-1001", category: "other", body: "Trying to raise the count." };
    expect((await call("POST", "/api/complaints", { ...spam, midnight_tx: "midnight-tx-900" })).status).toBe(409);
    expect((await call("POST", "/api/complaints", spam)).status).toBe(400);
    expect((await call("GET", "/api/complaints", undefined, agency1)).status).toBe(403);
    expect((await call("GET", "/api/complaints", undefined, slbfe)).json[0]).toMatchObject({ category: "overcharging", body: "Asked for extra cash at the office." });
  });

  it("falls back to the database when the chain is not configured", async () => {
    chainOn = false;
    const v = (await call("GET", `/api/verify/job/${job1.id}`)).json;
    expect(v.advanced.source).toBe("db");
    expect(v.verdict).toBe("VERIFIED");
    const b = await call("POST", "/api/escrows/build-fund", { job_order_id: job1.id, ...worker.body() });
    expect(b.status).toBe(503);
    expect(b.json.error).toMatch(/not configured/);
    chainOn = true;
  });

  it("rejects wallets on the wrong network", async () => {
    const r = await call("POST", "/api/escrows/build-fund", { job_order_id: job1.id, ...worker.body(), changeAddress: "addr1qxyz" });
    expect(r.status).toBe(400);
    expect(r.json.issues.join()).toMatch(/Preprod/);
  });
});
