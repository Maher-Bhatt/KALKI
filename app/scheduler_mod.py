"""Persistent SQLite routine execution history, trigger validation, and atomic schedule dispatch."""

from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
import uuid
from datetime import datetime
from typing import Any, Callable, Dict, List, Optional, Tuple

import db

_log = logging.getLogger("kalki.scheduler")
_started = False
_lock = threading.Lock()
_app_open_seen: Dict[str, bool] = {}
_app_open_cooldown: Dict[str, float] = {}
_last_db_error: str = ""

VALID_TRIGGER_TYPES = ("manual", "voice", "schedule", "app_open")
_SCHEDULE_SPEC_RE = re.compile(r"^(?:(daily|weekdays|weekends)\s+)?(\d{1,2}):(\d{2})$")
_APP_SPEC_RE = re.compile(r"^[a-z0-9._ -]{2,80}$", re.IGNORECASE)


def last_db_error() -> str:
    return _last_db_error


def _record_persistence_error(op: str, exc: Exception) -> None:
    global _last_db_error
    msg = f"{op}: {exc}"
    _last_db_error = msg
    _log.error("Routine store failure in %s: %s", op, exc)
    try:
        import oversight
        oversight.record_alert("routine_db_error", msg, "warning", title="Routine history persistence error")
    except Exception as alert_exc:
        _log.debug("oversight alert emit skipped: %s", alert_exc)


def parse_schedule_spec(spec: str) -> Optional[Tuple[str, str]]:
    """Parse strict `(daily|weekdays|weekends) HH:MM` schedule spec or return None."""
    cleaned = " ".join(str(spec or "").strip().lower().split())
    m = _SCHEDULE_SPEC_RE.match(cleaned)
    if not m:
        return None
    prefix = m.group(1) or "daily"
    hour = int(m.group(2))
    minute = int(m.group(3))
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        return None
    return prefix, f"{hour:02d}:{minute:02d}"


def validate_trigger_spec(trigger_type: str, schedule_spec: str) -> Tuple[bool, str, str, str]:
    """Normalize and validate `(trigger_type, schedule_spec)`.

    Returns `(ok, norm_type, norm_spec, error_message)`.
    """
    raw_type = str(trigger_type or "schedule").strip().lower()
    if raw_type == "app_launch":
        raw_type = "app_open"
    if raw_type not in VALID_TRIGGER_TYPES:
        return False, raw_type, "", f"Unsupported triggerType '{raw_type}'. Use manual, voice, schedule, or app_open."

    raw_spec = " ".join(str(schedule_spec or "").strip().split())
    if raw_type == "schedule":
        parsed = parse_schedule_spec(raw_spec)
        if not parsed:
            return False, raw_type, "", "Invalid scheduleSpec. Use 24-hour HH:MM or daily/weekdays/weekends HH:MM (e.g. '09:00' or 'weekdays 08:30')."
        prefix, hhmm = parsed
        norm_spec = hhmm if prefix == "daily" and "daily" not in raw_spec.lower() else f"{prefix} {hhmm}"
        return True, raw_type, norm_spec, ""

    if raw_type == "voice":
        phrase = raw_spec.lower()
        if len(phrase) < 2 or len(phrase) > 80:
            return False, raw_type, "", "Voice trigger phrase must be between 2 and 80 characters."
        return True, raw_type, phrase, ""

    if raw_type == "app_open":
        target = raw_spec.lower()
        if not target or not _APP_SPEC_RE.match(target):
            return False, raw_type, "", "App launch target must be an app/process name (e.g. 'spotify.exe' or 'code')."
        return True, raw_type, target, ""

    # manual
    if not raw_spec or len(raw_spec) > 80:
        return False, raw_type, "", "Manual trigger label must be 1 to 80 characters."
    return True, raw_type, raw_spec, ""


def record_run(
    routine_name: str,
    *,
    trigger_type: str = "manual",
    status: str = "completed",
    steps: Optional[List[Any]] = None,
    error: str = "",
    duration_ms: int = 0,
    started_at: Optional[float] = None,
    raise_on_error: bool = False,
) -> str:
    global _last_db_error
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
            _last_db_error = ""
        except Exception as exc:
            _record_persistence_error("record_run", exc)
            if raise_on_error:
                raise
            return ""
    return run_id


def list_runs(limit: int = 50, routine_name: str = "", *, raise_on_error: bool = False) -> List[Dict[str, Any]]:
    global _last_db_error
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
        _last_db_error = ""
        return out
    except Exception as exc:
        _record_persistence_error("list_runs", exc)
        if raise_on_error:
            raise
        return []


def add_schedule(routine_name: str, trigger_type: str, schedule_spec: str) -> Dict[str, Any]:
    clean_name = str(routine_name or "").strip().lower()
    if not clean_name:
        return {"ok": False, "error": "routineName and scheduleSpec are required."}
    try:
        import workflows
        canon = workflows.canonical_mode_name(clean_name)
        if canon:
            clean_name = canon
        elif clean_name not in workflows.MODES:
            return {"ok": False, "error": f"Unknown routine '{clean_name}'."}
    except Exception as exc:
        _log.debug("workflows canonical lookup skipped: %s", exc)

    ok, clean_type, clean_spec, err = validate_trigger_spec(trigger_type, schedule_spec)
    if not ok:
        return {"ok": False, "error": err}

    sid = f"sch_{uuid.uuid4().hex[:10]}"
    now = time.time()
    if db.current_path():
        try:
            with db.connect() as conn:
                conn.execute(
                    """INSERT INTO routine_schedules (id, routine_name, trigger_type, schedule_spec, enabled, last_run_key, created_at)
                       VALUES (?, ?, ?, ?, 1, '', ?)""",
                    (sid, clean_name[:120], clean_type[:32], clean_spec[:120], now),
                )
        except Exception as exc:
            _record_persistence_error("add_schedule", exc)
            return {"ok": False, "dbError": True, "error": f"Could not save trigger schedule: {exc}"}
    return {
        "ok": True,
        "schedule": {
            "id": sid,
            "routineName": clean_name,
            "triggerType": clean_type,
            "scheduleSpec": clean_spec,
            "enabled": True,
            "lastRunAt": None,
            "lastRunKey": "",
            "createdAt": now,
        },
    }


def list_schedules(*, raise_on_error: bool = False) -> List[Dict[str, Any]]:
    global _last_db_error
    if not db.current_path():
        return []
    try:
        with db.connect() as conn:
            rows = conn.execute("SELECT * FROM routine_schedules ORDER BY created_at DESC").fetchall()
        _last_db_error = ""
        return [
            {
                "id": r["id"],
                "routineName": r["routine_name"],
                "triggerType": r["trigger_type"],
                "scheduleSpec": r["schedule_spec"],
                "enabled": bool(r["enabled"]),
                "lastRunAt": r["last_run_at"],
                "lastRunKey": r["last_run_key"] if "last_run_key" in r.keys() else "",
                "createdAt": r["created_at"],
            }
            for r in rows
        ]
    except Exception as exc:
        _record_persistence_error("list_schedules", exc)
        if raise_on_error:
            raise
        return []


def toggle_schedule(schedule_id: str, enabled: bool) -> bool:
    if not db.current_path():
        return False
    try:
        with db.connect() as conn:
            cur = conn.execute("UPDATE routine_schedules SET enabled = ? WHERE id = ?", (1 if enabled else 0, schedule_id))
            return cur.rowcount > 0
    except Exception as exc:
        _record_persistence_error("toggle_schedule", exc)
        return False


def delete_schedule(schedule_id: str) -> bool:
    if not db.current_path():
        return False
    _app_open_seen.pop(schedule_id, None)
    _app_open_cooldown.pop(schedule_id, None)
    try:
        with db.connect() as conn:
            cur = conn.execute("DELETE FROM routine_schedules WHERE id = ?", (schedule_id,))
            return cur.rowcount > 0
    except Exception as exc:
        _record_persistence_error("delete_schedule", exc)
        return False


def schedule_occurrence_key(spec: str, now_dt: datetime) -> Optional[str]:
    """Return canonical calendar-minute key `YYYY-MM-DD HH:MM` if `spec` matches `now_dt`, else None."""
    parsed = parse_schedule_spec(spec)
    if not parsed:
        return None
    prefix, hhmm = parsed
    if now_dt.strftime("%H:%M") != hhmm:
        return None
    if prefix == "weekdays" and now_dt.weekday() >= 5:
        return None
    if prefix == "weekends" and now_dt.weekday() < 5:
        return None
    return f"{now_dt:%Y-%m-%d %H:%M}"


def _matches_schedule_now(
    spec: str,
    now_dt: datetime,
    last_run_at: Optional[float],
    last_run_key: str = "",
) -> bool:
    occ_key = schedule_occurrence_key(spec, now_dt)
    if not occ_key:
        return False
    if last_run_key and last_run_key == occ_key:
        return False
    # Fallback guard when migrating legacy rows that only have last_run_at: compare calendar minute & fold
    if last_run_at:
        try:
            prev_dt = datetime.fromtimestamp(float(last_run_at))
            if f"{prev_dt:%Y-%m-%d %H:%M}" == occ_key:
                return False
        except Exception:
            if (now_dt.timestamp() - float(last_run_at)) < 61:
                return False
    return True


def claim_schedule_occurrence(schedule_id: str, occ_key: str, now_ts: Optional[float] = None) -> bool:
    """Atomically claim a schedule occurrence in SQLite so retries/ticks never double-fire."""
    if not db.current_path():
        return False
    ts = float(now_ts if now_ts is not None else time.time())
    try:
        with db.connect() as conn:
            cur = conn.execute(
                """INSERT OR IGNORE INTO routine_schedule_claims (schedule_id, occurrence_key, claimed_at)
                   VALUES (?, ?, ?)""",
                (schedule_id, occ_key, ts),
            )
            if cur.rowcount == 0:
                return False
            upd = conn.execute(
                """UPDATE routine_schedules
                   SET last_run_at = ?, last_run_key = ?
                   WHERE id = ? AND enabled = 1 AND last_run_key != ?""",
                (ts, occ_key, schedule_id, occ_key),
            )
            if upd.rowcount == 0:
                conn.execute(
                    "DELETE FROM routine_schedule_claims WHERE schedule_id = ? AND occurrence_key = ?",
                    (schedule_id, occ_key),
                )
                return False
        return True
    except Exception as exc:
        _record_persistence_error("claim_schedule_occurrence", exc)
        return False


def find_voice_trigger(utterance: str, *, stamp_run: bool = False) -> Optional[Dict[str, Any]]:
    """Find longest matching enabled `voice` trigger schedule for `utterance`."""
    text = " ".join(str(utterance or "").strip().lower().split())
    if not text:
        return None
    matches: List[Tuple[int, Dict[str, Any]]] = []
    for sch in list_schedules():
        if not sch["enabled"] or sch["triggerType"] != "voice":
            continue
        phrase = " ".join(str(sch.get("scheduleSpec") or "").strip().lower().split())
        if not phrase:
            continue
        if phrase == text or re.search(r"(?:^|\b)" + re.escape(phrase) + r"(?:\b|$)", text):
            matches.append((len(phrase), sch))
    if not matches:
        return None
    matches.sort(key=lambda item: item[0], reverse=True)
    chosen = matches[0][1]
    if stamp_run and db.current_path():
        try:
            with db.connect() as conn:
                conn.execute("UPDATE routine_schedules SET last_run_at = ? WHERE id = ?", (time.time(), chosen["id"]))
        except Exception as exc:
            _record_persistence_error("find_voice_trigger", exc)
    return chosen


def trigger_schedule_now(schedule_id: str, run_fn: Callable[[str, str], Any]) -> Dict[str, Any]:
    """Execute a saved schedule record directly (manual test / manual trigger run)."""
    sched = next((s for s in list_schedules() if s["id"] == schedule_id), None)
    if not sched:
        return {"ok": False, "error": "Schedule trigger not found."}
    now_ts = time.time()
    if db.current_path():
        try:
            with db.connect() as conn:
                conn.execute("UPDATE routine_schedules SET last_run_at = ? WHERE id = ?", (now_ts, schedule_id))
        except Exception as exc:
            _record_persistence_error("trigger_schedule_now", exc)
            return {"ok": False, "dbError": True, "error": f"Could not update schedule state: {exc}"}
    res = run_fn(sched["routineName"], sched["triggerType"] or "manual")
    if isinstance(res, dict):
        return {**res, "scheduleId": schedule_id}
    return {"ok": bool(res), "scheduleId": schedule_id, "routineName": sched["routineName"]}


def _proc_matches(spec: str, active_names: set[str]) -> bool:
    clean = str(spec or "").strip().lower()
    if not clean:
        return False
    try:
        import workflows
        mapped = workflows.APP_MAP.get(clean, "").lower()
    except Exception:
        mapped = ""
    candidates = {clean, f"{clean}.exe" if not clean.endswith(".exe") else clean[:-4]}
    if mapped:
        candidates.add(mapped)
        candidates.add(mapped[:-4] if mapped.endswith(".exe") else f"{mapped}.exe")
    return bool(candidates & active_names)


def poll_app_open_triggers(
    active_proc_names: set[str],
    run_fn: Callable[[str, str], Any],
    *,
    now_ts: Optional[float] = None,
    seed_only: bool = False,
    schedules: Optional[List[Dict[str, Any]]] = None,
) -> List[str]:
    """Fire `app_open` triggers strictly on absent->present transitions with cooldown."""
    now = float(now_ts if now_ts is not None else time.time())
    norm_names = {os.path.basename(n).strip().lower() for n in active_proc_names if n}
    fired: List[str] = []
    for sch in list_schedules() if schedules is None else schedules:
        if not sch["enabled"] or sch["triggerType"] != "app_open":
            continue
        sid = sch["id"]
        present = _proc_matches(sch["scheduleSpec"], norm_names)
        was_present = _app_open_seen.get(sid)
        _app_open_seen[sid] = present
        if seed_only or was_present is None:
            # First observation when app was already open does not spuriously trigger.
            if present:
                continue
        if present and not was_present:
            last_cd = _app_open_cooldown.get(sid)
            if last_cd is not None and (now - last_cd) < 180.0:
                continue
            _app_open_cooldown[sid] = now
            if db.current_path():
                try:
                    with db.connect() as conn:
                        conn.execute("UPDATE routine_schedules SET last_run_at = ? WHERE id = ?", (now, sid))
                except Exception as exc:
                    _record_persistence_error("poll_app_open_triggers", exc)
            routine_name = sch["routineName"]
            fired.append(routine_name)
            threading.Thread(
                target=lambda r=routine_name: run_fn(r, "app_open"),
                daemon=True,
                name=f"app-trig-{routine_name[:20]}",
            ).start()
    return fired


def poll_schedule_triggers(now_dt: Optional[datetime], run_fn: Callable[[str, str], Any], *,
                           schedules: Optional[List[Dict[str, Any]]] = None) -> List[str]:
    """Check time-based `schedule` triggers and claim matching occurrences atomically."""
    dt = now_dt or datetime.now()
    fired: List[str] = []
    for sch in list_schedules() if schedules is None else schedules:
        if not sch["enabled"] or sch["triggerType"] != "schedule":
            continue
        if not _matches_schedule_now(sch["scheduleSpec"], dt, sch.get("lastRunAt"), sch.get("lastRunKey", "")):
            continue
        occ_key = schedule_occurrence_key(sch["scheduleSpec"], dt)
        if not occ_key or not claim_schedule_occurrence(sch["id"], occ_key, dt.timestamp()):
            continue
        routine_name = sch["routineName"]
        fired.append(routine_name)
        threading.Thread(
            target=lambda r=routine_name: run_fn(r, "schedule"),
            daemon=True,
            name=f"sched-{routine_name[:20]}",
        ).start()
    return fired


def start_scheduler_loop(run_fn: Callable[[str, str], Any]) -> None:
    global _started
    with _lock:
        if _started:
            return
        _started = True

    def _active_proc_set() -> set[str]:
        try:
            import psutil
            return {
                (p.info.get("name") or "").strip().lower()
                for p in psutil.process_iter(["name"])
                if p.info.get("name")
            }
        except Exception:
            return set()

    def _loop():
        seeded = False
        while True:
            try:
                now_dt = datetime.now()
                schedules = list_schedules(raise_on_error=True)
                poll_schedule_triggers(now_dt, run_fn, schedules=schedules)
                if any(s["enabled"] and s["triggerType"] == "app_open" for s in schedules):
                    procs = _active_proc_set()
                    if procs:
                        poll_app_open_triggers(procs, run_fn, now_ts=now_dt.timestamp(),
                                               seed_only=not seeded, schedules=schedules)
                        seeded = True
                else:
                    seeded = False
                    _app_open_seen.clear()
            except Exception as exc:
                _log.error("scheduler poll tick error: %s", exc)
            time.sleep(20)

    threading.Thread(target=_loop, daemon=True, name="routine-scheduler").start()
