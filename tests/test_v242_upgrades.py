"""Regression checks for KALKI v2.4.2 uncapped TTS, hardware COM safety, and Cyber defenses."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import concurrent.futures  # noqa: E402
import io  # noqa: E402
import json  # noqa: E402
import wave  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_DIR = os.path.join(ROOT, "app")
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

import api_app  # noqa: E402
import media_mod  # noqa: E402
import pc_hardware  # noqa: E402
import server  # noqa: E402
import tts_service  # noqa: E402
import voice_turn  # noqa: E402


def _make_wav(duration_ms: int = 80, rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    n = int(rate * (duration_ms / 1000.0))
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"\x01\x00" * n)
    return buf.getvalue()


def test_chunk_text_for_tts_and_wav_concat_handle_long_replies():
    long_text = " ".join(f"Sentence number {i} goes hard without truncation." for i in range(60))
    chunks = tts_service.chunk_text_for_tts(long_text, max_chars=950)
    assert len(chunks) >= 3
    assert all(len(c) <= 950 for c in chunks)
    merged = tts_service._concat_wav_bytes([_make_wav(60), _make_wav(60)])
    with wave.open(io.BytesIO(merged), "rb") as w:
        assert w.getnframes() > int(16000 * 0.1)


def test_direct_orpheus_chunks_preserve_long_unbroken_input():
    reply = mock.MagicMock()
    reply.__enter__.return_value.read.return_value = _make_wav()
    with mock.patch.object(server, "_groq_tts_available", return_value=True), mock.patch(
        "urllib.request.urlopen", return_value=reply
    ) as request:
        audio = tts_service._build_groq_tts_bytes("x" * 451)
    chunks = [json.loads(call.args[0].data)["input"] for call in request.call_args_list]
    assert [len(chunk) for chunk in chunks] == [200, 200, 51]
    assert "".join(chunks) == "x" * 451
    with wave.open(io.BytesIO(audio), "rb") as result:
        assert result.getnframes() == 3 * 1280


def test_voice_turn_does_not_truncate_at_1500_chars():
    long_text = "word " * 450  # ~2250 chars
    captured = {}

    def fake_build(txt: str):
        captured["len"] = len(txt)
        return _make_wav(40), "audio/wav", "mock-tts"

    prev_bytes = voice_turn._build_tts_bytes
    voice_turn._build_tts_bytes = fake_build
    try:
        data, mime, provider, err = voice_turn.speech_audio_bytes(long_text)
        assert data and mime == "audio/wav" and provider == "mock-tts" and err == ""
        assert captured["len"] > 2000
    finally:
        voice_turn._build_tts_bytes = prev_bytes


def test_com_apartment_initializes_and_uninitializes_cleanly():
    fake_com = mock.MagicMock()
    with mock.patch.dict(sys.modules, {"comtypes": fake_com}):
        with pc_hardware._com_apartment(use_pythoncom=False):
            pass
    fake_com.CoInitialize.assert_called_once()
    fake_com.CoUninitialize.assert_called_once()


def test_winrt_run_coro_shuts_down_timed_out_executor():
    fake_exec = mock.MagicMock()
    fake_future = mock.MagicMock()
    fake_future.result.side_effect = concurrent.futures.TimeoutError()
    fake_exec.submit.return_value = fake_future

    async def dummy():
        return 1

    with mock.patch.object(media_mod, "_get_winrt_executor", return_value=fake_exec), \
            mock.patch.object(media_mod, "_winrt_exec", fake_exec):
        try:
            media_mod._run_coro(dummy(), timeout=0.05)
            assert False, "Expected TimeoutError"
        except TimeoutError:
            pass
    fake_exec.shutdown.assert_called_once_with(wait=False, cancel_futures=True)


def test_system_telemetry_survives_unavailable_sensors():
    from fastapi.testclient import TestClient

    fake_ps = mock.MagicMock()
    fake_ps.cpu_count.return_value = 8
    fake_ps.cpu_freq.return_value = None
    fake_ps.virtual_memory.return_value = mock.MagicMock(total=16 * 1024**3, used=8 * 1024**3, percent=50.0)
    fake_ps.disk_usage.side_effect = OSError("disk probe blocked")
    fake_ps.net_io_counters.return_value = None
    fake_ps.sensors_battery.return_value = None
    fake_ps.boot_time.side_effect = OSError("boot time blocked")

    client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
    with mock.patch.object(server, "psutil", fake_ps), \
            mock.patch.object(server, "cached_hardware_stats", return_value=(12.5, 50.0, 0.0)):
        r = client.get("/api/system/telemetry", headers={"X-KALKI-Token": server.API_TOKEN})
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert body["cpu_freq_mhz"] is None
    assert body["disk"]["percent"] is None


def test_process_kill_reports_access_denied_instead_of_not_found():
    proc = mock.MagicMock()
    proc.info = {"name": "elevated.exe", "pid": 9999}
    proc.kill.side_effect = server.psutil.AccessDenied(9999)
    with mock.patch.object(server, "ask_native_permission", return_value=True), \
            mock.patch.object(server.psutil, "process_iter", return_value=[proc]):
        msg = server.execute_tool_call("system_control", json.dumps({"action": "process_kill", "target": "elevated.exe"}))
    assert "denied access" in msg.lower()


def test_cyber_revshell_remains_403_disabled():
    from fastapi.testclient import TestClient

    client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
    r = client.post("/api/cyber/revshell", json={"lhost": "127.0.0.1", "lport": 4444},
                    headers={"X-KALKI-Token": server.API_TOKEN})
    assert r.status_code == 403
    assert "disabled" in (r.json().get("error") or "").lower()


def test_analytics_summary_hides_ai_token_cost_from_users():
    import analytics_mod

    s = analytics_mod.summary(period="7d")
    assert isinstance(s, dict)
    assert "ai_usage" not in s
    assert "tokenUsage" in s
    assert "capabilityMix" in s
    assert "security" in s
    usage = s["tokenUsage"]
    assert "total_cost_usd" not in usage
    assert "total_prompt_tokens" not in usage
    assert "total_completion_tokens" not in usage
    assert isinstance(s["security"]["available"], bool)
    if s["security"]["available"]:
        assert 0 <= s["security"]["shieldsEnabled"] <= s["security"]["shieldsTotal"]


def test_shield_sweep_and_cyber_dns_summary_routes():
    from fastapi.testclient import TestClient
    import antivirus
    import cybertools

    client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
    fake_sweep = {
        "ok": True,
        "checked": ["process_monitor"],
        "skipped": ["phishing_shield"],
        "errors": {},
        "monitors": {"process_monitor": {"enabled": True, "running": True}},
        "shield_events": [],
    }
    with mock.patch.object(antivirus, "sweep_active_shields", return_value=fake_sweep):
        r = client.post("/api/antivirus/shields/sweep", json={}, headers={"X-KALKI-Token": server.API_TOKEN})
    assert r.status_code == 200
    assert r.json()["checked"] == ["process_monitor"]

    fake_dns = {"domain": "example.com", "records": {"A": ["93.184.216.34"]}, "findings": []}
    with mock.patch.object(cybertools, "dns_record_summary", return_value=fake_dns):
        r2 = client.post("/api/cyber/dns-summary", json={"host": "example.com"},
                         headers={"X-KALKI-Token": server.API_TOKEN})
    assert r2.status_code == 200
    assert r2.json()["records"]["A"] == ["93.184.216.34"]


def test_neural_hd_edge_default_and_groq_fallback_to_edge():
    import tts_service

    with mock.patch.object(server.config, "TTS_PROVIDER", "edge", create=True):
        assert tts_service._tts_provider() == "edge"
    with mock.patch.object(server.config, "TTS_PROVIDER", "hybrid", create=True):
        assert tts_service._tts_provider() == "hybrid"

    async def fake_edge(text, voice, rate, volume, pitch="+0Hz"):
        return b"ID3-neural-audio"

    with mock.patch.object(server.config, "TTS_PROVIDER", "groq", create=True), \
         mock.patch.object(server.config, "GROQ_API_KEY", "", create=True), \
         mock.patch.object(server.cloud_ai, "configured", return_value=True), \
         mock.patch.object(server.cloud_ai, "speak_bytes", side_effect=RuntimeError("503")), \
         mock.patch.object(server, "_fallback_voice_allowed", return_value=True), \
         mock.patch.object(tts_service, "edge_tts", mock.MagicMock()), \
         mock.patch.object(tts_service, "_speak_async_bytes", side_effect=fake_edge):
        audio, mime, prov = server._build_tts_bytes("Testing Neural HD fallback audio.")
    assert audio == b"ID3-neural-audio"
    assert mime == "audio/mpeg"
    assert prov == "edge"
