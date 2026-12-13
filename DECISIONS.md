# Decisions log

Main decisions for JobSafe, newest at the bottom of each phase. Each entry: what, why, and the alternative we didn't take.

## Phase 0 — Setup and access (Fri 11 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D0.1 | Repo root is this folder; push to the official repo `CoinCeylon/JobSafe` (`main`). | Official UniHack repo is required for submission; we have Maintain access. | A personal repo mirrored later (extra risk at deadline). |
| D0.2 | **No `Co-Authored-By` / AI attribution lines** in commits or PRs. | Team preference. | — |
| D0.3 | **pnpm workspaces** (`backend`, `frontend`, `scripts`, `contracts/midnight`); Python `ai-bot` stays outside the JS workspace. | One install for all TS packages; pnpm already on every machine. | npm workspaces; separate installs per folder. |
| D0.4 | Aiken installed as a **pinned npm devDependency** `@aiken-lang/aiken@1.1.24` (`pnpm aiken …`), not via `aikup` per machine. | Same compiler version for every member and CI; no global install; the remote PowerShell installer was blocked on this machine. | `aikup` / `irm windows.aiken-lang.org \| iex` per member. |
| D0.5 | Aiken **stdlib v4.0.0** (default for compiler 1.1.24), not v2.x as the plan says. | Matches the compiler; plan's import paths (`aiken/collection/list`, `cardano/assets`, `aiken/crypto`) are the post-v2 layout. If plan code breaks in Phase 1, fall back to v2.2.1 and log it. | stdlib v2.2.1. |
| D0.6 | Aiken project created as `jobsafe/contracts` in `contracts/aiken`; template placeholder validator removed; its CI moved to root `.github/workflows/aiken.yml` (`fmt --check`, `check -D`, `build`). | Green CI from day one; nested `.github` folders don't run. | Keep template CI in sub-folder (never runs). |
| D0.7 | Midnight proof server pinned to **`midnightntwrk/proof-server:9.0.2`** (latest stable; 10.0.0 is still RC). Override with `PROOF_SERVER_TAG`. | Reproducible; RC tags may break. Must match the Compact compiler version — re-check the compatibility matrix in Phase 3. | `latest` / `10.0.0-rc.1`. |
| D0.8 | Compact compiler on Windows: **not native**. Run it in **WSL Ubuntu** or a Linux Docker container — choose in Phase 3. No WSL Ubuntu distro is installed on the lead machine yet. | Midnight docs: Windows unsupported natively. | — |
| D0.9 | `docker-compose.yml` starts with only `proof-server`; `backend`, `ai-bot`, `frontend` services added in their phases. | Compose stays runnable at every commit. | All four services now with empty Dockerfiles. |
| D0.10 | Secrets: `.env` and `.env.*` (except `.env.example`), `*.mnemonic`, `*.skey`, `*.key`, `*.pem`, `secrets/` are git-ignored. | Plan rule: never commit seeds/keys. | — |
| D0.11 | **One branch per phase** (`phase-0-setup`, `phase-1-contracts`, `phase-2-backend`, `phase-3-midnight`, `phase-4-ai-bot`, `phase-5-frontend`, `phase-6-integration`, `phase-7-submission`, `phase-8-finale`), each cut from the latest `main` and merged into `main` only after that phase is approved. `main` starts with an empty "Initial commit". | Each phase stays isolated and reviewable; `main` always holds approved work only. | Commit everything straight to `main`. |
| D0.12 | Midnight network = **Preprod** (`MIDNIGHT_NETWORK=preprod`). Midnight's test networks are now Preprod and Preview; "testnet" in the plan means Preprod. | Matches Cardano Preprod; tNIGHT faucet available. | Preview. |
| D0.13 | Midnight versions follow the docs' tested set (4 Dec 2026): **Compact 0.37.0, Midnight.js 6.0.0, proof server 9.0.2**. The plan says Midnight.js v5. | Mixing versions breaks proofs; the docs require matching versions. | Midnight.js v5. |
| D0.14 | `SLBFE_PKH` comes from the wallet's **public address** via `node scripts/pkh.mjs addr_test1…` (no dependencies; tested against the CIP-19 vector). | Nobody has to paste the recovery phrase into a tool to get the key hash. | Derive from the mnemonic with Mesh. |
| D0.15 | One demo registry in `scripts/seed-data.json` with **fictional** agencies and `JS-LIC-*` / `JOB-2026-*` IDs. Used by both the seed script (Phase 2) and the AI fixtures (Phase 4). | Bot verdicts and on-chain data line up in the demo; fictional names avoid implicating real agencies. | Real agency names and licence numbers. |
| D0.16 | AI fixtures: **23 synthetic ads** (10 en, 7 si, 6 ta) with expected fields and verdicts, checked against the plan's verdict rule. Real ads go in `ai-bot/fixtures/raw/` only after personal data is removed. Sinhala and Tamil text needs a native-speaker check. | Gives a measurable eval now; real screenshots need a human to collect and anonymise. | Wait for real ads before building the eval. |

## Phase 1 — Cardano contracts (Fri 11 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D1.1 | **Phases reach `main` only through a pull request that the user merges.** Claude never merges into `main`. (Phase 0 was merged directly before this rule.) | User keeps final control of `main`. | Merge after verbal approval. |
| D1.2 | Plan validators kept as written, with one hardening change: the "one escrow input" check compares the **payment credential (script hash)**, not the full address. | Two inputs at the same script with different stake keys would otherwise pass as "single input" (double satisfaction). Covered by a test. | Full-address comparison as in the plan. |
| D1.3 | stdlib **v4.0.0** works with the plan's code unchanged, so the v2.2.1 fallback from D0.5 is not needed. | All imports exist with the same signatures. | — |
| D1.4 | Token asset name = the **record id as-is** (e.g. `JOB-2026-001`, `JS-LIC-1001`, max 32 bytes). The plan mixes `stringToHex(refId)` for minting with `"JOB_" + id` for lookup; Phase 2 must use the plain id for both. | Ids already differ by prefix; one rule avoids lookup bugs. | `JOB_` / `LIC_` prefixes. |
| D1.5 | Tests live **inline in each validator file** (26 in total). | Aiken can't import a validator from another module. | Separate `*_test.ak` files. |
| D1.6 | Preprod deployment happens in Phase 2 via the seed script. Phase 1 ships the compiled `plutus.json` (committed). No reference scripts yet: escrow is 1.5 KB, fine to include in each transaction. | Script addresses depend on `SLBFE_PKH`, which needs the shared SLBFE wallet first. | Deploy unparameterised scripts now. |
| D1.7 | `Refund` needs the transaction's validity start to be **strictly after** `deadline`; a refund at exactly the deadline fails. | Matches `interval.is_entirely_after`; no ambiguity at the boundary. | Allow at the deadline. |

## Phase 2 — Backend and transaction builders (Fri 11 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D2.1 | Added a **UI design plan to Phase 5** of `JobSafe-Plan.md`: principles, tokens, components, wireframes, glossary, timing. Mockups Sat AM in parallel; build in demo order. | Requested; lets role D start designing before the API is finished. | Design while coding in Phase 5. |
| D2.2 | **Mesh SDK 2.0.1**, Express 5, zod 4, TypeScript 7, vitest 5. Plan code ported to Mesh 2; the API is the same for everything we use. | Current versions; Mesh 2 evaluates Plutus scripts locally. | Mesh 1.x. |
| D2.3 | Scripts are evaluated **locally** (Mesh 2 default, Scalus), not through Blockfrost's evaluate endpoint. | Fewer Blockfrost calls; same evaluation runs in the tests. | `evaluator: BlockfrostProvider`. |
| D2.4 | **Offline end-to-end tests:** throwaway in-memory wallets + `OfflineFetcher` + a simulated chain. All transactions are built through the real API and checked by the real Aiken scripts. 58 tests, no keys needed, run in CI (`.github/workflows/backend.yml`). | Proves datum encoding matches Aiken types and the contracts accept our transactions before any Preprod funds exist. | Test only on Preprod. |
| D2.5 | Backend uses **`SUPABASE_SERVICE_ROLE_KEY`** (server only) with RLS on and no policies; the anon key is dropped. The browser talks only to the backend. | With the anon key, the tables would need public write policies. | Anon key + permissive RLS. |
| D2.6 | **In-memory DB fallback** (`DB_PROVIDER=memory`, default when no Supabase). Chain off when `SLBFE_PKH`/Blockfrost are missing: build endpoints return 503, verify/bot fall back to DB statuses. | API, bot mock mode and tests run on a fresh clone with an empty `.env`. | Hard-fail without keys. |
| D2.7 | **Chain is the source of truth**: escrow builders read the live escrow datum from chain; verify reads the registry datum and recomputes the details hash from the DB (`Tampered` on mismatch). The DB stage is only a cache updated by `/api/tx/submitted`. | A spoofed `/tx/submitted` call can't change what users see as verified. | Trust DB statuses. |
| D2.8 | Verify/bot chain lookups cached **20 s** per record; cleared on `/api/tx/submitted`. | Plan says "cached"; keeps Blockfrost usage low during the demo. | No cache. |
| D2.9 | Added `job_orders.fee_lovelace` (demo escrow amount, default 10 test ADA; `fee_cap` stays LKR from the ad) and `escrows.worker_address`, `agencies.details_json/details_hash`. Escrow stages: Pending → Funded → VisaIssued → Departed / Refunded / Resolved. | The plan had no LKR→ADA mapping; refunds/resolves need the worker's address; licences need tamper evidence too. | Convert LKR to ADA. |
| D2.10 | **Seed = API client.** `scripts/seed-preprod.ts` calls the running backend exactly like the frontend and signs with accounts of the shared test wallet: 0 = SLBFE, 1 = Blue Lotus, 2 = Golden Gate, 3 = demo worker. It creates 2 licences (one suspended), 3 job orders (2 approved), one escrow past its deadline (refund demo) and one at VisaIssued (departure demo). | Exercises the real build endpoints (Phase 2 exit criterion); the demo worker is the same Lace wallet, account 3. | Seed writing directly to chain + DB. |
| D2.11 | Escrow `deadline` accepted as given, including in the past; the escrow only ever holds the worker's own money, and release still needs SLBFE. Fee ≥ 10 ADA enforced. | The seed needs an already-expired escrow for the refund demo. | Reject past deadlines. |
| D2.12 | pnpm's supply-chain policy (packages must be at least one day old) is kept on; `@types/node` is pinned to **24.19.4** through `overrides`. | A fresh transitive `@types/node` broke installs; keeping the policy protects against compromised fresh releases. | Disable the policy. |
| D2.13 | `docker-compose` backend service deferred to Phase 6, when all services exist and can be tested together. | Docker Desktop was down; compose must be verified, not guessed. | Untested Dockerfile now. |

## Phase 3 — Midnight complaints (Fri 11 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D3.1 | Compact compiler **0.37.0 runs in Docker** (`contracts/midnight/docker/Dockerfile`, official static Linux binary from the GitHub release); `pnpm --filter @jobsafe/midnight compact` wraps it. | No native Windows build and no WSL Ubuntu on the lead machine; Docker works the same on every OS and in CI. | Install Ubuntu in WSL on every Windows laptop. |
| D3.2 | Versions per Midnight's support matrix (Preprod, 4 Dec 2026): compact-runtime **0.22.0**, Midnight.js **6.0.0** under the new **`@midnightntwrk/`** npm scope, wallet SDK 2.0.1, proof server 9.0.2. Corrects D0.13 (Midnight.js 6 exists, but not under the old `@midnight-ntwrk/` scope, where 5.0.1 is the latest). | The matrix says Midnight.js 5 with a 0.37 artifact fails (`EraMismatchError`). | Midnight.js 5.0.1. |
| D3.3 | **The complaint is bound to the agency.** Commitment = `H(inner, agencyId)`, where `inner = H(secret, escrowId)` comes from the browser and SLBFE adds the agency itself in `register`. The plan's `H(secret, escrowId)` let a worker with one escrow complain about *any* agency. | Matches the goal "I really used an escrow with **this** agency"; SLBFE still never learns the secret or the nullifier. | Plan commitment `H(sk, escrowId)`. |
| D3.4 | `fileComplaint` asserts **`path.leaf == commitment`** before checking the Merkle root. | Without it, any registered leaf's path proves membership for anyone (the plan pseudocode missed this). | — |
| D3.5 | **Domain-separated hashes** (`jobsafe:inner`, `:commit`, `:null`, `:admin`) via `pad(32, …)`. | Stops a value from one role being reused as another (e.g. a commitment as a nullifier). | Plain hashes. |
| D3.6 | Admin = `adminKeyOf(secret)` passed to the **constructor**; the admin secret is a private witness (`MIDNIGHT_ADMIN_SECRET`, `.env` only). Added `addAgency` so new agencies show "0 complaints" on-chain. | Constructor args are simpler than a witness at deploy time. | Admin key from a witness in the constructor. |
| D3.7 | **Proving keys git-ignored (54 MB)**; verified **deterministic** (two full compiles give identical hashes). Generated TS + zkir are committed; CI recompiles in full and fails if they are stale. | Everyone regenerates the exact keys matching the deployed contract; no large files in git. | Commit keys / Git LFS. |
| D3.8 | Tests run the compiled contract in a **local simulator** (`test/simulator.ts`, compact-runtime 0.22, no proofs): 9 tests, including the plan's 3. | Fast and runs in CI; proofs are tested by the Preprod `smoke` command. | Only testing on Preprod. |
| D3.9 | Preprod tooling = **`scripts/cli.ts`** using `@midnightntwrk/testkit-js` (`PreprodTestEnvironment`, `MidnightWalletProvider`, local proof server on :6300): `admin-key`, `deploy`, `add-agency`, `count`, `smoke`. | testkit-js wires wallet + providers for Preprod in a few lines. | Hand-built wallet-sdk facade. |
| D3.10 | Backend: `escrows.commitment` now stores **`inner`**; added `escrows.midnight_tx` and `/api/tx/submitted` kind `midnight_register`, so the SLBFE portal can list escrows still to register. | Phase 5 needs it to drive the "Midnight registrations" tab. | Track it in the frontend only. |
| D3.11 | Known limit: the worker's complaint transaction pays DUST from their own Midnight wallet; fee-payer privacy depends on Midnight's shielded DUST, not on our contract. | Out of scope for the hackathon; stated openly. | Relayer that pays fees. |

## Fixes between phases

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| F1 | **Koios replaces Blockfrost** as the Cardano Preprod data provider (`CHAIN_PROVIDER=koios`, default; Mesh `KoiosProvider`; optional `KOIOS_API_TOKEN`). Blockfrost stays selectable for existing accounts. | Found during setup (11 Dec): Blockfrost no longer accepts new accounts and its Preprod API ends 30 Dec 2026. Koios is free, needs no sign-up, and passed a live check on Preprod (protocol params, latest block, address UTxOs). | Maestro or another provider that needs a sign-up. |
| F2 | `schema.sql` **grants table access to `service_role` only**. The Supabase project was created with "Grant API access to new tables" **off** and "RLS on new tables" **on**. | New Supabase projects don't expose tables to the Data API automatically; only the backend's server key needs access. | Auto-grant to anon/authenticated. |

## Phase 4 — AI bot (Sun 13 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D4.1 | **The AI only extracts; the backend decides.** The ad is treated as untrusted text, and output is limited to a fixed schema. | An ad can't talk its way to ✅: a verdict needs an active licence and job in the registry. | Let the model judge the ad. |
| D4.2 | AI provider = **Gemini** (`gemini-3.1-flash-lite`, low thinking, JSON schema output, official Python SDK), chosen with `AI_PROVIDER=gemini`. Claude (`claude-opus-5-5`) is built in as a second option. `AI_MODEL` overrides the model. | Team's choice, confirmed by a test: 23/23 verdicts on text and 23/23 on picture versions of the same ads, three runs in a row, no bad ad shown as ✅, about 1.5–2 s each. `gemini-3.8-flash` scored the same, but slower and at a higher price. Free-tier data may be used by Google, so a real launch needs the paid tier. | `gemini-3.8-flash`; a separate OCR step plus a text model. |
| D4.3 | `AI_PROVIDER=mock` is a real **offline rule reader**, not the plan's two canned answers. `real.json` / `fake.json` removed. | The plan's mock answered ✅ to any ad without the word "urgent". A judge could paste a scam and see "verified". | Canned answers. |
| D4.4 | **Failures never give a verdict.** Backend down, AI down on a picture, or an unreadable file → "don't pay yet". A picture is never judged by its caption. | A wrong ✅ costs a worker their savings. | Best guess. |
| D4.5 | `/api/bot/check` and `/api/verify/job` also return **`reason_codes`**. The bot translates codes; a test fails if a code has no si/ta text. | English sentences can't be matched reliably; the web app needs the same codes in Phase 5. | Translate in the backend. |
| D4.6 | HIGH_RISK replies also list the ad's **red flags** (the plan returned only "licence not active"). Verdicts are unchanged. | People learn what to look for. | Plan's single reason. |
| D4.7 | **`pnpm demo:backend`**: in-memory registry from `seed-data.json`, chain off, no keys. | The bot, eval and web app can be tried on a fresh clone. | Require Supabase and a funded wallet to try anything. |
| D4.8 | Python **3.12 with uv** (locked). Telegram by **long polling**. Small FastAPI service (`POST /check`) for demos without Telegram, local only. | No public URL or Python setup needed. | Webhook; pip + venv. |
| D4.9 | Hotline **1989** confirmed as SLBFE's (checked 13 Dec 2026). | The plan asked to verify it. | — |
| D4.10 | Known limit: ✅ proves the **job**, not the **sender**; a scammer can copy a real licence number. The ✅ reply therefore says to pay only through the escrow link. | Escrow pays the licensed agency's own key, so a copied number earns a scammer nothing. | Match agency names (fails on translated names). |
| D4.11 | Seed script: an **empty `KOIOS_API_TOKEN` is treated as no token**. | Koios got a blank login and the wallet looked empty, so seeding failed. | — |
| D4.12 | **Any prompt change must be re-tested with `pnpm eval:bot`.** Licence and job codes are also cleaned in code ("SLBFE JS-LIC-1001" → "JS-LIC-1001"). | One reworded line in the prompt dropped accuracy from 23/23 to 17/23 because the model started shortening licence numbers. | Trust the prompt. |

## Phase 5 — Web app (Sun 13 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D5.1 | **No Cardano library in the browser.** The app talks to Lace through plain CIP-30; the backend decodes the wallet's raw data and merges its signature (`/api/tx/assemble`). | The first page is about 110 KB compressed, so it opens fast on a cheap phone. Mesh in the browser adds megabytes of WebAssembly. | `@meshsdk/react` from the plan. |
| D5.2 | **"Done" means confirmed by the network** (`/api/tx/:hash/status` is polled), not just sent. After sending, the button is removed until then. | No false success, and nobody pays twice by pressing again. | Show "Done" right after sending. |
| D5.3 | The **escrow id is made in the browser**. | The anonymous-report commitment is computed over it before the payment is built. | Ask the backend for an id first. |
| D5.4 | The worker's secret is stored in **this browser only** (`localStorage`), saved before paying. The hash uses the browser's own SHA-256; a test compares it with the Midnight contract. | Neither SLBFE nor the backend can link a report to a payment. Cost: a worker who changes phone cannot report. The app says so. | Back up the secret on the server (breaks anonymity). |
| D5.5 | *(replaced by D6.1)* **SLBFE registers payments for anonymous reports with a command** (`pnpm midnight register-pending`), not in the browser. The portal tab shows the status. | The SLBFE admin secret never enters a web page. | Admin wallet in the browser, as in the plan. |
| D5.6 | **A complaint needs a Midnight transaction id, and each id counts once.** | Before, anyone could call the API and raise an agency's count. Still open: the backend does not yet check the id on Midnight (Phase 6, once the contract is deployed). | Accept text alone. |
| D5.7 | `/`, `/verify` and `/worker` are in **English, Sinhala and Tamil**; the agency and SLBFE desks are in English only. | Job seekers need their own language; desk staff work in English. A test checks that all three languages have every text. | Translate everything. |
| D5.8 | `/api` goes through the web server (**same origin**); runtime settings come from `/api/config`. | No CORS and no rebuild when the contract address changes. | `VITE_` variables for each setting. |
| D5.9 | Fonts are **bundled**, not loaded from Google. | Works offline at the venue and sends no visitor data to Google. | Google Fonts link. |

## Phase 6 — Integration (Sun 13 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D6.1 | **SLBFE deploys the Midnight contract and registers payments from `/slbfe` through Lace**, not with a command. Lace also gives the app its Midnight servers. | Midnight closed its own Preprod servers (indexer 9 Oct, node 18 Nov). The replacement, Blockfrost, needs a key and takes no new accounts since 1 Dec. Lace has its own connection. | Command line with a Blockfrost key (kept for teams that have one). |
| D6.2 | The **SLBFE admin key is made and kept in the office browser** (`localStorage`), with a button to copy a backup. Only its hash is on Midnight. | Needed by D6.1. The key can only switch reports on; it cannot read reports or show who sent them. In production it belongs in an SLBFE signing service. | Key in `.env` and a command (D5.5). |
| D6.3 | The contract's **maintenance key is thrown away** at deploy. | Nobody, not even SLBFE, can change the rules for anonymous reports later. A fix means deploying a new contract. | Keep the key. |
| D6.4 | The full report flow is tested on a **private Midnight network in Docker** (node 2.1.101, indexer 4.4.101) with the toolkit's wallet in place of Lace. | Found two bugs without waiting hours for Lace to sync: the library's `fetch` call fails in browsers, and Git on Windows changed line endings so checksums did not match (`.gitattributes`). | Test only on Preprod. |
| D6.5 | The backend still **cannot check a report's Midnight id** (D5.6). Instead SLBFE can **compare the counts with the contract's own counter** (read through Lace). The verdict (✅ / ⚠️) never uses the count. | Every public Midnight Preprod server needs a key, and new Blockfrost accounts are closed. | Run our own Midnight node and indexer (hours to sync). |
| D6.6 | **One `docker compose up --build` starts everything**, also without `.env` (sample data, no bot). Each container gets only the settings it needs: recovery phrases and admin keys go to none. | Judges can try it in minutes. | Development servers only. |
| D6.7 | **`pnpm e2e` runs the demo on real Preprod** and reads the payments back from the chain. It also tries two things that must be refused: a worker recording a visa, and a refund before the deadline. | Repeatable before the finale without clicking. | Manual checklist only. |

## Phase 7 — Documents and first real Lace tests (Mon 14 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D7.1 | The README lists **what is not done yet**, and marks what was tested with a stand-in wallet. | Judges can trust the rest of it. | Leave the gaps out. |
| D7.2 | Collateral is asked for in the **CIP-30 encoding**, then without an amount, then found as a plain 5 ADA coin. | Lace refuses a plain number; wallets differ. Found in the first test with the real Lace. | Support Lace only. |
| D7.4 | **Nobody has to set collateral by hand.** If the wallet offers none, a normal coin is used, with at most 5 ADA at stake; the transaction returns the rest. | Lace could not set it for a wallet with one big coin, and a job seeker should never see the word. Confirmed on Preprod. | Explain the Lace menu. |
| D7.3 | The payment page has a **test option: a deadline that has already passed**. | Anyone can try the refund in a minute instead of waiting 14 days. It must go before real use. | Seeded payments only (they belong to the test wallet). |

## New look, sign-in and activity log (Mon 14 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D7.5 | **New design for the whole web app**, approved first as a mock-up: dark green, ochre and white, Public Sans, Lucide icons, no emojis. The line pattern is our own drawing, like on a permit, not a copy of an official seal. Tailwind knows only these colours. | The old look was not good enough for a government service. | Polish the old pages. |
| D7.6 | **Officers and agencies sign in with their wallet** (they sign a one-time message). Job seekers need no account. | No passwords to steal, and the same key already signs on-chain. | Username and password; national digital ID (needs government access). |
| D7.7 | The signing key is **compared with the address ourselves**, not only by the library. | The library accepts the address's stake key too, so a made-up address with SLBFE's payment key would have opened the officer desk. | Trust the library's answer. |
| D7.8 | Sessions are **signed cookies for 8 hours**, with no session table. `SESSION_SECRET` is optional. | Nothing new to store; works on a fresh clone. | Sessions in the database (needed later to end one session early). |
| D7.9 | SLBFE can **reject a job with a reason**, stored off-chain. | An unsigned job is already "not approved" on-chain, so a transaction would only cost money. | A "Rejected" token. |
| D7.10 | **Activity log with a hash chain**: each line carries the hash of the one before, and the database role can't change lines. The public sees SLBFE's on-chain decisions on `/record`. | A government system must be able to show who decided what. | A plain log table. |
| D7.11 | The server records a step only for a **transaction it built itself**, and a refund only when the money has left the contract. | Before, anybody could tell the server that a payment was refunded. | Trust the browser. |
| D7.12 | Without keys (fresh clone), the desks open with **one click as a sample officer or agency**. It is off as soon as `SLBFE_PKH` is set. | Judges can look around without a wallet. | Screenshots only. |
| D7.13 | **Two officers signing together** and a key for each officer stay on the roadmap. | It changes the Cardano contracts, which is too risky on submission day. | Rush it in. |
| D7.14 | **The menu shows only your own page**: nobody signed in = "Check a job" and "Sign in". Workers sign in by connecting a wallet, staff by also signing a message. | The desks are nobody else's business, and a job seeker sees one clear thing to do. | Show all pages and lock them. |
| D7.15 | The fee is explained with **three still pictures in rupees**, not moving coins. | In the team review, the animation was hard to understand. | Keep the animation. |
| D7.16 | The web app **gives the Midnight libraries a `Buffer`** (`frontend/src/lib/buffer.ts`). | With the real Lace, Deploy failed with "Buffer is not defined". Lace gives its keys as `mn_shield-cpk_…` addresses and the library needs Node's `Buffer` to read them. Our stand-in gave plain hex, so the test never reached that code. The stand-in now answers like Lace. | Convert the addresses ourselves (other library code needs `Buffer` too). |
