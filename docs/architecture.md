# Architecture

How JobSafe works inside. Every choice and its reason is in [DECISIONS.md](../DECISIONS.md).

## Parts

| Part | Built with | Job |
|---|---|---|
| `frontend` | React, Vite, Tailwind | Pages for job seekers and workers (3 languages), agencies and SLBFE. The menu shows only the page that belongs to the person. Asks the wallet to sign |
| `backend` | Node, TypeScript, Mesh | Prepares unsigned transactions, reads the chain, decides the verdict, checks sign-ins, keeps the activity log. Holds no wallet keys |
| `ai-bot` | Python, FastAPI | Telegram bot. The AI turns an ad into fields; the backend decides |
| `contracts/aiken` | Aiken, Plutus V3 | Licence and job tokens, registry, fee escrow |
| `contracts/midnight` | Compact | Anonymous reports |
| Supabase | Postgres | A copy of chain data for speed, plus report texts and the activity log. For records on-chain, the chain wins |

## 1. Approving a job

```mermaid
sequenceDiagram
  participant Ag as Agency
  participant App as JobSafe
  participant SL as SLBFE wallet
  participant CH as Cardano
  Ag->>App: Sends job (employer, country, salary, highest fee)
  SL->>App: Signs in, opens "Review", presses "Approve and sign"
  App-->>SL: Unsigned transaction
  SL->>CH: Signs: one token for this job, placed in the registry
  App-->>Ag: QR poster
```

- SLBFE can also **reject** a job with a reason. The agency sees the reason. Nothing is written on-chain, because a job without SLBFE's signature is already "not approved".
- Each licence and each job is **one token**. Only SLBFE's key can create it.
- The token sits in the **registry contract** with its status: Active, Suspended or Revoked. Only SLBFE can change the status, and the token can never leave the registry.
- The record holds a **hash of the job details**. If someone changes the salary in our database, the hash no longer matches and the page stops showing "Approved".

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

The bot sends these marks. The website uses the same three answers in words, with its own icons and colours. Both use the same rule (`backend/src/verdict.ts`). If the registry or the AI can't be reached, the bot says "don't pay anything yet".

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

## 5. Signing in, and who may do what

Checking a job needs no account. A **worker** is in as soon as their wallet is connected: the app then lists the payments made with that wallet. **Officers and agencies** also sign a message, because their desks show other people's data:

```mermaid
sequenceDiagram
  participant P as Officer or agency
  participant W as Their wallet
  participant BE as Backend
  P->>BE: My address
  BE-->>P: A message with a one-time code (5 minutes)
  P->>W: Sign this text
  W-->>P: Signature (free, nothing goes on-chain)
  P->>BE: Signature
  BE->>BE: Right key? Is it SLBFE's key, or an agency's payout key?
  BE-->>P: Session cookie for 8 hours
```

| | Everybody | Worker's wallet | Agency | SLBFE officer |
|---|---|---|---|---|
| Check a job, public record | yes | yes | yes | yes |
| Pay, take the money back | | own payments | | |
| Send a job order | | | in its own name only | |
| See payments | | own | for its own jobs | all |
| Approve, reject, suspend, record, settle | | | | yes |
| Activity log | SLBFE's decisions that are on-chain | | its own lines | all |

- **A session is not enough.** Approvals and payouts also need the same wallet's signature, and the Cardano contract checks it. A stolen cookie can't move money or approve a job.
- The server checks that the signing key is the one in the address. The library we use also accepts the address's *stake* key, and anyone can join their own stake key to somebody else's payment key. There is a test for that trick (`backend/test/api.test.ts`).
- The cookie can't be read by page scripts (`HttpOnly`) and isn't sent from other sites (`SameSite=Strict`).
- The server believes "I sent this transaction" only for a transaction it built itself, for that record and that step. A refund counts only when the money has left the contract.

**Activity log.** Each line holds who, when, what, the record, a note and the transaction, plus the hash of the line before. The officer desk checks the whole chain each time it opens. The database role may add and read lines, not change them. Officers can save the log as a CSV file for an auditor.

## What we trust, and known limits

| Limit | Effect | Plan |
|---|---|---|
| One SLBFE key | Whoever holds it can approve, suspend and settle disputes | 2-of-3 officers |
| SLBFE says when a visa or departure happened | A false entry would pay the agency too early. The entry is public | Link to SLBFE's departure records |
| Few payments to an agency | If only one worker paid, a report can only be from them | Allow reports only after enough payments |
| Report text | A worker could write something that identifies them. The form warns about it | Check the text before saving |
| The server can't look up Midnight | It can't check a report's transaction id itself. SLBFE compares the counts with Midnight's own counter. The verdict never uses this count | Own Midnight indexer |
| Payments can be looked up by wallet key | Whoever knows a worker's wallet key can list its payments, without a name. The same facts are public on Cardano | Ask workers for the same signature as staff |
| No limit on requests | Somebody could flood a public server | A limit in front of the app |
| A session ends only after 8 hours, or when the server secret changes | One officer can't be signed out from outside. Signing on-chain still needs the wallet | Sessions in the database |
| Secret kept in one browser | A worker who changes phone can't report | Backup by the worker |
| A copied licence number | A scammer can copy real numbers into a fake ad | The "Approved" answer says to pay only through JobSafe |
| Log kept in our database | Somebody with full database access could rewrite the whole log, with new hashes | Put the last hash on Cardano every day |
| Test ADA | Its price moves, so it isn't right for real fees | LKR stablecoin, or a bank that follows the contract |

## Privacy

- No names, NIC or passport numbers go on any chain.
- Phone numbers found in ads are not saved.
- The people who use the site can read this in three languages on `/privacy`.
- Sri Lanka's Personal Data Protection Act applies from 1 January 2027 ([Daily FT](https://www.ft.lk/front-page/Data-protection-compliance-regime-takes-effect-on-1-Jan-2027/44-795776)). A real pilot needs a data protection review first.
