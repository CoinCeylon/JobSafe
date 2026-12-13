// Thin CIP-30 client. The wallet talks raw CBOR hex and the backend understands it,
// so the browser needs no Cardano library (a big saving on a cheap phone).
import { bech32 } from "@scure/base";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { fromHex, toHex } from "./secrets";

type Cip30 = {
  getNetworkId(): Promise<number>;
  getUtxos(): Promise<string[] | null | undefined>;
  getChangeAddress(): Promise<string>;
  getCollateral?(p?: { amount: string }): Promise<string[] | null | undefined>;
  experimental?: { getCollateral?(p?: { amount: string }): Promise<string[] | null | undefined> };
  signTx(tx: string, partial: boolean): Promise<string>;
  submitTx(tx: string): Promise<string>;
  signData(address: string, payload: string): Promise<{ signature: string; key: string }>;
};
type Injected = { name: string; icon?: string; enable(): Promise<Cip30>; isEnabled?(): Promise<boolean> };
declare global {
  interface Window {
    cardano?: Record<string, Injected | undefined>;
  }
}

export type Wallet = { id: string; name: string; api: Cip30; address: string; hex: string; pkh: string };
/** `code` is an i18n key suffix: error.<code>. */
export class WalletError extends Error {
  constructor(public code: "no_wallet" | "wrong_network" | "refused" | "cancelled" | "empty") {
    super(code);
  }
}

export const installedWallets = () =>
  Object.entries(window.cardano ?? {}).flatMap(([id, w]) => (w && typeof w.enable === "function" && w.name ? [{ id, name: w.name }] : []));

/** CIP-30 address hex = 1 header byte + 28-byte payment key hash + (stake part). */
export const pkhOf = (addressHex: string) => addressHex.slice(2, 58).toLowerCase();
export const toBech32 = (addressHex: string) => bech32.encode("addr_test", bech32.toWords(fromHex(addressHex)), false);

async function open(id: string): Promise<Wallet> {
  const injected = window.cardano?.[id];
  if (!injected) throw new WalletError("no_wallet");
  let api: Cip30;
  try {
    api = await injected.enable();
  } catch {
    throw new WalletError("refused");
  }
  if ((await api.getNetworkId()) !== 0) throw new WalletError("wrong_network");
  const hex = await api.getChangeAddress();
  return { id, name: injected.name, api, address: toBech32(hex), hex, pkh: pkhOf(hex) };
}

const saidNo = (e: unknown) => (e as { code?: number })?.code === 3 || /declin|cancel|reject|refus/i.test(String((e as { info?: string })?.info ?? (e as Error)?.message ?? ""));

/** Signs a text, not a transaction: free, and nothing goes to the network. Wallets differ in how they want the address. */
export async function signMessage(w: Wallet, message: string) {
  const payload = toHex(new TextEncoder().encode(message));
  try {
    return await w.api.signData(w.hex, payload);
  } catch (e) {
    if (saidNo(e)) throw new WalletError("cancelled");
    return await w.api.signData(w.address, payload).catch((e2: unknown) => {
      throw saidNo(e2) ? new WalletError("cancelled") : new Error(String((e as { info?: string })?.info ?? (e as Error)?.message ?? e));
    });
  }
}

const FIVE_ADA = "1a004c4b40"; // 5,000,000 lovelace as CBOR: CIP-30 wants the amount encoded, and Lace refuses a plain number

/** Wallets differ here: some want the amount, some want no argument, some offer it only under `experimental`. */
export async function findCollateral(api: Cip30, utxos: string[]): Promise<string | undefined> {
  const ask = api.getCollateral?.bind(api) ?? api.experimental?.getCollateral?.bind(api.experimental);
  for (const args of [[{ amount: FIVE_ADA }], []] as [{ amount: string }?][]) {
    const found = await ask?.(...args).catch(() => null);
    if (found?.length) return found[0];
  }
  // A coin of exactly 5 ADA and nothing else: its output ends with that amount.
  return utxos.find((u) => u.endsWith(FIVE_ADA));
}

export async function walletState(w: Wallet) {
  // Asked again before every action: the person may have switched network or account in the wallet.
  if ((await w.api.getNetworkId()) !== 0) throw new WalletError("wrong_network");
  const utxos = (await w.api.getUtxos()) ?? [];
  if (!utxos.length) throw new WalletError("empty");
  const collateral = await findCollateral(w.api, utxos);
  return { utxos: utxos.filter((u) => u !== collateral), changeAddress: await w.api.getChangeAddress(), ...(collateral && { collateral }) };
}

/** `opening`: a wallet used before is being connected again, so it is too early to say "not connected". */
type Ctx = { wallet: Wallet | null; opening: boolean; connect(id: string): Promise<Wallet>; disconnect(): void };
const WalletCtx = createContext<Ctx>({ wallet: null, opening: false, connect: async () => Promise.reject(new WalletError("no_wallet")), disconnect: () => {} });
const LAST = "jobsafe.wallet";

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [opening, setOpening] = useState(() => !!localStorage.getItem(LAST));
  const connect = useCallback(async (id: string) => {
    const w = await open(id);
    setWallet(w);
    localStorage.setItem(LAST, id);
    return w;
  }, []);
  const disconnect = useCallback(() => {
    localStorage.removeItem(LAST);
    setWallet(null);
  }, []);
  useEffect(() => {
    // Wallets inject themselves a moment after the page loads. Reconnect only where the site is already trusted.
    const id = localStorage.getItem(LAST);
    if (!id) return;
    const timer = setTimeout(async () => {
      if (await window.cardano?.[id]?.isEnabled?.().catch(() => false)) await connect(id).catch(() => {});
      setOpening(false);
    }, 400);
    return () => clearTimeout(timer);
  }, [connect]);
  return <WalletCtx value={{ wallet, opening, connect, disconnect }}>{children}</WalletCtx>;
}

export const useWallet = () => use(WalletCtx);
