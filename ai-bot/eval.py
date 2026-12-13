"""Run every labelled ad through extraction + the backend verdict and report accuracy.

Start the demo backend first (its registry matches the labels):  pnpm demo:backend
Then:  pnpm eval:bot            print the result
       pnpm eval:bot --write    also save it to docs/ai-eval.md
"""

import asyncio
import json
import os
import sys
from collections import Counter
from datetime import date
from pathlib import Path

from app import extract as ex
from app.check import backend_check
from app.offline import extract_offline

ROOT = Path(__file__).parent
FIELDS = ["licence_no", "job_order_id", "country", "salary", "currency", "fee_demanded", "language"]
VERDICTS = ["VERIFIED", "CAUTION", "HIGH_RISK"]


async def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ads = json.loads((ROOT / "fixtures" / "ads.json").read_text(encoding="utf-8"))
    use_ai = ex.provider() == "anthropic"
    rows, fields, flags, errors = [], Counter(), Counter(), 0
    for ad in ads:
        # Straight to the model: a silent fallback to the rules would fake the AI's score.
        got = await ex._ask_claude(ad["text"], None, "") if use_ai else extract_offline(ad["text"])
        verdict = (await backend_check(got))["verdict"]
        want = ad["expected"]
        fields.update(f for f in FIELDS if getattr(got, f) == want[f])
        g, w = set(got.red_flags), set(want["red_flags"])
        flags.update(hit=len(g & w), extra=len(g - w), missed=len(w - g))
        errors += verdict != ad["expected_verdict"]
        wrong = [f for f in FIELDS if getattr(got, f) != want[f]]
        rows.append((ad["id"], ad["expected_verdict"], verdict, ", ".join(wrong) or "none"))

    n = len(ads)
    engine = f"Claude (`{os.getenv('AI_MODEL') or ex.DEFAULT_MODEL}`)" if use_ai else "offline rules (`AI_PROVIDER=mock`)"
    unsafe = sum(got == "VERIFIED" != want for _, want, got, _ in rows)
    out = [
        "# AI bot evaluation",
        "",
        f"Engine: **{engine}** · {date.today()} · {n} labelled synthetic ads ({', '.join(f'{v} {k}' for k, v in Counter(a['language'] for a in ads).items())}), text only.",
        "",
        f"- **Verdict accuracy: {n - errors}/{n}**",
        f"- **Unsafe mistakes** (a bad ad shown as VERIFIED): **{unsafe}**",
        f"- Red flags: {flags['hit']} found, {flags['missed']} missed, {flags['extra']} extra",
        "",
        "| Field | Correct |",
        "|---|---|",
        *[f"| `{f}` | {fields[f]}/{n} |" for f in FIELDS],
        "",
        "| Ad | Expected | Got | Fields read wrong |",
        "|---|---|---|---|",
        *[f"| {i} | {w} | {g}{'' if g == w else ' ❌'} | {x} |" for i, w, g, x in rows],
        "",
        "## How to read this",
        "",
        "- The ads are synthetic and written by the team, so this shows that the pipeline works. It does not predict accuracy on real ads.",
        "" if use_ai else "- The offline rules were written while looking at these same ads, so their score is the best case. Only an AI run, or real ads from `ai-bot/fixtures/raw/`, gives a fair measure.",
        "- Pictures are not part of this run.",
        "",
        "Re-run: `pnpm demo:backend`, then `pnpm eval:bot --write`.",
    ]
    report = "\n".join(line for i, line in enumerate(out) if line or out[i - 1]) + "\n"
    print(report)
    if "--write" in sys.argv:
        (ROOT.parent / "docs" / "ai-eval.md").write_text(report, encoding="utf-8")
    sys.exit(1 if unsafe else 0)


asyncio.run(main())
