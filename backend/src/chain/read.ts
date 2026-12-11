import type { UTxO } from "@meshsdk/core";
import type { ChainCtx } from "./builders.js";
import { assetName, decodeEscrowDatum, decodeRegistryDatum, type Escrow, type RegistryRecord, type Stage } from "./data.js";

const notFound = (e: unknown) => /404|not found/i.test(String((e as Error)?.message ?? e));

async function utxosAt(ctx: ChainCtx, address: string, asset?: string): Promise<UTxO[]> {
  if (!ctx.fetcher) throw new Error("No chain fetcher configured");
  try {
    return await ctx.fetcher.fetchAddressUTxOs(address, asset);
  } catch (e) {
    if (notFound(e)) return [];
    throw e;
  }
}

/** The registry UTxO holding the token for `refId`, with its decoded datum. */
export async function findRecord(ctx: ChainCtx, refId: string) {
  const unit = ctx.scripts.tokens.hash + assetName(refId);
  const utxos = await utxosAt(ctx, ctx.scripts.registry.address, unit);
  const utxo = utxos.find(
    (u) => u.output.plutusData && u.output.amount.some((a) => a.unit === unit && a.quantity === "1"),
  );
  if (!utxo) return null;
  return { utxo, unit, datum: decodeRegistryDatum(utxo.output.plutusData!) as RegistryRecord };
}

/** The live escrow UTxO for `escrowId` (null once released / refunded). */
export async function findEscrow(ctx: ChainCtx, escrowId: string) {
  for (const utxo of await utxosAt(ctx, ctx.scripts.escrow.address)) {
    if (!utxo.output.plutusData) continue;
    try {
      const datum = decodeEscrowDatum(utxo.output.plutusData) as Escrow & { stage: Stage };
      if (datum.id === escrowId) return { utxo, datum };
    } catch {
      // someone sent a UTxO with a foreign datum to the script: ignore it
    }
  }
  return null;
}

export const explorer = {
  tx: (h: string) => `https://preprod.cardanoscan.io/transaction/${h}`,
  token: (unit: string) => `https://preprod.cardanoscan.io/token/${unit}`,
  address: (a: string) => `https://preprod.cardanoscan.io/address/${a}`,
};
