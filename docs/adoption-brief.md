# Adoption brief

Who uses JobSafe, who pays, and how it gets from a hackathon to real use.

## Why each side would use it

| Who | Problem today | Why they join |
|---|---|---|
| Job seekers | Can't tell real jobs from fake ones; pay first and hope | Free check in their language. The fee is protected until they leave |
| Licensed agencies | Scammers copy their names; customers don't trust anyone | A QR code that proves the job is real. A scammer can't make one |
| SLBFE | Complaints went from 1,904 in 2023 to 3,459 in 2025 ([The Morning](https://www.themorning.lk/articles/O34VFBefOjQa07GHdxFZ)) | A suspension shows at once on every ad. A public record of every approval, and a log of who decided what |
| Employers, banks, job sites | Checking an agency takes phone calls | One automatic check |

## Who pays

| Stage | Money from | For |
|---|---|---|
| Agency pilot | Small monthly badge fee from agencies | Verified badge, QR posters, staged payment |
| SLBFE pilot | SLBFE's existing licensing work | Running the service for one destination country |
| National use | Pay per check from banks, employers and job sites | Automatic checks |

Job seekers never pay for checking, refunds or reports.

## What it costs to run

- **Network fees, measured on Preprod:** lock 0.17, visa 0.27, departure 0.26. That is **0.70 ADA** for a full payment. A refund costs 0.26 and a suspension 0.21.
- **AI:** one small model call per ad. Text ads can also be checked by built-in rules at no cost.
- **Hosting:** one small server and a database.

## Roadmap

| Phase | When | Goal | Main work |
|---|---|---|---|
| Hackathon | Dec 2026 | Show that it works | This repository, on test networks |
| Agency pilot | Jan–Mar 2027 | First real users | 3–5 licensed agencies, wallet without a recovery phrase, WhatsApp bot, data protection review, payment partner for rupees |
| SLBFE pilot | Apr–Sep 2027 | Official signatures | One destination country, a key for each officer and 2-of-3 signing together, sign-in with the national digital ID, departure records from SLBFE systems, the activity log sealed on Cardano every day, a limit on requests, security audit |
| Wider use | Late 2027 onwards | Normal practice | Check at licence renewal, paid checks for banks and employers, other countries that send workers |

Agency licences are renewed every year ([SLBFE](https://www.slbfe.lk/?p=965)), which gives a natural moment to bring agencies in.

## What we assume, and have not proven

| We assume | How we will find out |
|---|---|
| Some agencies accept being paid in steps | Ask licensed agencies ([message](agency-pilot-message.md)) |
| Job seekers will scan or forward before paying | Survey ([questions](survey.md)) |
| SLBFE is willing to run a pilot | Show results from the agency pilot first |
| Payments in rupees are possible | A licensed bank holds the money and follows the contract, or an approved LKR stablecoin |

No agency and no part of SLBFE has agreed to anything yet. Survey and agency answers will be added here when we have them.

## Hard questions

**Why wouldn't SLBFE just build a database?** It could, but scammers already copy its website. A signature can be checked anywhere, and the refund does not depend on an office deciding.

**What if an officer is bribed?** Every approval, suspension and payment is on Cardano, public and permanent, and the activity log shows which wallet signed it. Today one key signs alone. In the SLBFE pilot one officer alone can't.

**Does a job seeker have to register?** No. Checking a job needs no account and no wallet. Only a worker who pays needs one.

**Workers don't know crypto wallets.** They shouldn't need to. The pilot uses a wallet opened with a fingerprint. People see "Pay fee safely" and "Get my money back".

**Won't agencies refuse to wait for their money?** Some will. The honest ones gain customers, and they get 30% as soon as the visa is issued.

**What stops false reports?** Only someone who really paid that agency can report, and each payment can send only one report.

**Can a worker cheat an agency?** A refund is possible only after the deadline, and only for what is still locked. The worker can't record or undo a visa.
