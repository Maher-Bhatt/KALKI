"""Beta 10 regression suite covering Desktop Cat, WinRT Media, Hardware Access, GPT Astra #1-#5, and Memory persistence."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import asyncio  # noqa: E402
import sqlite3  # noqa: E402
import threading  # noqa: E402
import unittest  # noqa: E402
from datetime import datetime  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402

import antivirus  # noqa: E402
import api_app  # noqa: E402
import db  # noqa: E402
import hardware_detect  # noqa: E402
import media_mod  # noqa: E402
import persona  # noqa: E402
import routes_memory  # noqa: E402
import runtime_security  # noqa: E402
import scheduler_mod  # noqa: E402
import semantic_memory  # noqa: E402
import server  # noqa: E402
import workflows  # noqa: E402

TOKEN = runtime_security.get_api_token()
BASE_URL = f"http://127.0.0.1:{server.config.PORT}"
HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


def client() -> TestClient:
    return TestClient(api_app.create_app(), base_url=BASE_URL)


class TestDesktopCatMigration(unittest.TestCase):
    def test_cat_assets_and_persona_no_sentinel_references(self):
        # Bolt (2D robot) replaced every cat asset; none of the old models may come back.
        self.assertFalse((ROOT / "assets" / "companion" / "kalki_cat.glb").exists())
        self.assertFalse((ROOT / "assets" / "companion" / "kalki_sentinel.glb").exists())
        self.assertTrue((ROOT / "desktop" / "src" / "renderer" / "src" / "pet" / "Bolt.tsx").is_file())
        mascot = (ROOT / "desktop" / "src" / "renderer" / "src" / "pet" / "Mascot.tsx").read_text(encoding="utf-8")
        self.assertNotIn("mk-bot-visor", mascot)
        pet_win = (ROOT / "desktop" / "src" / "renderer" / "src" / "pet" / "PetWindow.tsx").read_text(encoding="utf-8")
        self.assertNotIn("watch the visor", pet_win.lower())
        persona_src = (ROOT / "app" / "persona.py").read_text(encoding="utf-8")
        self.assertNotIn("visor", persona_src.lower())
        self.assertNotIn("goggles", persona_src.lower())


class TestMediaAndHardwareCore(unittest.TestCase):
    def test_winrt_runner_and_session_scoring(self):
        async def _quick():
            await asyncio.sleep(0.01)
            return "ok"

        self.assertEqual(media_mod._run_coro(_quick(), timeout=1.5), "ok")
        summary = media_mod.get_sessions_summary()
        self.assertIn("winrtAvailable", summary)
        self.assertIn("supported", summary)
        self.assertIn("activeCount", summary)

        # Session scoring picks active dedicated audio player over paused browser tab
        class _FakePb:
            def __init__(self, st):
                self.playback_status = st

        class _FakeSession:
            def __init__(self, aumid, st):
                self.source_app_user_model_id = aumid
                self._st = st

            def get_playback_info(self):
                return _FakePb(self._st)

        class _FakeManager:
            def __init__(self, cur, sessions):
                self._cur = cur
                self._sessions = sessions

            def get_current_session(self):
                return self._cur

            def get_sessions(self):
                return self._sessions

        paused_edge = _FakeSession("msedge.exe", 5)
        playing_apple = _FakeSession("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App", 4)
        chosen = media_mod._select_best_session(_FakeManager(paused_edge, [paused_edge, playing_apple]))
        self.assertIs(chosen, playing_apple)

        apple_ctx = media_mod._classify_media_context("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App", "Starboy", "The Weeknd")
        self.assertEqual(apple_ctx["source"], "Apple Music")
        self.assertEqual(apple_ctx["mediaKind"], "audio")

        netflix_ctx = media_mod._classify_media_context("4DF9E0F8.Netflix_mcm4njqhnhss8!App", "Dune: Part Two", "")
        self.assertEqual(netflix_ctx["mediaKind"], "cinema")

    def test_hardware_capabilities_and_power_guards(self):
        hw = hardware_detect.detect_hardware()
        self.assertIn("gpu", hw)
        self.assertIn("cpu", hw)
        self.assertIn("display", hw)

        c = client()
        caps = c.get("/api/system/capabilities", headers=HEADERS)
        self.assertEqual(caps.status_code, 200)
        body = caps.json()
        self.assertTrue(body["ok"])
        self.assertIn("volume", body)
        self.assertIn("brightness", body)
        self.assertIn("radios", body)
        self.assertIn("mediaSession", body)

        bt = c.get("/api/system/bluetooth", headers=HEADERS)
        self.assertEqual(bt.status_code, 200)
        self.assertTrue(bt.json()["ok"])

        bad_bt = c.post("/api/system/bluetooth", headers=HEADERS, json={})
        self.assertEqual(bad_bt.status_code, 400)

        unconfirmed_power = c.post("/api/system/power", headers=HEADERS, json={"action": "lock"})
        self.assertEqual(unconfirmed_power.status_code, 400)
        bad_power = c.post("/api/system/power", headers=HEADERS, json={"action": "format", "confirmed": True})
        self.assertEqual(bad_power.status_code, 400)

    def test_antivirus_distinguishes_disabled_and_unavailable(self):
        with mock.patch.object(
            antivirus,
            "get_windows_defender_status",
            return_value={"available": False, "antivirus_enabled": False, "realtime_enabled": None, "reason": "Access denied"},
        ):
            st = antivirus.get_antivirus_status()
            self.assertEqual(st["protection_state"], "unavailable")
            self.assertFalse(st["system_protected"])
        with mock.patch.object(
            antivirus,
            "get_windows_defender_status",
            return_value={"available": True, "antivirus_enabled": True, "realtime_enabled": False},
        ):
            st = antivirus.get_antivirus_status()
            self.assertEqual(st["protection_state"], "disabled")
            self.assertFalse(st["system_protected"])
        with mock.patch.object(
            antivirus,
            "get_windows_defender_status",
            return_value={"available": True, "antivirus_enabled": True, "realtime_enabled": True},
        ):
            st = antivirus.get_antivirus_status()
            self.assertEqual(st["protection_state"], "protected")
            self.assertTrue(st["system_protected"])


class TestGptAstraAuditFindings(unittest.TestCase):
    def setUp(self):
        with db.connect() as conn:
            conn.execute("DELETE FROM routine_schedule_claims")
            conn.execute("DELETE FROM routine_schedules")
            conn.execute("DELETE FROM routine_runs")

    def test_finding2_rejects_invalid_schedules_with_400(self):
        c = client()
        for bad_type, bad_spec in [
            ("schedule", "99:99"),
            ("schedule", "24:00"),
            ("schedule", "nonsense 09:00"),
            ("schedule", "daily 09:65"),
            ("schedule", "foo"),
            ("voice", "x"),
            ("app_open", "bad;cmd"),
            ("bogus", "09:00"),
        ]:
            r = c.post(
                "/api/routines/schedules/add",
                headers=HEADERS,
                json={"routineName": "morning routine", "triggerType": bad_type, "scheduleSpec": bad_spec},
            )
            self.assertEqual(r.status_code, 400, f"Expected 400 for {bad_type}/{bad_spec}, got {r.status_code}: {r.text}")
            self.assertFalse(r.json()["ok"])

        unknown_routine = c.post(
            "/api/routines/schedules/add",
            headers=HEADERS,
            json={"routineName": "does_not_exist_xyz", "triggerType": "schedule", "scheduleSpec": "09:00"},
        )
        self.assertEqual(unknown_routine.status_code, 400)

        ok = c.post(
            "/api/routines/schedules/add",
            headers=HEADERS,
            json={"routineName": "morning routine", "triggerType": "schedule", "scheduleSpec": "weekdays 8:30"},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["schedule"]["scheduleSpec"], "weekdays 08:30")

    def test_finding3_subminute_dst_and_atomic_claims_prevent_double_fire(self):
        added = scheduler_mod.add_schedule("focus mode", "schedule", "09:00")
        self.assertTrue(added["ok"])
        sid = added["schedule"]["id"]

        t0 = datetime(2026, 12, 3, 9, 0, 0)
        t59 = datetime(2026, 12, 3, 9, 0, 59)
        fired_runs = []
        done_ev = threading.Event()

        def _on_sched(r, k):
            fired_runs.append((r, k))
            done_ev.set()

        scheduler_mod.poll_schedule_triggers(t0, _on_sched)
        self.assertTrue(done_ev.wait(1.0))
        scheduler_mod.poll_schedule_triggers(t59, _on_sched)
        # Even immediate re-check at :59 on the same calendar minute must NOT re-trigger
        self.assertEqual(len(fired_runs), 1)
        self.assertEqual(fired_runs[0], ("focus mode", "schedule"))

        # Concurrent claim contention: only 1 thread may win the exact occurrence key
        added2 = scheduler_mod.add_schedule("study mode", "schedule", "01:30")
        sid2 = added2["schedule"]["id"]
        dt_dst0 = datetime(2026, 11, 1, 1, 30, 5, fold=0)
        dt_dst1 = datetime(2026, 11, 1, 1, 30, 5, fold=1)
        key0 = scheduler_mod.schedule_occurrence_key("01:30", dt_dst0)
        key1 = scheduler_mod.schedule_occurrence_key("01:30", dt_dst1)
        self.assertEqual(key0, key1)

        wins = []
        barrier = threading.Barrier(6)

        def _racer():
            barrier.wait()
            if scheduler_mod.claim_schedule_occurrence(sid2, key0, dt_dst0.timestamp()):
                wins.append(1)

        threads = [threading.Thread(target=_racer) for _ in range(6)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(len(wins), 1)
        self.assertFalse(scheduler_mod.claim_schedule_occurrence(sid2, key1, dt_dst1.timestamp()))

    def test_finding1_all_saved_trigger_types_execute(self):
        c = client()
        # Voice trigger integrates into workflows.find_mode
        v_res = scheduler_mod.add_schedule("deep sprint", "voice", "engage turbo desk")
        self.assertTrue(v_res["ok"])
        self.assertEqual(workflows.find_mode("hey kalki engage turbo desk please"), "deep sprint")

        # App launch trigger fires strictly on absent -> present transition
        a_res = scheduler_mod.add_schedule("gaming mode", "app_open", "steam.exe")
        self.assertTrue(a_res["ok"])
        app_fires = []
        app_ev = threading.Event()

        def _on_app(r, k):
            app_fires.append((r, k))
            app_ev.set()

        self.assertEqual(scheduler_mod.poll_app_open_triggers({"explorer.exe"}, _on_app, now_ts=100.0), [])
        self.assertEqual(app_fires, [])
        launched = scheduler_mod.poll_app_open_triggers({"explorer.exe", "steam.exe"}, _on_app, now_ts=105.0)
        self.assertEqual(launched, ["gaming mode"])
        self.assertTrue(app_ev.wait(1.0))
        self.assertEqual(app_fires, [("gaming mode", "app_open")])
        # Stays absent from repeat trigger while running
        self.assertEqual(scheduler_mod.poll_app_open_triggers({"explorer.exe", "steam.exe"}, _on_app, now_ts=120.0), [])
        self.assertEqual(len(app_fires), 1)

        # Manual schedule trigger executes via HTTP endpoint
        m_res = scheduler_mod.add_schedule("quick break", "manual", "Stretch now")
        self.assertTrue(m_res["ok"])
        msid = m_res["schedule"]["id"]
        with mock.patch.object(workflows, "run_mode", return_value={"ok": True, "mode": "quick break", "log": [], "steps": []}) as rm:
            rr = c.post("/api/routines/schedules/run", headers=HEADERS, json={"id": msid})
            self.assertEqual(rr.status_code, 200)
            self.assertTrue(rr.json()["ok"])
            rm.assert_called_once()

    def test_finding5_db_errors_surface_instead_of_silent_success(self):
        c = client()
        with mock.patch.object(db, "connect", side_effect=sqlite3.OperationalError("disk I/O error")):
            with self.assertLogs("kalki.scheduler", level="ERROR"):
                with self.assertRaises(sqlite3.OperationalError):
                    scheduler_mod.record_run("focus mode", raise_on_error=True)

            runs_res = c.get("/api/routines/runs", headers=HEADERS)
            self.assertEqual(runs_res.status_code, 500)
            self.assertFalse(runs_res.json()["ok"])
            self.assertIn("error", runs_res.json())

            wf_out = workflows.run_mode("focus mode")
            self.assertIs(wf_out.get("historyPersisted"), False)
            self.assertIn("History could not be saved", wf_out.get("persistError", ""))

        # Verify /api/workflow handles shorthand mode alias cleanly without tuple-unpacking crash
        with mock.patch.object(workflows, "run_mode", return_value={"ok": True, "mode": "focus mode", "log": ["done"], "steps": []}):
            wr = c.post("/api/workflow", headers=HEADERS, json={"mode": "focus"})
            self.assertEqual(wr.status_code, 200)
            self.assertTrue(wr.json()["ok"])

    def test_finding4_memory_persist_failure_and_http_error_codes(self):
        mem_id = semantic_memory.memory.add_memory("Initial test fact about cats")
        try:
            with mock.patch.object(semantic_memory.memory, "_persist", side_effect=sqlite3.OperationalError("readonly db")):
                with self.assertRaises(sqlite3.OperationalError):
                    semantic_memory.memory.update_memory(mem_id, "Corrupted half-edit")
            # RAM must still preserve the original uncorrupted text!
            loaded = next(m for m in semantic_memory.memory.list_all() if m["id"] == mem_id)
            self.assertEqual(loaded["text"], "Initial test fact about cats")

            payload, code = routes_memory.update_memory({"id": 9999999, "text": "missing"})
            self.assertEqual(code, 404)
            self.assertFalse(payload["ok"])
            payload_d, code_d = routes_memory.delete_memory({"id": 9999999})
            self.assertEqual(code_d, 404)
            self.assertFalse(payload_d["ok"])
        finally:
            semantic_memory.memory.delete_memory(mem_id)


if __name__ == "__main__":
    unittest.main()
