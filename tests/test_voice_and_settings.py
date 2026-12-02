"""Track E & F verification: OWNER_TITLE default clarity, lm_studio local routing, and no unprompted Sir strings."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import json
from pathlib import Path as _Path
from types import SimpleNamespace
from unittest.mock import patch

_ROOT = _Path(__file__).resolve().parent.parent
_sys.path.insert(0, str(_ROOT / "app"))


def test_owner_title_default_empty_and_config_errors_neutral():
    import settings_schema
    import server

    assert settings_schema.validate("OWNER_TITLE", "") == ""
    assert settings_schema.SCHEMA["OWNER_TITLE"].default == ""

    with patch.object(server.config, "OPENAI_API_KEY", "", create=True):
        try:
            server.ask_openai([{"role": "user", "content": "hi"}])
            raise AssertionError("Expected ValueError")
        except ValueError as exc:
            assert "Sir" not in str(exc)

    with patch.object(server.config, "GEMINI_API_KEY", "", create=True):
        try:
            server.ask_gemini([{"role": "user", "content": "hi"}])
            raise AssertionError("Expected ValueError")
        except ValueError as exc:
            assert "Sir" not in str(exc)

    with patch.object(server.config, "ANTHROPIC_API_KEY", "", create=True):
        try:
            server.ask_anthropic([{"role": "user", "content": "hi"}])
            raise AssertionError("Expected ValueError")
        except ValueError as exc:
            assert "Sir" not in str(exc)


def test_lm_studio_local_model_routing_wired():
    import server

    class _FakeResp:
        def __init__(self, payload: dict):
            self._raw = json.dumps(payload).encode("utf-8")

        def read(self):
            return self._raw

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def _fake_urlopen(req, timeout=5):
        url = req.full_url if hasattr(req, "full_url") else str(req)
        if "/v1/models" in url:
            return _FakeResp({"data": [{"id": "qwen2.5-coder-7b"}]})
        if "/v1/chat/completions" in url:
            return _FakeResp({"choices": [{"message": {"content": "Local LM Studio reply ok"}}]})
        raise AssertionError(f"Unexpected URL: {url}")

    with patch("urllib.request.urlopen", side_effect=_fake_urlopen):
        assert server._lm_studio_reachable() is True
        reply = server._ask_model("lm_studio", [{"role": "user", "content": "ping"}])
        assert reply == "Local LM Studio reply ok"
