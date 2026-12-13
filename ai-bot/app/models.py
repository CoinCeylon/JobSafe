"""What we pull out of a job ad. Field names match the backend's POST /api/bot/check."""

import re
from typing import Literal

from pydantic import BaseModel, field_validator

Language = Literal["si", "ta", "en"]
RedFlag = Literal[
    "payment_to_personal_account",
    "whatsapp_only_contact",
    "no_slbfe_registration_needed",
    "urgent_pressure",
    "fee_above_normal",
    "no_licence_number",
]

# Ads use many names for one country; the registry uses the full English name.
COUNTRY_ALIASES = {
    "uae": "United Arab Emirates",
    "dubai": "United Arab Emirates",
    "abu dhabi": "United Arab Emirates",
    "ksa": "Saudi Arabia",
    "korea": "South Korea",
    "uk": "United Kingdom",
}


class JobAd(BaseModel):
    is_job_ad: bool = True
    agency_name: str | None = None
    licence_no: str | None = None
    job_order_id: str | None = None
    country: str | None = None
    job_title: str | None = None
    salary: float | None = None
    currency: str | None = None
    contact_phone: str | None = None
    fee_demanded: float | None = None
    payment_method: str | None = None
    language: Language = "en"
    red_flags: list[RedFlag] = []

    @field_validator("licence_no", "job_order_id")
    @classmethod
    def _clean_id(cls, v: str | None) -> str | None:
        # Models sometimes copy the label too ("SLBFE JS-LIC-1001"); the id is the part with the digits.
        v = re.sub(r"\s*-\s*", "-", (v or "").upper())
        m = re.search(r"[A-Z0-9/-]*\d[A-Z0-9/-]*", v)
        return m.group() if m else None

    @field_validator("country")
    @classmethod
    def _full_country_name(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        return COUNTRY_ALIASES.get(v.lower(), v) or None
