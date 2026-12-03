"""Wave 2B tests for app/server.py core integration upgrades."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import io
import json
import time
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402

import api_app  # noqa: E402
import cloud_ai  # noqa: E402
import commands_media  # noqa: E402
from core import model_manager  # noqa: E402
import db  # noqa: E402
import events  # noqa: E402
import focus  # noqa: E402
import gcal  # noqa: E402
import mail as mailmod  # noqa: E402
import music_taste  # noqa: E402
import orchestrator  # noqa: E402
import oversight  # noqa: E402
import persona  # noqa: E402
import runtime_security  # noqa: E402
import semantic_memory  # noqa: E402
import server  # noqa: E402
import voice_turn  # noqa: E402
import yt_resolver  # noqa: E402

AUTH_HEADERS = {runtime_security.TOKEN_HEADER: runtime_security.get_api_token()}
BASE_URL = f"http://127.0.0.1:{server.config.PORT}"


class _FakeSseResp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()
        return False


class TestWave2OwnerAddrAndGreeting(unittest.TestCase):
    def test_owner_addr_and_no_dangling_punctuation(self):
        with mock.patch.object(server.config, "OWNER_TITLE", "", create=True), \
                mock.patch.object(server.config, "OWNER_NAME", "Maher", create=True):
            self.assertEqual(server._owner_addr(), "")
            for cmd in ("what time", "what date", "today", "plan my day", "what needs my attention"):
                ok, reply = server.handle_local(cmd)
                self.assertTrue(ok, cmd)
                self.assertNotIn(", .", reply, f"Dangling punctuation in {cmd}: {reply!r}")
                self.assertNotIn(", :", reply, f"Dangling punctuation in {cmd}: {reply!r}")

        with mock.patch.object(server.config, "OWNER_TITLE", "Chief", create=True):
            self.assertEqual(server._owner_addr(), ", Chief")
            ok, reply = server.handle_local("what time")
            self.assertTrue(ok)
            self.assertTrue(reply.endswith(", Chief."), reply)

    def test_build_greeting_no_duplicate_who_or_dangling_comma(self):
        class _FakeDT:
            def __init__(self, hour):
                self.hour = hour

            def strftime(self, fmt):
                return "09:15 AM"

        for owner_name in ("Maher", "", "YourName"):
            with mock.patch.object(server.config, "OWNER_TITLE", "", create=True), \
                    mock.patch.object(server.config, "OWNER_NAME", owner_name, create=True):
                for hr in (2, 9, 14, 19, 22):
                    with mock.patch.object(server, "datetime", mock.Mock(now=lambda h=hr: _FakeDT(h))):
                        g = server.build_greeting()
                    self.assertNotIn(", .", g)
                    self.assertNotIn(". ,", g)
                    self.assertNotIn("Maher. Maher", g)
                    self.assertNotIn("YourName", g)

        self.assertIsNotNone(persona._GREETING_HISTORY_PATH)
        self.assertEqual(
            os.path.abspath(str(persona._GREETING_HISTORY_PATH)),
            os.path.abspath(os.path.join(server.DATA_DIR, "recent_greetings.json")),
        )


class TestWave2MusicAndYoutubeRouting(unittest.TestCase):
    def test_play_coldplay_on_youtube_never_corrupts_artist_name(self):
        opened_urls = []
        with mock.patch.object(commands_media, "music_command", return_value=None), \
                mock.patch.object(yt_resolver, "resolve_youtube_music_url", side_effect=lambda q: f"https://www.youtube.com/watch?v=x&q={q}") as res_mock, \
                mock.patch.object(server.webbrowser, "open", side_effect=opened_urls.append):
            ok, reply = server.handle_local("play coldplay on youtube please")
        self.assertTrue(ok)
        self.assertIn("coldplay", reply.lower())
        res_mock.assert_called_once()
        self.assertIn("coldplay", res_mock.call_args[0][0].lower())
        self.assertTrue(opened_urls)

    def test_play_generic_music_on_youtube_uses_music_taste(self):
        with mock.patch.object(commands_media, "music_command", return_value=None), \
                mock.patch.object(music_taste, "pick_generic_query", return_value="Raag Yaman Sitar") as pick_mock, \
                mock.patch.object(orchestrator, "play_builtin", return_value={"title": "Raag Yaman Sitar & Tanpura", "artist": "KALKI Classical"}) as pb_mock:
            ok, reply = server.handle_local("play some music on youtube please")
        self.assertTrue(ok)
        pick_mock.assert_called_once()
        pb_mock.assert_called_once_with(query="Raag Yaman Sitar")
        self.assertIn("KALKI Music", reply)

    def test_run_tool_call_play_music_passes_local_track_id_and_normalizes_generic(self):
        with mock.patch.object(server, "music_app", return_value="youtube"), \
                mock.patch.object(server.config, "MUSIC_APP", "auto", create=True), \
                mock.patch.object(orchestrator, "play_builtin", return_value={"title": "Raag Yaman Sitar & Tanpura", "artist": "KALKI Classical"}) as pb_mock:
            out = server._run_tool_call("play_music", {"query": "raag yaman"})
        self.assertIn("Raag Yaman", out)
        self.assertEqual(pb_mock.call_args.kwargs.get("track_id"), "local:indian-raag-yaman")

        with mock.patch.object(server, "music_app", return_value="youtube"), \
                mock.patch.object(server.config, "MUSIC_APP", "auto", create=True), \
                mock.patch.object(music_taste, "recommend_tracks", return_value=[{"trackId": "local:intl-lofi-study", "title": "Midnight Study Lo-Fi"}]), \
                mock.patch.object(orchestrator, "play_builtin", return_value={"title": "Midnight Study Lo-Fi", "artist": "KALKI Studio"}) as pb_mock2:
            out2 = server._run_tool_call("play_music", {"query": "some music"})
        self.assertIn("Midnight Study Lo-Fi", out2)
        self.assertEqual(pb_mock2.call_args.kwargs.get("track_id"), "local:intl-lofi-study")


class TestWave2MoodSavageAndGeminiSafety(unittest.TestCase):
    def setUp(self):
        self.saved = {k: server.STATE.get(k) for k in ("mood_aggressive", "mood_aggressive_streak")}
        self.addCleanup(server.STATE.update, self.saved)
        server.STATE.update(mood_aggressive=False, mood_aggressive_streak=0)

    def test_savage_mode_stays_unfiltered_without_locking_pc(self):
        with mock.patch.object(server.config, "PERSONA", "savage", create=True), \
                mock.patch.object(server.config, "MOOD_LOCK_ENABLED", True, create=True), \
                mock.patch.object(server, "_lock_pc_soon") as lock_mock:
            prompts = [server._apply_mood("tu chutiya hai") for _ in range(15)]
        lock_mock.assert_not_called()
        self.assertTrue(all("locking their PC" not in p for p in prompts))
        self.assertTrue(any("SAVAGE BANTER OVERRIDE" in p for p in prompts))

    def test_ask_ai_stream_fallback_does_not_double_count_mood_streak(self):
        def _fake_stream(api_url, headers, model, messages, **kwargs):
            if "generativelanguage.googleapis.com" in api_url:
                raise RuntimeError("401 UNAUTHENTICATED")
            yield "ok-from-groq"

        with mock.patch.object(server.config, "PERSONA", "buddy", create=True), \
                mock.patch.object(server.config, "GEMINI_API_KEY", "gem_fake", create=True), \
                mock.patch.object(server.config, "GROQ_API_KEY", "gsk_fake", create=True), \
                mock.patch.object(model_manager, "route_request", return_value=("gemini-2.5-flash", False)), \
                mock.patch.object(server, "_stream_openai_with_tools", side_effect=_fake_stream):
            server._PROVIDER_FAILURES.clear()
            real_stream = (
                getattr(sys.modules.get("test_phase0"), "_real_ask_ai_stream", None)
                or getattr(server, "_original_ask_ai_stream", server.ask_ai_stream)
            )
            with mock.patch.object(server, "ask_ai_stream", side_effect=real_stream):
                out = "".join(real_stream([{"role": "user", "content": "you idiot"}]))
        self.assertEqual(out, "ok-from-groq")
        self.assertEqual(server.STATE["mood_aggressive_streak"], 1)

    def test_gemini_native_payload_applies_non_hate_non_harm_safety_settings(self):
        payload = server._build_gemini_native_payload([
            {"role": "system", "content": "Stay sharp"},
            {"role": "user", "content": "roast my messy tabs"},
        ])
        cats = {s["category"]: s["threshold"] for s in payload["safetySettings"]}
        self.assertEqual(cats["HARM_CATEGORY_HARASSMENT"], "BLOCK_NONE")
        self.assertEqual(cats["HARM_CATEGORY_HATE_SPEECH"], "BLOCK_LOW_AND_ABOVE")
        self.assertEqual(cats["HARM_CATEGORY_DANGEROUS_CONTENT"], "BLOCK_MEDIUM_AND_ABOVE")


class TestWave2HumanDialogueMemoryAndProsody(unittest.TestCase):
    def test_conversational_open_and_battery_do_not_hijack(self):
        for sentence in (
            "should I open a PR",
            "let's open a PR for this",
            "open source python libraries for async",
            "my phone battery drains fast when travelling",
        ):
            ok, reply = server.handle_local(sentence)
            self.assertFalse(ok, f"Unexpectedly hijacked: {sentence} -> {reply!r}")

    def test_get_memory_prompt_uses_local_search_and_recent_important_fallback(self):
        docs = [
            {"id": 1, "text": "Old trivial note 1", "type": "fact", "importance": 2, "created_at": "2024-01-01 00:00:00"},
            {"id": 2, "text": "User loves dark mode in VS Code", "type": "fact", "importance": 8, "created_at": "2026-12-01 10:00:00"},
        ]
        with mock.patch.object(semantic_memory, "get_embedding", side_effect=AssertionError("no network")), \
                mock.patch.object(semantic_memory.memory, "_documents", docs):
            out = server.get_memory_prompt("dark mode", allow_network=False)
            self.assertIn("dark mode", out)
            out_empty = server.get_memory_prompt("", allow_network=False)
            self.assertTrue(out_empty.index("dark mode") < out_empty.index("Old trivial note"))

    def test_auto_extract_topic_memory_cloud_fallback_and_hinglish(self):
        added = []
        fake_mem = mock.Mock(documents=[], add_memory=lambda **kw: added.append(kw))
        with mock.patch.object(server, "semantic_memory", mock.Mock(memory=fake_mem)), \
                mock.patch.object(server.config, "GROQ_API_KEY", "", create=True), \
                mock.patch.object(server.config, "OPENAI_API_KEY", "", create=True), \
                mock.patch.object(server.config, "GEMINI_API_KEY", "", create=True), \
                mock.patch.object(cloud_ai, "configured", return_value=True), \
                mock.patch.object(cloud_ai, "ask_chat", return_value='[{"topic": "Music", "fact": "Loves Arijit Singh"}]'):
            server._auto_extract_topic_memory("play arijit singh songs for me")
        self.assertEqual(len(added), 1)
        self.assertEqual(added[0]["topic"], "Music")

        added.clear()
        with mock.patch.object(server, "semantic_memory", mock.Mock(memory=fake_mem)), \
                mock.patch.object(server.config, "GROQ_API_KEY", "", create=True), \
                mock.patch.object(server.config, "OPENAI_API_KEY", "", create=True), \
                mock.patch.object(server.config, "GEMINI_API_KEY", "", create=True), \
                mock.patch.object(cloud_ai, "configured", return_value=False):
            server._auto_extract_topic_memory("mera naam Aarav hai aur mujhe synthwave ke gaane bahut pasand hain")
        topics = {item["topic"] for item in added}
        self.assertIn("Personal", topics)
        self.assertIn("Music", topics)

    def test_voice_mode_merges_into_single_system_message_and_streams_joke_offer(self):
        captured_msgs = []

        def _fake_stream(msgs):
            captured_msgs.append(msgs)
            yield "All set for you."

        emitted = []
        with mock.patch.object(server, "handle_local", return_value=(False, "")), \
                mock.patch.object(server, "ask_ai_stream", side_effect=_fake_stream), \
                mock.patch.object(server, "maybe_add_joke_offer", return_value="All set for you. Want a joke?"), \
                mock.patch.object(server, "speak") as speak_mock:
            server.run_chat_turn(
                {"voiceMode": True, "stream": True, "messages": [{"role": "user", "content": "check status"}]},
                emit=emitted.append,
            )

        self.assertTrue(captured_msgs)
        msgs = captured_msgs[0]
        sys_count = sum(1 for m in msgs if m.get("role") == "system")
        self.assertEqual(sys_count, 0)  # voice_turn.VOICE_STYLE is merged inside ask_ai_stream via _assemble_messages
        assembled = server._assemble_messages("BASE", [{"role": "system", "content": "EXTRA"}, {"role": "user", "content": "hi"}])
        self.assertEqual([m["role"] for m in assembled], ["system", "user"])
        self.assertIn("BASE", assembled[0]["content"])
        self.assertIn("EXTRA", assembled[0]["content"])
        self.assertIn("Want a joke?", speak_mock.call_args[0][0])
        self.assertTrue(any("Want a joke?" in str(e.get("token", "")) for e in emitted))

    def test_savage_pitch_smooth_and_hindi_fallback_resilience(self):
        with mock.patch.object(server.config, "TTS_EMOTIONS", True, create=True), \
                mock.patch.object(server.config, "TTS_RATE", "+0%", create=True), \
                mock.patch.object(server.config, "TTS_PITCH", "+0Hz", create=True), \
                mock.patch.object(server.config, "TTS_VOLUME", "+0%", create=True):
            samples = [
                server.analyze_speech_emotion("Warning: your tabs are on fire!", persona_name="savage"),
                server.analyze_speech_emotion("Seriously bro!", persona_name="savage"),
                server.analyze_speech_emotion("What are you even doing?", persona_name="savage"),
                server.analyze_speech_emotion("All systems ready.", persona_name="savage"),
            ]
        pitches = [int(p.replace("Hz", "")) for _, p, _ in samples]
        self.assertLessEqual(max(pitches) - min(pitches), 4)
        self.assertIn("hi-IN-MadhurNeural", server._edge_fallbacks_for("hi-IN-SwaraNeural", "नमस्ते भाई"))
        self.assertNotIn("en-IN-PrabhatNeural", server._edge_fallbacks_for("en-IN-PrabhatNeural", "Hello there"))


class TestWave2FocusEmailAndClipboard(unittest.TestCase):
    def setUp(self):
        with db.connect() as conn:
            conn.execute("DELETE FROM focus_sessions")
        focus.pop_deferred()
        self.addCleanup(focus.pop_deferred)

    def test_focus_payload_and_silence_deferral_and_distraction_nudge(self):
        payload = server._focus_payload()
        for key in ("paused", "pauseRemainingSec", "cycle", "phase", "mode",
                    "distractionsCount", "deferredCount", "todaySessions", "startedAt", "serverTime"):
            self.assertIn(key, payload)

        focus.start(25, "deep work")
        self.addCleanup(focus.stop)

        with mock.patch.object(server, "speak") as spk, \
                mock.patch("notify.notify_desktop") as toast, \
                mock.patch("oversight.record_alert"):
            delivered = server._dispatch_proactive_alert("reminder", "Reminder", "Drink water", desktop_notify=True)
        self.assertFalse(delivered)
        spk.assert_not_called()
        toast.assert_not_called()
        self.assertEqual(server._focus_payload()["deferredCount"], 1)

        with mock.patch.object(server.config, "FOCUS_DISTRACTION_APPS", ["discord.exe"], create=True), \
                mock.patch.object(events, "publish") as pub:
            nudged = server._check_focus_distraction(exe_name="Discord.exe", now=time.time() + 200)
        self.assertTrue(nudged)
        self.assertTrue(any(c[0][0] == "focus_nudge" for c in pub.call_args_list))

        focus.stop()
        focus.start(1, "sprint", now=time.time() - 120)
        with mock.patch.object(server.config, "PERSONA", "savage", create=True), \
                mock.patch.object(server.config, "STT_LANGUAGE", "hi-Latn", create=True), \
                mock.patch.object(server, "speak") as spk_done, \
                mock.patch("oversight.record_alert"), \
                mock.patch("notify.notify_desktop", return_value=True):
            server._announce_finished_focus()
        self.assertIn("1 ruke hue alerts", spk_done.call_args[0][0])

    def test_is_urgent_off_retired_model(self):
        src = Path(server.__file__).read_text(encoding="utf-8")
        self.assertNotIn("llama3-8b-8192", src)

    def test_email_uid_polling_and_mail_configured_status(self):
        server.STATE.pop("_email_poll_bootstrapped", None)
        server.STATE.pop("seen_email_ids", None)
        batch1 = {
            "ok": True,
            "emails": [
                {"uid": "101", "messageId": "<m101@x>", "from": "Boss <b@x.com>", "subject": "Q4 Review", "important": True, "isBulk": False},
                {"uid": "102", "messageId": "<m102@x>", "from": "Promo <p@x.com>", "subject": "Sale 50%", "important": True, "isBulk": True},
            ],
        }
        batch2 = {
            "ok": True,
            "emails": [
                *batch1["emails"],
                {"uid": "103", "messageId": "<m103@x>", "from": "Alice <a@x.com>", "subject": "Server deploy", "important": True, "isBulk": False},
            ],
        }
        with mock.patch.object(mailmod, "is_configured", return_value=True), \
                mock.patch.object(gcal, "has_google_token", return_value=False), \
                mock.patch.object(mailmod, "check_inbox", side_effect=[batch1, batch2]), \
                mock.patch.object(server, "_dispatch_proactive_alert") as disp:
            new1 = server._poll_important_emails()
            self.assertEqual(new1, [])
            disp.assert_not_called()

            new2 = server._poll_important_emails()
            self.assertEqual(len(new2), 1)
            self.assertEqual(new2[0]["_seen_key"], "<m103@x>")
            disp.assert_called_once()
            self.assertEqual(disp.call_args[0][0], "email")
            self.assertIn("Alice", disp.call_args[0][2])
            self.assertIn("Server deploy", disp.call_args[0][2])
            self.assertIsInstance(server.STATE["seen_email_ids"], set)
            self.assertNotIn("<m102@x>", server.STATE["seen_email_ids"])

        with mock.patch.object(mailmod, "is_configured", return_value=False), \
                mock.patch.object(gcal, "has_google_token", return_value=True):
            status = server.build_status_payload(consume_wake=False)
            self.assertTrue(status["mailConfigured"])

    def test_clipboard_response_supports_get_and_post_and_passes_clipboard_text(self):
        client = TestClient(api_app.create_app(), base_url=BASE_URL)
        analyzed = []

        def fake_analyze(txt):
            analyzed.append(txt)
            return ("Plain text on your clipboard, {t} — 3 words.", txt)

        server.STATE["clipboard_prompt_pending"] = {"kind": "some code", "text": "def f(): pass", "ts": time.time()}
        with mock.patch.object(server.clipboard_mod, "read_text", return_value="def f(): pass"), \
                mock.patch.object(server.clipboard_mod, "analyze", side_effect=fake_analyze), \
                mock.patch.object(server, "speak"):
            r_post = client.post("/api/clipboard_response", headers=AUTH_HEADERS, json={"phrase": "yes"})
            time.sleep(0.05)
        self.assertEqual(r_post.status_code, 200)
        self.assertEqual(analyzed[-1], "def f(): pass")

        server.STATE["clipboard_prompt_pending"] = {"kind": "some code", "text": "x = 1", "ts": time.time()}
        with mock.patch.object(server.clipboard_mod, "read_text", return_value="x = 1"), \
                mock.patch.object(server.clipboard_mod, "analyze", side_effect=fake_analyze), \
                mock.patch.object(server, "speak"):
            r_get = client.get("/api/clipboard_response?phrase=sure", headers=AUTH_HEADERS)
            time.sleep(0.05)
        self.assertEqual(r_get.status_code, 200)
        self.assertEqual(analyzed[-1], "x = 1")


if __name__ == "__main__":
    unittest.main()
