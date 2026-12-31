"""Isolated regressions for the December 4 security, overlay and speech audit."""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
from concurrent.futures import Future
from pathlib import Path
from queue import Empty, Queue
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
         mock.patch.object(server, "_fallback_voice_allowed", return_value=True), \
         mock.patch.object(server, "_build_local_tts", return_value=(b"RIFFlocal", "audio/wav", "piper")) as local_tts:
        audio, mime, prov = server._build_tts_bytes("Hello there")
    assert audio == b"RIFFlocal"
    assert mime == "audio/wav"
    assert prov == "piper"
    local_tts.assert_called_once()


@pytest.mark.parametrize(("text", "locale"), [("नमस्ते", "hi-IN"), ("Haan bhai", "hi-Latn")])
def test_non_english_groq_selection_uses_local_speech(text, locale):
    with mock.patch.object(server.config, "TTS_PROVIDER", "groq"), \
         mock.patch.object(server.config, "STT_LANGUAGE", "hi-Latn"), \
         mock.patch.object(server, "_build_local_tts", return_value=(b"wav", "audio/wav", "piper")) as local, \
         mock.patch.object(server, "_build_groq_tts_bytes") as byok, \
         mock.patch.object(server.cloud_ai, "speak_bytes") as hosted:
        assert server._build_tts_bytes(text) == (b"wav", "audio/wav", "piper")
    local.assert_called_once_with(text, locale, "piper")
    byok.assert_not_called()
    hosted.assert_not_called()


def test_sapi_worker_initialization_failure_is_visible_and_next_request_retries():
    client = mock.Mock()
    com = mock.Mock(client=client)
    com.CoInitialize.side_effect = [OSError("fixture initialization failed"), None]
    with mock.patch.dict(sys.modules, {"comtypes": com, "comtypes.client": client}), \
         mock.patch.object(tts_service, "_SAPI_WORKER", None), \
         mock.patch.object(tts_service, "_SAPI_REQ_Q", None), \
         mock.patch.object(tts_service, "_SAPI_STARTUP", None):
        _, failed = tts_service._ensure_sapi_worker()
        tts_service._SAPI_WORKER.join(timeout=2)
        with pytest.raises(RuntimeError, match="fixture initialization failed"):
            failed.result(timeout=2)
        requests, ready = tts_service._ensure_sapi_worker()
        try:
            assert ready.result(timeout=2) is None
        finally:
            requests.put(None)
            tts_service._SAPI_WORKER.join(timeout=2)
    assert com.CoInitialize.call_count == 2
    com.CoUninitialize.assert_called_once()


def test_sapi_synthesis_timeout_reports_which_operation_stalled():
    ready = Future()
    ready.set_result(None)
    requests = mock.Mock()
    reply = mock.Mock()
    reply.get.side_effect = Empty
    with mock.patch.object(server.os, "name", "nt"), \
         mock.patch.object(server, "_ensure_sapi_worker", return_value=(requests, ready)), \
         mock.patch.object(tts_service, "Queue", return_value=reply):
        with pytest.raises(RuntimeError, match="did not synthesize speech"):
            tts_service._build_fast_sapi_bytes("Test speech")
    requests.put.assert_called_once()


def test_sapi_worker_reselects_voice_after_a_preference_change():
    voice = mock.Mock()
    stream = mock.Mock()
    stream.Format.GetWaveFormatEx.return_value = mock.Mock(Channels=1, BitsPerSample=16, SamplesPerSec=22050)
    stream.GetData.return_value = b"\x01\x00"
    client = mock.Mock()
    client.CreateObject.side_effect = {"SAPI.SpVoice": voice, "SAPI.SpMemoryStream": stream}.__getitem__
    com = mock.Mock(client=client)
    requests, reply = Queue(), Queue()
    requests.put(("Hello", "david", "en-US", 0, reply))
    requests.put(("Hello again", "zira", "en-US", 0, reply))
    requests.put(None)
    with mock.patch.dict(sys.modules, {"comtypes": com, "comtypes.client": client}), \
         mock.patch.object(server, "_sapi_voice_token") as choose:
        tts_service._sapi_worker_loop(requests)
    assert choose.call_args_list == [mock.call(voice, "en-US", "david"), mock.call(voice, "en-US", "zira")]
    for _ in range(2):
        ok, audio = reply.get_nowait()
        assert ok and audio.startswith(b"RIFF")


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


def _fixture_voice(sample):
    def synthesize(text, output):
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(22050)
        output.writeframes(sample * 16)
    return mock.Mock(synthesize_wav=synthesize)


def _fixture_pack(directory, name):
    model = directory / f"{name}.onnx"
    model.write_bytes(b"model")
    model.with_suffix(".onnx.json").write_text("{}", encoding="utf-8")
    return model


def test_piper_tries_remaining_local_voices_and_reports_all_failed(tmp_path):
    first = _fixture_pack(tmp_path, "en_IN-a-medium")
    second = _fixture_pack(tmp_path, "en_IN-b-medium")
    third = _fixture_pack(tmp_path, "en_US-c-medium")
    _fixture_pack(tmp_path, "hi_IN-other-medium")
    module = mock.Mock()
    module.PiperVoice.load.side_effect = [
        KeyError("num_symbols"), _fixture_voice(b""), _fixture_voice(b"\x01\x00"),
    ]
    with mock.patch.dict(sys.modules, {"piper": module}):
        audio, mime, provider = piper_speech.synthesize("Hello", "en-in", str(tmp_path))
        assert audio.startswith(b"RIFF") and (mime, provider) == ("audio/wav", "piper")
        assert module.PiperVoice.load.call_args_list == [
            mock.call(str(path), use_cuda=False) for path in (first, second, third)
        ]
        module.PiperVoice.load.side_effect = KeyError("num_symbols")
        with pytest.raises(RuntimeError, match="No working Piper voice") as failure:
            piper_speech.synthesize("Hello", "en-IN", str(tmp_path))
        assert isinstance(failure.value.__cause__, KeyError)


def test_piper_reloads_after_model_and_config_replacement(tmp_path):
    model = _fixture_pack(tmp_path, "en_IN-local-medium")
    module = mock.Mock()
    module.PiperVoice.load.side_effect = [_fixture_voice(bytes([n, 0])) for n in (1, 2, 3)]
    with mock.patch.dict(sys.modules, {"piper": module}):
        def render():
            return piper_speech.synthesize("Muted.", "hi-Latn", str(tmp_path))[0]

        first = render()
        assert render() == first
        model.write_bytes(b"updated model")
        second = render()
        model.with_suffix(".onnx.json").write_text('{"revision":2}', encoding="utf-8")
        third = render()
        assert len({first, second, third}) == 3
        assert module.PiperVoice.load.call_count == 3


def test_piper_silent_frames_fall_through_before_caching(tmp_path):
    _fixture_pack(tmp_path, "en_IN-a")
    second = _fixture_pack(tmp_path, "en_IN-b")
    module = mock.Mock()
    module.PiperVoice.load.side_effect = [_fixture_voice(bytes(2)), _fixture_voice(bytes([1, 0]))]
    with mock.patch.dict(sys.modules, {"piper": module}):
        audio, _, _ = piper_speech.synthesize("Test", "en-IN", str(tmp_path))
    assert audio.endswith(bytes([1, 0]) * 16)
    module.PiperVoice.load.assert_called_with(str(second), use_cuda=False)


def test_sapi_worker_rejects_silence_and_partial_frames_then_recovers():
    stream = mock.Mock()
    stream.Format.GetWaveFormatEx.return_value = mock.Mock(Channels=2, BitsPerSample=16, SamplesPerSec=22050)
    stream.GetData.side_effect = [bytes(32), bytes([1, 0]), bytes([0, 0, 1, 0])]
    client = mock.Mock()
    client.CreateObject.side_effect = {"SAPI.SpVoice": mock.Mock(), "SAPI.SpMemoryStream": stream}.__getitem__
    requests, reply = Queue(), Queue()
    for _ in range(3):
        requests.put(("Test", "zira", "en-US", 0, reply))
    requests.put(None)
    with mock.patch.dict(sys.modules, {"comtypes": mock.Mock(client=client), "comtypes.client": client}), \
         mock.patch.object(server, "_sapi_voice_token"):
        tts_service._sapi_worker_loop(requests)
    for message in ("only silence", "incomplete"):
        ok, error = reply.get_nowait()
        assert not ok and message in str(error)
    ok, audio = reply.get_nowait()
    assert ok and audio.startswith(b"RIFF")


def test_pcm_unsigned_silence_and_truncated_wav():
    import io
    import wave
    from pcm_audio import validate_wav

    def make_wav(samples):
        output = io.BytesIO()
        with wave.open(output, "wb") as writer:
            writer.setnchannels(1)
            writer.setsampwidth(1)
            writer.setframerate(8000)
            writer.writeframes(samples)
        return output.getvalue()

    with pytest.raises(ValueError, match="silence"):
        validate_wav(make_wav(bytes([128]) * 10))
    valid = make_wav(bytes([128, 129, 127, 128]))
    validate_wav(valid)
    with pytest.raises(ValueError, match="Truncated"):
        validate_wav(valid[:-1])
