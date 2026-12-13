import { webcrypto } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { REASON_CODES } from "../../backend/src/verdict";
import { agencyIdOf as contractAgencyId, escrowIdOf as contractEscrowId } from "../../contracts/midnight/src/ids";
import { pureCircuits } from "../../contracts/midnight/src/managed/complaints/contract/index.js";
import en from "../src/i18n/en.json";
import si from "../src/i18n/si.json";
import ta from "../src/i18n/ta.json";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
vi.stubGlobal("window", { crypto: webcrypto });
const secrets = await import("../src/lib/secrets");
const wallet = await import("../src/lib/wallet");
const { toActionError } = await import("../src/lib/chainAction");

beforeEach(() => store.clear());

describe("texts", () => {
  it.each([["si", si], ["ta", ta]])("%s has every English text, with the same {blanks}", (_l, texts) => {
    const blanks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    expect(Object.keys(texts).sort()).toEqual(Object.keys(en).sort());
    for (const [k, v] of Object.entries(en)) expect([k, blanks((texts as Record<string, string>)[k]!)]).toEqual([k, blanks(v)]);
  });

  it("every backend reason code has a text", () => {
    expect(REASON_CODES.filter((c) => !(`reason.${c}` in en))).toEqual([]);
  });
});

describe("anonymous report secret", () => {
  it("computes the same hashes as the Midnight contract", async () => {
    const secret = webcrypto.getRandomValues(new Uint8Array(32));
    expect(await secrets.escrowIdOf("ESC-0A1B2C3D")).toEqual(contractEscrowId("ESC-0A1B2C3D"));
    expect(await secrets.agencyIdOf("JS-LIC-1001")).toEqual(contractAgencyId("JS-LIC-1001"));
    expect(await secrets.innerOf(secret, "ESC-0A1B2C3D")).toEqual(pureCircuits.innerOf(secret, contractEscrowId("ESC-0A1B2C3D")));
  });

  it("is kept per payment and never appears in what is sent", async () => {
    const a = await secrets.newEscrowSecret();
    const b = await secrets.newEscrowSecret();
    expect(a.escrowId).toMatch(/^ESC-[0-9A-F]{8}$/);
    expect(a.commitment).toMatch(/^[0-9a-f]{64}$/);
    const secret = secrets.secretFor(a.escrowId)!;
    expect(secret).toHaveLength(32);
    expect(secrets.secretFor(b.escrowId)).not.toEqual(secret);
    expect(JSON.stringify(a)).not.toContain(secrets.toHex(secret));
    expect(secrets.secretFor("ESC-FFFFFFFF")).toBeNull();
  });
});

describe("wallet", () => {
  // SLBFE test wallet: a public Preprod address and its key hash.
  const ADDRESS = "addr_test1qqruek56ddjmqamcmzhuhxhs8y8nk84evcfkgy95s9xrme7pwt9czd20xxmwt6xpa0p6apgufl6saz2hh0zmrjglu6hsvdct9t";
  const HEX = "0007ccda9a6b65b07778d8afcb9af0390f3b1eb966136410b4814c3de7c172cb81354f31b6e5e8c1ebc3ae851c4ff50e8957bbc5b1c91fe6af";

  it("reads address and key hash from the wallet's hex", () => {
    expect(wallet.toBech32(HEX)).toBe(ADDRESS);
    expect(wallet.pkhOf(HEX)).toBe("07ccda9a6b65b07778d8afcb9af0390f3b1eb966136410b4814c3de7");
  });

  it("keeps collateral out of the spendable list and refuses the wrong network or an empty wallet", async () => {
    const api = { getNetworkId: async () => 0, getUtxos: async () => ["aa", "bb"] as string[] | null, getChangeAddress: async () => HEX, getCollateral: async () => ["bb"], signTx: async () => "", submitTx: async () => "", signData: async () => ({ signature: "", key: "" }) };
    const w = { id: "t", name: "Test", api, address: ADDRESS, hex: HEX, pkh: "" };
    expect(await wallet.walletState(w)).toEqual({ utxos: ["aa"], changeAddress: HEX, collateral: "bb" });
    await expect(wallet.walletState({ ...w, api: { ...api, getNetworkId: async () => 1 } })).rejects.toMatchObject({ code: "wrong_network" });
    await expect(wallet.walletState({ ...w, api: { ...api, getUtxos: async () => null } })).rejects.toMatchObject({ code: "empty" });
  });

  it("signs a text with the address as hex, then as addr_test1, and knows a no when it hears one", async () => {
    const asked: string[] = [];
    const w = (answer: (address: string) => unknown) => ({ api: { signData: async (a: string, p: string) => (asked.push(a, p), answer(a)) }, address: ADDRESS, hex: HEX }) as never;
    const fail = (e: object) => Promise.reject(e);
    expect(await wallet.signMessage(w(() => "ok"), "Hi")).toBe("ok");
    expect(asked).toEqual([HEX, "4869"]);
    expect(await wallet.signMessage(w((a) => (a === HEX ? fail({ code: 2, info: "bad address" }) : "ok")), "Hi")).toBe("ok");
    await expect(wallet.signMessage(w(() => fail({ code: 3, info: "User declined" })), "Hi")).rejects.toMatchObject({ code: "cancelled" });
    await expect(wallet.signMessage(w(() => fail({ code: 1, info: "no proof" })), "Hi")).rejects.toThrow("no proof");
  });

  it("every error the person can see has a text", () => {
    for (const code of ["no_wallet", "wrong_network", "refused", "cancelled", "empty"] as const) expect(en).toHaveProperty([`error.${toActionError(new wallet.WalletError(code)).code}`]);
    expect(toActionError(new Error("no collateral provided")).code).toBe("collateral");
    expect(toActionError(new Error("boom"))).toMatchObject({ code: "failed", detail: "boom" });
  });
});


describe("collateral", () => {
  const api = (getCollateral?: (p?: { amount: string }) => Promise<string[] | null>) => ({ getCollateral }) as never;
  const big = "aa1b00000002535bc667";
  const five = "aa1a004c4b40";

  it("asks in the encoding Lace accepts (a plain number is refused)", async () => {
    const lace = api(async (p) => {
      if (p && p.amount !== "1a004c4b40") throw new Error("not CBOR");
      return ["coin"];
    });
    expect(await wallet.findCollateral(lace, [])).toBe("coin");
  });

  it("works with wallets that take no argument, or that only hold a 5 ADA coin", async () => {
    const noArgument = api(async (p) => {
      if (p) throw new Error("no arguments please");
      return ["coin"];
    });
    expect(await wallet.findCollateral(noArgument, [])).toBe("coin");
    expect(await wallet.findCollateral(api(async () => null), [big, five])).toBe(five);
    expect(await wallet.findCollateral(api(), [big])).toBeUndefined();
  });
});
