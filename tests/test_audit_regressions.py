"""Isolated regressions for the December 4 security, overlay and speech audit."""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
import antivirus
import server
import speech_providers
import tts_service
import pytest
import piper_speech


@pytest.mark.parametrize("text,tag,prefix", [
    ("你好世界", "zh", "zh-"), ("今日はいい天気です", "ja", "ja-"),
    ("नमस्ते दुनिया", "deva", "hi-"), ("مرحبا", "ar", "ar-"),
    ("வணக்கம்", "ta", "ta-"), ("안녕하세요", "ko", "ko-"),
])
def test_native_voice_routing(text, tag, prefix):
    assert server._text_script_tag(text) == tag
    assert server._select_speech_voice(text, "en-US-AndrewNeural").startswith(prefix)


@pytest.mark.parametrize("provider", ["elevenlabs", "openai"])
def test_cloud_provider_used_for_both_paths(provider, tmp_path):
    key_name = "ELEVENLABS_API_KEY" if provider == "elevenlabs" else "OPENAI_API_KEY"
    with mock.patch.object(server.config, "TTS_PROVIDER", provider), \
         mock.patch.object(server.config, key_name, "test-key", create=True), \
         mock.patch.object(speech_providers, "synthesize", return_value=(b"audio", "audio/mpeg", provider)) as synth:
        assert server._build_tts_bytes("नमस्ते") == (b"audio", "audio/mpeg", provider)
        path, used = server._build_tts_file("नमस्ते")
        try:
            assert Path(path).read_bytes() == b"audio"
            assert used == provider
            assert synth.call_count == 2
        finally:
            Path(path).unlink()


def test_missing_key_never_sends_request():
    with mock.patch.object(speech_providers.urllib.request, "urlopen") as send:
        with pytest.raises(ValueError, match="API key"):
            speech_providers.synthesize("elevenlabs", "hello", "")
        send.assert_not_called()


@pytest.mark.parametrize("provider", ["openai", "elevenlabs"])
def test_provider_request_and_response_validation(provider):
    response = mock.MagicMock()
    response.__enter__.return_value = response
    response.headers = {"Content-Type": "audio/mpeg"}
    response.read.return_value = b"MP3"
    with mock.patch.object(speech_providers.urllib.request, "urlopen", return_value=response) as send:
        assert speech_providers.synthesize(provider, "नमस्ते", "secret")[0] == b"MP3"
        request = send.call_args.args[0]
        assert request.full_url.startswith("https://")
        assert "secret" not in request.full_url
        response.headers = {"Content-Type": "application/json"}
        with pytest.raises(RuntimeError, match="invalid speech"):
            speech_providers.synthesize(provider, "hello", "secret")


def test_piper_silence_falls_back_to_matching_windows_voice():
    with mock.patch.object(server.os, "name", "nt"), \
         mock.patch.object(piper_speech, "synthesize", side_effect=RuntimeError("No model")), \
         mock.patch.object(server, "_fallback_voice_allowed", return_value=True), \
         mock.patch.object(server, "_build_fast_sapi_bytes", return_value=b"windows") as sapi, \
         mock.patch.object(server.cloud_ai, "speak_bytes") as cloud:
        assert server._build_local_tts("नमस्ते", "hi-IN", "piper") == (b"windows", "audio/wav", "windows-sapi")
    sapi.assert_called_once_with("नमस्ते", "hi-IN")
    cloud.assert_not_called()


def test_incomplete_security_scan_does_not_claim_clean():
    with mock.patch.object(antivirus.os.path, "exists", return_value=False), \
         mock.patch.object(antivirus, "scan_processes", return_value={"ok": True, "suspicious": []}), \
         mock.patch.object(antivirus, "_run_defender_quick_scan", return_value={"ran": False}), \
         mock.patch.object(antivirus, "_record_scan_event"):
        report = antivirus.scan_quick()
    assert report["clean"] is False
    assert report["verdict"] == "unchecked"
    assert "incomplete" in report["summary"]


def test_unreadable_directories_make_scan_partial_even_if_defender_completes():
    def walk(_folder, onerror):
        onerror(PermissionError("Access denied"))
        return iter(())
    with mock.patch.object(antivirus.os.path, "exists", return_value=True), \
         mock.patch.object(antivirus.os, "walk", side_effect=walk), \
         mock.patch.object(antivirus, "scan_processes", return_value={"ok": True, "suspicious": []}), \
         mock.patch.object(antivirus, "_run_defender_quick_scan", return_value={"ran": True, "exit_code": 0}), \
         mock.patch.object(antivirus, "_record_scan_event"):
        report = antivirus.scan_quick()
    assert report["skipped_folders"] > 0
    assert not report["clean"]
    assert report["scan_status"] == "partial"


def test_defender_exit_two_without_evidence_is_not_a_detection():
    with mock.patch.object(antivirus, "_find_mpcmdrun", return_value="fake.exe"), \
         mock.patch.object(antivirus.subprocess, "run", return_value=mock.Mock(returncode=2, stdout="Scan failed", stderr="")):
        report = antivirus._run_defender_quick_scan()
    assert not report["detected"]
    assert report["error"]


def test_missing_quarantine_payload_preserves_record(tmp_path):
    with mock.patch.object(antivirus, "_get_data_dir", return_value=str(tmp_path)), \
         mock.patch.object(antivirus.os.path, "exists", return_value=True), \
         mock.patch.object(antivirus.os.path, "isfile", return_value=False), \
         mock.patch.object(antivirus.safe_json, "read_json", return_value=[{"id": "test", "quarantine_path": "missing", "original_path": "original"}]), \
         mock.patch.object(antivirus.safe_json, "write_json") as write:
        result = antivirus.resolve_quarantine("test", "restore")
    assert not result["ok"]
    write.assert_not_called()


def test_piper_missing_language_does_not_use_english(tmp_path):
    (tmp_path / "en_US-test-medium.onnx").touch()
    with pytest.raises(RuntimeError, match="No Piper voice installed for hi_IN"):
        piper_speech.synthesize("नमस्ते", "hi-IN", str(tmp_path))


def test_piper_routes_hindi_locally_and_file_is_wav():
    with mock.patch.object(server.config, "TTS_PROVIDER", "piper"), \
         mock.patch.object(server.config, "STT_LANGUAGE", "en-IN"), \
         mock.patch.object(piper_speech, "synthesize", return_value=(b"RIFFaudio", "audio/wav", "piper")) as synth, \
         mock.patch.object(speech_providers, "synthesize") as cloud:
        path, provider = server._build_tts_file("नमस्ते")
        try:
            assert path.endswith(".wav")
            assert provider == "piper"
            assert synth.call_args.args[1] == "hi-IN"
            cloud.assert_not_called()
        finally:
            Path(path).unlink()


def test_hinglish_piper_uses_english_model_and_dutch_routes_properly(tmp_path):
    assert server.persona.normalize_language_code("nl-NL") == "nl-NL"
    assert server.persona.normalize_language_code("nl") == "nl-NL"
    assert server._LOCALE_DEFAULT_VOICES["nl-NL"].startswith("nl-NL-")
    # hi-Latn looks for en_*.onnx rather than hi_*.onnx so Romanised Hinglish speaks cleanly
    (tmp_path / "en_IN-test-medium.onnx").touch()
    with pytest.raises(RuntimeError, match="for en_IN"):
        piper_speech.synthesize("Haan bhai!", "hi-Latn", str(tmp_path))


def test_groq_tts_error_falls_back_to_local_tts():
    with mock.patch.object(server.config, "TTS_PROVIDER", "groq"), \
         mock.patch.object(server.config, "ACCOUNT_PLAN", "pro"), \
         mock.patch.object(server.config, "STT_LANGUAGE", "en-IN"), \
         mock.patch.object(server.config, "GROQ_API_KEY", ""), \
         mock.patch.object(server.cloud_ai, "configured", return_value=True), \
         mock.patch.object(server.cloud_ai, "speak_bytes", side_effect=RuntimeError("429 rate limited")), \
         mock.patch.object(tts_service, "edge_tts", None), \
         mock.patch.object(server, "_fallback_voice_allowed", return_value=True), \
         mock.patch.object(server, "_build_local_tts", return_value=(b"RIFFlocal", "audio/wav", "piper")) as local_tts:
        audio, mime, prov = server._build_tts_bytes("Hello there")
    assert audio == b"RIFFlocal"
    assert mime == "audio/wav"
    assert prov == "piper"
    local_tts.assert_called_once()


def test_piper_short_phrase_wav_cache_avoids_resynthesis(tmp_path):
    (tmp_path / "en_IN-test-medium.onnx").touch()
    (tmp_path / "en_IN-test-medium.onnx.json").write_text("{}", encoding="utf-8")
    synth_calls = 0

    class FakeVoice:
        def synthesize_wav(self, text, wav_file):
            nonlocal synth_calls
            synth_calls += 1
            wav_file.setnchannels(1)
            wav_file.setsampwidth(2)
            wav_file.setframerate(22050)
            wav_file.writeframes(b"\x01\x00" * 16)

    fake_piper_mod = mock.Mock()
    fake_piper_mod.PiperVoice.load.return_value = FakeVoice()
    piper_speech.clear_wav_cache()
    with mock.patch.dict(sys.modules, {"piper": fake_piper_mod}):
        b1, m1, p1 = piper_speech.synthesize("Muted.", "en-IN", str(tmp_path))
        b2, m2, p2 = piper_speech.synthesize("Muted.", "en-IN", str(tmp_path))
    assert b1 == b2 and b1.startswith(b"RIFF")
    assert (m1, p1) == (m2, p2) == ("audio/wav", "piper")
    assert synth_calls == 1
    piper_speech.clear_wav_cache()


def test_edge_tts_error_uses_cloud_ai_voice_before_local_sapi():
    with mock.patch.object(server.config, "TTS_PROVIDER", "edge"), \
         mock.patch.object(server.config, "GROQ_API_KEY", ""), \
         mock.patch.object(tts_service, "_speak_async_bytes", side_effect=RuntimeError("edge unreachable")), \
         mock.patch.object(server.cloud_ai, "configured", return_value=True), \
         mock.patch.object(server.cloud_ai, "speak_bytes", return_value=(b"RIFFcloud", "audio/wav", "kalki-cloud")) as cloud_tts, \
         mock.patch.object(server, "_build_local_tts") as local_tts:
        audio, mime, prov = server._build_tts_bytes("Hello from Microsoft Store.")
    assert audio == b"RIFFcloud"
    assert mime == "audio/wav"
    assert prov == "kalki-cloud"
    cloud_tts.assert_called_once()
    local_tts.assert_not_called()
