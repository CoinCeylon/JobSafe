"""Ad (text and/or picture) -> JobAd, using Gemini, Claude or the offline rules."""

import base64
import logging
import os
from pathlib import Path

import anthropic
from google import genai
from google.genai import types

from .models import JobAd
from .offline import extract_offline

log = logging.getLogger(__name__)
PROMPT = (Path(__file__).parent.parent / "prompts" / "extract.md").read_text(encoding="utf-8")
DEFAULT_MODEL = {"gemini": "gemini-3.1-flash-lite", "anthropic": "claude-opus-5-5"}


class CannotReadImage(Exception):
    """A picture came in but no AI could read it. Never guess a verdict in this case."""


def provider() -> str:
    name = (os.getenv("AI_PROVIDER") or "mock").lower()
    if name not in ("mock", *DEFAULT_MODEL):
        raise ValueError(f"AI_PROVIDER={name} is not supported: use mock, gemini or anthropic")
    return name


def model() -> str:
    return os.getenv("AI_MODEL") or DEFAULT_MODEL[provider()]


async def extract(text: str, image: bytes | None = None, media_type: str = "image/jpeg") -> JobAd:
    if provider() != "mock":
        try:
            return await ask_ai(text, image, media_type)
        except Exception as e:  # bad key, rate limit, network, refusal, invalid JSON: all handled the same way
            log.warning("AI extraction failed (%s: %s)", type(e).__name__, e)
    if image:
        # Never judge by the caption alone: a scam picture could carry a real licence number in its caption.
        raise CannotReadImage
    return extract_offline(text)


async def ask_ai(text: str, image: bytes | None = None, media_type: str = "image/jpeg") -> JobAd:
    ask = {"gemini": _ask_gemini, "anthropic": _ask_claude}[provider()]
    return await ask(f"<ad>\n{text or '(picture only)'}\n</ad>", image, media_type)


async def _ask_gemini(ad: str, image: bytes | None, media_type: str) -> JobAd:
    schema = JobAd.model_json_schema()
    schema["required"] = list(schema["properties"])  # make it state every field, so no red flag is skipped
    parts = [types.Part.from_bytes(data=image, mime_type=media_type)] if image else []
    client = genai.Client(
        api_key=os.getenv("AI_API_KEY"),
        http_options=types.HttpOptions(timeout=45_000),  # milliseconds
    )
    async with client.aio as aio:
        res = await aio.models.generate_content(
            model=model(),
            contents=[*parts, types.Part.from_text(text=ad)],
            config=types.GenerateContentConfig(
                system_instruction=PROMPT,
                response_mime_type="application/json",
                response_json_schema=schema,
                thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW),
            ),
        )
    if not res.text:
        raise ValueError("no answer (blocked by a safety filter or empty)")
    return JobAd.model_validate_json(res.text)


async def _ask_claude(ad: str, image: bytes | None, media_type: str) -> JobAd:
    content: list = []
    if image:
        data = base64.standard_b64encode(image).decode()
        content.append({"type": "image", "source": {"type": "base64", "media_type": media_type, "data": data}})
    content.append({"type": "text", "text": ad})

    async with anthropic.AsyncAnthropic(api_key=os.getenv("AI_API_KEY") or None, timeout=45, max_retries=1) as client:
        res = await client.beta.messages.parse(
            model=model(),
            max_tokens=8000,
            system=PROMPT,
            messages=[{"role": "user", "content": content}],
            output_format=JobAd,
            output_config={"effort": "low"},  # short extraction; people are waiting in chat
            # If a safety filter declines a scam ad, the API retries on another model by itself.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
    if res.stop_reason == "refusal" or res.parsed_output is None:
        raise ValueError(f"no usable answer (stop_reason={res.stop_reason})")
    return res.parsed_output
