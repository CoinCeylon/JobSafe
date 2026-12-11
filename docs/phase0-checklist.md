# Phase 0 — per-member checklist

Tick these yourself; they need your own accounts. Step-by-step instructions: [phase0-setup-guide.md](phase0-setup-guide.md). **Never paste seeds, keys or tokens into the repo, chat or issues.** Put them in your local `.env` only.

| # | Task | Who | Done |
|---|---|---|---|
| 1 | Accept access to `CoinCeylon/JobSafe` and push one commit | Every member | ☐ |
| 2 | Install **Lace** (or Eternl), switch to **Preprod**, get test ADA from the Cardano testnet faucet, set 5 ADA collateral | Every member | ☐ |
| 3 | Create the shared **SLBFE test wallet**; store its mnemonic in a password manager (outside the repo); put `SLBFE_TEST_MNEMONIC` + `SLBFE_PKH` in local `.env` | One member | ☐ |
| 4 | ~~Blockfrost~~ closed to new accounts → **Koios** (no sign-up): `curl.exe https://preprod.koios.rest/api/v1/tip` | One member | ☑ |
| 5 | `pnpm install` then `pnpm aiken --version` | A | ☑ (lead machine) |
| 6 | Midnight: Lace Midnight wallet on **Preprod**, tNIGHT from the faucet, Generate tDUST; `docker compose up proof-server` | B | ☐ |
| 7 | Supabase: new project → `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; run `backend/src/db/schema.sql` | B | ☐ |
| 8 | Telegram: create bot with @BotFather → `TELEGRAM_BOT_TOKEN` | C | ☐ |
| 9 | 23 synthetic ads done (`ai-bot/fixtures/ads.json`). Still to do: native-speaker check of si/ta text, and real ads (anonymised) in `ai-bot/fixtures/raw/` | C | ◐ |
| 10 | Send the survey ([draft](survey.md)) and message 2 licensed agencies ([draft](agency-pilot-message.md)) | All | ☐ |

**Phase 0 done when:** every member has pushed a commit; every wallet has test ADA; `aiken --version`, proof server and Koios all work.
