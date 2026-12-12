import { BlockfrostProvider, KoiosProvider, type IFetcher, type ISubmitter } from "@meshsdk/core";

export type ChainProviderName = "koios" | "blockfrost";

/**
 * Cardano Preprod data provider. Koios is the default: free, no sign-up
 * (an optional KOIOS_API_TOKEN raises rate limits). Blockfrost stopped accepting
 * new accounts and its Preprod API ends on 30 Dec 2026, so it is kept only for
 * people who already have a key.
 */
export function makeProvider(opts: {
  provider?: ChainProviderName;
  koiosToken?: string;
  blockfrostProjectId?: string;
}): IFetcher & ISubmitter {
  const name = opts.provider ?? (opts.blockfrostProjectId ? "blockfrost" : "koios");
  if (name === "blockfrost") {
    if (!opts.blockfrostProjectId) throw new Error("CHAIN_PROVIDER=blockfrost needs BLOCKFROST_PROJECT_ID");
    return new BlockfrostProvider(opts.blockfrostProjectId);
  }
  return new KoiosProvider("preprod", opts.koiosToken as string);
}
