# Demo check (plan, Phase 6)

**Done when all 11 steps pass twice in a row.**

Automatic part, against real Preprod. It needs the test wallet in `.env`, a running backend, and `pnpm dev:ai` for step 2:

```powershell
pnpm e2e
```

| # | Step | `pnpm e2e` | By hand |
|---|---|---|---|
| 1 | Sample licences, jobs and payments on Preprod | `pnpm seed` | |
| 2 | Fake ad → high risk, real ad → approved, with a link | ✔ (AI service) | Forward both to the Telegram bot |
| 3 | Link → verify page → Advanced → explorer | ✔ (API and chain) | Open the link on a phone |
| 4 | Worker pays the fee | ✔ | Pay in Lace |
| 5 | SLBFE switches on anonymous reports | | `/slbfe` → Anonymous reports → Switch on |
| 6 | Visa recorded → agency gets 30% | ✔ amount read from the chain | Confirm in Lace |
| 7 | Departure recorded → agency gets the rest | ✔ amount read from the chain | Confirm in Lace |
| 8 | Past the deadline → "Get my money back" | ✔ amount read from the chain | Confirm in Lace |
| 9 | Worker reports: count +1, second try refused | | `/worker` → Report this agency anonymously |
| 10 | SLBFE suspends the agency → red at once | ✔ (and lifts it again) | Confirm in Lace |
| 11 | Sign-in closes the desks, and the activity log has every step | ✔ | Sign in with Lace as SLBFE |

Also by hand: Lace on the wrong network (clear message), and a cancelled signature (the button comes back).

## Results

| Date | What | Result |
|---|---|---|
| 13 Dec 2026 | `pnpm e2e` on Preprod, twice in a row (app in Docker) | 14 of 14 both times |
| 13 Dec 2026 | Steps 5 and 9 on a private Midnight network, with a stand-in for Lace | Count 1 on Midnight, second report refused |
| 13 Dec 2026 | Fresh clone, no `.env`: `docker compose up --build`, then every README test | All pass, about 3 minutes (Docker images already downloaded) |
| 14 Dec 2026 | Steps 4 and 6 with the real Lace on Preprod | Pass. Found and fixed: the app asked Lace for collateral in the wrong format |
| 14 Dec 2026 | Step 8 with the real Lace on Preprod | Pass |
| 14 Dec 2026 | `pnpm e2e` with sign-in and activity log, on Preprod | 20 of 20 |
| 14 Dec 2026 | Sign in, pay, record visa and departure by clicking through the new pages on Preprod, with a stand-in for Lace | Pass |
| 14 Dec 2026 | `pnpm e2e` on the running app in Docker, with Supabase | 18 of 18. The 2 ad checks were skipped (AI service off) |
| 14 Dec 2026 | Menu and pages: nobody signed in, worker, agency, officer, and an officer whose session ended | Pass, with sample data |
| 14 Dec 2026 | Sign in as SLBFE with the real Lace | Pass, and written in the activity log |
| 14 Dec 2026 | Steps 5 and 9 on a private Midnight network, with a stand-in that gives its addresses in Lace's format | Pass. Found and fixed: the browser has no `Buffer`, which the Midnight library needs to read those addresses |
| 14 Dec 2026 | Step 5 with the real Lace on Midnight Preprod: deploy the contract, switch reports on for two payments | Pass |
| | Step 9 (send the report) on Preprod with Lace | Not done yet |
