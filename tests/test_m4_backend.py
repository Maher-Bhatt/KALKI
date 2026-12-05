"""M4 tests: FTS5 search, FastAPI sidecar & security, single-thread streaming taint isolation, WebSockets."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401  isolated sandbox profile before importing app modules

import json  # noqa: E402
import threading  # noqa: E402
import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402
from starlette.websockets import WebSocketDisconnect  # noqa: E402

import api_app  # noqa: E402
import db  # noqa: E402
import events  # noqa: E402
import notes  # noqa: E402
import runtime_security  # noqa: E402
import search_fts  # noqa: E402
import semantic_memory  # noqa: E402
import server  # noqa: E402
import threads  # noqa: E402
import tool_policy  # noqa: E402


TOKEN = runtime_security.get_api_token()
PORT = server.config.PORT
BASE_URL = f"http://127.0.0.1:{PORT}"
AUTH_HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


def make_client() -> TestClient:
    return TestClient(api_app.create_app(), base_url=BASE_URL)


class TestFTS5Search(unittest.TestCase):
    def setUp(self):
        self._clear()
        self.addCleanup(self._clear)

    def _clear(self):
        with db.connect() as conn:
            conn.execute("DELETE FROM notes")
            conn.execute("DELETE FROM thread_messages")
            conn.execute("DELETE FROM threads")
            conn.execute("DELETE FROM memories")
        semantic_memory.memory.reload()

    def test_fts_tables_exist_and_memories_stay_encrypted_only(self):
        with db.connect() as conn:
            names = {
                row["name"]
                for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
            }
        self.assertIn("notes_fts", names)
        self.assertIn("threads_fts", names)
        self.assertIn("thread_messages_fts", names)
        self.assertFalse(any("memories_fts" in n or "memory_fts" in n for n in names))

        secret_fact = "User passport secret token ZQ99123 lives here"
        with mock.patch.object(semantic_memory, "get_embedding", return_value=None):
            semantic_memory.memory.add_memory(secret_fact, tags=["privacy"], topic="Identity")

        with db.connect() as conn:
            payloads = [r["payload"] for r in conn.execute("SELECT payload FROM memories").fetchall()]
        self.assertEqual(len(payloads), 1)
        self.assertNotIn("ZQ99123", payloads[0])

    def test_search_all_across_chats_notes_and_ram_memories(self):
        nid = notes.add_note("Quarterly roadmap review with Priya #planning")
        threads.save({
            "id": "th_fts_1",
            "title": "Architecture roadmap session",
            "createdAt": 1000,
            "updatedAt": 2000,
            "pinned": False,
            "archived": False,
            "model": "auto",
            "messages": [
                {"id": "m1", "role": "user", "content": "Let's finalize the roadmap milestones.", "ts": 1500},
                {"id": "m2", "role": "assistant", "content": "Milestones locked for Q4.", "ts": 1600},
            ],
        })
        threads.save({
            "id": "th_fts_archived",
            "title": "Archived roadmap chat",
            "createdAt": 900,
            "updatedAt": 950,
            "pinned": False,
            "archived": True,
            "model": "auto",
            "messages": [{"id": "ma1", "role": "user", "content": "roadmap old draft", "ts": 920}],
        })
        with mock.patch.object(semantic_memory, "get_embedding", return_value=None):
            semantic_memory.memory.add_memory("Prefers Friday roadmap syncs", tags=["work"], topic="Schedule")

        res = search_fts.search_all("roadmap")
        self.assertTrue(res["ok"])
        self.assertEqual([n["id"] for n in res["notes"]], [nid])
        self.assertEqual([c["id"] for c in res["chats"]], ["th_fts_1"])
        self.assertEqual(len(res["memories"]), 1)
        self.assertIn("Friday roadmap syncs", res["memories"][0]["text"])

        # Updating a note updates the FTS index automatically via triggers.
        notes.update_note(nid, "Completely renamed phase-1 brainstorm #ideas")
        self.assertEqual(search_fts.search_notes("roadmap"), [])
        self.assertEqual([n["id"] for n in search_fts.search_notes("brainstorm")], [nid])
        # Hyphenated queries still use FTS5 tokenization rather than falling back unnecessarily.
        self.assertEqual([n["id"] for n in search_fts.search_notes("phase-1")], [nid])

        # Special punctuation / unbalanced quotes must never break FTS5.
        for tricky in ('"unmatched', "foo-bar:baz()", "100%", "OR AND NOT", "   "):
            out = search_fts.search_all(tricky)
            self.assertTrue(out["ok"])

        client = make_client()
        r_get = client.get("/api/search/all", params={"q": "Milestones"}, headers=AUTH_HEADERS)
        self.assertEqual(r_get.status_code, 200)
        self.assertEqual([c["id"] for c in r_get.json()["chats"]], ["th_fts_1"])

        r_post = client.post("/api/threads/search", json={"q": "roadmap", "includeArchived": True}, headers=AUTH_HEADERS)
        self.assertEqual(r_post.status_code, 200)
        ids = {t["id"] for t in r_post.json()["threads"]}
        self.assertEqual(ids, {"th_fts_1", "th_fts_archived"})


class TestFastAPISidecarSecurityAndBridge(unittest.TestCase):
    def test_security_host_origin_token_and_legacy_bridge(self):
        client = make_client()

        self.assertEqual(client.get("/api/health").status_code, 200)
        self.assertEqual(client.get("/api/status").status_code, 401)
        self.assertEqual(client.get("/api/search/all?q=test").status_code, 401)

        bad_host = TestClient(api_app.create_app(), base_url=f"http://evil.com:{PORT}")
        self.assertEqual(bad_host.get("/api/health").status_code, 403)

        bad_origin = client.get("/api/status", headers={**AUTH_HEADERS, "Origin": "http://evil.com"})
        self.assertEqual(bad_origin.status_code, 403)

        good_origin = client.get("/api/status", headers={**AUTH_HEADERS, "Origin": BASE_URL})
        self.assertEqual(good_origin.status_code, 200)
        self.assertEqual(good_origin.headers.get("access-control-allow-origin"), BASE_URL)

        # Legacy bridge route roundtrip
        r_add = client.post("/api/notes/add", json={"text": "Legacy bridge note #m4"}, headers=AUTH_HEADERS)
        self.assertEqual(r_add.status_code, 200)
        nid = r_add.json()["id"]
        try:
            r_list = client.post("/api/notes/list", json={"n": 10}, headers=AUTH_HEADERS)
            self.assertEqual(r_list.status_code, 200)
            self.assertTrue(any(n["id"] == nid for n in r_list.json()["notes"]))
        finally:
            client.post("/api/notes/delete", json={"id": nid}, headers=AUTH_HEADERS)


class TestStreamingThreadIsolation(unittest.TestCase):
    def test_streaming_chat_keeps_taint_on_single_os_thread(self):
        client = make_client()
        seen = {"tids": [], "tainted_after_step": []}

        def fake_stream(messages):
            prompt = messages[-1]["content"]
            t0 = threading.get_ident()
            seen["tids"].append(t0)
            if "taint-me" in prompt:
                tool_policy.label_output("read_url", "https://untrusted.example")
                yield "first "
                seen["tids"].append(threading.get_ident())
                seen["tainted_after_step"].append(tool_policy.is_tainted())
                yield "second"
                seen["tids"].append(threading.get_ident())
                seen["tainted_after_step"].append(tool_policy.is_tainted())
            else:
                yield "clean-ok"

        with mock.patch.object(server, "ask_ai_stream", side_effect=fake_stream), \
                mock.patch.object(server, "speak", return_value=True):
            with client.stream(
                "POST",
                "/api/chat",
                json={
                    "messages": [{"role": "user", "content": "please taint-me explain"}],
                    "stream": True,
                    "clientSpeech": True,
                },
                headers=AUTH_HEADERS,
            ) as resp:
                self.assertEqual(resp.status_code, 200)
                body_text = "".join(resp.iter_text())

            self.assertIn('"token": "first "', body_text)
            self.assertIn('"token": "second"', body_text)
            self.assertIn('"done": true', body_text)
            self.assertEqual(len(set(seen["tids"])), 1)
            self.assertEqual(seen["tainted_after_step"], [True, True])

            # Subsequent clean request starts untainted even on a fresh thread.
            seen["tids"].clear()
            with client.stream(
                "POST",
                "/api/chat",
                json={
                    "messages": [{"role": "user", "content": "just explain clouds"}],
                    "stream": True,
                    "clientSpeech": True,
                },
                headers=AUTH_HEADERS,
            ) as clean_resp:
                self.assertEqual(clean_resp.status_code, 200)
                clean_text = "".join(clean_resp.iter_text())
            self.assertIn("clean-ok", clean_text)

    def test_stream_cancellation_closes_generator_early(self):
        closed = threading.Event()
        consumed = []
        cancel_event = threading.Event()

        def slow_stream(messages):
            try:
                consumed.append("t1")
                yield "one "
                cancel_event.set()
                consumed.append("t2")
                yield "two "
                consumed.append("t3")
                yield "three"
            finally:
                closed.set()

        emitted = []
        with mock.patch.object(server, "ask_ai_stream", side_effect=slow_stream), \
                mock.patch.object(server, "speak", return_value=True):
            res = server.run_chat_turn(
                {"messages": [{"role": "user", "content": "explain gravity"}], "stream": True, "clientSpeech": True},
                emit=emitted.append,
                cancel_event=cancel_event,
            )

        self.assertIsNone(res)
        self.assertTrue(closed.is_set())
        self.assertEqual(consumed, ["t1", "t2"])
        self.assertEqual(emitted, [{"token": "one "}])
        self.assertEqual(server._replies_in_progress, 0)


class TestWebSockets(unittest.TestCase):
    @staticmethod
    def recv(ws, *types, limit=60):
        """The next frame of one of `types`. Other tests' background threads (beat, undo offers,
        screen-capture notes, status pushes) publish on the same bus, so unrelated frames can land
        first; skipping them is what stopped these tests flaking in the full run."""
        seen = []
        for _ in range(limit):
            frame = ws.receive_json()
            if frame.get("type") in types:
                return frame
            seen.append(frame.get("type"))
        raise AssertionError(f"no {types} frame; got {seen}")

    def test_ws_events_auth_initial_status_and_live_push(self):
        client = make_client()
        ws_base = f"ws://127.0.0.1:{PORT}"

        with self.assertRaises(WebSocketDisconnect):
            with client.websocket_connect(f"{ws_base}/ws/events"):
                pass

        with self.assertRaises(WebSocketDisconnect):
            with client.websocket_connect(f"ws://evil.com:{PORT}/ws/events?token={TOKEN}"):
                pass

        with self.assertRaises(WebSocketDisconnect):
            with client.websocket_connect(
                f"{ws_base}/ws/events?token={TOKEN}",
                headers={"Origin": "http://evil.com"},
            ):
                pass

        with client.websocket_connect(f"{ws_base}/ws/events?token={TOKEN}") as ws:
            first = self.recv(ws, "status")
            self.assertTrue(first["data"]["ok"])

            def next_event(kind):
                return self.recv(ws, kind)

            ws.send_json({"type": "ping"})
            pong = next_event("pong")
            self.assertEqual(pong["type"], "pong")

            events.publish("speaking", {"speaking": True})
            ev = next_event("speaking")
            self.assertEqual(ev["type"], "speaking")
            self.assertEqual(ev["data"], {"speaking": True})

            server._focus_changed(True)
            focus_ev = next_event("focus")
            self.assertEqual(focus_ev["type"], "focus")

            server._focus_changed(False)
            _ = next_event("focus")

    def test_ws_events_preserves_hidden_and_wake_flags(self):
        client = make_client()
        ws_base = f"ws://127.0.0.1:{PORT}"
        with server._state_lock:
            prev_hidden = server.STATE.get("frontend_hidden", False)
            prev_wake = server.STATE.get("wake_pending", False)
            server.STATE["frontend_hidden"] = True
            server.STATE["wake_pending"] = True
        try:
            with client.websocket_connect(f"{ws_base}/ws/events?token={TOKEN}") as ws:
                first = self.recv(ws, "status")
                self.assertTrue(first["data"]["wakeRequested"])
                self.assertTrue(server.STATE["frontend_hidden"])
                self.assertTrue(server.STATE["wake_pending"])
                ws.send_json({"type": "ack_wake"})
                ws.send_json({"type": "ping"})
                pong = self.recv(ws, "pong")
                self.assertEqual(pong["type"], "pong")
                self.assertFalse(server.STATE["wake_pending"])
        finally:
            with server._state_lock:
                server.STATE["frontend_hidden"] = prev_hidden
                server.STATE["wake_pending"] = prev_wake

    def test_ws_voice_mid_turn_stop_cancels_stream(self):
        client = make_client()
        ws_base = f"ws://127.0.0.1:{PORT}"
        closed = threading.Event()
        second_step = threading.Event()

        def blocking_stream(messages):
            try:
                yield "First chunk "
                second_step.wait(timeout=3.0)
                yield "Should not arrive"
            finally:
                closed.set()

        with mock.patch.object(server, "ask_ai_stream", side_effect=blocking_stream), \
                mock.patch.object(server, "speak", return_value=True), \
                mock.patch.object(server.config, "JOKE_OFFERS_ENABLED", False, create=True):
            with client.websocket_connect(f"{ws_base}/ws/voice?token={TOKEN}") as ws:
                self.recv(ws, "ready")
                ws.send_json({"type": "turn", "text": "tell me a long story", "clientSpeech": True})
                tok = self.recv(ws, "token", "error")
                self.assertEqual(tok["type"], "token")
                ws.send_json({"type": "stop"})
                stopped = self.recv(ws, "stopped")
                self.assertTrue(stopped["data"]["ok"])
                second_step.set()
        self.assertTrue(closed.wait(timeout=2.0))

    def test_ws_voice_turn_streaming_and_stop(self):
        client = make_client()
        ws_base = f"ws://127.0.0.1:{PORT}"

        with self.assertRaises(WebSocketDisconnect):
            with client.websocket_connect(f"{ws_base}/ws/voice"):
                pass

        def fake_voice_stream(messages):
            yield "Hello "
            yield "Maher."

        with mock.patch.object(server, "ask_ai_stream", side_effect=fake_voice_stream), \
                mock.patch.object(server, "speak", return_value=True), \
                mock.patch.object(server.config, "JOKE_OFFERS_ENABLED", False, create=True):
            with client.websocket_connect(f"{ws_base}/ws/voice?token={TOKEN}") as ws:
                self.recv(ws, "ready")

                ws.send_json({"type": "turn", "text": "say hi quickly", "clientSpeech": True})
                frames = []
                while True:
                    msg = ws.receive_json()
                    frames.append(msg)
                    if msg["type"] in ("done", "error"):
                        break
                tokens = "".join(
                    f["data"].get("token", "") for f in frames if f["type"] == "token"
                )
                self.assertEqual(tokens, "Hello Maher.")
                self.assertEqual(frames[-1]["type"], "done")

                ws.send_json({"type": "stop"})
                stopped = self.recv(ws, "stopped")
                self.assertTrue(stopped["data"]["ok"])


class TestDesktopV2Endpoints(unittest.TestCase):
    def test_workflow_list_and_alert_settings(self):
        client = make_client()
        wf = client.get("/api/workflow/list", headers=AUTH_HEADERS)
        self.assertEqual(wf.status_code, 200)
        body = wf.json()
        self.assertTrue(body["ok"])
        names = [r["name"] for r in body["routines"]]
        self.assertIn("study mode", names)
        self.assertIn("focus mode", names)

        saved = client.post(
            "/api/settings/save",
            headers=AUTH_HEADERS,
            json={"NOTIFY_REMINDER_SOUND": False, "NOTIFY_CALENDAR_SPEAK": False},
        )
        self.assertEqual(saved.status_code, 200)
        self.assertTrue(saved.json()["ok"])
        got = client.get("/api/settings/get", headers=AUTH_HEADERS).json()["settings"]
        self.assertFalse(got["NOTIFY_REMINDER_SOUND"])
        self.assertFalse(got["NOTIFY_CALENDAR_SPEAK"])

    def test_music_playlists_play_and_compound_orchestration(self):
        # Don't read the real Windows media session: whatever the developer has playing would win.
        from unittest import mock as _mock
        import media_mod as _media_mod
        p = _mock.patch.object(_media_mod, "now_playing_json", return_value={"status": "NoMedia", "title": "Nothing playing", "source": ""})
        p.start()
        self.addCleanup(p.stop)
        client = make_client()
        pls = client.get("/api/music/playlists", headers=AUTH_HEADERS)
        self.assertEqual(pls.status_code, 200)
        self.assertGreaterEqual(len(pls.json()["playlists"]), 2)

        bad_imp = client.post("/api/music/import_url", headers=AUTH_HEADERS, json={"url": "not-a-url"})
        self.assertFalse(bad_imp.json()["ok"])

        good_imp = client.post(
            "/api/music/import_url",
            headers=AUTH_HEADERS,
            json={"url": "https://www.youtube.com/watch?v=jfKfPfyJRdk", "title": "Lo-Fi Test"},
        )
        self.assertTrue(good_imp.json()["ok"])
        pid = good_imp.json()["playlist"]["id"]

        played = client.post(
            "/api/music/play",
            headers=AUTH_HEADERS,
            json={"query": "upbeat dance"},
        )
        self.assertTrue(played.json()["ok"])
        now = client.get("/api/media/now_json", headers=AUTH_HEADERS).json()
        self.assertEqual(now["status"], "Playing")
        self.assertEqual(now["source"], "KALKI Music")

        client.post("/api/media/pause", headers=AUTH_HEADERS, json={})
        client.post("/api/music/playlists", headers=AUTH_HEADERS, json={"action": "delete", "id": pid})

        # Multi-intent local orchestration when offline: "play music and dance"
        with mock.patch.object(server, "_has_own_cloud_key", return_value=False), \
                mock.patch.object(server.cloud_ai, "configured", return_value=False), \
                mock.patch.object(server, "pick_ollama_model", return_value=None):
            chat = client.post(
                "/api/chat",
                headers=AUTH_HEADERS,
                json={"messages": [{"role": "user", "content": "play upbeat music and dance"}], "stream": False},
            )
        self.assertEqual(chat.status_code, 200)
        reply = chat.json().get("reply", "")
        self.assertIn("Playing", reply)
        self.assertIn("dance", reply.lower())

    def test_screen_context_respects_privacy_toggle(self):
        import orchestrator
        with mock.patch.object(server.config, "ALLOW_SCREEN_AWARENESS", False, create=True):
            res = orchestrator.inspect_screen_context("What is on screen?")
        self.assertIn("turned off", res.lower())

    def test_llm_multi_tool_orchestration_play_music_and_dance(self):
        import orchestrator

        class _FakeHTTPResp:
            def __init__(self, payload: dict):
                self._raw = json.dumps(payload).encode("utf-8")

            def read(self):
                return self._raw

            def __enter__(self):
                return self

            def __exit__(self, *_a):
                return False

        tool_call_resp = _FakeHTTPResp({
            "choices": [{
                "message": {
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [
                        {
                            "id": "tc_1",
                            "type": "function",
                            "function": {
                                "name": "play_music",
                                "arguments": json.dumps({"query": "upbeat dance"}),
                            },
                        },
                        {
                            "id": "tc_2",
                            "type": "function",
                            "function": {
                                "name": "companion_perform",
                                "arguments": json.dumps({"pose": "dance", "message": "Vibing to the beat!"}),
                            },
                        },
                    ],
                }
            }]
        })
        final_resp = _FakeHTTPResp({
            "choices": [{
                "message": {
                    "role": "assistant",
                    "content": "Queued upbeat dance music and hit the dance floor!",
                }
            }]
        })
        pet_events = []

        def _capture_pet(kind, payload):
            if kind == "pet" and isinstance(payload, dict):
                pet_events.append(payload)

        server._take_tool_cards()  # Drain any prior cards
        with mock.patch.object(server.config, "GROQ_API_KEY", "gsk_test_dummy"), \
                mock.patch.object(server.urllib.request, "urlopen", side_effect=[tool_call_resp, final_resp]), \
                mock.patch.object(orchestrator.events, "publish", side_effect=_capture_pet):
            reply = server.ask_groq(
                [{"role": "user", "content": "play upbeat music and dance"}],
                model="llama-3.3-70b-versatile",
                use_tools=True,
            )

        cards = server._take_tool_cards()
        self.assertIn("upbeat dance", reply.lower())
        self.assertEqual([c["tool"] for c in cards], ["play_music", "companion_perform"])
        self.assertTrue(all(c["status"] == "done" for c in cards))
        self.assertTrue(any(e.get("pose") == "dance" for e in pet_events))

        # Clean up music playback state
        orchestrator.control_builtin("pause")

    def test_run_tool_call_companion_and_focus(self):
        comp = server._run_tool_call("companion_perform", {"pose": "celebrate", "message": "Nice!"})
        self.assertIn("celebrate", comp.lower())

        foc_start = server._run_tool_call("manage_focus", {"action": "start", "minutes": 15, "label": "Theme QA"})
        self.assertIn("focus", foc_start.lower())
        foc_stop = server._run_tool_call("manage_focus", {"action": "stop"})
        self.assertTrue("stopped" in foc_stop.lower() or "focus" in foc_stop.lower())

    def test_tts_falls_back_to_windows_sapi_when_edge_fails(self):
        with mock.patch.object(server, "_tts_provider", return_value="edge"), \
                mock.patch.object(server, "_build_edge_tts_file", side_effect=RuntimeError("edge offline")), \
                mock.patch.object(server, "_groq_tts_available", return_value=False), \
                mock.patch.object(server.cloud_ai, "configured", return_value=False), \
                mock.patch.object(server, "_fallback_voice_allowed", return_value=True), \
                mock.patch.object(server, "_build_windows_sapi_wav", return_value="fallback_sapi.wav"), \
                mock.patch.object(server.os, "name", "nt"):
            path, engine = server._build_tts_file("Testing voice fallback")
        self.assertEqual(path, "fallback_sapi.wav")
        self.assertEqual(engine, "windows-sapi")

    def test_music_queue_next_prev_add_track_and_playlist_extraction(self):
        import orchestrator

        client = make_client()
        created = client.post(
            "/api/music/playlists",
            headers=AUTH_HEADERS,
            json={
                "action": "create",
                "title": "Queue Test",
                "tracks": [
                    {"id": "t1", "title": "First Song", "artist": "Artist A", "videoId": "jfKfPfyJRdk"},
                    {"id": "t2", "title": "Second Song", "artist": "Artist B", "videoId": "4xDzrJKXOOY"},
                ],
            },
        )
        self.assertEqual(created.status_code, 200)
        pid = created.json()["playlist"]["id"]

        added = client.post(
            "/api/music/playlists",
            headers=AUTH_HEADERS,
            json={"action": "add_track", "id": pid, "query": "upbeat dance"},
        )
        self.assertTrue(added.json()["ok"])
        self.assertEqual(len(added.json()["playlist"]["tracks"]), 3)

        played = client.post("/api/music/play", headers=AUTH_HEADERS, json={"playlistId": pid})
        self.assertTrue(played.json()["ok"])
        self.assertEqual(played.json()["title"], "First Song")

        nxt = client.post("/api/media/next", headers=AUTH_HEADERS, json={})
        self.assertEqual(nxt.json()["title"], "Second Song")

        prv = client.post("/api/media/prev", headers=AUTH_HEADERS, json={})
        self.assertEqual(prv.json()["title"], "First Song")

        client.post("/api/media/pause", headers=AUTH_HEADERS, json={})
        client.post("/api/music/playlists", headers=AUTH_HEADERS, json={"action": "delete", "id": pid})

        # Multi-track YouTube playlist extraction
        sample_html = (
            '"playlistVideoRenderer":{"videoId":"aaaaaaaaaaa","thumbnail":{},"title":{"runs":[{"text":"Track One"}]}}'
            '"playlistVideoRenderer":{"videoId":"bbbbbbbbbbb","thumbnail":{},"title":{"runs":[{"text":"Track Two"}]}}'
        )
        with mock.patch.object(orchestrator, "_fetch_html", return_value=sample_html):
            tracks = orchestrator._extract_youtube_playlist_tracks("PLtest123")
        self.assertEqual([(t["videoId"], t["title"]) for t in tracks], [("aaaaaaaaaaa", "Track One"), ("bbbbbbbbbbb", "Track Two")])

    def test_custom_routine_list_flag_and_delete(self):
        client = make_client()
        name = "test_tmp_routine_v2"
        save_res = client.post(
            "/api/workflow/custom",
            headers=AUTH_HEADERS,
            json={"name": name, "actions": [["speak", "Checking in"]], "aliases": ["tmp check"]},
        )
        self.assertEqual(save_res.status_code, 200)
        self.assertTrue(save_res.json()["ok"])

        listed = client.get("/api/workflow/list", headers=AUTH_HEADERS).json()["routines"]
        match = next((r for r in listed if r["name"] == name), None)
        self.assertIsNotNone(match)
        self.assertTrue(match["custom"])

        del_res = client.post("/api/workflow/custom/delete", headers=AUTH_HEADERS, json={"name": name})
        self.assertEqual(del_res.status_code, 200)
        self.assertTrue(del_res.json()["ok"])

        listed_after = client.get("/api/workflow/list", headers=AUTH_HEADERS).json()["routines"]
        self.assertFalse(any(r["name"] == name for r in listed_after))

    def test_settings_secret_clear_keys(self):
        client = make_client()
        set_res = client.post(
            "/api/settings/save",
            headers=AUTH_HEADERS,
            json={"GITHUB_TOKEN": "ghp_test_token_123"},
        )
        self.assertEqual(set_res.status_code, 200)
        self.assertTrue(set_res.json()["ok"])
        self.assertTrue(set_res.json()["secretStatus"]["GITHUB_TOKEN"])

        clear_res = client.post(
            "/api/settings/save",
            headers=AUTH_HEADERS,
            json={"clearKeys": ["GITHUB_TOKEN"]},
        )
        self.assertEqual(clear_res.status_code, 200)
        self.assertTrue(clear_res.json()["ok"])
        self.assertFalse(clear_res.json()["secretStatus"]["GITHUB_TOKEN"])

    def test_memory_sync_snapshot_and_apply(self):
        client = make_client()
        apply_res = client.post(
            "/api/memory/sync_apply",
            headers=AUTH_HEADERS,
            json={
                "items": [{
                    "id": "mem_sync_test_001",
                    "updatedAt": 1700000001000,
                    "deleted": False,
                    "memory": {"text": "Prefers espresso over tea", "tags": ["prefs"], "importance": 7, "type": "fact"},
                }]
            },
        )
        self.assertEqual(apply_res.status_code, 200)
        self.assertEqual(apply_res.json()["applied"], 1)

        snap = client.post("/api/memory/sync_snapshot", headers=AUTH_HEADERS, json={}).json()["memories"]
        hit = next((m for m in snap if m["id"] == "mem_sync_test_001"), None)
        self.assertIsNotNone(hit)
        self.assertEqual(hit["text"], "Prefers espresso over tea")

        # Update via newer timestamp
        upd = client.post(
            "/api/memory/sync_apply",
            headers=AUTH_HEADERS,
            json={
                "items": [{
                    "id": "mem_sync_test_001",
                    "updatedAt": 1700000002000,
                    "deleted": False,
                    "memory": {"text": "Prefers oat latte", "tags": ["prefs"], "importance": 8, "type": "fact"},
                }]
            },
        )
        self.assertEqual(upd.json()["applied"], 1)

        snap2 = client.post("/api/memory/sync_snapshot", headers=AUTH_HEADERS, json={}).json()["memories"]
        hit2 = next((m for m in snap2 if m["id"] == "mem_sync_test_001"), None)
        self.assertEqual(hit2["text"], "Prefers oat latte")

        # Delete via tombstone
        rm = client.post(
            "/api/memory/sync_apply",
            headers=AUTH_HEADERS,
            json={"items": [{"id": "mem_sync_test_001", "updatedAt": 1700000003000, "deleted": True}]},
        )
        self.assertEqual(rm.json()["applied"], 1)
        snap3 = client.post("/api/memory/sync_snapshot", headers=AUTH_HEADERS, json={}).json()["memories"]
        self.assertFalse(any(m["id"] == "mem_sync_test_001" for m in snap3))

    def test_listener_speech_band_gate_filters_clicks_and_silence(self):
        import struct as _struct
        import wake_detect

        class _FakeAudio:
            def __init__(self, samples):
                self._raw = _struct.pack(f"<{len(samples)}h", *samples)

            def get_raw_data(self, convert_rate=16000, convert_width=2):
                return self._raw

        silence = _FakeAudio([0] * 4800)  # 300 ms silence
        short_click = _FakeAudio([4000] * 160)  # 10 ms impulse
        voiced = _FakeAudio([1200 if (i % 40) < 20 else -1200 for i in range(4800)])  # 300 ms speech-level energy

        self.assertFalse(wake_detect.is_probable_speech(silence))
        self.assertFalse(wake_detect.is_probable_speech(short_click))
        self.assertTrue(wake_detect.is_probable_speech(voiced))

    def test_sound_governor_quiet_hours_and_rate_cap(self):
        from datetime import datetime as _dt
        import orchestrator

        with mock.patch.object(server.config, "QUIET_HOURS_ENABLED", True, create=True), \
                mock.patch.object(server.config, "QUIET_HOURS_START", "22:30", create=True), \
                mock.patch.object(server.config, "QUIET_HOURS_END", "07:30", create=True):
            self.assertTrue(orchestrator.in_quiet_hours(_dt(2026, 12, 1, 23, 15)))
            self.assertTrue(orchestrator.in_quiet_hours(_dt(2026, 12, 1, 6, 45)))
            self.assertFalse(orchestrator.in_quiet_hours(_dt(2026, 12, 1, 14, 0)))

        with mock.patch.object(orchestrator, "is_quiet_now", return_value=False):
            orchestrator._sound_timestamps.clear()
            base = 1700000000.0
            self.assertTrue(orchestrator.allow_proactive_sound(now_ts=base, max_per_minute=3))
            self.assertTrue(orchestrator.allow_proactive_sound(now_ts=base + 5, max_per_minute=3))
            self.assertTrue(orchestrator.allow_proactive_sound(now_ts=base + 10, max_per_minute=3))
            # 4th within 60 s is throttled
            self.assertFalse(orchestrator.allow_proactive_sound(now_ts=base + 20, max_per_minute=3))
            # Outside 60 s window is allowed again
            self.assertTrue(orchestrator.allow_proactive_sound(now_ts=base + 70, max_per_minute=3))

        with mock.patch.object(orchestrator, "is_quiet_now", return_value=True):
            self.assertFalse(orchestrator.allow_proactive_sound())

        # /api/status includes quietActive field
        client = make_client()
        st = client.get("/api/status", headers=AUTH_HEADERS)
        self.assertEqual(st.status_code, 200)
        self.assertIn("quietActive", st.json())


if __name__ == "__main__":
    unittest.main()
