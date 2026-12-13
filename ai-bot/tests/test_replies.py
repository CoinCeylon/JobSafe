import re
from pathlib import Path

import pytest

from app.replies import REASONS, TEXT, render

VERDICT_TS = Path(__file__).parents[2] / "backend" / "src" / "verdict.ts"


def backend_codes() -> set[str]:
    block = VERDICT_TS.read_text(encoding="utf-8").split("const REASON_TEXT = {")[1].split("} as const")[0]
    return set(re.findall(r"^\s+(\w+):", block, re.MULTILINE))


@pytest.mark.parametrize("lang", ["si", "ta"])
def test_every_backend_reason_is_translated(lang):
    assert set(REASONS[lang]) == backend_codes()
    assert set(TEXT[lang]) == set(TEXT["en"])


@pytest.mark.parametrize(("lang", "word"), [("en", "VERIFIED"), ("si", "තහවුරුයි"), ("ta", "உறுதி")])
def test_verified_reply_has_link_and_licence_date(lang, word):
    msg = render(
        {
            "verdict": "VERIFIED",
            "reasons": [],
            "reason_codes": [],
            "licence": {"name": "Blue Lotus", "expires_at": 1_796_000_000_000},
            "verify_url": "http://x/verify/JOB-1",
        },
        lang,
    )
    assert word in msg and "http://x/verify/JOB-1" in msg and "2026-11-30" in msg


@pytest.mark.parametrize("lang", ["en", "si", "ta"])
def test_high_risk_reply_gives_reasons_and_hotline(lang):
    msg = render({"verdict": "HIGH_RISK", "reasons": ["Not active"], "reason_codes": ["licence_not_active"]}, lang)
    assert msg.startswith("⚠️") and "1989" in msg and "•" in msg
    assert ("Not active" in msg) == (lang == "en")


def test_unknown_reason_code_falls_back_to_english():
    assert "Brand new" in render({"verdict": "CAUTION", "reasons": ["Brand new"], "reason_codes": ["new_code"]}, "si")
