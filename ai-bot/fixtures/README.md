# AI bot fixtures

| File | What |
|---|---|
| `ads.json` | 23 **synthetic** job ads (10 English, 7 Sinhala, 6 Tamil), each with `expected` extracted fields and `expected_verdict` (6 VERIFIED, 8 CAUTION, 9 HIGH_RISK). Used by the Phase 4 eval → `docs/ai-eval.md`. |
| `real.json` / `fake.json` | Extraction results used by `AI_PROVIDER=mock` (copies of `en-01` and `en-07`). |
| `raw/` | Drop **real** ad screenshots and text here (see below). |

The verdicts follow the rule in `JobSafe-Plan.md` Phase 4, checked against the demo registry in `scripts/seed-data.json`:

- `JS-LIC-1001` Blue Lotus — **Active**. Approved jobs: `JOB-2026-001` (Qatar room attendant, QAR 1,800, fee cap LKR 150,000) and `JOB-2026-002` (Japan caregiver, JPY 220,000, cap LKR 250,000). `JOB-2026-003` (Romania) is still **Pending**.
- `JS-LIC-1002` Golden Gate — **Suspended**.
- Any other licence, or no licence at all → HIGH_RISK.

## What the synthetic ads cover

Patterns come from public SLBFE and news warnings: no SLBFE registration "needed", WhatsApp-only contact, deposits to personal accounts, "only N seats left today", "free jobs in Israel" asking for NIC/passport, fake SLBFE notices pointing to look-alike sites, and inflated Europe/Canada salaries. They also cover subtler cases from real agencies: an approved job advertised with a higher salary, a different country or a fee above the cap.

## Rules for real ads in `raw/`

- **Before committing:** blur or crop out personal phone numbers, names, faces, NIC/passport numbers and bank account numbers. Agency office numbers may stay.
- Name files `<lang>-<short-desc>.<png|jpg|txt>`, e.g. `si-italy-farm.png`.
- Add one line per file to `raw/labels.csv`: `file,language,expected_verdict,notes`.
- Real ads never match our demo registry, so a real licensed agency without a JobSafe job order is CAUTION at best.

## Needs review

The Sinhala and Tamil texts were machine-written. A native speaker should check each one for natural wording before the demo (ids `si-*`, `ta-*`).
