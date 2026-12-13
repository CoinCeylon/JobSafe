"""One ad in, one answer out. Shared by the Telegram bot and the HTTP API."""

import logging
import os

import httpx
from pydantic import BaseModel

from .extract import CannotReadImage, extract
from .models import JobAd, Language
from .offline import detect_language
from .replies import render, say

log = logging.getLogger(__name__)


class Answer(BaseModel):
    reply: str
    language: Language
    verdict: str | None = None  # None: no verdict was possible
    ad: JobAd | None = None
    result: dict | None = None


async def backend_check(ad: JobAd) -> dict:
    url = (os.getenv("BACKEND_URL") or "http://localhost:4000").rstrip("/")
    async with httpx.AsyncClient(timeout=30) as client:
        res = await client.post(f"{url}/api/bot/check", json=ad.model_dump(exclude={"is_job_ad"}))
        res.raise_for_status()
        return res.json()


async def check(text: str, image: bytes | None = None, media_type: str = "image/jpeg") -> Answer:
    """Failures always answer "don't pay yet"; they never turn into a positive verdict."""
    lang = detect_language(text)
    try:
        ad = await extract(text, image, media_type)
    except CannotReadImage:
        return Answer(reply=say("no_image", lang), language=lang)
    if not ad.is_job_ad:
        return Answer(reply=say("not_ad", ad.language), language=ad.language, ad=ad)
    try:
        result = await backend_check(ad)
    except httpx.HTTPError as e:
        log.error("backend check failed: %s", type(e).__name__)
        return Answer(reply=say("unavailable", ad.language), language=ad.language, ad=ad)
    return Answer(reply=render(result, ad.language), language=ad.language, verdict=result["verdict"], ad=ad, result=result)
