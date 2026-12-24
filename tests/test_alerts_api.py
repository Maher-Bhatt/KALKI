import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TESTS_DIR)
if TESTS_DIR not in sys.path:
    sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

from pathlib import Path  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402

if str(Path(ROOT) / "app") not in sys.path:
    sys.path.insert(0, str(Path(ROOT) / "app"))


def test_alerts_ack_all_scoped_clear_meta_and_scheduler_error(tmp_path, monkeypatch):
    import api_app
    import db
    import oversight
    import runtime_security
    import scheduler_mod
    import server  # noqa: F401

    prev_path = db.current_path()
    db_path = str(tmp_path / "kalki_alerts.db")
    db.configure(db_path)
    db.migrate()
    monkeypatch.setattr(oversight, "get_data_dir", lambda: str(tmp_path))

    try:
        # Fix: _record_persistence_error should emit routine_db_error cleanly without TypeError
        scheduler_mod._record_persistence_error("save", RuntimeError("disk hiccup"))
        oversight.record_alert("email", "VIP mail", "warning", title="Boss", meta={"sender": "boss@acme.com", "vip": True})
        oversight.record_alert("settings", "Config updated", "info", title="Settings")

        client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
        headers = {runtime_security.TOKEN_HEADER: runtime_security.get_api_token()}

        r_list = client.get("/api/alerts/list?limit=invalid", headers=headers)
        assert r_list.status_code == 200
        body = r_list.json()
        assert body["ok"] is True
        assert body["totalCount"] == 3
        assert body["unreadCount"] == 3
        email_row = next(a for a in body["alerts"] if a["kind"] == "email")
        assert email_row["meta"] == {"sender": "boss@acme.com", "vip": True}

        # Grouped filter covers both routine_db_error and settings under "system"
        r_sys = client.get("/api/alerts/list?kind=system", headers=headers)
        assert len(r_sys.json()["alerts"]) == 2

        # Scoped ack_all marks only email alert read
        r_ack_email = client.post("/api/alerts/ack_all", json={"kind": "email"}, headers=headers)
        assert r_ack_email.json()["acknowledged"] == 1
        assert oversight.alert_counts()["unread"] == 2

        # Ack all remaining
        r_ack_all = client.post("/api/alerts/ack_all", json={}, headers=headers)
        assert r_ack_all.json()["acknowledged"] == 2
        assert oversight.alert_counts()["unread"] == 0

        # Scoped clear removes only email, keeps system alerts
        r_clr_email = client.post("/api/alerts/clear", json={"kind": "email"}, headers=headers)
        assert r_clr_email.json()["cleared"] == 1
        assert oversight.alert_counts()["total"] == 2

        # Clear all active + purge dismissed history
        assert client.post("/api/alerts/clear", json={}, headers=headers).json()["cleared"] == 2
        assert oversight.alert_counts()["total"] == 0
        assert len(client.get("/api/alerts/list?all=true", headers=headers).json()["alerts"]) == 3
        assert client.post("/api/alerts/clear", json={"purge": True}, headers=headers).json()["cleared"] == 3
        assert len(client.get("/api/alerts/list?all=true", headers=headers).json()["alerts"]) == 0
    finally:
        db.configure(prev_path)
