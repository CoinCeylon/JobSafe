# AI bot evaluation

Engine: **offline rules (`AI_PROVIDER=mock`)** · 2026-12-13 · 23 labelled synthetic ads (10 en, 7 si, 6 ta), text only.

- **Verdict accuracy: 23/23**
- **Unsafe mistakes** (a bad ad shown as VERIFIED): **0**
- Red flags: 25 found, 2 missed, 0 extra

| Field | Correct |
|---|---|
| `licence_no` | 23/23 |
| `job_order_id` | 23/23 |
| `country` | 23/23 |
| `salary` | 23/23 |
| `currency` | 22/23 |
| `fee_demanded` | 23/23 |
| `language` | 23/23 |

| Ad | Expected | Got | Fields read wrong |
|---|---|---|---|
| en-01 | VERIFIED | VERIFIED | none |
| en-02 | VERIFIED | VERIFIED | none |
| en-03 | CAUTION | CAUTION | none |
| en-04 | CAUTION | CAUTION | none |
| en-05 | CAUTION | CAUTION | none |
| en-06 | HIGH_RISK | HIGH_RISK | none |
| en-07 | HIGH_RISK | HIGH_RISK | none |
| en-08 | HIGH_RISK | HIGH_RISK | none |
| en-09 | CAUTION | CAUTION | none |
| en-10 | HIGH_RISK | HIGH_RISK | none |
| si-01 | VERIFIED | VERIFIED | none |
| si-02 | VERIFIED | VERIFIED | none |
| si-03 | CAUTION | CAUTION | none |
| si-04 | HIGH_RISK | HIGH_RISK | none |
| si-05 | HIGH_RISK | HIGH_RISK | none |
| si-06 | CAUTION | CAUTION | none |
| si-07 | HIGH_RISK | HIGH_RISK | currency |
| ta-01 | VERIFIED | VERIFIED | none |
| ta-02 | VERIFIED | VERIFIED | none |
| ta-03 | CAUTION | CAUTION | none |
| ta-04 | HIGH_RISK | HIGH_RISK | none |
| ta-05 | HIGH_RISK | HIGH_RISK | none |
| ta-06 | CAUTION | CAUTION | none |

## How to read this

- The ads are synthetic and written by the team, so this shows that the pipeline works. It does not predict accuracy on real ads.
- The offline rules were written while looking at these same ads, so their score is the best case. Only an AI run, or real ads from `ai-bot/fixtures/raw/`, gives a fair measure.
- Pictures are not part of this run.

Re-run: `pnpm demo:backend`, then `pnpm eval:bot --write`.
