import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, ApiError, get } from "./api";
import { showDone } from "./toast";
import { useWallet, WalletError, walletState, type Wallet } from "./wallet";

export type ActionState =
  | { step: "idle" }
  | { step: "wallet" } // building, then waiting for the signature
  | { step: "pending"; txHash: string } // sent, waiting for the network
  | { step: "done"; txHash: string }
  | { step: "error"; code: string; detail?: string };

export type ChainRequest = {
  method?: "POST" | "PATCH";
  path: string;
  body?: object;
  /** What to record after sending, see POST /api/tx/submitted. */
  report: object;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function signAndSend(w: Wallet, unsignedTx: string) {
  let witnessSet: string;
  try {
    witnessSet = await w.api.signTx(unsignedTx, true);
  } catch (e) {
    // CIP-30 TxSignError: 2 = the person said no. Some wallets use other codes for the same thing.
    const info = String((e as { info?: string })?.info ?? (e as Error)?.message ?? "");
    if ((e as { code?: number })?.code === 2 || /declin|cancel|reject|refus/i.test(info)) throw new WalletError("cancelled");
    throw new Error(info || "signing failed");
  }
  const { signedTx } = await api<{ signedTx: string }>("POST", "/tx/assemble", { unsignedTx, witnessSet });
  return w.api.submitTx(signedTx);
}

/** The money has moved by now, so a failed report must never look like a failed payment. */
async function record(body: object) {
  for (let i = 0; i < 4; i++) {
    try {
      await api("POST", "/tx/submitted", body);
      return true;
    } catch {
      await sleep(2_000 * (i + 1));
    }
  }
  return false;
}

/** The network needs about 20-60 seconds. Not confirmed after 4 minutes is reported, not hidden. */
async function waitForNetwork(txHash: string) {
  for (let i = 0; i < 48; i++) {
    await sleep(5_000);
    if ((await get<{ confirmed: boolean }>(`/tx/${txHash}/status`).catch(() => null))?.confirmed) return true;
  }
  return false;
}

export function toActionError(e: unknown): Extract<ActionState, { step: "error" }> {
  if (e instanceof WalletError) return { step: "error", code: e.code };
  if (e instanceof ApiError && e.status === 0) return { step: "error", code: "offline" };
  const detail = String((e as { info?: string })?.info ?? (e as Error)?.message ?? e);
  if (/collateral/i.test(detail)) return { step: "error", code: "collateral" };
  return { step: "error", code: "failed", detail: detail.slice(0, 300) };
}

/** Build on the server → sign in the wallet → send → wait until the network confirms. */
export function useChainAction() {
  const { wallet } = useWallet();
  const queries = useQueryClient();
  const [state, setState] = useState<ActionState>({ step: "idle" });

  const run = async (make: () => ChainRequest | Promise<ChainRequest>) => {
    try {
      setState({ step: "wallet" });
      if (!wallet) throw new WalletError("no_wallet");
      const funds = await walletState(wallet);
      const req = await make();
      const { unsignedTx } = await api<{ unsignedTx: string }>(req.method ?? "POST", req.path, { ...req.body, ...funds });
      const txHash = await signAndSend(wallet, unsignedTx);
      setState({ step: "pending", txHash });
      // The server believes a refund only when the network has it, so it may have to be told again.
      const told = { ...req.report, txHash };
      const early = await record(told);
      const confirmed = (await waitForNetwork(txHash)) && (early || (await record(told)));
      await queries.invalidateQueries();
      setState(confirmed ? { step: "done", txHash } : { step: "error", code: "slow", detail: txHash });
      if (confirmed) showDone(txHash);
    } catch (e) {
      setState(toActionError(e));
    }
  };
  return { state, run, reset: () => setState({ step: "idle" }) };
}
