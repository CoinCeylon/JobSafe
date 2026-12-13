import type { ChainCtx } from "./chain/builders.js";
import type { Repo } from "./db/types.js";

export class ChainNotConfigured extends Error {}

export type Deps = {
  repo: Repo;
  /** Throws ChainNotConfigured when SLBFE_PKH / Blockfrost are missing. */
  chain: () => ChainCtx;
  now: () => number;
  frontendUrl: string;
  /** Signs the session cookies. Random at every start when not given: everybody signs in again after a restart. */
  sessionSecret?: string;
  /** Sample sign-in without a wallet. Works only while no SLBFE key is set. */
  demoAccess?: boolean;
  /** Public facts the web app needs at runtime. Never a secret. */
  publicConfig?: { slbfe_pkh?: string; midnight_contract?: string; telegram_bot?: string };
};
