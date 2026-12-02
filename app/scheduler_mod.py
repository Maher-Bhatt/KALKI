"""Persistent SQLite routine execution history and schedule triggers (cron/time/events)."""

import json
import logging
import threading
import time
import uuid
from datetime import datetime
from typing import Any, Callable, Dict, List, Optional

import db

_log = logging.getLogger("kalki.scheduler")
_started = False
_lock = threading.Lock()


def record_run(
    routine_name: str,
    *,
    trigger_type: str = "manual",
    status: str = "completed",
    steps: Optional[List[Any]] = None,
    error: str = "",
    duration_ms: int = 0,
    started_at: Optional[float] = None,
) -> str:
    run_id = f"run_{uuid.uuid4().hex[:12]}"
    now = time.time()
    s_at = started_at or now
    if db.current_path():
        try:
            with db.connect() as conn:
                conn.execute(
                    """INSERT INTO routine_runs
                       (id, routine_name, trigger_type, status, steps_json, error, duration_ms, started_at, finished_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        run_id,
                        str(routine_name)[:120],
                        str(trigger_type)[:32],
                        str(status)[:24],
                        json.dumps(steps or [], default=str)[:8000],
                        str(error)[:800],
                        max(0, int(duration_ms)),
                        s_at,
                        now,
                    ),
                )
        except Exception as exc:
            _log.debug("record_run error: %s", exc)
    return run_id


def list_runs(limit: int = 50, routine_name: str = "") -> List[Dict[str, Any]]:
    if not db.current_path():
        return []
    try:
        with db.connect() as conn:
            if routine_name:
                rows = conn.execute(
                    "SELECT * FROM routine_runs WHERE routine_name = ? ORDER BY started_at DESC LIMIT ?",
                    (routine_name, max(1, min(200, int(limit)))),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM routine_runs ORDER BY started_at DESC LIMIT ?",
                    (max(1, min(200, int(limit))),),
                ).fetchall()
        out = []
        for r in rows:
            try:
                steps = json.loads(r["steps_json"] or "[]")
            except Exception:
                steps = []
            out.append({
                "id": r["id"],
                "routineName": r["routine_name"],
                "triggerType": r["trigger_type"],
                "status": r["status"],
                "steps": steps,
                "error": r["error"],
                "durationMs": r["duration_ms"],
                "startedAt": r["started_at"],
                "finishedAt": r["finished_at"],
            })
        return out
    except Exception as exc:
        _log.debug("list_runs error: %s", exc)
        return []


def add_schedule(routine_name: str, trigger_type: str, schedule_spec: str) -> Dict[str, Any]:
    clean_name = str(routine_name or "").strip().lower()
    clean_type = str(trigger_type or "schedule").strip().lower()
    clean_spec = str(schedule_spec or "").strip()
    if not clean_name or not clean_spec:
        return {"ok": False, "error": "routineName and scheduleSpec are required."}
    sid = f"sch_{uuid.uuid4().hex[:10]}"
    now = time.time()
    if db.current_path():
        with db.connect() as conn:
            conn.execute(
                """INSERT INTO routine_schedules (id, routine_name, trigger_type, schedule_spec, enabled, created_at)
                   VALUES (?, ?, ?, ?, 1, ?)""",
                (sid, clean_name[:120], clean_type[:32], clean_spec[:120], now),
            )
    return {
        "ok": True,
        "schedule": {
            "id": sid,
            "routineName": clean_name,
            "triggerType": clean_type,
            "scheduleSpec": clean_spec,
            "enabled": True,
            "lastRunAt": None,
            "createdAt": now,
        },
    }


def list_schedules() -> List[Dict[str, Any]]:
    if not db.current_path():
        return []
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM routine_schedules ORDER BY created_at DESC").fetchall()
    return [
        {
            "id": r["id"],
            "routineName": r["routine_name"],
            "triggerType": r["trigger_type"],
            "scheduleSpec": r["schedule_spec"],
            "enabled": bool(r["enabled"]),
            "lastRunAt": r["last_run_at"],
            "createdAt": r["created_at"],
        }
        for r in rows
    ]


def toggle_schedule(schedule_id: str, enabled: bool) -> bool:
    if not db.current_path():
        return False
    with db.connect() as conn:
        cur = conn.execute("UPDATE routine_schedules SET enabled = ? WHERE id = ?", (1 if enabled else 0, schedule_id))
        return cur.rowcount > 0


def delete_schedule(schedule_id: str) -> bool:
    if not db.current_path():
        return False
    with db.connect() as conn:
        cur = conn.execute("DELETE FROM routine_schedules WHERE id = ?", (schedule_id,))
        return cur.rowcount > 0


def _matches_schedule_now(spec: str, now_dt: datetime, last_run_at: Optional[float]) -> bool:
    # Avoid double-firing within same minute.
    if last_run_at and (now_dt.timestamp() - float(last_run_at)) < 58:
        return False
    parts = spec.strip().lower().split()
    if not parts:
        return False
    time_part = parts[-1]
    if len(time_part) != 5 or time_part[2] != ":":
        return False
    if now_dt.strftime("%H:%M") != time_part:
        return False
    prefix = parts[0] if len(parts) > 1 else "daily"
    if prefix == "weekdays":
        return now_dt.weekday() < 5
    if prefix == "weekends":
        return now_dt.weekday() >= 5
    return True


def start_scheduler_loop(run_fn: Callable[[str, str], Any]) -> None:
    global _started
    with _lock:
        if _started:
            return
        _started = True

    def _loop():
        while True:
            try:
                now_dt = datetime.now()
                for sch in list_schedules():
                    if not sch["enabled"] or sch["triggerType"] != "schedule":
                        continue
                    if _matches_schedule_now(sch["scheduleSpec"], now_dt, sch["lastRunAt"]):
                        if db.current_path():
                            with db.connect() as conn:
                                conn.execute("UPDATE routine_schedules SET last_run_at = ? WHERE id = ?", (time.time(), sch["id"]))
                        routine_name = sch["routineName"]
                        threading.Thread(
                            target=lambda r=routine_name: run_fn(r, "schedule"),
                            daemon=True,
                            name=f"sched-{routine_name[:20]}",
                        ).start()
            except Exception as exc:
                _log.debug("scheduler poll tick error: %s", exc)
            time.sleep(20)

    threading.Thread(target=_loop, daemon=True, name="routine-scheduler").start()
