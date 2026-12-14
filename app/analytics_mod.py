"""Real collected analytics aggregation across AI, Automation, Integrations, Productivity, and Streaming."""

import json
import logging
import os
import time
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

import db
import safe_json
from core import productivity

_log = logging.getLogger("kalki.analytics")


def record_event(
    category: str,
    name: str,
    detail: Optional[Any] = None,
    numeric_value: Optional[float] = None,
    *,
    status: str = "ok",
    duration_ms: int = 0,
) -> bool:
    """Persist a structured analytics event to SQLite."""
    if not db.current_path():
        return False
    if isinstance(detail, dict):
        meta_obj: Dict[str, Any] = detail
    elif detail is not None and str(detail) != "":
        meta_obj = {"detail": str(detail)}
    else:
        meta_obj = {}
    val = float(numeric_value or 0.0)
    dur = max(0, int(duration_ms or 0))
    if dur == 0 and str(category or "").strip() == "voice_tts" and val > 0:
        dur = int(round(val))
    try:
        with db.connect() as conn:
            conn.execute(
                """INSERT INTO analytics_events (category, name, status, duration_ms, value, meta_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (
                    str(category or "general")[:40],
                    str(name or "event")[:80],
                    str(status or "ok")[:24],
                    dur,
                    val,
                    json.dumps(meta_obj, default=str)[:4000],
                    time.time(),
                ),
            )
        return True
    except Exception as exc:
        _log.debug("record_event error: %s", exc)
        return False


def _window_bounds(period: str = "7d", start_iso: str = "", end_iso: str = "") -> Tuple[float, float, str]:
    now_dt = datetime.now()
    p = str(period or "7d").lower().strip()
    if p == "today":
        start_dt = now_dt.replace(hour=0, minute=0, second=0, microsecond=0)
        return start_dt.timestamp(), time.time(), "today"
    if p == "30d":
        return (now_dt - timedelta(days=30)).timestamp(), time.time(), "30d"
    if p == "custom" and start_iso:
        try:
            s_ts = datetime.fromisoformat(start_iso).timestamp()
            e_ts = datetime.fromisoformat(end_iso).timestamp() + 86399 if end_iso else time.time()
            return min(s_ts, e_ts), max(s_ts, e_ts), "custom"
        except ValueError as exc:
            _log.debug("custom analytics window parse failed: %s", exc)
    return (now_dt - timedelta(days=7)).timestamp(), time.time(), "7d"


def _data_dir() -> str:
    import runtime_paths
    return runtime_paths.prepare_runtime().user_data_dir


def summary(period: str = "7d", start_date: str = "", end_date: str = "") -> Dict[str, Any]:
    start_ts, end_ts, clean_period = _window_bounds(period, start_date, end_date)
    start_ms = int(start_ts * 1000)
    end_ms = int(end_ts * 1000)

    ai_stats = {
        "conversations": 0,
        "messages": 0,
        "tasksExecuted": 0,
        "tasksCompleted": 0,
        "tasksFailed": 0,
        "avgExecutionMs": 0,
    }
    automation_stats = {
        "totalRoutines": 0,
        "runsTotal": 0,
        "runsSucceeded": 0,
        "runsFailed": 0,
        "topRoutines": [],
    }
    integration_stats = {
        "connectedCount": 0,
        "totalCount": 0,
        "mostUsed": [],
        "failedConnections": 0,
    }
    focus_minutes = 0
    today_focus_sessions = 0
    completed_focus_sessions = 0
    stopped_focus_sessions = 0
    daily_series: List[Dict[str, Any]] = []
    daily_focus_series: List[Dict[str, Any]] = []
    voice_stats: Dict[str, Any] = {
        "turns": 0,
        "sttProviderCounts": {},
        "ttsProviderCounts": {},
        "avgTtsLatencyMs": 0,
    }

    if db.current_path():
        try:
            with db.connect() as conn:
                ai_stats["conversations"] = int(
                    conn.execute("SELECT COUNT(*) FROM threads WHERE updated_at BETWEEN ? AND ?", (start_ms, end_ms)).fetchone()[0]
                )
                ai_stats["messages"] = int(
                    conn.execute("SELECT COUNT(*) FROM thread_messages WHERE ts BETWEEN ? AND ?", (start_ms, end_ms)).fetchone()[0]
                )
                ex_rows = conn.execute(
                    "SELECT status, duration_ms FROM action_executions WHERE created_at BETWEEN ? AND ?",
                    (start_ts, end_ts),
                ).fetchall()
                ai_stats["tasksExecuted"] = len(ex_rows)
                durs: List[int] = []
                for r in ex_rows:
                    st = str(r["status"] or "")
                    if st in ("completed", "done"):
                        ai_stats["tasksCompleted"] += 1
                    elif st in ("failed", "error"):
                        ai_stats["tasksFailed"] += 1
                    if int(r["duration_ms"] or 0) > 0:
                        durs.append(int(r["duration_ms"]))
                if durs:
                    ai_stats["avgExecutionMs"] = round(sum(durs) / len(durs))

                run_rows = conn.execute(
                    "SELECT routine_name, status FROM routine_runs WHERE started_at BETWEEN ? AND ?",
                    (start_ts, end_ts),
                ).fetchall()
                automation_stats["runsTotal"] = len(run_rows)
                counts: Dict[str, int] = {}
                for r in run_rows:
                    nm = str(r["routine_name"] or "")
                    counts[nm] = counts.get(nm, 0) + 1
                    if r["status"] == "completed":
                        automation_stats["runsSucceeded"] += 1
                    elif r["status"] == "failed":
                        automation_stats["runsFailed"] += 1
                automation_stats["topRoutines"] = [
                    {"name": k, "runs": v}
                    for k, v in sorted(counts.items(), key=lambda kv: kv[1], reverse=True)[:6]
                ]

                # Daily bucket chart over selected window (up to 30 days shown)
                day_map: Dict[str, Dict[str, Any]] = {}
                focus_day_map: Dict[str, Dict[str, Any]] = {}
                span_days = max(1, min(30, int((end_ts - start_ts) // 86400) + 1))
                for offset in range(span_days - 1, -1, -1):
                    d_str = (datetime.fromtimestamp(end_ts) - timedelta(days=offset)).strftime("%Y-%m-%d")
                    day_map[d_str] = {"date": d_str, "messages": 0, "actions": 0, "routines": 0}
                    focus_day_map[d_str] = {"date": d_str, "minutes": 0, "sessions": 0, "completed": 0}

                today_start_ts = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
                today_focus_sessions = int(
                    conn.execute("SELECT COUNT(*) FROM focus_sessions WHERE started >= ?", (today_start_ts,)).fetchone()[0]
                )

                focus_rows = conn.execute(
                    "SELECT started, ended, planned_minutes, completed FROM focus_sessions WHERE started BETWEEN ? AND ?",
                    (start_ts, end_ts),
                ).fetchall()
                for f in focus_rows:
                    if f["ended"] is not None and float(f["ended"]) > float(f["started"]):
                        mins = max(1, int((float(f["ended"]) - float(f["started"])) / 60))
                    else:
                        mins = int(f["planned_minutes"] or 0)
                    focus_minutes += mins
                    is_completed = bool(f["completed"])
                    if is_completed:
                        completed_focus_sessions += 1
                    elif f["ended"] is not None:
                        stopped_focus_sessions += 1
                    f_key = datetime.fromtimestamp(float(f["started"])).strftime("%Y-%m-%d")
                    if f_key in focus_day_map:
                        focus_day_map[f_key]["minutes"] += mins
                        focus_day_map[f_key]["sessions"] += 1
                        if is_completed:
                            focus_day_map[f_key]["completed"] += 1

                for m in conn.execute("SELECT ts FROM thread_messages WHERE ts BETWEEN ? AND ?", (start_ms, end_ms)).fetchall():
                    key = datetime.fromtimestamp(float(m["ts"]) / 1000.0).strftime("%Y-%m-%d")
                    if key in day_map:
                        day_map[key]["messages"] += 1
                for a in conn.execute("SELECT created_at FROM action_executions WHERE created_at BETWEEN ? AND ?", (start_ts, end_ts)).fetchall():
                    key = datetime.fromtimestamp(float(a["created_at"])).strftime("%Y-%m-%d")
                    if key in day_map:
                        day_map[key]["actions"] += 1
                for rr in conn.execute("SELECT started_at FROM routine_runs WHERE started_at BETWEEN ? AND ?", (start_ts, end_ts)).fetchall():
                    key = datetime.fromtimestamp(float(rr["started_at"])).strftime("%Y-%m-%d")
                    if key in day_map:
                        day_map[key]["routines"] += 1
                daily_series = list(day_map.values())
                daily_focus_series = list(focus_day_map.values())

                usage_rows = conn.execute(
                    """SELECT name, COUNT(*) as cnt FROM analytics_events
                       WHERE category IN ('integration', 'ai_action') AND created_at BETWEEN ? AND ?
                       GROUP BY name ORDER BY cnt DESC LIMIT 6""",
                    (start_ts, end_ts),
                ).fetchall()
                integration_stats["mostUsed"] = [{"name": r["name"], "count": int(r["cnt"])} for r in usage_rows]

                voice_rows = conn.execute(
                    """SELECT category, name, duration_ms, value FROM analytics_events
                       WHERE category IN ('voice_stt', 'voice_tts') AND created_at BETWEEN ? AND ?""",
                    (start_ts, end_ts),
                ).fetchall()
                stt_counts: Dict[str, int] = {}
                tts_counts: Dict[str, int] = {}
                tts_latencies: List[float] = []
                stt_total = 0
                tts_total = 0
                for vr in voice_rows:
                    cat = str(vr["category"] or "")
                    prov = str(vr["name"] or "unknown")
                    if cat == "voice_stt":
                        stt_total += 1
                        stt_counts[prov] = stt_counts.get(prov, 0) + 1
                    elif cat == "voice_tts":
                        tts_total += 1
                        tts_counts[prov] = tts_counts.get(prov, 0) + 1
                        lat = float(vr["duration_ms"] or 0) or float(vr["value"] or 0)
                        if lat > 0:
                            tts_latencies.append(lat)
                voice_stats["turns"] = stt_total if stt_total > 0 else tts_total
                voice_stats["sttProviderCounts"] = stt_counts
                voice_stats["ttsProviderCounts"] = tts_counts
                if tts_latencies:
                    voice_stats["avgTtsLatencyMs"] = round(sum(tts_latencies) / len(tts_latencies))
        except Exception as exc:
            _log.debug("analytics sql summary error: %s", exc)

    try:
        import workflows
        automation_stats["totalRoutines"] = len(workflows.list_modes())
    except Exception as exc:
        _log.debug("analytics routines count error: %s", exc)

    try:
        import integrations_hub
        ih = integrations_hub.all_integrations_status().get("integrations", [])
        integration_stats["totalCount"] = len(ih)
        integration_stats["connectedCount"] = sum(1 for i in ih if i.get("connected"))
        integration_stats["failedConnections"] = sum(1 for i in ih if i.get("status") == "error")
    except Exception as exc:
        _log.debug("analytics integrations error: %s", exc)

    screen_time_stats: Dict[str, Any] = {"status": {}, "week": {}}
    try:
        screen_time_stats["status"] = productivity.tracking_status()
        screen_time_stats["week"] = productivity.week_for_period(clean_period, start_date=start_date, end_date=end_date)
    except Exception as exc:
        _log.debug("analytics screen time error: %s", exc)

    finished_focus = completed_focus_sessions + stopped_focus_sessions
    completion_rate = round((completed_focus_sessions / finished_focus) * 100, 1) if finished_focus > 0 else 0.0

    # Internal token metrics stay out of user-facing cost displays; expose non-billing latency/call summaries.
    ai_usage = safe_json.read_json(os.path.join(_data_dir(), "ai_usage.json"), {})
    if not isinstance(ai_usage, dict):
        ai_usage = {}
    today_calls = int(((ai_usage.get("daily") or {}).get(time.strftime("%Y-%m-%d")) or {}).get("calls", 0) or 0)
    public_usage = {
        "total_calls": int(ai_usage.get("total_calls") or 0),
        "avg_latency_ms": float(ai_usage.get("avg_latency_ms") or 0),
        "messagesToday": today_calls,
    }

    capability_mix: List[Dict[str, Any]] = []
    if db.current_path():
        try:
            with db.connect() as conn:
                mix_rows = conn.execute(
                    """SELECT category, COUNT(*) as cnt, AVG(NULLIF(duration_ms, 0)) as avg_ms
                       FROM analytics_events WHERE created_at BETWEEN ? AND ?
                       GROUP BY category ORDER BY cnt DESC LIMIT 8""",
                    (start_ts, end_ts),
                ).fetchall()
                capability_mix = [
                    {
                        "category": str(r["category"] or "general"),
                        "count": int(r["cnt"] or 0),
                        "avgMs": round(float(r["avg_ms"] or 0)) if r["avg_ms"] else 0,
                    }
                    for r in mix_rows
                ]
        except Exception as exc:
            _log.debug("analytics capability mix error: %s", exc)

    security_stats: Dict[str, Any] = {"available": False}
    try:
        import antivirus
        with db.connect() as conn:
            count = conn.execute(
                "SELECT COUNT(*) FROM alerts WHERE kind='security' AND dismissed=0 AND created_at BETWEEN ? AND ?",
                (start_ts, end_ts),
            ).fetchone()[0]
        shields = antivirus.get_shield_settings() or {}
        security_stats = {
            "available": True,
            "alertsCount": count,
            "quarantinedCount": len(antivirus.get_quarantined_files() or []),
            "shieldsEnabled": sum(1 for v in shields.values() if v),
            "shieldsTotal": len(shields),
        }
    except Exception as exc:
        _log.debug("analytics security summary error: %s", exc)

    return {
        "ok": True,
        "period": clean_period,
        "ai": ai_stats,
        "automation": automation_stats,
        "integrations": integration_stats,
        "productivity": {
            "focusMinutes": focus_minutes,
            "todaySessions": today_focus_sessions,
            "completedSessions": completed_focus_sessions,
            "stoppedSessions": stopped_focus_sessions,
            "completionRate": completion_rate,
            "dailyFocusSeries": daily_focus_series,
        },
        "screenTime": screen_time_stats,
        "voice": voice_stats,
        "tokenUsage": public_usage,
        "capabilityMix": capability_mix,
        "security": security_stats,
        "dailySeries": daily_series,
    }
