# Phase 0 — setup guide (wallets, keys, Midnight)

Follow this in order. It takes about 45 minutes the first time.

> **Golden rule:** recovery phrases, API keys and bot tokens go **only** into your local `.env` file or a password manager. Never into git, chat, screenshots, issues or this document. Public addresses and key hashes are fine to share.

Start by copying the template once:

```powershell
Copy-Item .env.example .env
```

---

## Step 2 — Cardano wallets on Preprod

### 2a. Every member: Lace on Preprod with test ADA

1. Install **Lace** from the Chrome Web Store (publisher: Input Output Global): <https://chromewebstore.google.com/detail/lace/gafhhkghbfjjkeiendhlofajokpaflmk>. Eternl also works.
2. Create a **new** wallet just for this hackathon. Write the recovery phrase on paper or in a password manager. Do not reuse a wallet that holds real ADA.
3. Switch the network: **Settings → Network → Preprod**. A "Preprod" badge appears at the top of the wallet, and your receive address starts with `addr_test1`.
4. Copy your receive address (**Receive** → copy).
5. Open the official faucet: <https://docs.cardano.org/cardano-testnets/tools/faucet>
   - Environment: **Preprod Testnet**
   - Action: **Receive test ADA**
   - Paste your `addr_test1…` address → **Request funds**.
   - The faucet allows about one request per address per day. Ask early.
6. Wait 1–2 minutes until test ADA shows in Lace.
7. **Collateral** (optional since Phase 7: the app uses a normal coin when none is set): **Settings → Account management → your Cardano account → Collateral → Set collateral** (once for each wallet), then confirm. Lace reserves 5 tADA for it. If you can't find it, Lace will also prompt you the first time a dApp asks for collateral.

### 2b. One member: the shared "SLBFE" test wallet

This wallet plays the SLBFE officer in the demo. It signs licence and job approvals and records visa and departure.

1. In Lace, **Add wallet → Create** a second wallet named `JobSafe SLBFE (test)`, also on Preprod.
2. Store its recovery phrase in a **shared password manager** entry (Bitwarden or 1Password). Do not send it on WhatsApp or Telegram.
3. Fund it from the faucet, as in 2a, and set collateral.
4. Copy its `addr_test1…` address and get its key hash:

   ```powershell
   node scripts/pkh.mjs addr_test1...
   ```

   This prints 56 hex characters. Put them in `.env` as `SLBFE_PKH=...`. The address and key hash are public, so share them with the team.
5. The seed script (Phase 2) signs with this wallet. Each person who runs the seed puts the phrase in their own `.env` as `SLBFE_TEST_MNEMONIC="word1 word2 …"`, and only on their own laptop.

**Check:** every member sees test ADA and collateral set; `SLBFE_PKH` is filled in.

---

## Step 3 — API keys

### 3a. Cardano chain data: Koios (nothing to sign up for)

Blockfrost stopped accepting new accounts, and its Preprod API ends on 30 Dec 2026, so JobSafe uses **Koios**. Koios is free and needs no key. `.env` already has `CHAIN_PROVIDER=koios`.

Check it works:

```powershell
curl.exe https://preprod.koios.rest/api/v1/tip
```

You should get JSON with a `block_height`. If we ever hit rate limits, get a free token at <https://koios.rest> and put it in `.env` as `KOIOS_API_TOKEN=...`.

### 3b. Supabase (off-chain database)

1. Sign up at <https://supabase.com> → **New project** → name `jobsafe`. Pick region **Singapore** (closest to Sri Lanka) and save the database password in the password manager.
2. When it's ready: **Project Settings → API**.
   - **Project URL** → `.env` `SUPABASE_URL=...`
   - **service_role** key → `.env` `SUPABASE_SERVICE_ROLE_KEY=...`. Only the backend uses it. Never put it in the frontend, chat or git.
3. Create the tables: **SQL Editor → New query** → paste all of `backend/src/db/schema.sql` → **Run**.
   Made the tables before 14 Dec 2026? Then also run `backend/src/db/002-sign-in-and-activity.sql` once, for job rejections and the activity log.
4. Optional: `SESSION_SECRET=` in `.env`, any random text of 32 characters or more. People then stay signed in when the backend restarts.
5. Without Supabase the backend still runs on an in-memory store, but its data is lost on restart.

### 3c. Telegram bot

1. In Telegram, open **@BotFather** (blue check mark) → `/newbot`.
2. Name: `JobSafe Checker`. Username: something ending in `bot`, for example `JobSafeCheckerBot`. Pick a free one.
3. BotFather replies with a token like `123456:ABC…` → `.env` `TELEGRAM_BOT_TOKEN=...`.
4. Optional polish: `/setdescription` → "Forward me a foreign-job ad. I'll tell you if it's SLBFE-approved." and `/setuserpic` with the JobSafe logo.
5. If the token ever leaks, run `/revoke` in BotFather immediately.

### 3d. AI key (so the bot can read pictures)

Without a key the bot still checks **text** ads with offline rules.

1. Open <https://aistudio.google.com/apikey>, sign in with Google and create an API key. The free tier is enough for the demo.
2. In `.env`: `AI_PROVIDER=gemini` and `AI_API_KEY=...`. The model is `gemini-3.1-flash-lite`.
3. On the free tier Google may use what is sent to improve its products. Test with made-up or blurred ads, not people's documents.

Claude also works: `AI_PROVIDER=anthropic` with a key from <https://platform.claude.com>.

**Check:** the Koios curl returns a block; Supabase URL and service_role key are in `.env` and the tables exist; the bot exists and appears in Telegram search.

---

## Step 4 — Midnight (Preprod)

Midnight's current test networks are **Preprod** and **Preview**. We use **Preprod** to match Cardano. Tested versions as of 4 Dec 2026: Compact **0.37.0**, Midnight.js **6.0.0**, proof server **9.0.2**.

1. **Start the proof server** (Docker Desktop must be running):

   ```powershell
   docker compose up -d proof-server
   ```

   Check it:

   ```powershell
   curl.exe http://localhost:6300/health
   ```

2. **Midnight wallet in Lace:** open Lace → set up the **Midnight** wallet → choose network **Preprod**.
3. **Point Lace at the proof server:** **Settings → Midnight → Local (http://localhost:6300)**.
4. **Get tNIGHT:** copy your **unshielded** Midnight address. It starts with `mn_addr_preprod1…`. Shielded and DUST addresses are rejected, and so are Cardano `addr_test1` addresses.
   - Faucet: <https://midnight-tmnight-preprod.nethermind.dev/>
   - Paste the address → captcha → **Request tokens**. You get 5,000 tNIGHT in a couple of minutes.
5. **Start DUST (fees):** in the Midnight wallet, select **Generate tDUST** → **Review transaction** → **Confirm**. DUST then fills up over time from your NIGHT.
   - The first sync of a Midnight wallet can take **a few hours** ("Syncing / Preparing"). Keep Chrome open and the PC awake. Use Lace 2.4.2 or newer.
6. Member B does this first, because B deploys the complaints contract. The SLBFE demo wallet also needs a Midnight wallet, since it calls `register(commitment)`.

**Check:** `/health` responds; Lace shows tNIGHT, and the tDUST balance is going up.

---

## Done when

- [ ] Every member: Lace Preprod with test ADA + collateral
- [ ] SLBFE test wallet funded; `SLBFE_PKH` shared; phrase in the password manager
- [ ] `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN` in each person's `.env`
- [ ] Proof server healthy; Midnight wallet with tNIGHT and tDUST
- [ ] `git status` does **not** list `.env`

Sources: [Cardano faucet](https://docs.cardano.org/cardano-testnets/tools/faucet) · [Midnight: acquire tokens](https://docs.midnight.network/guides/acquire-tokens) · [Midnight toolchain](https://docs.midnight.network/guides/lace-wallet)
