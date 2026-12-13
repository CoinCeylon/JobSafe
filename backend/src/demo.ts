// Backend with no keys at all: in-memory store filled from scripts/seed-data.json, chain off.
// For trying the bot and the web app on a fresh clone, and for the AI eval. Nothing is on-chain here,
// so verify answers say `source: "db"`. The real server is server.ts.
import { readFileSync } from "node:fs";
import { createApp } from "./app.js";
import { detailsHash } from "./chain/hash.js";
import { memoryRepo } from "./db/memory.js";
import type { Repo } from "./db/types.js";
import { ChainNotConfigured } from "./deps.js";
import { agencyDetails, jobDetails } from "./routes/registry.js";

const DAY = 86_400_000;

async function seedDemo(repo: Repo) {
  const seed = JSON.parse(readFileSync(new URL("../../scripts/seed-data.json", import.meta.url), "utf8"));
  const none = { token_unit: null, tx_hash: null };
  for (const l of seed.licences) {
    const row = { licence_no: l.licence_no, name: l.name, pkh: null, address: null, ...none };
    const details_json = agencyDetails(row);
    await repo.insert("agencies", {
      ...row,
      status: l.status,
      expires_at: Date.now() + l.valid_days * DAY,
      details_json,
      details_hash: detailsHash(details_json),
    });
  }
  for (const { status, fee_currency: _c, ...j } of seed.job_orders) {
    const row = { ...j, fee_lovelace: 10_000_000, ...none };
    const details_json = jobDetails(row);
    await repo.insert("job_orders", { ...row, status, expires_at: null, details_json, details_hash: detailsHash(details_json) });
  }
}

const repo = memoryRepo();
await seedDemo(repo);
const port = Number(process.env.PORT || 4000);
createApp({
  repo,
  chain: () => {
    throw new ChainNotConfigured("Demo backend: chain is off. Use pnpm dev:backend for Preprod.");
  },
  now: Date.now,
  demoAccess: true,
  frontendUrl: process.env.VITE_FRONTEND_URL || "http://localhost:5173",
}).listen(port, () => console.log(`JobSafe DEMO API on http://localhost:${port} (in-memory seed data, chain off)`));
