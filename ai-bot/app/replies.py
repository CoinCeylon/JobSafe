"""Bot messages in Sinhala, Tamil and English. Verdict first, then why, then what to do.

The si/ta texts are machine-written: a native speaker must check them before the demo.
"""

from datetime import datetime, timedelta, timezone

from .models import Language

HOTLINE = "1989"  # SLBFE 24-hour hotline
SRI_LANKA = timezone(timedelta(hours=5, minutes=30))

TEXT: dict[str, dict[str, str]] = {
    "en": {
        "verified": "✅ VERIFIED: SLBFE-approved job.",
        "valid_until": "Agency licence ({agency}) is valid until {date}.",
        "verified_do": "Pay only through JobSafe escrow, never to a person's account:\n{link}",
        "caution": "🟡 CAREFUL: the agency is licensed, but:",
        "caution_do": "Ask the agency for the JobSafe QR before you pay anything.",
        "high_risk": "⚠️ HIGH RISK:",
        "high_risk_do": "Do not pay and do not send your NIC or passport. Report it to the SLBFE hotline: {hotline}.",
        "start": "Forward me a foreign-job ad (text or picture). I check it with the SLBFE registry on JobSafe and tell you if it is safe.\n\nPlease don't send your NIC, passport or bank details. Pictures and text are read by an AI service.",
        "not_ad": "This doesn't look like a foreign-job ad. Forward me the ad as text or a picture.",
        "no_image": "I can't read pictures right now. Please type or paste the text of the ad. Don't pay anything until it is checked.",
        "unavailable": "I can't check the registry right now. Don't pay anything yet. Try again in a few minutes, or call the SLBFE hotline: {hotline}.",
    },
    "si": {
        "verified": "✅ තහවුරුයි: SLBFE අනුමත රැකියාවක්.",
        "valid_until": "ඒජන්සි බලපත්‍රය ({agency}) {date} දක්වා වලංගුයි.",
        "verified_do": "JobSafe escrow හරහා පමණක් ගෙවන්න. පුද්ගලික ගිණුමකට කිසිවිටෙක ගෙවන්න එපා:\n{link}",
        "caution": "🟡 ප්‍රවේශම් වන්න: ඒජන්සියට බලපත්‍රයක් ඇත, නමුත්:",
        "caution_do": "මුදල් ගෙවීමට පෙර ඒජන්සියෙන් JobSafe QR කේතය ඉල්ලන්න.",
        "high_risk": "⚠️ අධික අවදානමක්:",
        "high_risk_do": "මුදල් ගෙවන්න එපා. ඔබේ හැඳුනුම්පත හෝ විදේශ ගමන් බලපත්‍රය යවන්න එපා. SLBFE ක්ෂණික අංකය {hotline} අමතා දැනුම් දෙන්න.",
        "start": "විදේශ රැකියා දැන්වීමක් (පෙළ හෝ පින්තූරයක්) මට එවන්න. මම එය JobSafe හි SLBFE ලේඛනය සමඟ පරීක්ෂා කර ආරක්ෂිතදැයි කියන්නම්.\n\nඔබේ හැඳුනුම්පත, විදේශ ගමන් බලපත්‍රය හෝ බැංකු විස්තර එවන්න එපා. පින්තූර සහ පෙළ AI සේවාවක් මගින් කියවනු ලැබේ.",
        "not_ad": "මෙය විදේශ රැකියා දැන්වීමක් ලෙස නොපෙනේ. දැන්වීම පෙළ හෝ පින්තූරයක් ලෙස එවන්න.",
        "no_image": "මට දැන් පින්තූර කියවිය නොහැක. දැන්වීමේ පෙළ ටයිප් කර එවන්න. පරීක්ෂා කරන තුරු මුදල් ගෙවන්න එපා.",
        "unavailable": "මට දැන් ලේඛනය පරීක්ෂා කළ නොහැක. තවම මුදල් ගෙවන්න එපා. මිනිත්තු කිහිපයකින් නැවත උත්සාහ කරන්න, නැතහොත් SLBFE ක්ෂණික අංකය {hotline} අමතන්න.",
    },
    "ta": {
        "verified": "✅ உறுதி செய்யப்பட்டது: SLBFE அங்கீகரித்த வேலை.",
        "valid_until": "முகவர் உரிமம் ({agency}) {date} வரை செல்லுபடியாகும்.",
        "verified_do": "JobSafe escrow மூலம் மட்டும் பணம் செலுத்துங்கள். தனிநபர் கணக்கிற்கு ஒருபோதும் செலுத்த வேண்டாம்:\n{link}",
        "caution": "🟡 கவனம்: முகவருக்கு உரிமம் உள்ளது, ஆனால்:",
        "caution_do": "பணம் செலுத்தும் முன் முகவரிடம் JobSafe QR குறியீட்டைக் கேளுங்கள்.",
        "high_risk": "⚠️ அதிக ஆபத்து:",
        "high_risk_do": "பணம் செலுத்த வேண்டாம். உங்கள் அடையாள அட்டை அல்லது கடவுச்சீட்டை அனுப்ப வேண்டாம். SLBFE அவசர எண் {hotline} ஐ அழைத்து முறையிடுங்கள்.",
        "start": "வெளிநாட்டு வேலை விளம்பரத்தை (உரை அல்லது படம்) எனக்கு அனுப்புங்கள். JobSafe இல் உள்ள SLBFE பதிவேட்டுடன் சரிபார்த்து, அது பாதுகாப்பானதா என்று சொல்கிறேன்.\n\nஉங்கள் அடையாள அட்டை, கடவுச்சீட்டு அல்லது வங்கி விவரங்களை அனுப்ப வேண்டாம். படங்களையும் உரையையும் ஒரு AI சேவை வாசிக்கிறது.",
        "not_ad": "இது வெளிநாட்டு வேலை விளம்பரம் போல் தெரியவில்லை. விளம்பரத்தை உரையாக அல்லது படமாக அனுப்புங்கள்.",
        "no_image": "இப்போது படங்களை வாசிக்க முடியவில்லை. விளம்பரத்தின் உரையைத் தட்டச்சு செய்து அனுப்புங்கள். சரிபார்க்கும் வரை பணம் செலுத்த வேண்டாம்.",
        "unavailable": "இப்போது பதிவேட்டைச் சரிபார்க்க முடியவில்லை. இன்னும் பணம் செலுத்த வேண்டாம். சில நிமிடங்களில் மீண்டும் முயற்சிக்கவும், அல்லது SLBFE அவசர எண் {hotline} ஐ அழையுங்கள்.",
    },
}

# Keys are the backend's reason codes (backend/src/verdict.ts). English comes from the backend itself.
REASONS: dict[str, dict[str, str]] = {
    "si": {
        "licence_not_active": "ඒජන්සි බලපත්‍රයක් හමු නොවීය, නැතහොත් එය සක්‍රීය නැත",
        "job_not_approved": "මෙම රැකියාව SLBFE අනුමත කර නැත",
        "country_differs": "රට අනුමත රැකියාවට වඩා වෙනස්",
        "salary_differs": "වැටුප අනුමත රැකියාවට වඩා වෙනස්",
        "fee_above_cap": "ගාස්තුව අනුමත උපරිමයට වඩා වැඩියි",
        "payment_to_personal_account": "පුද්ගලික බැංකු ගිණුමකට මුදල් ඉල්ලයි",
        "whatsapp_only_contact": "සම්බන්ධ විය හැක්කේ WhatsApp හරහා පමණයි, කාර්යාලයක් නැත",
        "no_slbfe_registration_needed": "SLBFE ලියාපදිංචිය අවශ්‍ය නැතැයි කියයි",
        "urgent_pressure": "ඉක්මනින් ගෙවීමට හෝ අයදුම් කිරීමට බල කරයි",
        "fee_above_normal": "ගාස්තුව සාමාන්‍යයට වඩා වැඩියි",
        "no_licence_number": "දැන්වීමේ SLBFE බලපත්‍ර අංකයක් නැත",
        "record_tampered": "විස්තර SLBFE අත්සන් කළ දේට නොගැළපේ",
        "approval_expired": "SLBFE අනුමැතිය කල් ඉකුත් වී ඇත",
        "licence_suspended": "ඒජන්සි බලපත්‍රය අත්හිටුවා ඇත",
        "licence_revoked": "ඒජන්සි බලපත්‍රය අවලංගු කර ඇත",
        "not_in_registry": "SLBFE ලේඛනයේ හමු නොවීය",
    },
    "ta": {
        "licence_not_active": "முகவர் உரிமம் காணப்படவில்லை அல்லது செயலில் இல்லை",
        "job_not_approved": "இந்த வேலையை SLBFE அங்கீகரிக்கவில்லை",
        "country_differs": "நாடு அங்கீகரிக்கப்பட்ட வேலையிலிருந்து வேறுபடுகிறது",
        "salary_differs": "சம்பளம் அங்கீகரிக்கப்பட்ட வேலையிலிருந்து வேறுபடுகிறது",
        "fee_above_cap": "கட்டணம் அங்கீகரிக்கப்பட்ட உச்ச வரம்பை விட அதிகம்",
        "payment_to_personal_account": "தனிப்பட்ட வங்கிக் கணக்கிற்குப் பணம் கேட்கிறது",
        "whatsapp_only_contact": "WhatsApp மூலம் மட்டுமே தொடர்பு, அலுவலகம் இல்லை",
        "no_slbfe_registration_needed": "SLBFE பதிவு தேவையில்லை என்று சொல்கிறது",
        "urgent_pressure": "உடனே பணம் செலுத்த அல்லது விண்ணப்பிக்க அழுத்தம் தருகிறது",
        "fee_above_normal": "கட்டணம் வழக்கத்தை விட அதிகம்",
        "no_licence_number": "விளம்பரத்தில் SLBFE உரிம எண் இல்லை",
        "record_tampered": "விவரங்கள் SLBFE கையொப்பமிட்டவற்றுடன் பொருந்தவில்லை",
        "approval_expired": "SLBFE அங்கீகாரம் காலாவதியாகிவிட்டது",
        "licence_suspended": "முகவர் உரிமம் இடைநிறுத்தப்பட்டுள்ளது",
        "licence_revoked": "முகவர் உரிமம் ரத்து செய்யப்பட்டுள்ளது",
        "not_in_registry": "SLBFE பதிவேட்டில் காணப்படவில்லை",
    },
}


def say(key: str, lang: Language) -> str:
    return TEXT[lang][key].replace("{hotline}", HOTLINE)


def render(result: dict, lang: Language) -> str:
    """Backend answer -> one chat message."""
    verdict = result["verdict"]
    if verdict == "VERIFIED":
        lines = [say("verified", lang)]
        lic = result.get("licence") or {}
        if lic.get("expires_at"):
            date = datetime.fromtimestamp(lic["expires_at"] / 1000, SRI_LANKA).strftime("%Y-%m-%d")
            lines.append(say("valid_until", lang).format(agency=lic["name"], date=date))
        lines.append(say("verified_do", lang).format(link=result["verify_url"]))
        return "\n\n".join(lines)
    key = {"CAUTION": "caution", "HIGH_RISK": "high_risk"}[verdict]
    translated = REASONS.get(lang, {})
    reasons = [translated.get(c, en) for c, en in zip(result["reason_codes"], result["reasons"], strict=True)]
    return f"{say(key, lang)}\n" + "\n".join(f"• {r}" for r in reasons) + f"\n\n{say(f'{key}_do', lang)}"
