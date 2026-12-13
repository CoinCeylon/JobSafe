# Architecture

How JobSafe works inside. Every choice and its reason is in [DECISIONS.md](../DECISIONS.md).

## Parts

| Part | Built with | Job |
|---|---|---|
| `frontend` | React, Vite, Tailwind | Pages for job seekers (3 languages), agencies and SLBFE. Asks the wallet to sign |
| `backend` | Node, TypeScript, Mesh | Prepares unsigned transactions, reads the chain, decides ✅ 🟡 ⚠️. Holds no wallet keys |
| `ai-bot` | Python, FastAPI | Telegram bot. The AI turns an ad into fields; the backend decides |
| `contracts/aiken` | Aiken, Plutus V3 | Licence and job tokens, registry, fee escrow |
| `contracts/midnight` | Compact | Anonymous reports |
| Supabase | Postgres | A copy of chain data for speed, plus report texts. For records on-chain, the chain wins |

## 1. Approving a job

```mermaid
sequenceDiagram
  participant Ag as Agency
  participant App as JobSafe
  participant SL as SLBFE wallet
  participant CH as Cardano
  Ag->>App: Sends job (employer, country, salary, highest fee)
  SL->>App: Presses "Approve job"
  App-->>SL: Unsigned transaction
  SL->>CH: Signs: one token for this job, placed in the registry
  App-->>Ag: QR poster
```

- Each licence and each job is **one token**. Only SLBFE's key can create it.
- The token sits in the **registry contract** with its status: Active, Suspended or Revoked. Only SLBFE can change the status, and the token can never leave the registry.
- The record holds a **hash of the job details**. If someone changes the salary in our database, the hash no longer matches and the page stops showing ✅.

## 2. Paying the fee

```mermaid
stateDiagram-v2
  [*] --> Locked: worker pays
  Locked --> VisaIssued: SLBFE records the visa<br/>30% to the agency
  VisaIssued --> Departed: SLBFE records the departure<br/>the rest to the agency
  Locked --> Refunded: deadline passed<br/>worker takes it back
  VisaIssued --> Refunded: deadline passed<br/>worker takes back the rest
  Locked --> Settled: SLBFE settles a dispute
  VisaIssued --> Settled: SLBFE settles a dispute
```

| Step | Who signs | The contract checks |
|---|---|---|
| Record visa | SLBFE | The agency gets its 30%, the rest stays locked, nothing else changes |
| Record departure | SLBFE | The visa was recorded, and the agency gets everything left |
| Refund | Worker | The deadline has passed, and the worker gets everything left |
| Settle a dispute | SLBFE | The two shares add up to everything locked. Money can go only to this worker and this agency |

A transaction can spend only one escrow at a time, so one payout can't be counted for two payments.

## 3. Checking an ad

```mermaid
sequenceDiagram
  participant U as User
  participant B as Telegram bot
  participant AI as AI model
  participant BE as Backend
  participant CH as Cardano
  U->>B: Ad or screenshot
  B->>AI: Read the fields
  AI-->>B: Licence, job number, salary, fee, warning signs
  B->>BE: Check these fields
  BE->>CH: Read the registry
  BE-->>B: Verdict and reasons
  B-->>U: Answer in Sinhala, Tamil or English
```

| Verdict | When |
|---|---|
| ⚠️ HIGH RISK | The licence is missing, unknown or not active |
| 🟡 CAREFUL | The agency is real, but this job isn't approved, a detail differs (country, salary, fee), or the ad has a warning sign |
| ✅ VERIFIED | Licence and job are active, the details match, and there are no warning signs |

The website and the bot use the same rule (`backend/src/verdict.ts`). If the registry or the AI can't be reached, the bot says "don't pay anything yet".

## 4. Reporting without a name

```mermaid
sequenceDiagram
  participant W as Worker's browser
  participant SL as SLBFE (Lace)
  participant MN as Midnight
  participant BE as Backend
  Note over W: When paying: makes a secret,<br/>keeps it on this device
  W->>BE: Sends only a scrambled code made from the secret
  SL->>MN: "This code belongs to a real payment to agency X"
  Note over W: Later
  W->>MN: Proof: "I know a secret behind one of the codes<br/>for agency X, and I haven't reported it before"
  MN-->>MN: Counter for agency X + 1
  W->>BE: Report text and transaction id, no name
```

- **SLBFE can't link a report to a payment.** It only ever sees the scrambled code.
- **One report per worker and agency.** The proof includes a one-time code that is always the same for this worker and agency. A second try is refused.
- Lace makes the proof and pays the Midnight fee. It also gives the app its connection to Midnight.

## What we trust, and known limits

| Limit | Effect | Plan |
|---|---|---|
| One SLBFE key | Whoever holds it can approve, suspend and settle disputes | 2-of-3 officers |
| SLBFE says when a visa or departure happened | A false entry would pay the agency too early. The entry is public | Link to SLBFE's departure records |
| Few payments to an agency | If only one worker paid, a report can only be from them | Allow reports only after enough payments |
| Report text | A worker could write something that identifies them. The form warns about it | Check the text before saving |
| The server can't look up Midnight | It can't check a report's transaction id itself. SLBFE compares the counts with Midnight's own counter. The ✅ or ⚠️ never uses this count | Own Midnight indexer |
| Secret kept in one browser | A worker who changes phone can't report | Backup by the worker |
| A copied licence number | A scammer can copy real numbers into a fake ad | The ✅ answer says to pay only through JobSafe |
| Test ADA | Its price moves, so it isn't right for real fees | LKR stablecoin, or a bank that follows the contract |

## Privacy

- No names, NIC or passport numbers go on any chain.
- Phone numbers found in ads are not saved.
- Sri Lanka's Personal Data Protection Act applies from 1 January 2027 ([Daily FT](https://www.ft.lk/front-page/Data-protection-compliance-regime-takes-effect-on-1-Jan-2027/44-795776)). A real pilot needs a data protection review first.
