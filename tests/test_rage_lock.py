"""Mocked unit and API tests for Track C companion rage-lock backend contracts."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401  Isolates test profile.

from pathlib import Path as _Path

_ROOT = _Path(__file__).resolve().parent.parent
_sys.path.insert(0, str(_ROOT / "app"))

import asyncio
import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from starlette.requests import Request


def _make_request(payload: dict, token: str | None = None) -> Request:
    body = json.dumps(payload).encode("utf-8")

    async def receive():
        return {"type": "http.request", "body": body, "more_body": False}

    headers = []
    if token:
        headers.append((b"x-kalki-token", token.encode("utf-8")))
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/test",
        "headers": headers,
        "query_string": b"",
    }
    return Request(scope, receive)


def test_persona_pet_poke_reply_progression():
    import persona

    cfg = {"OWNER_NAME": "Maher", "PERSONA": "buddy", "ROAST_MODE": False}
    r1 = persona.pet_poke_reply(cfg, hits=1, action="hit", threshold=6, armed=True)
    r2 = persona.pet_poke_reply(cfg, hits=2, action="hit", threshold=6, armed=True)
    r4 = persona.pet_poke_reply(cfg, hits=4, action="hit", threshold=6, armed=True)
    r6 = persona.pet_poke_reply(cfg, hits=6, action="rage", threshold=6, armed=True)
    ru = persona.pet_poke_reply(cfg, hits=1, action="unlock", threshold=6, armed=True)

    assert r1["ok"] and r1["stage"] == "notice" and r1["text"]
    assert r2["ok"] and r2["stage"] == "annoyed" and r2["text"]
    assert r4["ok"] and r4["stage"] == "warning" and r4["text"]
    assert r6["ok"] and r6["stage"] == "rage" and r6["text"]
    assert ru["ok"] and ru["stage"] == "unlock" and ru["text"]
    assert "Sir" not in (r1["text"] + r2["text"] + r4["text"] + r6["text"] + ru["text"])


def test_lock_pc_workflow_uses_native_user32_no_rundll32():
    import workflows

    mock_user32 = MagicMock()
    mock_user32.LockWorkStation.return_value = 1
    with patch("os.name", "nt"), patch.dict(workflows.MODES, {"__test_lock": [("lock_pc",)]}), patch("subprocess.Popen") as popen, patch(
        "subprocess.run"
    ) as run, patch("ctypes.windll", create=True, new=SimpleNamespace(user32=mock_user32)):
        assert workflows.requires_confirmation("__test_lock") is True
        res = workflows.run_mode("__test_lock")
    assert res["ok"] is True
    mock_user32.LockWorkStation.assert_called_once()
    popen.assert_not_called()
    run.assert_not_called()


def test_api_pet_react_and_native_lock_route():
    import api_app
    import runtime_security
    import server

    app = api_app.create_app()
    endpoints = {r.path: r.endpoint for r in app.routes if hasattr(r, "path") and hasattr(r, "endpoint")}

    react_ep = endpoints["/api/pet/react"]
    lock_ep = endpoints["/api/system/lock_workstation"]
    tok = runtime_security.get_api_token()

    async def _run():
        resp = await react_ep(_make_request({"hits": 5, "threshold": 6, "armed": True, "action": "hit"}))
        data = json.loads(resp.body.decode("utf-8"))
        assert resp.status_code == 200
        assert data["stage"] == "warning"

        unauth = await lock_ep(_make_request({"confirmed": True, "source": "companion_rage"}))
        assert unauth.status_code == 401

        bad = await lock_ep(_make_request({"confirmed": False, "source": "other"}, token=tok))
        assert bad.status_code == 400

        with patch.object(server, "lock_workstation_native", return_value=(True, 0, "Workstation lock initiated.")):
            ok_res = await lock_ep(_make_request({"confirmed": True, "source": "companion_rage"}, token=tok))
            ok_data = json.loads(ok_res.body.decode("utf-8"))
            assert ok_res.status_code == 200
            assert ok_data == {"ok": True, "initiated": True, "winError": 0, "error": ""}

        with patch.object(server, "lock_workstation_native", return_value=(False, 5, "Access denied")):
            deny_res = await lock_ep(_make_request({"confirmed": True, "source": "companion_rage"}, token=tok))
            deny_data = json.loads(deny_res.body.decode("utf-8"))
            assert deny_res.status_code == 500
            assert deny_data["initiated"] is False
            assert deny_data["winError"] == 5

    asyncio.run(_run())
