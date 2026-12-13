import { createApp } from "./app.js";
import type { ChainCtx } from "./chain/builders.js";
import { makeProvider } from "./chain/provider.js";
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
  if (!env.SLBFE_PKH) throw new ChainNotConfigured("Set SLBFE_PKH in .env");
  const fetcher = makeProvider({
    provider: env.CHAIN_PROVIDER,
    koiosToken: env.KOIOS_API_TOKEN,
    blockfrostProjectId: env.BLOCKFROST_PROJECT_ID,
  });
  chainCtx = { scripts: makeScripts(env.SLBFE_PKH), fetcher };
  return chainCtx;
};

const app = createApp({
  repo,
  chain,
  now: Date.now,
  frontendUrl: env.VITE_FRONTEND_URL,
  sessionSecret: env.SESSION_SECRET,
  publicConfig: {
    slbfe_pkh: env.SLBFE_PKH,
    midnight_contract: env.MIDNIGHT_CONTRACT_ADDRESS,
    telegram_bot: env.TELEGRAM_BOT_USERNAME,
  },
});

app.listen(env.PORT, () => {
  let chainInfo = "chain: OFF (set SLBFE_PKH)";
  try {
    const s = chain().scripts;
    chainInfo = `chain: Preprod via ${env.CHAIN_PROVIDER ?? (env.BLOCKFROST_PROJECT_ID ? "blockfrost" : "koios")}\n  escrow   ${s.escrow.address}\n  registry ${s.registry.address}\n  policy   ${s.tokens.hash}`;
  } catch {}
  console.log(`JobSafe API on http://localhost:${env.PORT}  db: ${useSupabase ? "supabase" : "memory"}\n${chainInfo}`);
});
