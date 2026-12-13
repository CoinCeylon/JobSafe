"""The same check over HTTP, for demos without Telegram. Run: pnpm dev:ai  (docs at /docs)

Local use only: it has no login, and each call can cost AI credit.
"""

from fastapi import FastAPI
from pydantic import BaseModel, Field

from .check import Answer, check
from .extract import provider

app = FastAPI(title="JobSafe AI service")


class AdText(BaseModel):
    text: str = Field(min_length=1, max_length=8000)


@app.get("/health")
def health() -> dict:
    return {"ok": True, "ai_provider": provider()}


@app.post("/check")
async def check_text(body: AdText) -> Answer:
    return await check(body.text)
