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
        "routine_db_error", "focus", "backup", "settings", "data", "github",
    ),
    "email": ("email", "gmail"),
    "reminder": ("reminder", "reminders", "timer"),
    "calendar": ("calendar", "event", "events"),
}


def _emit_alerts_changed(action: str, **extra):
    try:
        import events
        events.publish("alerts_changed", {"action": action, "ts": time.time(), **extra})
    except Exception as exc:
        _log.debug("alerts_changed publish skipped: %s", exc)


def _kind_filter_list(kind: str):
    k = str(kind or "").strip()
    if not k:
        return None
    grouped = _KIND_GROUPS.get(k.lower())
    return list(grouped) if grouped else [k]


def _parse_meta(raw) -> dict:
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, str) and raw.strip():
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else {}
        except Exception:
            return {}
    return {}


def alert_counts() -> dict:
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                row = conn.execute(
                    """SELECT
                           COUNT(*) AS total,
                           SUM(CASE WHEN acknowledged = 0 THEN 1 ELSE 0 END) AS unread
                       FROM alerts WHERE dismissed = 0"""
                ).fetchone()
                total = int((row["total"] if row else 0) or 0)
                unread = int((row["unread"] if row else 0) or 0)
                return {"total": total, "unread": unread}
    except Exception as exc:
        _log.debug("sqlite alert_counts fallback: %s", exc)

    with _lock:
        try:
            items = safe_json.read_json(get_alerts_file(), [])
            active = [a for a in items if not a.get("dismissed")]
            unread = sum(1 for a in active if not a.get("acknowledged"))
            return {"total": len(active), "unread": unread}
        except OSError:
            return {"total": 0, "unread": 0}


def recent_alerts(limit: int = 20, include_dismissed: bool = False, kind: str = ""):
    kind_key = str(kind or "").strip()
    allowed_kinds = _kind_filter_list(kind_key)
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                clauses = []
                params = []
                if not include_dismissed:
                    clauses.append("dismissed = 0")
                if allowed_kinds and len(allowed_kinds) > 1:
                    placeholders = ",".join("?" for _ in allowed_kinds)
                    clauses.append(f"kind IN ({placeholders})")
                    params.extend(allowed_kinds)
                elif allowed_kinds:
                    clauses.append("kind = ?")
                    params.append(allowed_kinds[0])
                where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
                rows = conn.execute(
                    f"SELECT * FROM alerts {where} ORDER BY created_at DESC LIMIT ?",
                    (*params, max(1, min(500, int(limit)))),
                ).fetchall()
                out = []
                for r in rows:
                    meta = _parse_meta(r["meta_json"]) if "meta_json" in r.keys() else {}
                    out.append({
                        "id": r["id"],
                        "ts": r["created_at"],
                        "kind": r["kind"],
                        "title": r["title"],
                        "message": r["message"],
                        "severity": r["severity"],
                        "source": r["source"],
                        "meta": meta,
                        "acknowledged": bool(r["acknowledged"]),
                        "dismissed": bool(r["dismissed"]),
                    })
                return out
    except Exception as exc:
        _log.debug("sqlite alerts read fallback to json: %s", exc)

    with _lock:
        try:
            items = safe_json.read_json(get_alerts_file(), [])[::-1]
            if not include_dismissed:
                items = [a for a in items if not a.get("dismissed")]
            if allowed_kinds:
                allowed = set(allowed_kinds)
                items = [a for a in items if a.get("kind") in allowed]
            return items[:max(1, min(500, int(limit)))]
        except OSError:
            return []


def _mutate_json_alerts(fn) -> int:
    changed = 0
    with _lock:
        try:
            fp = get_alerts_file()
            entries = safe_json.read_json(fp, [])
            if not isinstance(entries, list):
                return 0
            next_entries, changed = fn(entries)
            if changed:
                safe_json.write_json(fp, next_entries[-50:])
        except OSError as exc:
            _log.debug("json alert mutate skipped: %s", exc)
    return changed


def acknowledge_alert(alert_id: str) -> bool:
    aid = str(alert_id or "").strip()
    if not aid:
        return False

    def _mark(entries):
        cnt = 0
        out = []
        for e in entries:
            if isinstance(e, dict) and e.get("id") == aid and not e.get("acknowledged"):
                out.append({**e, "acknowledged": True})
                cnt += 1
            else:
                out.append(e)
        return out, cnt

    json_changed = _mutate_json_alerts(_mark)
    db_changed = False
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                cur = conn.execute("UPDATE alerts SET acknowledged = 1 WHERE id = ?", (aid,))
                db_changed = cur.rowcount > 0
    except Exception as exc:
        _log.debug("acknowledge_alert error: %s", exc)
    ok = db_changed or json_changed > 0
    if ok:
        _emit_alerts_changed("ack", id=aid)
    return ok


def ack_all_alerts(kind: str = "") -> int:
    allowed_kinds = _kind_filter_list(kind)
    allowed_set = set(allowed_kinds) if allowed_kinds else None

    def _mark_all(entries):
        cnt = 0
        out = []
        for e in entries:
            if not isinstance(e, dict) or e.get("dismissed") or e.get("acknowledged"):
                out.append(e)
                continue
            if allowed_set is None or e.get("kind") in allowed_set:
                out.append({**e, "acknowledged": True})
                cnt += 1
            else:
                out.append(e)
        return out, cnt

    json_changed = _mutate_json_alerts(_mark_all)
    db_changed = 0
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                clauses = ["dismissed = 0", "acknowledged = 0"]
                params = []
                if allowed_kinds and len(allowed_kinds) > 1:
                    placeholders = ",".join("?" for _ in allowed_kinds)
                    clauses.append(f"kind IN ({placeholders})")
                    params.extend(allowed_kinds)
                elif allowed_kinds:
                    clauses.append("kind = ?")
                    params.append(allowed_kinds[0])
                cur = conn.execute(f"UPDATE alerts SET acknowledged = 1 WHERE {' AND '.join(clauses)}", tuple(params))
                db_changed = int(cur.rowcount or 0)
    except Exception as exc:
        _log.debug("ack_all_alerts error: %s", exc)
    count = db_changed if db_changed > 0 else json_changed
    if count > 0:
        _emit_alerts_changed("ack_all", kind=kind or "")
    return count


def dismiss_alert(alert_id: str) -> bool:
    aid = str(alert_id or "").strip()
    if not aid:
        return False

    def _drop(entries):
        kept = [e for e in entries if not (isinstance(e, dict) and e.get("id") == aid)]
        return kept, len(entries) - len(kept)

    json_changed = _mutate_json_alerts(_drop)
    db_changed = False
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                cur = conn.execute("UPDATE alerts SET dismissed = 1 WHERE id = ?", (aid,))
                db_changed = cur.rowcount > 0
    except Exception as exc:
        _log.debug("dismiss_alert error: %s", exc)
    ok = db_changed or json_changed > 0
    if ok:
        _emit_alerts_changed("dismiss", id=aid)
    return ok


def clear_alerts(kind: str = "", ids=None, before: float | None = None, purge: bool = False) -> int:
    allowed_kinds = _kind_filter_list(kind)
    allowed_set = set(allowed_kinds) if allowed_kinds else None
    id_set = {str(x).strip() for x in (ids or []) if str(x).strip()} if ids else None
    cutoff = float(before) if before is not None else None

    def _matches(entry: dict) -> bool:
        if id_set is not None and entry.get("id") not in id_set:
            return False
        if allowed_set is not None and entry.get("kind") not in allowed_set:
            return False
        if cutoff is not None:
            try:
                if float(entry.get("ts") or 0) >= cutoff:
                    return False
            except Exception:
                return False
        return True

    def _clear_json(entries):
        if id_set is None and allowed_set is None and cutoff is None:
            return [], len(entries)
        kept = [e for e in entries if not (isinstance(e, dict) and _matches(e))]
        return kept, len(entries) - len(kept)

    json_changed = _mutate_json_alerts(_clear_json)
    db_changed = 0
    try:
        import db
        if db.current_path():
            with db.connect() as conn:
                clauses = [] if purge else ["dismissed = 0"]
                params = []
                if id_set:
                    id_list = list(id_set)[:500]
                    placeholders = ",".join("?" for _ in id_list)
                    clauses.append(f"id IN ({placeholders})")
                    params.extend(id_list)
                if allowed_kinds and len(allowed_kinds) > 1:
                    placeholders = ",".join("?" for _ in allowed_kinds)
                    clauses.append(f"kind IN ({placeholders})")
                    params.extend(allowed_kinds)
                elif allowed_kinds:
                    clauses.append("kind = ?")
                    params.append(allowed_kinds[0])
                if cutoff is not None:
                    clauses.append("created_at < ?")
                    params.append(cutoff)
                where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
                sql = f"DELETE FROM alerts {where}" if purge else f"UPDATE alerts SET dismissed = 1 {where}"
                cur = conn.execute(sql, tuple(params))
                db_changed = int(cur.rowcount or 0)
    except Exception as exc:
        _log.debug("clear_alerts sqlite error: %s", exc)
    count = db_changed if db_changed > 0 else json_changed
    if count > 0 or purge:
        _emit_alerts_changed("clear", kind=kind or "", purge=bool(purge))
    return count


def get_status():
    import config

    return {
        "alerts": recent_alerts(),
        "watchedSites": getattr(config, 'WATCHED_SITES', []),
        "thresholds": getattr(config, 'THRESHOLDS', {})
    }
