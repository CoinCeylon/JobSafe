import pytest

from app.models import JobAd
from app.offline import detect_language, extract_offline

from .conftest import ADS

# The fields the backend's verdict depends on.
KEY_FIELDS = ("licence_no", "job_order_id", "country", "salary", "fee_demanded", "language")


@pytest.mark.parametrize("ad", ADS, ids=lambda a: a["id"])
def test_reads_the_fields_that_decide_the_verdict(ad):
    got = extract_offline(ad["text"])
    assert got.is_job_ad
    assert {k: getattr(got, k) for k in KEY_FIELDS} == {k: ad["expected"][k] for k in KEY_FIELDS}


@pytest.mark.parametrize("text", ["hi", "How are you?", "ආයුබෝවන්", "வணக்கம்", "thanks a lot!", "my salary is late"])
def test_small_talk_is_not_an_ad(text):
    assert not extract_offline(text).is_job_ad


def test_country_needs_a_whole_word():
    assert extract_offline("Jobs for women, salary LKR 90,000").country is None
    assert extract_offline("Jobs in Oman, salary OMR 120").country == "Oman"


def test_language_ignores_english_names_inside_sinhala():
    assert detect_language("Blue Lotus Overseas Employment (Pvt) Ltd - බලපත්‍ර JS-LIC-1001") == "si"
    assert detect_language("plain English") == "en"


@pytest.mark.parametrize(
    ("read", "clean"),
    [("SLBFE JS-LIC-1001", "JS-LIC-1001"), ("js-lic - 1001 ", "JS-LIC-1001"), ("Licence No: 1234", "1234"), ("none", None), (None, None)],
)
def test_licence_number_is_cleaned(read, clean):
    assert JobAd(licence_no=read).licence_no == clean
