"""Ecosystem upgrade tests: DB migration 7, action registry, alerts, analytics, integrations hub, designs, scheduler, planner & persona."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import unittest  # noqa: E402
from pathlib import Path  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402

import action_registry  # noqa: E402
import analytics_mod  # noqa: E402
import api_app  # noqa: E402
import db  # noqa: E402
import image_gen  # noqa: E402
import oversight  # noqa: E402
import persona  # noqa: E402
import runtime_security  # noqa: E402
import scheduler_mod  # noqa: E402
import server  # noqa: E402
import tasks  # noqa: E402
import tool_policy  # noqa: E402
import workflows  # noqa: E402

TOKEN = runtime_security.get_api_token()
PORT = server.config.PORT
BASE_URL = f"http://127.0.0.1:{PORT}"
HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


def client() -> TestClient:
    return TestClient(api_app.create_app(), base_url=BASE_URL)


class TestEcosystemBackend(unittest.TestCase):
    def test_migration7_tables_and_columns(self):
        with db.connect() as conn:
            tables = {
                r["name"]
                for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
            }
            for expected in (
                "action_executions",
                "alerts",
                "designs",
                "integrations_state",
                "routine_runs",
                "routine_schedules",
                "analytics_events",
            ):
                self.assertIn(expected, tables)
            task_cols = {r["name"] for r in conn.execute("PRAGMA table_info(tasks)").fetchall()}
            self.assertTrue({"due_at", "priority", "category"}.issubset(task_cols))
            act_cols = {r["name"] for r in conn.execute("PRAGMA table_info(activity)").fetchall()}
            self.assertTrue({"status", "detail", "meta_json"}.issubset(act_cols))

    def test_action_registry_execution_lifecycle(self):
        self.assertEqual(set(t["id"] for t in action_registry.ACTION_CATALOG) - tool_policy.KNOWN_TOOLS, set())
        self.assertNotIn("obs_control", tool_policy.KNOWN_TOOLS)
        self.assertNotIn("twitch_action", tool_policy.KNOWN_TOOLS)
        self.assertNotIn("kick_action", tool_policy.KNOWN_TOOLS)
        exec_id = action_registry.start_execution("discord_action", description="Test channel check", risk="read")
        action_registry.finish_execution(exec_id, status="completed", result_summary="Listed 2 servers")
        items = action_registry.list_executions(limit=20, tool_name="discord_action")
        hit = next((x for x in items if x["id"] == exec_id), None)
        self.assertIsNotNone(hit)
        self.assertEqual(hit["status"], "completed")
        self.assertEqual(hit["resultSummary"], "Listed 2 servers")

    def test_oversight_alerts_db_lifecycle(self):
        oversight.clear_alerts()
        aid = oversight.record_alert("system", "CPU spiked cleanly in test", severity="warning", title="Test High CPU")
        rows = oversight.recent_alerts(kind="system")
        self.assertTrue(len(rows) >= 1)
        hit = next(r for r in rows if r["id"] == aid)
        self.assertFalse(hit["acknowledged"])
        self.assertTrue(oversight.acknowledge_alert(aid))
        rows_after_ack = oversight.recent_alerts(kind="system")
        self.assertTrue(next(r for r in rows_after_ack if r["id"] == aid)["acknowledged"])
        self.assertTrue(oversight.dismiss_alert(aid))
        rows_after_dismiss = oversight.recent_alerts(kind="system")
        self.assertFalse(any(r["id"] == aid for r in rows_after_dismiss))
        oversight.clear_alerts()

    def test_tasks_update_and_planner_endpoints(self):
        tid = tasks.add_task("Ship release build", due_at="2026-12-10", priority="high", category="dev")
        self.assertTrue(tasks.update_task(tid, text="Ship verified build", priority="medium", due_at="2026-12-12"))
        listed = tasks.list_tasks(include_done=True)
        hit = next((t for t in listed if t["id"] == tid), None)
        self.assertIsNotNone(hit)
        self.assertEqual(hit["text"], "Ship verified build")
        self.assertEqual(hit["priority"], "medium")
        self.assertEqual(hit["dueAt"], "2026-12-12")
        tasks.delete_task(tid)

        c = client()
        r_ai = c.post("/api/planner/parse_ai", json={"text": "Review changelog"}, headers=HEADERS)
        self.assertEqual(r_ai.status_code, 200)
        self.assertTrue(r_ai.json()["ok"])
        tasks.delete_task(r_ai.json()["id"])

        r_sug = c.post("/api/planner/suggest", json={}, headers=HEADERS)
        self.assertEqual(r_sug.status_code, 200)
        self.assertTrue(isinstance(r_sug.json()["suggestions"], list))

    def test_designs_honest_unconfigured_and_export_library(self):
        res = image_gen.generate_design(prompt="Abstract dark grid", provider="auto")
        if not image_gen._secret("OPENAI_API_KEY") and not image_gen._secret("GEMINI_API_KEY") and not image_gen._secret("REPLICATE_API_TOKEN"):
            self.assertFalse(res["ok"])
            self.assertTrue(res.get("needsConfig"))

        # Tiny valid 1x1 PNG data URL
        tiny_png = (
            "data:image/png;base64,"
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        )
        saved = image_gen.save_exported_canvas(title="Test PNG", width=1280, height=720, image_data_url=tiny_png)
        self.assertTrue(saved["ok"])
        did = saved["id"]
        self.assertTrue(os.path.isfile(saved["filePath"]))
        listed = image_gen.list_designs()
        self.assertTrue(any(d["id"] == did for d in listed))
        self.assertTrue(image_gen.delete_design(did))
        self.assertFalse(os.path.isfile(saved["filePath"]))

    def test_routines_templates_and_scheduler(self):
        names = set(workflows.list_modes())
        self.assertTrue({"morning routine", "deep sprint", "quick break", "evening wrap"}.issubset(names))
        self.assertNotIn("going live", names)

        add_res = scheduler_mod.add_schedule("morning routine", "manual", "09:00")
        self.assertTrue(add_res["ok"])
        sid = add_res["schedule"]["id"]
        self.assertTrue(scheduler_mod.toggle_schedule(sid, False))
        scheds = scheduler_mod.list_schedules()
        self.assertFalse(next(s for s in scheds if s["id"] == sid)["enabled"])
        self.assertTrue(scheduler_mod.delete_schedule(sid))

    def test_persona_options_preserved_and_preview_reply(self):
        opts = persona.options()
        self.assertEqual([p["id"] for p in opts["personas"]], ["buddy", "savage", "calm"])
        self.assertTrue(set(["professional", "casual", "friendly", "playful", "technical", "minimal"]).issubset(set(persona.STYLE_PRESETS)))
        sample = persona.preview_reply("savage", 2, "short", "technical", "Avoid emojis.")
        self.assertTrue(isinstance(sample, str) and len(sample) > 10)

    def test_ecosystem_api_security_confirmations_and_diagnostics(self):
        c = client()
        # Unauthorized request must be rejected
        self.assertEqual(c.get("/api/analytics").status_code, 401)

        # Analytics, actions, plan, status
        self.assertEqual(c.get("/api/actions/catalog", headers=HEADERS).status_code, 200)
        an = c.get("/api/analytics?period=7d", headers=HEADERS)
        self.assertEqual(an.status_code, 200)
        self.assertIn("dailySeries", an.json())

        pl = c.get("/api/plan/status", headers=HEADERS)
        self.assertEqual(pl.status_code, 200)
        self.assertIn("limits", pl.json())

        # Streamer-specific routes should no longer exist; confirmation enforced on Gmail send
        self.assertEqual(c.get("/api/stream/status", headers=HEADERS).status_code, 404)
        self.assertEqual(
            c.post("/api/gmail/send", json={"to": "a@b.com", "subject": "hi", "body": "test"}, headers=HEADERS).status_code,
            400,
        )

        # Integrations status only lists everyday-user platforms (no OBS/Twitch/Kick)
        integ = c.get("/api/integrations/status", headers=HEADERS)
        self.assertEqual(integ.status_code, 200)
        ids = {it["id"] for it in integ.json().get("integrations", [])}
        self.assertTrue({"discord", "telegram", "gmail", "calendar", "spotify", "github"}.issubset(ids))
        self.assertFalse(ids & {"obs", "twitch", "kick"})

        # Redacted diagnostics export
        diag = c.get("/api/diagnostics/export", headers=HEADERS)
        self.assertEqual(diag.status_code, 200)
        bundle = diag.json()["bundle"]
        self.assertIn("integrations", bundle)
        self.assertIn("secretStatus", bundle)
        for v in bundle["settings"].values():
            if isinstance(v, str):
                self.assertFalse(v.startswith("gsk_"))


if __name__ == "__main__":
    unittest.main()
