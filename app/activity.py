"""What KALKI did, with Undo while the app is still running. Moved out of server.py.

Each action is saved to the database so Activity survives a restart. The undo step
itself can't be saved, so Undo is only offered for actions from the current run.
"""

import threading
import time
from typing import Any, Callable, Dict, List, Optional, Tuple

import db

Result = Tuple[Dict[str, Any], int]

lock = threading.Lock()
items: List[Dict[str, Any]] = []
_unsaved = 0
KEEP_IN_MEMORY = 500
KEEP_IN_DATABASE = 2000

# server.py replaces this with its own logger.
log: Callable[[str], None] = print


def record(action: str, source: str, reversible: bool = False, undo_fn: Optional[Callable[[], Any]] = None,
           kind: str = "info", status: str = "completed", detail: str = "", meta: Optional[Dict[str, Any]] = None) -> str:
    """Record something KALKI did. Returns its id. Recording never stops the action."""
    global _unsaved
    import json
    now = time.time()
    meta_json = json.dumps(meta or {}, default=str)[:4000]
    clean_status = str(status or "completed")[:24]
    clean_detail = str(detail or "")[:1000]
    try:
        with db.connect() as conn:
            cols = {r[1] for r in conn.execute("PRAGMA table_info(activity)").fetchall()}
            if {"status", "detail", "meta_json"} <= cols:
                cursor = conn.execute(
                    "INSERT INTO activity (action, source, kind, time, status, detail, meta_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (action, source, kind, now, clean_status, clean_detail, meta_json),
                )
            else:
                cursor = conn.execute("INSERT INTO activity (action, source, kind, time) VALUES (?, ?, ?, ?)",
                                      (action, source, kind, now))
            activity_id = str(cursor.lastrowid)
            conn.execute(f"DELETE FROM activity WHERE id NOT IN (SELECT id FROM activity ORDER BY id DESC LIMIT {KEEP_IN_DATABASE})")
    except Exception as exc:
        log(f"couldn't save activity: {exc}")
        with lock:
            _unsaved += 1
            activity_id = f"unsaved-{_unsaved}"
    with lock:
        items.append({
            "id": activity_id, "action": action, "source": source, "kind": kind, "time": now,
            "status": clean_status, "detail": clean_detail, "meta": meta or {},
            "reversible": bool(reversible and undo_fn), "undone": False, "undo_fn": undo_fn,
        })
        del items[:-KEEP_IN_MEMORY]
    return activity_id


def public(item: Dict[str, Any]) -> Dict[str, Any]:
    return {k: item.get(k) for k in ("id", "action", "source", "kind", "status", "detail", "time", "reversible", "undone")}


def list_route(body: Dict[str, Any]) -> Result:
    import json
    body = body or {}
    source_filter = str(body.get("source") or "").strip().lower()
    kind_filter = str(body.get("kind") or "").strip().lower()
    status_filter = str(body.get("status") or "").strip().lower()
    query = str(body.get("q") or "").strip().lower()
    try:
        since = float(body["since"]) if body.get("since") not in (None, "") else None
    except (TypeError, ValueError):
        since = None
    try:
        until = float(body["until"]) if body.get("until") not in (None, "") else None
    except (TypeError, ValueError):
        until = None

    with lock:
        live = {a["id"]: a for a in items}
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM activity ORDER BY id DESC LIMIT 500").fetchall()
    shown = []
    for row in reversed(rows):
        keys = row.keys()
        st = (row["status"] if "status" in keys and row["status"] else "completed")
        if source_filter and str(row["source"]).lower() != source_filter:
            continue
        if kind_filter and str(row["kind"]).lower() != kind_filter:
            continue
        if status_filter:
            norm_st = "completed" if status_filter == "ok" else status_filter
            if st.lower() not in (status_filter, norm_st):
                continue
        if since is not None and float(row["time"]) < since:
            continue
        if until is not None and float(row["time"]) > until:
            continue
        det = row["detail"] if "detail" in keys and row["detail"] else ""
        if query and query not in str(row["action"]).lower() and query not in str(det).lower() and query not in str(row["source"]).lower():
            continue
        meta_obj = {}
        if "meta_json" in keys and row["meta_json"]:
            try:
                meta_obj = json.loads(row["meta_json"])
            except Exception as exc:
                log(f"activity meta parse error: {exc}")
        item = live.get(str(row["id"]))
        undoable = bool(item and item["reversible"] and not row["undone"])
        try:
            ts_str = time.strftime("%Y-%m-%d %H:%M", time.localtime(float(row["time"])))
        except Exception:
            ts_str = str(row["time"])
        shown.append({
            "id": str(row["id"]),
            "action": row["action"],
            "summary": row["action"],
            "source": row["source"],
            "kind": row["kind"],
            "status": st,
            "detail": det,
            "meta": meta_obj,
            "time": row["time"],
            "ts": ts_str,
            "undone": bool(row["undone"]),
            # Undo only exists while the app that did it is still running.
            "reversible": undoable,
            "undoable": undoable,
        })
    return {"ok": True, "activities": shown, "items": shown}, 200


def undo_route(body: Dict[str, Any]) -> Result:
    wanted = body.get("id")
    with lock:
        item = next((a for a in items if a["id"] == wanted), None)
        if not item or not item["reversible"] or not item["undo_fn"] or item["undone"]:
            return {"ok": False, "error": "This can't be undone."}, 400
        # Claimed before running, so two clicks can't undo the same thing twice.
        item["undone"] = True
    try:
        item["undo_fn"]()
    except Exception as exc:
        with lock:
            item["undone"] = False
        return {"ok": False, "error": str(exc)}, 500
    try:
        with db.connect() as conn:
            conn.execute("UPDATE activity SET undone = 1 WHERE id = ?", (item["id"],))
    except Exception as exc:
        log(f"couldn't save that an activity was undone: {exc}")
    return {"ok": True}, 200


POST_ROUTES = {
    "/api/activity/list": list_route,
    "/api/activity/undo": undo_route,
}
