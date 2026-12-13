import json
from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent.parent / "fixtures" / "ads.json"
ADS = json.loads(FIXTURES.read_text(encoding="utf-8"))


@pytest.fixture(autouse=True)
def _no_real_keys(monkeypatch):
    """Tests never use a developer's own AI settings."""
    for k in ("AI_PROVIDER", "AI_API_KEY", "AI_MODEL", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "GEMINI_API_KEY", "GOOGLE_API_KEY"):
        monkeypatch.delenv(k, raising=False)
