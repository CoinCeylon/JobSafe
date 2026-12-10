# Phase 0 — per-member checklist

Tick these yourself; they need your own accounts. **Never paste seeds, keys or tokens into the repo, chat or issues.** Put them in your local `.env` only.

| # | Task | Who | Done |
|---|---|---|---|
| 1 | Accept access to `CoinCeylon/JobSafe` and push one commit | Every member | ☐ |
| 2 | Install **Lace** (or Eternl), switch to **Preprod**, get test ADA from the Cardano testnet faucet, set 5 ADA collateral | Every member | ☐ |
| 3 | Create the shared **SLBFE test wallet**; store its mnemonic in a password manager (outside the repo); put `SLBFE_TEST_MNEMONIC` + `SLBFE_PKH` in local `.env` | One member | ☐ |
| 4 | Blockfrost: create a **Preprod** project → `BLOCKFROST_PROJECT_ID` | One member | ☐ |
| 5 | `pnpm install` then `pnpm aiken --version` | A | ☐ |
| 6 | Midnight: Lace Midnight wallet on testnet, NIGHT from the faucet; `docker compose up proof-server` | B | ☐ |
| 7 | Supabase: new project → `SUPABASE_URL`, `SUPABASE_ANON_KEY` (tables come in Phase 2) | B | ☐ |
| 8 | Telegram: create bot with @BotFather → `TELEGRAM_BOT_TOKEN` | C | ☐ |
| 9 | Collect 20+ job ads (real and fake; Sinhala/Tamil/English), strip personal phone numbers, drop in `ai-bot/fixtures/raw/` | C | ☐ |
| 10 | Send the job-seeker survey; message 2 licensed agencies about a "JobSafe Verified" pilot | All | ☐ |

**Phase 0 done when:** every member has pushed a commit; every wallet has test ADA; `aiken --version`, proof server and Blockfrost key all work.
