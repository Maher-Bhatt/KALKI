import json
import logging
import os
import sys
import threading
import time
import uuid

import safe_json

_lock = threading.RLock()
_log = logging.getLogger("kalki.oversight")


def get_data_dir():
    import runtime_paths
    return runtime_paths.prepare_runtime().user_data_dir


def get_alerts_file():
    return os.path.join(get_data_dir(), "oversight_alerts.json")


def record_alert(kind: str, message: str, severity: str = "info", *, title: str = "", source: str = "system", meta: dict | None = None):
    now = time.time()
    alert_id = f"al_{uuid.uuid4().hex[:12]}"
    clean_title = (title or kind.replace("_", " ").replace("-", " ").title())[:120]
    with _lock:
        file_path = get_alerts_file()
        try:
            entries = safe_json.read_json(file_path, [])
            entries.append({
                "id": alert_id,
                "ts": now,
                "kind": kind,
                "title": clean_title,
                "message": message,
                "severity": severity,
                "source": source,
            })
            safe_json.write_json(file_path, entries[-50:])
        except OSError as exc:
            # An alert that can't be saved must still show up somewhere.
            sys.stderr.write(f"[KALKI] couldn't save alert ({exc}): [{severity}] {kind}: {message}\n")

    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                conn.execute(
                    """INSERT OR IGNORE INTO alerts
                       (id, kind, severity, title, message, source, meta_json, acknowledged, dismissed, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)""",
                    (alert_id, str(kind)[:60], str(severity)[:24], clean_title, str(message)[:2000],
                     str(source)[:60], json.dumps(meta or {}, default=str)[:4000], now),
                )
    except Exception as exc:
        _log.debug("sqlite alert save skipped: %s", exc)

    try:
        import events
        events.publish("alert", {
            "id": alert_id, "ts": now, "kind": kind, "title": clean_title, "message": message, "severity": severity, "source": source,
        })
    except Exception as exc:
        _log.debug("alert event publish skipped: %s", exc)
    return alert_id


_KIND_GROUPS = {
    "security": (
        "security", "antivirus", "shield_download", "shield_process",
        "shield_clipboard", "shield_link", "site-down", "cert-expiring",
    ),
    "system": (
        "system", "cpu", "ram", "disk", "battery", "network",
        "routine_db_error", "focus", "backup",
    ),
    "email": ("email", "gmail"),
}


def recent_alerts(limit: int = 20, include_dismissed: bool = False, kind: str = ""):
    kind_key = str(kind or "").strip()
    grouped_kinds = _KIND_GROUPS.get(kind_key.lower()) if kind_key else None
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                clauses = []
                params = []
                if not include_dismissed:
                    clauses.append("dismissed = 0")
                if grouped_kinds:
                    placeholders = ",".join("?" for _ in grouped_kinds)
                    clauses.append(f"kind IN ({placeholders})")
                    params.extend(grouped_kinds)
                elif kind_key:
                    clauses.append("kind = ?")
                    params.append(kind_key)
                where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
                rows = conn.execute(
                    f"SELECT * FROM alerts {where} ORDER BY created_at DESC LIMIT ?",
                    (*params, max(1, min(500, int(limit)))),
                ).fetchall()
                out = []
                for r in rows:
                    out.append({
                        "id": r["id"],
                        "ts": r["created_at"],
                        "kind": r["kind"],
                        "title": r["title"],
                        "message": r["message"],
                        "severity": r["severity"],
                        "source": r["source"],
                        "acknowledged": bool(r["acknowledged"]),
                        "dismissed": bool(r["dismissed"]),
                    })
                return out
    except Exception as exc:
        _log.debug("sqlite alerts read fallback to json: %s", exc)

    with _lock:
        try:
            items = safe_json.read_json(get_alerts_file(), [])[::-1]
            if grouped_kinds:
                allowed = set(grouped_kinds)
                items = [a for a in items if a.get("kind") in allowed]
            elif kind_key:
                items = [a for a in items if a.get("kind") == kind_key]
            return items[:limit]
        except OSError:
            return []


def acknowledge_alert(alert_id: str) -> bool:
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                cur = conn.execute("UPDATE alerts SET acknowledged = 1 WHERE id = ?", (str(alert_id),))
                return cur.rowcount > 0
    except Exception as exc:
        _log.debug("acknowledge_alert error: %s", exc)
    return False


def dismiss_alert(alert_id: str) -> bool:
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                cur = conn.execute("UPDATE alerts SET dismissed = 1 WHERE id = ?", (str(alert_id),))
                return cur.rowcount > 0
    except Exception as exc:
        _log.debug("dismiss_alert error: %s", exc)
    return False


def clear_alerts() -> int:
    with _lock:
        try:
            safe_json.write_json(get_alerts_file(), [])
        except OSError as exc:
            _log.debug("clear_alerts json error: %s", exc)
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                cur = conn.execute("UPDATE alerts SET dismissed = 1 WHERE dismissed = 0")
                return int(cur.rowcount or 0)
    except Exception as exc:
        _log.debug("clear_alerts sqlite error: %s", exc)
    return 0


def get_status():
    import config

    return {
        "alerts": recent_alerts(),
        "watchedSites": getattr(config, 'WATCHED_SITES', []),
        "thresholds": getattr(config, 'THRESHOLDS', {})
    }
