"""Phase 4 feature tests: Network & Link Safety, track removal & volume, calendar event creation, email test, routine focus step."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401  isolated sandbox profile before importing app modules

import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402

import api_app  # noqa: E402
import gcal  # noqa: E402
import mail as mailmod  # noqa: E402
import orchestrator  # noqa: E402
import runtime_security  # noqa: E402
import server  # noqa: E402
import webscan  # noqa: E402


TOKEN = runtime_security.get_api_token()
AUTH_HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


class TestPhase4Features(unittest.TestCase):
    def test_passive_link_safety_flags_risks_without_active_fuzzing(self):
        with mock.patch.object(webscan, "check_tls", return_value=[]), \
                mock.patch.object(webscan, "check_headers", return_value=[]):
            safe = webscan.check_link_safety("https://example.com")
            self.assertTrue(safe["ok"])
            self.assertEqual(safe["risk"], "safe")

            unsafe = webscan.check_link_safety("http://xn--pple-43d.com/login")
            self.assertTrue(unsafe["ok"])
            self.assertEqual(unsafe["risk"], "unsafe")

    def test_phase4_routes_music_security_calendar_email(self):
        client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")

        with mock.patch.object(webscan, "check_tls", return_value=[]), \
                mock.patch.object(webscan, "check_headers", return_value=[]):
            res_link = client.post("/api/security/check_link", headers=AUTH_HEADERS, json={"url": "https://getkalki.xyz"})
        self.assertEqual(res_link.status_code, 200)
        self.assertEqual(res_link.json()["risk"], "safe")

        created = client.post(
            "/api/music/playlists",
            headers=AUTH_HEADERS,
            json={"action": "create", "title": "Trim Test", "tracks": [{"id": "tr-1", "title": "One", "artist": "A", "videoId": "dQw4w9WgXcQ"}]},
        )
        self.assertEqual(created.status_code, 200)
        pid = created.json()["playlist"]["id"]
        removed = client.post(
            "/api/music/playlists",
            headers=AUTH_HEADERS,
            json={"action": "remove_track", "id": pid, "trackId": "tr-1"},
        )
        self.assertEqual(removed.status_code, 200)
        self.assertEqual(removed.json()["playlist"]["tracks"], [])
        client.post("/api/music/playlists", headers=AUTH_HEADERS, json={"action": "delete", "id": pid})

        published = []
        with mock.patch.object(orchestrator.events, "publish", side_effect=lambda t, d: published.append((t, d))):
            vol_res = client.post("/api/music/volume", headers=AUTH_HEADERS, json={"volume": 62})
        self.assertEqual(vol_res.status_code, 200)
        self.assertEqual(vol_res.json()["volume"], 62)
        self.assertTrue(any(t == "music" and d.get("action") == "volume" and d.get("volume") == 62 for t, d in published))

        with mock.patch.object(gcal, "create_calendar_event", return_value="Event created: https://cal.google/1"):
            cal_res = client.post(
                "/api/calendar/create",
                headers=AUTH_HEADERS,
                json={"summary": "Design review", "startTime": "2026-12-02T10:00:00Z", "durationMins": 45},
            )
        self.assertEqual(cal_res.status_code, 200)
        self.assertTrue(cal_res.json()["ok"])

        fake_imap = mock.MagicMock()
        fake_imap.search.return_value = ("OK", [b"1 2 3"])
        with mock.patch.object(mailmod, "_connect", return_value=fake_imap):
            mail_res = client.post("/api/email/test", headers=AUTH_HEADERS)
        self.assertEqual(mail_res.status_code, 200)
        self.assertEqual(mail_res.json()["unread"], 3)


if __name__ == "__main__":
    unittest.main()
