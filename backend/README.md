# JobSafe backend (Node + Express + Mesh SDK 2)

Reads the chain, **builds unsigned transactions**, checks sign-ins, keeps the activity log, and stores off-chain details. It never signs: every signature happens in a browser wallet (or in the seed script with the test wallet).

## Run

```powershell
pnpm install
```

```powershell
pnpm dev:backend
```

It runs on `http://localhost:4000`. For sample data with no keys, use `pnpm demo:backend` (in-memory, chain off). With an empty `.env` it starts with an in-memory store and the chain switched off; build and verify endpoints then return `503` or fall back to database statuses.

| `.env` | Effect |
|---|---|
| `SLBFE_PKH` | Chain on: Preprod reads and transaction building via **Koios** (free, no key; `KOIOS_API_TOKEN` optional) |
| `CHAIN_PROVIDER=blockfrost` + `BLOCKFROST_PROJECT_ID` | Use Blockfrost instead (existing accounts only) |
| `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` | Persistent database (run `src/db/schema.sql` once; for a database made before 14 Dec 2026 also `src/db/002-sign-in-and-activity.sql`) |
| `SESSION_SECRET` | Signs the sign-in cookies. Empty = random at every start |

Seed Preprod (needs `SLBFE_PKH` and `SLBFE_TEST_MNEMONIC`, with the backend running):

```powershell
pnpm seed
```

## Tests

```powershell
pnpm test:backend
```

73 tests, fully offline. The real Aiken scripts from `contracts/aiken/plutus.json` are evaluated locally by Mesh (Scalus), using throwaway in-memory wallets:
- `chain.test.ts`: every transaction builder, plus script rejections (departure before visa, wrong SLBFE key).
- `api.test.ts`: sign-in and who may do what (also forged sessions and a made-up address), then the full HTTP flow on a simulated chain: licences → suspend → job approval → verify → bot → fund → visa → departure → refund → tamper detection → complaints → activity log → offline fallback.
- `verdict.test.ts`: all 23 AI fixtures get their expected verdict; details-hash stability.

## Endpoints

Build endpoints take the wallet state in the body: `{ utxos, changeAddress, collateral }` (raw CIP-30 hex, or Mesh JSON from scripts). They return `{ unsignedTx }`. After signing and submitting, the frontend calls `POST /api/tx/submitted`.

**Who** is checked by the server: SLBFE and Agency need a session cookie from `/api/auth/sign-in`. 401 = sign in first, 403 = signed in as somebody else.

| Method | Endpoint | Who | Returns |
|---|---|---|---|
| POST | `/api/auth/challenge` → `/api/auth/sign-in` | Officer, agency | a message to sign (`address`), then the session (`nonce, signature, key`) |
| GET | `/api/auth/me` | Everyone | `{ session, demo }` |
| POST | `/api/auth/sign-out` | Everyone | ends the session |
| POST | `/api/auth/demo` | Fresh clone only | a sample session (`role`), only while there is no `SLBFE_PKH` |
| GET | `/api/activity` | SLBFE, agency (own lines) | activity log, and `broken_at` if a line was changed |
| GET | `/api/activity/public` | Public | SLBFE's on-chain decisions |
| GET | `/api/complaints` | SLBFE | texts of the anonymous reports |
| GET | `/api/licences` | Public | agencies (payout addresses only for SLBFE) |
| POST | `/api/licences` | SLBFE | unsigned mint tx (`licence_no, name, address, valid_days?`) |
| PATCH | `/api/licences/:no/status` | SLBFE | unsigned registry update tx (`status`) |
| GET | `/api/job-orders?licence_no=&status=` | Public | decided jobs; agencies also see their own waiting and rejected ones, SLBFE sees all |
| POST | `/api/job-orders` | Agency | job order (Pending) |
| POST | `/api/job-orders/:id/approve` | SLBFE | unsigned mint tx |
| POST | `/api/job-orders/:id/reject` | SLBFE | the rejected job (`reason`, shown to the agency) |
| GET | `/api/verify/job/:id` | Public | verdict, reasons, job, licence, complaints, `advanced` (chain proof + Cardanoscan links) |
| GET | `/api/verify/licence/:no` | Public | licence status from chain |
| GET | `/api/escrows` · `?worker_pkh=` · `/api/escrows/:id` | SLBFE all, agency its own · Worker | escrows, tx history, `refund_opens_at` |
| POST | `/api/escrows/build-fund` | Worker | unsigned fund tx + `escrow_id` (`job_order_id, escrow_id?, commitment?, deadline?`) |
| POST | `/api/escrows/:id/build-visa` · `build-departure` · `build-resolve` | SLBFE | unsigned tx |
| POST | `/api/escrows/:id/build-refund` | Worker | unsigned tx (after deadline) |
| GET | `/api/config` | Frontend | public facts: `slbfe_pkh`, `midnight_contract`, `telegram_bot` |
| POST | `/api/tx/assemble` | Frontend | `{unsignedTx, witnessSet}` → `signedTx` (CIP-30 wallets return only a signature) |
| GET | `/api/tx/:hash/status` | Frontend | `{confirmed}` from the chain |
| POST | `/api/tx/submitted` | Frontend | records `{kind, id, txHash, action/status}`, only for a transaction this server built |
| POST | `/api/complaints` | Worker | stored complaint + new count |
| GET | `/api/agencies/:no/score` | Public | complaints, escrows, departures, refunds |
| POST | `/api/bot/check` | AI service | verdict + `reason_codes` (stable, the bot translates them) + `reasons` (English) + verify link |

**Source of truth:** statuses come from the chain (registry datum, escrow datum). The database holds job details and a cache. `/verify` recomputes the details hash from the database and compares it with the hash SLBFE signed, so any edit shows up as "Tampered".
