"""Real collected analytics aggregation across AI, Automation, Integrations, Productivity, and Streaming."""

import json
import logging
import os
import time
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

import db
import safe_json

_log = logging.getLogger("kalki.analytics")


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
    daily_series: List[Dict[str, Any]] = []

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

                focus_rows = conn.execute(
                    "SELECT started, ended, planned_minutes FROM focus_sessions WHERE started BETWEEN ? AND ?",
                    (start_ts, end_ts),
                ).fetchall()
                for f in focus_rows:
                    if f["ended"] and float(f["ended"]) > float(f["started"]):
                        focus_minutes += max(1, int((float(f["ended"]) - float(f["started"])) / 60))
                    else:
                        focus_minutes += int(f["planned_minutes"] or 0)

                # Daily bucket chart over selected window (up to 14 days shown)
                day_map: Dict[str, Dict[str, Any]] = {}
                span_days = max(1, min(30, int((end_ts - start_ts) // 86400) + 1))
                for offset in range(span_days - 1, -1, -1):
                    d_str = (datetime.fromtimestamp(end_ts) - timedelta(days=offset)).strftime("%Y-%m-%d")
                    day_map[d_str] = {"date": d_str, "messages": 0, "actions": 0, "routines": 0}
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

                usage_rows = conn.execute(
                    """SELECT name, COUNT(*) as cnt FROM analytics_events
                       WHERE category IN ('integration', 'ai_action') AND created_at BETWEEN ? AND ?
                       GROUP BY name ORDER BY cnt DESC LIMIT 6""",
                    (start_ts, end_ts),
                ).fetchall()
                integration_stats["mostUsed"] = [{"name": r["name"], "count": int(r["cnt"])} for r in usage_rows]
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

    # Read AI token usage metrics if recorded
    ai_usage = safe_json.read_json(os.path.join(_data_dir(), "ai_usage.json"), {})
    if not isinstance(ai_usage, dict):
        ai_usage = {}
    today_calls = int(((ai_usage.get("daily") or {}).get(time.strftime("%Y-%m-%d")) or {}).get("calls", 0) or 0)
    ai_usage = {**ai_usage, "messagesToday": today_calls}
    return {
        "ok": True,
        "period": clean_period,
        "ai": ai_stats,
        "automation": automation_stats,
        "integrations": integration_stats,
        "productivity": {"focusMinutes": focus_minutes},
        "tokenUsage": ai_usage,
        "dailySeries": daily_series,
    }
