"""The whole path: ad -> extraction -> backend -> reply, with a fake backend and fake AI APIs."""

import asyncio
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app import bot
from app.check import check

from .conftest import ADS

FAKE, REAL = (next(a for a in ADS if a["id"] == i) for i in ("en-07", "en-01"))
GEMINI = "/v1/models/gemini-3.1-flash-lite:generateContent"
HIGH = {"verdict": "HIGH_RISK", "reasons": ["Agency licence not found or not active"], "reason_codes": ["licence_not_active"]}


@pytest.fixture
def server(monkeypatch):
    """One local server playing the backend, api.anthropic.com and the Gemini API. Set .replies[path] = (status, json)."""
    state = SimpleNamespace(replies={"/api/bot/check": (200, HIGH)}, seen=[])

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            path = self.path.split("?")[0]
            state.seen.append((path, json.loads(self.rfile.read(int(self.headers["content-length"])))))
            status, body = state.replies[path]
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *_):
            pass

    srv = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    state.url = f"http://127.0.0.1:{srv.server_port}"
    monkeypatch.setenv("BACKEND_URL", state.url)
    monkeypatch.setenv("ANTHROPIC_BASE_URL", state.url)
    monkeypatch.setenv("GOOGLE_GEMINI_BASE_URL", state.url)
    yield state
    srv.shutdown()
    srv.server_close()


def use_claude(monkeypatch, server, extracted=None, status=200, stop="end_turn"):
    monkeypatch.setenv("AI_PROVIDER", "anthropic")
    monkeypatch.setenv("AI_API_KEY", "test-key")
    body = {
        "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-opus-5-5",
        "content": [{"type": "text", "text": json.dumps(extracted)}] if extracted else [],
        "stop_reason": stop, "stop_sequence": None, "usage": {"input_tokens": 1, "output_tokens": 1},
    } if status == 200 else {"type": "error", "error": {"type": "authentication_error", "message": "bad key"}}
    server.replies["/v1/messages"] = (status, body)


def use_gemini(monkeypatch, server, extracted=None, status=200):
    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.setenv("AI_API_KEY", "test-key")
    body = {"candidates": [{"content": {"role": "model", "parts": [{"text": json.dumps(extracted)}]}, "finishReason": "STOP"}]}
    if not extracted:
        body = {"promptFeedback": {"blockReason": "SAFETY"}}
    if status != 200:
        body = {"error": {"code": status, "message": "bad key", "status": "INVALID_ARGUMENT"}}
    server.replies[GEMINI] = (status, body)


def run(*args):
    return asyncio.run(check(*args))


def test_text_ad_without_any_key(server):
    a = run(FAKE["text"])
    assert a.verdict == "HIGH_RISK" and "Do not pay" in a.reply
    path, sent = server.seen[0]
    assert path == "/api/bot/check" and "is_job_ad" not in sent and "urgent_pressure" in sent["red_flags"]


def test_backend_down_says_do_not_pay(monkeypatch):
    monkeypatch.setenv("BACKEND_URL", "http://127.0.0.1:9")
    a = run(REAL["text"])
    assert a.verdict is None and "Don't pay anything yet" in a.reply


def test_small_talk_gets_help_not_a_verdict(server):
    assert run("hello").verdict is None and server.seen == []


def test_picture_without_ai_is_never_judged_by_its_caption(server):
    a = run(REAL["text"], b"jpeg")
    assert a.verdict is None and "can't read pictures" in a.reply and server.seen == []


def test_claude_reads_a_picture(monkeypatch, server):
    use_claude(monkeypatch, server, {**REAL["expected"], "is_job_ad": True, "licence_no": " js-lic-1001 ", "country": "UAE"})
    run("", b"jpeg", "image/png")
    (path, req), (_, sent) = server.seen
    assert path == "/v1/messages" and req["model"] == "claude-opus-5-5"
    assert req["messages"][0]["content"][0]["source"]["media_type"] == "image/png"
    assert req["output_config"]["effort"] == "low" and req["output_config"]["format"]["type"] == "json_schema"
    assert sent["licence_no"] == "JS-LIC-1001" and sent["country"] == "United Arab Emirates"


@pytest.mark.parametrize(("status", "stop"), [(401, None), (200, "refusal")])
def test_ai_failure_uses_rules_for_text_and_refuses_pictures(monkeypatch, server, status, stop):
    use_claude(monkeypatch, server, status=status, stop=stop)
    assert run(FAKE["text"]).verdict == "HIGH_RISK"
    assert run(FAKE["text"], b"jpeg").verdict is None


def test_gemini_reads_a_picture(monkeypatch, server):
    use_gemini(monkeypatch, server, {**REAL["expected"], "is_job_ad": True, "country": "Dubai"})
    assert run("", b"jpeg", "image/png").verdict == "HIGH_RISK"
    (path, req), (_, sent) = server.seen
    assert path == GEMINI and req["contents"][0]["parts"][0]["inlineData"]["mime_type"] == "image/png"
    cfg = req["generationConfig"]
    assert cfg["thinkingConfig"]["thinking_level"] == "LOW" and "red_flags" in cfg["responseJsonSchema"]["required"]
    assert sent["job_order_id"] == "JOB-2026-001" and sent["country"] == "United Arab Emirates"


@pytest.mark.parametrize("status", [400, 200])  # bad key; blocked by a safety filter
def test_gemini_failure_uses_rules_for_text_and_refuses_pictures(monkeypatch, server, status):
    use_gemini(monkeypatch, server, status=status)
    assert run(FAKE["text"]).verdict == "HIGH_RISK"
    assert run(FAKE["text"], b"jpeg").verdict is None


def message(**kw):
    base = dict(text=None, caption=None, photo=(), document=None, chat_id=1, reply_text=AsyncMock())
    return SimpleNamespace(**(base | kw))


def send(msg):
    ctx = SimpleNamespace(bot=SimpleNamespace(send_chat_action=AsyncMock()))
    asyncio.run(bot.on_message(SimpleNamespace(effective_message=msg), ctx))
    return msg.reply_text.await_args.args[0]


def test_bot_answers_a_forwarded_text(server):
    assert send(message(text=FAKE["text"])).startswith("⚠️")


def test_bot_downloads_the_largest_photo(monkeypatch, server):
    use_claude(monkeypatch, server, {**FAKE["expected"], "is_job_ad": True})
    file = SimpleNamespace(download_as_bytearray=AsyncMock(return_value=bytearray(b"jpeg")))
    big = SimpleNamespace(file_size=1000, get_file=AsyncMock(return_value=file))
    assert send(message(photo=(SimpleNamespace(), big))).startswith("⚠️")


def test_bot_rejects_other_files():
    doc = SimpleNamespace(mime_type="application/pdf", file_size=10)
    assert "can't read pictures" in send(message(document=doc))


def test_bot_builds():
    assert bot.build("123:abc").handlers
