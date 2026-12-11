import { BlockfrostProvider } from "@meshsdk/core";
import { createApp } from "./app.js";
import type { ChainCtx } from "./chain/builders.js";
import { makeScripts } from "./chain/scripts.js";
import { memoryRepo } from "./db/memory.js";
import { supabaseRepo } from "./db/supabase.js";
import { ChainNotConfigured } from "./deps.js";
import { env } from "./env.js";

const useSupabase = (env.DB_PROVIDER ?? (env.SUPABASE_URL ? "supabase" : "memory")) === "supabase";
if (useSupabase && (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY)) {
  throw new Error("DB_PROVIDER=supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
}
const repo = useSupabase ? supabaseRepo(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!) : memoryRepo();

let chainCtx: ChainCtx | null = null;
const chain = (): ChainCtx => {
  if (chainCtx) return chainCtx;
  if (!env.SLBFE_PKH || !env.BLOCKFROST_PROJECT_ID) {
    throw new ChainNotConfigured("Set SLBFE_PKH and BLOCKFROST_PROJECT_ID in .env");
  }
  chainCtx = { scripts: makeScripts(env.SLBFE_PKH), fetcher: new BlockfrostProvider(env.BLOCKFROST_PROJECT_ID) };
  return chainCtx;
};

const app = createApp({ repo, chain, now: Date.now, frontendUrl: env.VITE_FRONTEND_URL });

app.listen(env.PORT, () => {
  let chainInfo = "chain: OFF (set SLBFE_PKH + BLOCKFROST_PROJECT_ID)";
  try {
    const s = chain().scripts;
    chainInfo = `chain: Preprod\n  escrow   ${s.escrow.address}\n  registry ${s.registry.address}\n  policy   ${s.tokens.hash}`;
  } catch {}
  console.log(`JobSafe API on http://localhost:${env.PORT}  db: ${useSupabase ? "supabase" : "memory"}\n${chainInfo}`);
});
