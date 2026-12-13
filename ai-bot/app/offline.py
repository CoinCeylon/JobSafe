"""Offline extraction with plain rules: no AI, no key, no network.

Used when AI_PROVIDER=mock, and as the backup for text ads when the AI call fails.
It reads text only and knows the common wording, so it is weaker than the AI on unusual ads.
"""

import re

from .models import JobAd, Language

COUNTRIES = {
    "Qatar": ["qatar", "doha", "කටාර්", "கத்தார்"],
    "Japan": ["japan", "ජපාන", "ජපන්", "ஜப்பான"],
    "Romania": ["romania", "රුමේනියා", "ருமேனியா"],
    "United Arab Emirates": ["uae", "dubai", "abu dhabi", "united arab emirates", "ඩුබායි", "துபாய்"],
    "Saudi Arabia": ["saudi", "riyadh", "සෞදි", "சவூதி", "சவுதி"],
    "Kuwait": ["kuwait", "කුවේට්", "குவைத்"],
    "Israel": ["israel", "ඊශ්‍රායල", "இஸ்ரேல்"],
    "Italy": ["italy", "ඉතාලි", "இத்தாலி"],
    "Canada": ["canada", "කැනඩා", "கனடா"],
    "Malaysia": ["malaysia", "මැලේසියා", "மலேசியா"],
    "Poland": ["poland", "පෝලන්ත", "போலந்து"],
    "Croatia": ["croatia", "ක්‍රොඒෂියා", "குரோஷியா"],
    "South Korea": ["korea", "කොරියා", "கொரியா"],
    "Oman": ["oman", "ඕමාන", "ஓமான்"],
    "Singapore": ["singapore", "සිංගප්පූරු", "சிங்கப்பூர்"],
}
CURRENCY = {
    "euro": "EUR", "යුරෝ": "EUR", "யூரோ": "EUR", "€": "EUR",
    "ඩොලර්": "USD", "டாலர்": "USD", "$": "USD",
}
AMOUNT = r"(\d[\d,]*(?:\.\d+)?)"
CODES = "QAR|AED|SAR|KWD|OMR|JPY|EUR|USD|MYR|ILS|CAD|RON|PLN|KRW|SGD|" + "|".join(map(re.escape, CURRENCY))
SALARY_WORDS = r"salary|වැටුප|சம்பளம்"
RUPEES = rf"(?:LKR|Rs\.?|රු\.?|ரூ\.?)\s*{AMOUNT}"

# Case matters here: "Sunrise Global Jobs" is a name, "Caregiver jobs" is not.
AGENCY = re.compile(r"^([A-Z][\w&.' ]+?(?:\(Pvt\) Ltd|Services|Agency|Jobs))(?=\W|$)", re.MULTILINE)

FLAGS = {
    "payment_to_personal_account": r"personal (?:bank )?account|පුද්ගලික ගිණුම|தனிப்பட்ட கணக்க",
    "whatsapp_only_contact": r"whats\s?app only|whats\s?app පමණ|whats\s?app மட்டும்|on whats\s?app",
    "no_slbfe_registration_needed": r"no slbfe|without slbfe|ලියාපදිංචිය අවශ්‍ය නැත|பதிவு தேவையில்லை",
    "urgent_pressure": r"\btoday\b|\burgent|hurry|within 24 hours|seats? left|අදම|ඉක්මන්|இன்று மட்டும்|உடனடி",
}


def detect_language(text: str) -> Language:
    """Ads mix in English names and codes, so any real amount of si/ta script wins."""
    si = len(re.findall(r"[඀-෿]", text))
    ta = len(re.findall(r"[஀-௿]", text))
    if max(si, ta) < 5:
        return "en"
    return "si" if si >= ta else "ta"


def _number(s: str) -> float:
    return float(s.replace(",", ""))


def _first(pattern: str, text: str) -> str | None:
    m = re.search(pattern, text, re.IGNORECASE)
    return m.group(1).strip() if m else None


def _country(low: str) -> str | None:
    hits = []
    for name, words in COUNTRIES.items():
        # Latin words need a word start ("woman" is not Oman); si/ta words take suffixes.
        at = [m.start() for w in words if (m := re.search((r"\b" if w.isascii() else "") + re.escape(w), low))]
        if at:
            hits.append((min(at), name))
    return min(hits)[1] if hits else None


def extract_offline(text: str) -> JobAd:
    low = text.lower()
    licence = _first(r"\b(JS-LIC-\d+)\b", text) or _first(r"licen[cs]e\s*(?:no\.?|number)?\s*[:#]?\s*([A-Z0-9/-]*\d[A-Z0-9/-]*)", text)
    job = _first(r"\b(JOB-\d{4}-[A-Z0-9]+)\b", text)

    salary = currency = None
    for line in text.splitlines():
        if re.search(SALARY_WORDS, line, re.IGNORECASE) and (m := re.search(rf"({CODES})\s*{AMOUNT}", line, re.IGNORECASE)):
            currency = CURRENCY.get(m.group(1).lower(), m.group(1).upper())
            salary = _number(m.group(2))
            break

    fees = [_number(x) for x in re.findall(RUPEES, text, re.IGNORECASE)]
    fee = max(fees) if fees else None

    flags = [code for code, pattern in FLAGS.items() if re.search(pattern, low)]
    if fee and fee >= 1_000_000:
        flags.append("fee_above_normal")
    if not licence:
        flags.append("no_licence_number")

    country = _country(low)
    job_words = re.search(r"\bjobs?\b|vacanc|overseas|visa|රැකියා|වීසා|வேலை", low)
    payment = None
    if "payment_to_personal_account" in flags:
        payment = "personal bank account"
    elif "escrow" in low:
        payment = "JobSafe escrow"

    return JobAd(
        is_job_ad=bool(licence or job or salary or fee or (country and job_words) or (job_words and len(flags) > 1)),
        agency_name=m.group(1) if (m := AGENCY.search(text)) else None,
        licence_no=licence,
        job_order_id=job,
        country=country,
        salary=salary,
        currency=currency,
        contact_phone=_first(r"(?<!\d)((?:\+94|0)\d{2}[ -]?\d{3}[ -]?\d{4})(?!\d)", text),
        fee_demanded=fee,
        payment_method=payment,
        language=detect_language(text),
        red_flags=flags,
    )
