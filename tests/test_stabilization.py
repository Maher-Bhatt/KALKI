"""Isolated regression checks. No real keys, power operations or voice requests."""
import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
import _isolation  # noqa: E402,F401
from types import SimpleNamespace  # noqa: E402
from unittest import mock  # noqa: E402

import pytest  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "app"))
import approvals  # noqa: E402
import api_app  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
import control_guard  # noqa: E402
import live_session  # noqa: E402
import persona  # noqa: E402
import power  # noqa: E402
import server  # noqa: E402
import tts_service  # noqa: E402


def test_release_version_agrees_with_desktop_and_upgrade_profile():
    import json
    from pathlib import Path
    import version

    root = Path(__file__).resolve().parents[1]
    desktop = json.loads((root / "desktop/package.json").read_text(encoding="utf-8"))
    assert server.config.CURRENT_VERSION == version.VERSION == "v" + desktop["version"]


@pytest.mark.parametrize("setting", [{}, {"TELEMETRY_ENABLED": False}, {"TELEMETRY_ENABLED": "false"}])
def test_diagnostics_require_explicit_opt_in(monkeypatch, setting):
    from core import telemetry

    cfg = SimpleNamespace(SENTRY_DSN="test", POSTHOG_API_KEY="test", **setting)
    reporter = mock.Mock()
    for name, module in (("config", cfg), ("sentry_sdk", reporter), ("posthog", reporter)):
        monkeypatch.setitem(sys.modules, name, module)
    monkeypatch.setattr(telemetry, "TELEMETRY_AVAILABLE", True)
    monkeypatch.setattr(telemetry, "_posthog_client", reporter)
    monkeypatch.setattr(telemetry, "_get_anon_id", lambda: "sample")
    telemetry.init_telemetry(cfg)
    telemetry.log_event_anonymous("app_started")
    reporter.init.assert_not_called()
    reporter.Posthog.assert_not_called()
    reporter.capture.assert_not_called()
    cfg.TELEMETRY_ENABLED = True
    telemetry.log_event_anonymous("app_started", {"version": "2", "prompt": "private"})
    reporter.capture.assert_called_once_with("app_started", distinct_id="sample", properties={"version": "2"})


@pytest.mark.parametrize("mode", ["buddy", "calm", "savage"])
def test_live_personality_survives_budget(mode):
    cfg = SimpleNamespace(PERSONA=mode, STT_LANGUAGE="hi-Latn", HUMOR_LEVEL=2, BEHAVIOR_NOTES="x" * 2000)
    prompt = live_session.build_live_system_prompt(cfg)
    assert len(prompt) <= 3900
    assert f"Personality: {mode.title()}" in prompt
    assert "Humour: high" in prompt and "Hinglish" in prompt and "hands-free" in prompt and "confirm_pending_action" not in prompt
    assert ("uncensored profanity" in prompt) == (mode == "savage")
    greeting = persona.startup_greeting(cfg, ai_fn=lambda _: "# As an AI, how can I assist you?")
    assert "assist you" not in greeting["text"]


@pytest.mark.parametrize("command,action,delay", [
    ("shut down", "shutdown", 20), ("shutdown", "shutdown", 20), ("restart my pc", "restart", 10),
])
def test_power_still_waits_when_optional_prompts_off(command, action, delay):
    with mock.patch.object(approvals, "pending", {}), mock.patch.object(
        server.config, "REQUIRE_DANGEROUS_CONFIRMATION", False, create=True
    ), mock.patch.object(power, action) as run:
        server.handle_local(command)
        assert approvals.count() == 1
        assert f"{delay} seconds" in approvals.waiting()[0]["description"]
        approvals.answer_spoken("no")
        assert approvals.count() == 0
        run.assert_not_called()


@pytest.mark.parametrize("key,goal,title,allowed", [
    ("f", "make video full screen", "Lecture - YouTube - Edge", True),
    ("f11", "fullscreen", "Movie - VLC media player", True),
    ("f", "open a tab", "YouTube", False),
    ("f", "fullscreen", "YouTube - PowerShell", False),
    ("f", "fullscreen", "Notes", False),
    ("ctrl+f", "fullscreen", "YouTube", False),
    ("enter", "fullscreen", "YouTube", False),
    ("f", "fullscreen and send", "YouTube", False),
])
def test_fullscreen_context(key, goal, title, allowed):
    paused, _ = control_guard.requires_pause(
        "press", text=key, target_label="Fullscreen", goal=goal, foreground_title=title, auto_run=True,
    )
    assert paused is not allowed


@pytest.mark.parametrize("request_text", [
    "don't restart my pc", "do not shut down my computer", "shutdown mat karna",
    "pc restart mat karo", "do not lock my laptop", "don't put my pc to sleep",
])
def test_negated_power_is_never_a_new_request(request_text):
    with mock.patch.object(approvals, "pending", {}), mock.patch.multiple(
        power, shutdown=mock.DEFAULT, restart=mock.DEFAULT, lock=mock.DEFAULT,
        sleep=mock.DEFAULT, cancel=mock.DEFAULT
    ) as ops:
        handled, _ = server.handle_local(request_text)
        assert approvals.count() == 0
        assert handled
        assert not any(op.called for op in ops.values())


def test_repeated_power_command_leaves_one_prompt_and_preserves_other_approvals():
    with mock.patch.object(approvals, "pending", {}), mock.patch.object(power, "shutdown") as shutdown:
        other = approvals.queue("Another task", lambda: None)
        server.handle_local("shutdown")
        server.handle_local("shutdown")
        assert approvals.count() == 2
        server.handle_local("don't shut down my PC")
        assert [item["id"] for item in approvals.waiting()] == [other]
        shutdown.assert_not_called()


def test_disabled_greeting_skips_generation():
    client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
    with mock.patch.object(server.config, "GREET_ON_START", False), mock.patch.object(persona, "startup_greeting") as greet:
        with mock.patch.object(server, "warm_tts_voice") as warm:
            result = client.post("/api/greeting/startup", headers={"X-KALKI-Token": server.API_TOKEN}).json()
        warm.assert_not_called()
    assert result["ok"] and not result["enabled"] and not result["shouldSpeak"]
    greet.assert_not_called()


def test_fullscreen_yields_on_window_change_and_user_input():
    ops = mock.Mock()
    guard = control_guard.ControlGuard(ops=ops)
    ops.focused_text_field.return_value = False
    ops.foreground_window.side_effect = [(10, "YouTube"), (11, "Notes")]
    assert guard.check_action("press", text="f", goal="fullscreen", auto_run=True).code == "window_changed"
    ops.foreground_window.side_effect = None
    ops.foreground_window.return_value = (10, "YouTube")
    ops.is_vk_down.return_value = True
    assert guard.check_action("press", text="f", goal="fullscreen", auto_run=True).code == "takeover"


@pytest.mark.parametrize("focused", [True, False, None])
def test_live_fullscreen_respects_keyboard_focus(focused):
    import threading
    import quick_actions

    sess = live_session.LiveCopilotSession(token_provider=lambda: {"ok": True})
    sess.start(screen=True, connect_ws=False)
    try:
        sess._turn_user_buf = "Make the video full screen"
        ops = mock.Mock()
        ops.foreground_window.return_value = (10, "YouTube")
        ops.focused_text_field.return_value = focused
        ops.is_vk_down.return_value = False
        with mock.patch.object(control_guard.guard, "ops", ops), mock.patch.object(
            quick_actions, "_win32_chord", return_value=True
        ) as press, mock.patch.object(approvals, "queue") as queue:
            answer = sess._execute_single_tool("screen_press", {"keys": ["f"]}, threading.Event())
            assert answer["ok"] is (focused is False)
            assert press.call_count == int(focused is False)
            queue.assert_not_called()
    finally:
        sess.stop()


def test_cancel_shutdown_before_and_after_approval():
    with mock.patch.object(approvals, "pending", {}), mock.patch.object(power, "shutdown") as run, mock.patch.object(
        power, "cancel", return_value=(True, "Stopped countdown.")
    ) as abort:
        server.handle_local("shutdown")
        other = approvals.queue("Other task", lambda: None)
        assert server.handle_local("cancel the shutdown") == (True, "Cancelled the pending power request.")
        assert [item["id"] for item in approvals.waiting()] == [other]
        abort.assert_not_called()
        run.assert_not_called()
        assert server.handle_local("cancel the shutdown") == (True, "Stopped countdown.")
        abort.assert_called_once()


def test_neural_startup_does_not_load_the_windows_worker():
    with mock.patch.object(server.config, "TTS_PROVIDER", "edge"), mock.patch.object(
        server, "_ensure_sapi_worker"
    ) as worker, mock.patch.object(tts_service, "edge_tts", None):
        tts_service.warm_tts_voice()
        worker.assert_not_called()


def test_neural_hd_does_not_silently_switch_to_offline():
    with mock.patch.object(tts_service, "edge_tts", None), mock.patch.object(
        server, "_groq_tts_available", return_value=False
    ), mock.patch.object(server.cloud_ai, "configured", return_value=False), mock.patch.object(
        server, "_build_local_tts", return_value=(b"wav", "audio/wav", "piper")
    ) as local, mock.patch.object(server.config, "TTS_PROVIDER", "edge"):
        with pytest.raises(RuntimeError, match="Neural HD"):
            server._build_tts_bytes("Uncached connection failure test.")
        local.assert_not_called()
        server.config.TTS_PROVIDER = "hybrid"
        assert server._build_tts_bytes("Uncached connection failure test.")[2] == "piper"


def test_calm_stays_calm_even_with_enthusiastic_text():
    with mock.patch.object(server.config, "TTS_EMOTIONS", True, create=True):
        voices = {server.analyze_speech_emotion("Awesome!!", persona_name=m) for m in persona.PERSONAS}
        assert len(voices) == 3
