"""Ad (text and/or picture) -> JobAd, using Claude or the offline rules."""

import base64
import logging
import os
from pathlib import Path

import anthropic

from .models import JobAd
from .offline import extract_offline

log = logging.getLogger(__name__)
PROMPT = (Path(__file__).parent.parent / "prompts" / "extract.md").read_text(encoding="utf-8")
DEFAULT_MODEL = "claude-opus-5-5"


class CannotReadImage(Exception):
    """A picture came in but no AI could read it. Never guess a verdict in this case."""


def provider() -> str:
    name = (os.getenv("AI_PROVIDER") or "mock").lower()
    if name not in ("mock", "anthropic"):
        raise ValueError(f"AI_PROVIDER={name} is not supported: use mock or anthropic")
    return name


async def extract(text: str, image: bytes | None = None, media_type: str = "image/jpeg") -> JobAd:
    if provider() == "anthropic":
        try:
            return await _ask_claude(text, image, media_type)
        except (anthropic.AnthropicError, ValueError) as e:
            # AnthropicError covers bad key, rate limit, network; ValueError covers unusable output.
            log.warning("AI extraction failed (%s: %s); using offline rules", type(e).__name__, e)
    if image:
        # Never judge by the caption alone: a scam picture could carry a real licence number in its caption.
        raise CannotReadImage
    return extract_offline(text)


async def _ask_claude(text: str, image: bytes | None, media_type: str) -> JobAd:
    content: list = []
    if image:
        data = base64.standard_b64encode(image).decode()
        content.append({"type": "image", "source": {"type": "base64", "media_type": media_type, "data": data}})
    content.append({"type": "text", "text": f"<ad>\n{text or '(picture only)'}\n</ad>"})

    async with anthropic.AsyncAnthropic(api_key=os.getenv("AI_API_KEY") or None, timeout=45, max_retries=1) as client:
        res = await client.beta.messages.parse(
            model=os.getenv("AI_MODEL") or DEFAULT_MODEL,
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
