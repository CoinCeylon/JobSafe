import type { ErrorRequestHandler } from "express";
import { addressToBech32, deserializeAddress, deserializeTxUnspentOutput, fromTxUnspentOutput } from "@meshsdk/core-cst";
import { z } from "zod";
import { BuildError } from "./chain/builders.js";
import { ChainNotConfigured } from "./deps.js";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`);

const jsonUtxo = z.object({
  input: z.object({ txHash: z.string().regex(/^[0-9a-f]{64}$/i), outputIndex: z.number().int().min(0) }),
  output: z.looseObject({
    address: z.string(),
    amount: z.array(z.object({ unit: z.string(), quantity: z.string() })),
  }),
});

const hex = z.string().regex(/^([0-9a-f]{2})+$/i);

/** Decode wallet CBOR; bad bytes become a normal 400, not a crash. */
const decoded = <T>(decode: (h: string) => T, what: string) =>
  hex.transform((h, ctx): T => {
    try {
      return decode(h);
    } catch {
      ctx.addIssue({ code: "custom", message: `${what} is not valid wallet data` });
      return z.NEVER;
    }
  });

type Utxo = z.infer<typeof jsonUtxo>;
const utxo = z.union([jsonUtxo, decoded((h) => fromTxUnspentOutput(deserializeTxUnspentOutput(h)) as Utxo, "utxo")]);

/**
 * CIP-30 wallet state the frontend sends with every build request. Browsers send the wallet's raw
 * CBOR hex (so the web app needs no Cardano library); scripts may send Mesh's JSON form.
 */
export const walletBody = z.object({
  utxos: z.array(utxo).min(1, "wallet has no UTxOs — fund it from the faucet"),
  changeAddress: z
    .union([decoded((h) => String(addressToBech32(deserializeAddress(h))), "address"), z.string()])
    .refine((a) => a.startsWith("addr_test"), "switch the wallet to Preprod"),
  collateral: utxo.optional(),
});

export const txHash = z.string().regex(/^[0-9a-f]{64}$/i);

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: "Invalid request", issues: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
  } else if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
  } else if (err instanceof ChainNotConfigured) {
    res.status(503).json({ error: `Cardano is not configured on the server: ${err.message}` });
  } else if (err instanceof BuildError) {
    res.status(400).json({ error: err.message });
  } else if (/script evaluation failed/i.test(String(err?.message))) {
    res.status(400).json({ error: "The contract rejected this transaction", detail: String(err.message).slice(0, 300) });
  } else {
    console.error(err);
    res.status(500).json({ error: "Internal error" });
  }
};
