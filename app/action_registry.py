"""Central tool registry metadata and persistent SQLite action execution tracking."""

import json
import logging
import time
import uuid
from typing import Any, Dict, List, Optional

import db

_log = logging.getLogger("kalki.actions")

ACTION_CATALOG: List[Dict[str, Any]] = [
    {"id": "search_web", "name": "Web Search", "category": "research", "risk": "read", "permissions": ["network"]},
    {"id": "read_url", "name": "Read Web Page", "category": "research", "risk": "read", "permissions": ["network"]},
    {"id": "check_link_safety", "name": "Link Safety Scan", "category": "security", "risk": "read", "permissions": ["network"]},
    {"id": "inspect_screen", "name": "Screen Analysis", "category": "desktop", "risk": "read", "permissions": ["screen_capture"]},
    {"id": "guide_on_screen", "name": "Visual Screen Guide", "category": "desktop", "risk": "read", "permissions": ["screen_capture", "pointer"]},
    {"id": "play_music", "name": "Music Control", "category": "media", "risk": "reversible", "permissions": ["audio"]},
    {"id": "companion_perform", "name": "Companion Reaction", "category": "companion", "risk": "reversible", "permissions": ["overlay"]},
    {"id": "manage_focus", "name": "Focus Session", "category": "productivity", "risk": "reversible", "permissions": ["storage"]},
    {"id": "manage_tasks", "name": "Tasks Manager", "category": "productivity", "risk": "reversible", "permissions": ["storage"]},
    {"id": "add_reminder", "name": "Reminder Scheduler", "category": "productivity", "risk": "reversible", "permissions": ["storage"]},
    {"id": "get_daily_briefing", "name": "Daily Briefing", "category": "productivity", "risk": "read", "permissions": ["calendar", "mail", "tasks"]},
    {"id": "read_emails", "name": "Read Emails", "category": "integrations", "risk": "read", "permissions": ["gmail"]},
    {"id": "send_email", "name": "Send Email", "category": "integrations", "risk": "consequential", "permissions": ["gmail", "approval"]},
    {"id": "mark_emails_as_read", "name": "Mark Emails Read", "category": "integrations", "risk": "consequential", "permissions": ["gmail", "approval"]},
    {"id": "get_calendar_events", "name": "Read Calendar", "category": "integrations", "risk": "read", "permissions": ["calendar"]},
    {"id": "create_calendar_event", "name": "Create Calendar Event", "category": "integrations", "risk": "consequential", "permissions": ["calendar", "approval"]},
    {"id": "delete_calendar_event", "name": "Delete Calendar Event", "category": "integrations", "risk": "consequential", "permissions": ["calendar", "approval"]},
    {"id": "create_routine", "name": "Create Automation Routine", "category": "automation", "risk": "consequential", "permissions": ["routines", "approval"]},
    {"id": "system_control", "name": "Windows System Control", "category": "system", "risk": "consequential", "permissions": ["os_control"]},
    {"id": "read_local_document", "name": "Read Local Document", "category": "files", "risk": "read", "permissions": ["filesystem"]},
    {"id": "store_user_memory", "name": "Save Memory", "category": "memory", "risk": "reversible", "permissions": ["storage"]},
    {"id": "obs_control", "name": "OBS Studio Control", "category": "streaming", "risk": "consequential", "permissions": ["obs_ws"]},
    {"id": "discord_action", "name": "Discord Action", "category": "integrations", "risk": "consequential", "permissions": ["discord"]},
    {"id": "telegram_action", "name": "Telegram Action", "category": "integrations", "risk": "consequential", "permissions": ["telegram"]},
    {"id": "twitch_action", "name": "Twitch Stream Action", "category": "streaming", "risk": "consequential", "permissions": ["twitch"]},
    {"id": "kick_action", "name": "Kick Stream Action", "category": "streaming", "risk": "consequential", "permissions": ["kick"]},
    {"id": "generate_image", "name": "AI Image Design", "category": "creative", "risk": "reversible", "permissions": ["image_gen"]},
]


def record_analytics_event(
    category: str,
    name: str,
    status: str = "ok",
    duration_ms: int = 0,
    value: float = 0.0,
    meta: Optional[Dict[str, Any]] = None,
) -> None:
    """Append an analytics event cleanly without interrupting caller flow."""
    if not db.current_path():
        return
    try:
        with db.connect() as conn:
            conn.execute(
                """INSERT INTO analytics_events (category, name, status, duration_ms, value, meta_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (
                    str(category)[:40],
                    str(name)[:80],
                    str(status)[:24],
                    max(0, int(duration_ms or 0)),
                    float(value or 0.0),
                    json.dumps(meta or {}, default=str)[:4000],
                    time.time(),
                ),
            )
    except Exception as exc:
        _log.debug("record_analytics_event error: %s", exc)


def start_execution(
    tool_name: str,
    *,
    description: str = "",
    args: Optional[Dict[str, Any]] = None,
    risk: str = "read",
    status: str = "running",
    approval_id: str = "",
    source: str = "chat",
    thread_id: str = "",
    turn_id: str = "",
) -> str:
    exec_id = f"act_{uuid.uuid4().hex[:12]}"
    if not db.current_path():
        return exec_id
    now = time.time()
    try:
        with db.connect() as conn:
            conn.execute(
                """INSERT INTO action_executions
                   (id, thread_id, turn_id, tool_name, description, args_json, risk, status, approval_id, source, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    exec_id,
                    str(thread_id)[:80],
                    str(turn_id)[:80],
                    str(tool_name)[:80],
                    str(description)[:500],
                    json.dumps(args or {}, default=str)[:4000],
                    str(risk)[:24],
                    str(status)[:32],
                    str(approval_id)[:40],
                    str(source)[:40],
                    now,
                ),
            )
    except Exception as exc:
        _log.debug("start_execution error: %s", exc)
    return exec_id


def finish_execution(
    exec_id: str,
    *,
    status: str,
    result_summary: str = "",
    error: str = "",
    started_at: Optional[float] = None,
    tool_name: str = "",
) -> None:
    if not exec_id or not db.current_path():
        return
    now = time.time()
    duration_ms = max(0, int((now - started_at) * 1000)) if started_at else 0
    try:
        with db.connect() as conn:
            row = conn.execute("SELECT tool_name, created_at FROM action_executions WHERE id = ?", (exec_id,)).fetchone()
            if row and not duration_ms:
                duration_ms = max(0, int((now - float(row["created_at"])) * 1000))
            tname = tool_name or (row["tool_name"] if row else "action")
            conn.execute(
                """UPDATE action_executions
                   SET status = ?, result_summary = ?, error = ?, duration_ms = ?, finished_at = ?
                   WHERE id = ?""",
                (
                    str(status)[:32],
                    str(result_summary)[:1500],
                    str(error)[:1000],
                    duration_ms,
                    now,
                    exec_id,
                ),
            )
        record_analytics_event("ai_action", tname, status=status, duration_ms=duration_ms)
    except Exception as exc:
        _log.debug("finish_execution error: %s", exc)


def list_executions(limit: int = 100, status: str = "", tool_name: str = "") -> List[Dict[str, Any]]:
    if not db.current_path():
        return []
    clauses: List[str] = []
    params: List[Any] = []
    if status:
        clauses.append("status = ?")
        params.append(status)
    if tool_name:
        clauses.append("tool_name = ?")
        params.append(tool_name)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    try:
        with db.connect() as conn:
            rows = conn.execute(
                f"SELECT * FROM action_executions {where} ORDER BY created_at DESC LIMIT ?",
                (*params, max(1, min(500, int(limit)))),
            ).fetchall()
        out = []
        for r in rows:
            out.append({
                "id": r["id"],
                "threadId": r["thread_id"],
                "turnId": r["turn_id"],
                "tool": r["tool_name"],
                "description": r["description"],
                "risk": r["risk"],
                "status": r["status"],
                "approvalId": r["approval_id"],
                "resultSummary": r["result_summary"],
                "error": r["error"],
                "source": r["source"],
                "durationMs": r["duration_ms"],
                "createdAt": r["created_at"],
                "finishedAt": r["finished_at"],
            })
        return out
    except Exception as exc:
        _log.debug("list_executions error: %s", exc)
        return []


def list_catalog() -> List[Dict[str, Any]]:
    return [dict(item) for item in ACTION_CATALOG]
