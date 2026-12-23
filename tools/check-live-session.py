"""Offline contract check for the GPT Live session bridge."""

import asyncio
from pathlib import Path
import sys
from unittest.mock import patch

from starlette.requests import Request

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import main


class FakeResponse:
    status_code = 201
    text = ""

    def json(self):
        return {"session": {"id": "live_test"}, "transport": {"type": "webrtc", "sdp": "answer-sdp"}}


class FakeClient:
    def __init__(self, *, timeout):
        assert timeout == 30

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args):
        return None

    async def post(self, url, *, headers, json):
        assert url == "https://api.openai.com/v1/live/sessions"
        assert headers["Authorization"] == "Bearer test-key"
        assert json["transport"] == {"type": "webrtc", "sdp": "offer-sdp"}
        session = json["session"]
        assert session["model"] == "gpt-live-1.2"
        assert session["speech_eagerness"] == "medium"
        assert session["delegation"]["type"] == "responses"
        backend = session["delegation"]["responses"]
        assert backend["parallel_tool_calls"] is False
        assert backend["tool_choice"] == "auto"
        names = {tool["name"] for tool in backend["tools"]}
        assert "query_text2sql" in names
        assert "get_movie_detail" in names
        assert "show_results_as" in names
        assert all(tool["type"] == "function" and tool["strict"] is False for tool in backend["tools"])
        return FakeResponse()


async def check():
    async def receive():
        return {"type": "http.request", "body": b"offer-sdp", "more_body": False}

    request = Request({"type": "http", "method": "POST", "path": "/session", "query_string": b"", "headers": []}, receive)
    with patch.dict(main.os.environ, {"OPENAI_LIVE_MODEL": "gpt-live-1.2"}), patch.object(main, "require_openai_api_key", return_value="test-key"), patch.object(
        main, "write_client_log"
    ), patch.object(main.httpx, "AsyncClient", FakeClient):
        response = await main.create_live_session(request)
    assert response.body == b"answer-sdp"
    assert response.headers["content-type"].startswith("application/sdp")
    assert response.headers["x-openai-call-id"] == "live_test"
    for event in (
        "live_session_started", "live_session_closed", "live_delegation_created",
        "live_backend_completed", "live_backend_failed", "live_error", "live_text_sent",
    ):
        assert event in main.HARNESS_LOG_EVENTS, event
    print("Live session bridge: OK")


if __name__ == "__main__":
    asyncio.run(check())
