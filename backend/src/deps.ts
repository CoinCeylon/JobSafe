import type { ChainCtx } from "./chain/builders.js";
import type { Repo } from "./db/types.js";

export class ChainNotConfigured extends Error {}

export type Deps = {
  repo: Repo;
  /** Throws ChainNotConfigured when SLBFE_PKH / Blockfrost are missing. */
  chain: () => ChainCtx;
  now: () => number;
  frontendUrl: string;
  /** Public facts the web app needs at runtime. Never a secret. */
  publicConfig?: { slbfe_pkh?: string; midnight_contract?: string; telegram_bot?: string };
};
