# JobSafe

**JobSafe stops Sri Lankans losing money to fake foreign jobs.** Anyone can check that a job was really approved. The agency fee stays locked until the worker gets the visa and leaves. Workers can report a bad agency without showing who they are.

Built on **Cardano** and **Midnight**, with an **AI bot** that checks job ads in Sinhala, Tamil and English.

> **Demo video:** [VIDEO_LINK_HERE](https://youtu.be/wsVPGhdYbfM?si=WeuGOPRQiIAr2txj)
>
> UniHack 2026 · Team **ByteForce**, NSBM Green University · Test networks only, no real money · A student project, not an official SLBFE service

![The JobSafe home page](docs/img/home.png)

| Check | Check in Sinhala | Not approved |
|---|---|---|
| ![An approved job](docs/img/verify.png) | ![The same page in Sinhala](docs/img/verify-si.png) | ![A job that is not registered](docs/img/unknown.png) |

## Project overview: the problem

- Complaints against **licensed** foreign-employment agencies rose from **1,904 (2023)** to **3,356 (2024)** and **3,459 (2025)**. Between 2020 and 2025, **1,163** licensed agencies were suspended ([The Morning, SLBFE data](https://www.themorning.lk/articles/O34VFBefOjQa07GHdxFZ)).
- SLBFE, the government bureau that licenses these agencies, says **most foreign-job ads on social media are fake** and were never approved ([Hiru News](https://hirunews.lk/en/428087/increase-in-foreign-job-scams-via-social-media)).
- A **fake SLBFE website** asked job seekers for their NIC numbers and personal details ([Daily Mirror](https://www.dailymirror.lk/recomended-news/Fake-website-misuses-Foreign-Bureau-name-to-collect-job-seekers-personal-data/277-351079)).
- Two people were arrested over a scam of nearly **Rs. 200 million** that promised hotel jobs in Europe. The agency reportedly held a valid SLBFE licence ([Ada Derana](https://www.adaderana.lk/news.php?nid=113373)). **A licence alone does not protect the worker's money.**

## Key features

| Problem | Feature | How |
|---|---|---|
| People can't tell real jobs from fake ones | **Check.** SLBFE signs each licence and job. A QR code or job number shows "approved" or a warning, and the person can type the fee they were asked for to see if it is too high | Cardano tokens held in a registry contract |
| People forward ads instead of checking them | **Telegram bot.** Send the ad or a screenshot and get a clear answer in your language: approved, be careful, or high risk | AI reads the ad; fixed rules and the registry decide |
| Fees are paid first and lost | **Pay safely.** The fee is locked: 30% to the agency at visa, the rest at departure. If the worker hasn't left by the deadline, they take back what is still locked | Cardano escrow contract |
| Workers fear revenge if they complain | **Report safely.** Only someone who really paid can report, one report per payment, and nobody can see who it was | Zero-knowledge proof on Midnight |
| Government work must be answerable | **Sign in and activity log.** Officers and agencies sign in with their wallet, no password, and see only their own desk. SLBFE approves a job or rejects it with a reason. Every decision is written down with who and when, and everybody can see SLBFE's decisions on a **public record** page | Signed message checked by the backend; each log line carries the hash of the line before it |

### What each person sees

| Person | How they get in | What they can do |
|---|---|---|
| Anyone | No account | Check a job, check the fee they were asked for, see the public record. In English, Sinhala and Tamil |
| Worker | Connects the wallet they pay with | Pay the fee, follow it, take it back after the deadline, report the agency without a name |
| Agency | Signs in with its wallet | Send job orders, see why one was rejected, print the QR poster, see its own fees |
| SLBFE officer | Signs in with the SLBFE wallet | Approve or reject jobs, suspend an agency, record visa and departure, settle a dispute, read reports, save the activity log |

## Target audience and sustainability: who pays

| Who | What they get | Pays |
|---|---|---|
| Job seekers and families | Check jobs, protected fees, safe reports | Free |
| Licensed agencies | Proof that their ads are real, so they win customers back from scammers | A small badge fee (pilot) |
| SLBFE | Fewer scams, instant suspensions, a public record | Operator, from licensing income |
| Employers, banks, job sites | Automatic checks of jobs and agencies | Pay per check (later) |

**Running cost:** one full payment (lock, visa, departure) cost **0.70 test ADA** in network fees, measured on Preprod. The rest is ordinary hosting.

**Getting adopted:** JobSafe can start with a few volunteer agencies, before any government decision. SLBFE joins in a later pilot, and licence renewal is the natural moment to make it standard. Details, assumptions and risks: [docs/adoption-brief.md](docs/adoption-brief.md).

## Why Cardano and Midnight

- **Why not a normal SLBFE database?** Scammers already copy SLBFE's website. A signature on Cardano can be checked without trusting any website, ours included.
- **Why Cardano for the fee?** After the deadline the worker takes the money back with their own wallet, without asking the agency or us. SLBFE can settle a dispute, but the contract only lets the money go to the worker or the agency, never to SLBFE or JobSafe.
- **Why Midnight for reports?** A public chain would show who complained. Midnight proves "the sender really paid this agency, and this payment has not been used for a report before" without showing who.
- **Why AI?** Scam ads are messy pictures in three languages. The AI only *reads* the ad. It never decides, so an ad that says "this job is verified" changes nothing.

## Technical overview

```mermaid
flowchart LR
  W[Job seeker] & A[Agency] & S[SLBFE officer] --> FE[Web app<br/>React]
  T[Telegram user] --> BOT[AI bot<br/>Python]
  BOT --> BE
  FE --> BE[Backend<br/>Node + Mesh]
  BE --> DB[(Supabase)]
  BE -- reads via Koios --> CH
  FE -- signed in the user's wallet --> CH
  FE -- proof made through Lace --> MN
  subgraph CH[Cardano Preprod]
    TOK[Licence and job tokens]
    REG[Registry]
    ESC[Fee escrow]
  end
  subgraph MN[Midnight]
    CMP[Anonymous reports]
  end
```

The backend only **prepares** transactions. Every signature is made in the user's own wallet. Signing in opens a desk, but it is never enough to approve a job or move money: the contracts still ask for the wallet's signature. Step-by-step flows and contract rules: [docs/architecture.md](docs/architecture.md). Every design decision and its reason: [DECISIONS.md](DECISIONS.md).

| The SLBFE officer desk | The activity log |
|---|---|
| ![Fee payments on the officer desk](docs/img/slbfe.png) | ![Who did what, with the proof on Cardano](docs/img/activity.png) |

## Setup: try it in one command

You need only [Docker](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/CoinCeylon/JobSafe.git
cd JobSafe
docker compose up --build
```

| Open | What you see |
|---|---|
| <http://localhost:5173/verify/JOB-2026-001> | An approved job |
| <http://localhost:5173/verify/JOB-2026-999> | A job nobody approved |
| <http://localhost:5173/verify/JOB-2026-001?lang=si> | The same page in Sinhala (`ta` for Tamil) |
| <http://localhost:5173/sign-in> | Choose **Officer or agency**, then press **SLBFE officer** or **Agency** to look around without a wallet |
| <http://localhost:8000/docs> | The ad checker: open `POST /check`, then **Try it out** |

This uses made-up sample data and needs no keys. Nothing is on-chain in this mode.

## Setup: run it on Preprod

1. Copy `.env.example` to `.env` and fill it in. Guide: [docs/phase0-setup-guide.md](docs/phase0-setup-guide.md). Never commit `.env`.

   | Setting | For |
   |---|---|
   | `SLBFE_PKH` | Key hash of the wallet that acts as SLBFE. Turns the chain on |
   | `SLBFE_TEST_MNEMONIC` | Test wallet for the sample data and the demo test. **Test funds only** |
   | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Database ([tables](backend/README.md)). Empty = kept in memory |
   | `SESSION_SECRET` | Optional. 32 characters or more. Empty = people sign in again after a restart |
   | `TELEGRAM_BOT_TOKEN` | Starts the Telegram bot |
   | `AI_PROVIDER`, `AI_API_KEY` | `gemini` or `anthropic` to read pictures. `mock` works without a key, for text ads only |
   | `MIDNIGHT_CONTRACT_ADDRESS` | Shown on the SLBFE desk after **Deploy contract** |

2. Start everything, then add the sample licences, jobs and payments. This needs [Node 24](https://nodejs.org) and [pnpm](https://pnpm.io):

   ```bash
   docker compose up --build -d
   pnpm install
   pnpm seed
   ```

3. Optional, for anonymous reports: `pnpm --filter @jobsafe/midnight compact` builds the proof files (54 MB). Then follow [frontend/README.md](frontend/README.md#anonymous-reports).

To sign in the browser, use a Cardano wallet with the CIP-30 standard, such as [Lace](https://www.lace.io), set to **Preprod**. The sample data uses four accounts of the one test wallet, so you can open every desk by switching the account in Lace:

| Account | Signs in as |
|---|---|
| 0 | SLBFE officer |
| 1 | Agency Blue Lotus (active) |
| 2 | Agency Golden Gate (suspended) |
| 3 | Worker with sample payments |

For development without Docker, see the READMEs in [backend](backend/README.md), [frontend](frontend/README.md), [ai-bot](ai-bot/README.md), [contracts/aiken](contracts/aiken/README.md) and [contracts/midnight](contracts/midnight/README.md).

## Live on Cardano Preprod

| What | Link |
|---|---|
| Fee escrow contract | [`addr_test1wr8pl8cz…f7sm46`](https://preprod.cardanoscan.io/address/addr_test1wr8pl8cz6shu02gnuvnpu5jn4xkzh39vvr7y7tselljpurcf7sm46) |
| Registry contract | [`addr_test1wrr56wn2…wvvr0l`](https://preprod.cardanoscan.io/address/addr_test1wrr56wn2zkng43nz44t06d2eumxqa0ttc0g3ulcqj4dz54qwvvr0l) |
| Token policy | `8167e6e6cf474c5f963c4d69d8e11a047846d261c7cdac7c3c9f28fc` |
| Licence issued | [`6f94addc…`](https://preprod.cardanoscan.io/transaction/6f94addca705a90a97670519806852714670d895ff0378be0cdcc0f4a247c333) |
| Job approved | [`27068f0a…`](https://preprod.cardanoscan.io/transaction/27068f0a85146ccd8600770198635bf4c72051c49c84aeb5455fea8f5e6499c9) |
| Fee locked | [`fe6a2b94…`](https://preprod.cardanoscan.io/transaction/fe6a2b9414107f5c64acc2b531df110dca89177de8c8d3e5355917dea914e148) |
| Visa recorded, agency gets 30% | [`c7c99d33…`](https://preprod.cardanoscan.io/transaction/c7c99d3304278f1139a1c436c60131081f1edee7e1196dd9c57cf8ced60a9e9a) |
| Departure recorded, agency gets the rest | [`9e1b0241…`](https://preprod.cardanoscan.io/transaction/9e1b0241d9bc4941bc695c026058cc89117de2e4f557994603336a70833ea44d) |
| Signed in the real Lace wallet | [fee locked](https://preprod.cardanoscan.io/transaction/f1aad367c52f5786103eeaf9977f80cf6d62dbd1e021d37d143cfb27f1d50aaa), [visa recorded](https://preprod.cardanoscan.io/transaction/cd2b282d04ee9072f7cf3b4438d53b81af3b3142f0c277320814e8e67df5f9dc), [money taken back](https://preprod.cardanoscan.io/transaction/e462f422f3a1ff253f6a8e1c5340492b497b7e63347a3c750895b99357429f2e) |
| Refund after the deadline | [`d0a9b176…`](https://preprod.cardanoscan.io/transaction/d0a9b176158e77d557797af3c78febc3e3548c7c0c369b0939531b1094ad356e) |

**Live on Midnight Preprod:** the anonymous reports contract, deployed from the officer desk with the real Lace wallet. Address: `0b649e7209582b0a9c240b539ef75493661c9abcaa36acdffa6cba09a8ce0e1b`. Reports are switched on there for two test payments.

## Tests

| What | Result | Run |
|---|---|---|
| Cardano contracts | 26 of 26 | `pnpm contracts:check` |
| Midnight contract | 9 of 9 | `pnpm --filter @jobsafe/midnight test` |
| Backend | 73 of 73 | `pnpm test:backend` |
| Web app | 11 of 11 | `pnpm test:web` |
| AI bot | 59 of 59 | `pnpm test:bot` |
| Whole demo on real Preprod | 20 of 20 | `pnpm e2e` |
| AI ad reading (Gemini) | 23 of 23 right, no bad ad called approved | [docs/ai-eval.md](docs/ai-eval.md) |

`pnpm e2e` also tries things that must fail: reading the payment list without signing in, an agency deciding about a job, a worker recording their own visa (also with an officer's session but without the wallet), and a refund before the deadline. All were refused. What was tested by hand: [docs/e2e-checklist.md](docs/e2e-checklist.md).

## What is not done yet

- **Wallet:** signing in as SLBFE, paying a fee, recording a visa and taking the money back work with the real Lace wallet on Preprod. The agency sign-in and the other buttons were tested with a stand-in that signs like a browser wallet.
- **Midnight:** deploying the contract and switching reports on work with the real Lace wallet on Preprod. Sending the report itself was tested on a private Midnight network with a stand-in for Lace: one report is counted, a second is refused. The limit is one report for each payment, not for each person.
- **AI:** the 23 test ads were written by us. Accuracy on real ads will be different.
- **Translations:** the Sinhala and Tamil texts are machine-written and need a native speaker's check.
- **One SLBFE key:** today one key can approve, suspend and settle disputes, so the activity log shows the wallet, not the officer's name. A real service needs a key for each officer, and several officers to sign together. See the [roadmap](docs/adoption-brief.md#roadmap).
- **Activity log:** a changed or removed old line is noticed, but somebody with full access to our database could rewrite the whole log. Anchoring it on Cardano once a day is on the roadmap.
- **No limit on requests yet.** A public server needs one, in front of the app.
- **No outside security audit.** The agencies and jobs in the sample data are made up.

## License

[Apache 2.0](LICENSE)
