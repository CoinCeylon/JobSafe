// End-to-end transaction tests, fully offline: real Aiken scripts from plutus.json are
// evaluated locally by Mesh (Scalus). No Blockfrost, no real wallet, no secrets —
// throwaway wallets are generated in memory for each run.
import { deserializeTx } from "@meshsdk/core-cst";
import { beforeAll, describe, expect, it } from "vitest";
import {
  MeshWallet,
  OfflineFetcher,
  resolveTxHash,
  serializeData,
  type UTxO,
} from "@meshsdk/core";
import {
  buildFund,
  buildMintRecord,
  buildRefund,
  buildReleaseDeparture,
  buildReleaseVisa,
  buildResolve,
  buildUpdateRecord,
  BuildError,
  pkhOf,
  type ChainCtx,
  type WalletCtx,
} from "../src/chain/builders.js";
import {
  assetName,
  decodeEscrowDatum,
  decodeRegistryDatum,
  escrowDatum,
  registryDatum,
  type Escrow,
  type RegistryRecord,
  type Stage,
} from "../src/chain/data.js";
import { makeScripts } from "../src/chain/scripts.js";

const hex64 = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");

type Actor = { wallet: MeshWallet; address: string; pkh: string; ctx: WalletCtx };

const fetcher = new OfflineFetcher("preprod");
let slbfe: Actor, worker: Actor, agency: Actor;
let ctx: ChainCtx;

function utxo(address: string, lovelace: number, extra: Partial<UTxO["output"]> = {}, txHash = hex64(), outputIndex = 0): UTxO {
  return {
    input: { txHash, outputIndex },
    output: { address, amount: [{ unit: "lovelace", quantity: String(lovelace) }], ...extra },
  };
}

async function actor(): Promise<Actor> {
  const wallet = new MeshWallet({ networkId: 0, key: { type: "mnemonic", words: MeshWallet.brew() as string[] } });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  const funds = utxo(address, 1_000_000_000);
  const collateral = utxo(address, 5_000_000);
  fetcher.addUTxOs([funds, collateral]);
  return { wallet, address, pkh: pkhOf(address), ctx: { utxos: [funds], changeAddress: address, collateral } };
}

function escrowUtxo(e: Escrow, stage: Stage, lovelace: number): UTxO {
  const u = utxo(ctx.scripts.escrow.address, lovelace, { plutusData: serializeData(escrowDatum(e, stage)) });
  fetcher.addUTxOs([u]);
  return u;
}

const escrow = (over: Partial<Escrow> = {}): Escrow => ({
  id: `ESC-${hex64().slice(0, 6)}`,
  workerPkh: worker.pkh,
  agencyPkh: agency.pkh,
  jobOrder: "JOB-2026-001",
  fee: 10_000_000,
  visaShareBps: 3000,
  deadline: Date.now() + 14 * 86_400_000,
  ...over,
});

beforeAll(async () => {
  [slbfe, worker, agency] = await Promise.all([actor(), actor(), actor()]);
  ctx = { scripts: makeScripts(slbfe.pkh), fetcher };
});

describe("datums", () => {
  it("escrow datum round-trips through CBOR", () => {
    const e = escrow();
    expect(decodeEscrowDatum(serializeData(escrowDatum(e, "VisaIssued")))).toEqual({ ...e, stage: "VisaIssued" });
  });

  it("registry datum round-trips through CBOR", () => {
    const r: RegistryRecord = {
      kind: "JobOrder",
      refId: "JOB-2026-001",
      agencyLicence: "JS-LIC-1001",
      status: "Suspended",
      expiresAt: 1_800_000_000_000,
      detailsHash: "ab".repeat(32),
    };
    expect(decodeRegistryDatum(serializeData(registryDatum(r)))).toEqual(r);
  });

  it("scripts differ per SLBFE key", () => {
    expect(makeScripts(worker.pkh).escrow.address).not.toBe(ctx.scripts.escrow.address);
    expect(ctx.scripts.escrow.address).toMatch(/^addr_test1w/);
  });
});

describe("registry", () => {
  const record: RegistryRecord = {
    kind: "JobOrder",
    refId: "JOB-2026-001",
    agencyLicence: "JS-LIC-1001",
    status: "Active",
    expiresAt: Date.now() + 365 * 86_400_000,
    detailsHash: "cd".repeat(32),
  };

  it("SLBFE mints a job-order token into the registry", async () => {
    const tx = await buildMintRecord(ctx, record, slbfe.ctx);
    expect(await slbfe.wallet.signTx(tx, false)).toBeTypeOf("string");
  });

  it("SLBFE suspends a record (token stays, datum changes)", async () => {
    const unit = ctx.scripts.tokens.hash + assetName(record.refId);
    const u: UTxO = {
      input: { txHash: hex64(), outputIndex: 0 },
      output: {
        address: ctx.scripts.registry.address,
        amount: [
          { unit: "lovelace", quantity: "2000000" },
          { unit, quantity: "1" },
        ],
        plutusData: serializeData(registryDatum(record)),
      },
    };
    fetcher.addUTxOs([u]);
    const tx = await buildUpdateRecord(ctx, u, { ...record, status: "Suspended" }, slbfe.ctx);
    expect(tx).toBeTypeOf("string");
  });
});

describe("escrow lifecycle", () => {
  it("worker funds the escrow", async () => {
    const tx = await buildFund(ctx, escrow(), worker.ctx);
    expect(resolveTxHash(await worker.wallet.signTx(tx, false))).toHaveLength(64);
  });

  it("rejects fees under 10 ADA", async () => {
    await expect(buildFund(ctx, escrow({ fee: 5_000_000 }), worker.ctx)).rejects.toThrow(BuildError);
  });

  it("SLBFE releases the 30% visa share", async () => {
    const e = escrow();
    const tx = await buildReleaseVisa(ctx, escrowUtxo(e, "Funded", e.fee), e, agency.address, slbfe.ctx);
    expect(await slbfe.wallet.signTx(tx, false)).toBeTypeOf("string");
  });

  it("SLBFE releases the rest on departure", async () => {
    const e = escrow();
    const tx = await buildReleaseDeparture(ctx, escrowUtxo(e, "VisaIssued", 7_000_000), e, agency.address, slbfe.ctx);
    expect(tx).toBeTypeOf("string");
  });

  it("script rejects departure before the visa stage", async () => {
    const e = escrow();
    await expect(
      buildReleaseDeparture(ctx, escrowUtxo(e, "Funded", e.fee), e, agency.address, slbfe.ctx),
    ).rejects.toThrow(/script evaluation failed/);
  });

  it("script rejects a release when SLBFE is not the script's key", async () => {
    const e = escrow();
    const other = makeScripts(agency.pkh);
    const u = utxo(other.escrow.address, e.fee, { plutusData: serializeData(escrowDatum(e)) });
    fetcher.addUTxOs([u]);
    await expect(
      buildReleaseVisa({ scripts: { ...other, slbfePkh: slbfe.pkh }, fetcher }, u, e, agency.address, slbfe.ctx),
    ).rejects.toThrow(/script evaluation failed/);
  });

  it("worker refunds after the deadline", async () => {
    const e = escrow({ deadline: Date.now() - 3_600_000 });
    const tx = await buildRefund(ctx, escrowUtxo(e, "Funded", e.fee), e, worker.ctx);
    expect(await worker.wallet.signTx(tx, false)).toBeTypeOf("string");
  });

  it("a wallet with one big coin and no collateral set puts only 5 ADA at stake", async () => {
    const e = escrow({ deadline: Date.now() - 3_600_000 });
    const { collateral: _none, ...oneCoin } = worker.ctx;
    const body = deserializeTx(await buildRefund(ctx, escrowUtxo(e, "Funded", e.fee), e, oneCoin)).body();
    expect(body.totalCollateral()).toBe(5_000_000n);
    expect(body.collateralReturn()!.amount().coin()).toBe(995_000_000n);
    expect(body.collateralReturn()!.address().toBech32()).toBe(worker.address);
  });

  it("a wallet with only small coins gets a clear message", async () => {
    const e = escrow({ deadline: Date.now() - 3_600_000 });
    const small = { utxos: [utxo(worker.address, 3_000_000)], changeAddress: worker.address };
    await expect(buildRefund(ctx, escrowUtxo(e, "Funded", e.fee), e, small)).rejects.toThrow(/collateral/);
  });

  it("worker refunds the remaining 70% after visa", async () => {
    const e = escrow({ deadline: Date.now() - 3_600_000 });
    const tx = await buildRefund(ctx, escrowUtxo(e, "VisaIssued", 7_000_000), e, worker.ctx);
    expect(tx).toBeTypeOf("string");
  });

  it("refund before the deadline is refused", async () => {
    const e = escrow();
    await expect(buildRefund(ctx, escrowUtxo(e, "Funded", e.fee), e, worker.ctx)).rejects.toThrow(/Refund opens/);
  });

  it("only the worker can refund", async () => {
    const e = escrow({ deadline: Date.now() - 3_600_000 });
    await expect(buildRefund(ctx, escrowUtxo(e, "Funded", e.fee), e, agency.ctx)).rejects.toThrow(BuildError);
  });

  it("SLBFE resolves a dispute 60/40", async () => {
    const e = escrow();
    const tx = await buildResolve(
      ctx,
      escrowUtxo(e, "Funded", e.fee),
      e,
      6_000_000,
      { worker: worker.address, agency: agency.address },
      slbfe.ctx,
    );
    expect(tx).toBeTypeOf("string");
  });
});
