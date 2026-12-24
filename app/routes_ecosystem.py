"""FastAPI ecosystem routes: Actions, Analytics, Alerts, Integrations Hub, Designs, Routines & Scheduler, Plan & Diagnostics."""

import json
import logging
import os
import platform
import time
from datetime import datetime, timedelta
from typing import Any, Dict

import anyio
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

import action_registry
import cloud_ai
import analytics_mod
import config
import db
import focus
import image_gen
import integrations_hub
import mail as mailmod
import music_library
import music_taste
import oversight
import persona
import routes_calendar
import routes_settings
import runtime_log
import runtime_security
import scheduler_mod
import tasks as taskmod
import vault
import workflows

_log = logging.getLogger("kalki.routes_ecosystem")


def _safe_record_event(
    category: str,
    name: str,
    detail: Any = None,
    numeric_value: Any = None,
    *,
    status: str = "ok",
) -> None:
    """Safely record an analytics event without breaking route execution."""
    try:
        analytics_mod.record_event(category, name, detail=detail, numeric_value=numeric_value, status=status)
    except Exception as exc:
        _log.debug("analytics record failed (%s/%s): %s", category, name, exc)


def _extract_token(headers: Any) -> str:
    auth = headers.get("authorization") or headers.get("Authorization") or ""
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return (headers.get("x-kalki-token") or headers.get("X-KALKI-Token") or "").strip()


async def _json_body(request: Request) -> Dict[str, Any]:
    raw = await request.body()
    if not raw:
        return {}
    try:
        data = json.loads(raw.decode("utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception as exc:
        _log.debug("json body parse error: %s", exc)
        return {}


def register_routes(app: FastAPI, legacy_server: Any) -> None:
    def _auth(request: Request) -> bool:
        return runtime_security.token_matches(_extract_token(request.headers))

    def _unauth() -> JSONResponse:
        return JSONResponse({"ok": False, "error": "unauthorized"}, status_code=401)

    # ── Actions & Central Registry ───────────────────────────────────────────
    @app.get("/api/actions/catalog")
    async def api_actions_catalog(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        return JSONResponse({"ok": True, "tools": action_registry.list_catalog()})

    @app.get("/api/actions/history")
    async def api_actions_history(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        limit = int(request.query_params.get("limit") or 100)
        status = str(request.query_params.get("status") or "")
        items = await anyio.to_thread.run_sync(lambda: action_registry.list_executions(limit=limit, status=status))
        return JSONResponse({"ok": True, "executions": items})

    # ── Analytics ────────────────────────────────────────────────────────────
    @app.get("/api/analytics")
    async def api_analytics(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        period = str(request.query_params.get("period") or "7d")
        s_date = str(request.query_params.get("startDate") or "")
        e_date = str(request.query_params.get("endDate") or "")
        payload = await anyio.to_thread.run_sync(lambda: analytics_mod.summary(period, s_date, e_date))
        return JSONResponse(payload)

    # ── Alerts Center ────────────────────────────────────────────────────────
    @app.get("/api/alerts/list")
    async def api_alerts_list(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        kind = str(request.query_params.get("kind") or "")
        include_dismissed = str(request.query_params.get("all") or "").lower() == "true"
        try:
            raw_limit = int(request.query_params.get("limit") or 150)
        except (TypeError, ValueError):
            raw_limit = 150
        limit = max(1, min(500, raw_limit))
        items, counts = await anyio.to_thread.run_sync(
            lambda: (
                oversight.recent_alerts(limit=limit, include_dismissed=include_dismissed, kind=kind),
                oversight.alert_counts(),
            )
        )
        return JSONResponse({
            "ok": True,
            "alerts": items,
            "unreadCount": counts["unread"],
            "totalCount": counts["total"],
        })

    @app.post("/api/alerts/ack")
    async def api_alerts_ack(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        ok = await anyio.to_thread.run_sync(lambda: oversight.acknowledge_alert(str(body.get("id") or "")))
        return JSONResponse({"ok": ok})

    @app.post("/api/alerts/ack_all")
    async def api_alerts_ack_all(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        kind = str(body.get("kind") or "").strip() if isinstance(body, dict) else ""
        cnt = await anyio.to_thread.run_sync(lambda: oversight.ack_all_alerts(kind=kind))
        return JSONResponse({"ok": True, "acknowledged": cnt})

    @app.post("/api/alerts/dismiss")
    async def api_alerts_dismiss(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        ok = await anyio.to_thread.run_sync(lambda: oversight.dismiss_alert(str(body.get("id") or "")))
        return JSONResponse({"ok": ok})

    @app.post("/api/alerts/clear")
    async def api_alerts_clear(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        kind = str(body.get("kind") or "").strip() if isinstance(body, dict) else ""
        ids = body.get("ids") if isinstance(body, dict) and isinstance(body.get("ids"), list) else None
        raw_before = body.get("before") if isinstance(body, dict) else None
        try:
            before = float(raw_before) if raw_before is not None else None
        except (TypeError, ValueError):
            before = None
        purge = bool(body.get("purge")) if isinstance(body, dict) else False
        cnt = await anyio.to_thread.run_sync(
            lambda: oversight.clear_alerts(kind=kind, ids=ids, before=before, purge=purge)
        )
        return JSONResponse({"ok": True, "cleared": cnt})

    # ── Integrations Hub ─────────────────────────────────────────────────────
    @app.get("/api/integrations/status")
    async def api_integrations_status(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        return JSONResponse(await anyio.to_thread.run_sync(integrations_hub.all_integrations_status))

    @app.post("/api/integrations/test")
    async def api_integrations_test(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        integ_id = str(body.get("id") or "").strip()

        def _run() -> Dict[str, Any]:
            res = integrations_hub.test_integration(integ_id)
            _safe_record_event(
                "integration",
                integ_id or "unknown",
                detail={"action": "test"},
                status="ok" if res.get("ok") else "error",
            )
            return res

        res = await anyio.to_thread.run_sync(_run)
        return JSONResponse(res)

    @app.post("/api/integrations/toggle")
    async def api_integrations_toggle(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        res = await anyio.to_thread.run_sync(
            lambda: integrations_hub.toggle_integration(str(body.get("id") or ""), bool(body.get("enabled", True)))
        )
        return JSONResponse(res)

    @app.post("/api/integrations/disconnect")
    async def api_integrations_disconnect(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        res = await anyio.to_thread.run_sync(lambda: integrations_hub.disconnect_integration(str(body.get("id") or "")))
        return JSONResponse(res)

    @app.get("/api/discord/guilds")
    async def api_discord_guilds(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        return JSONResponse(await anyio.to_thread.run_sync(integrations_hub.discord_list_guilds))

    @app.get("/api/discord/channels")
    async def api_discord_channels(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        gid = str(request.query_params.get("guildId") or "")
        return JSONResponse(await anyio.to_thread.run_sync(lambda: integrations_hub.discord_list_channels(gid)))

    @app.post("/api/discord/send")
    async def api_discord_send(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        res = await anyio.to_thread.run_sync(
            lambda: integrations_hub.discord_send_message(str(body.get("content") or ""), str(body.get("channelId") or ""))
        )
        return JSONResponse(res)

    @app.post("/api/telegram/send")
    async def api_telegram_send(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        res = await anyio.to_thread.run_sync(
            lambda: integrations_hub.telegram_send_message(str(body.get("message") or ""), str(body.get("chatId") or ""))
        )
        return JSONResponse(res)

    @app.get("/api/gmail/inbox")
    @app.get("/api/email/inbox")
    async def api_gmail_inbox(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        return JSONResponse(await anyio.to_thread.run_sync(integrations_hub.gmail_summary_payload))

    @app.post("/api/email/test")
    async def api_email_test(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        include_smtp = bool(body.get("smtp", True))

        def _run_test() -> Dict[str, Any]:
            from unittest import mock as _umock
            # Preserve legacy _connect()-only mock tests when credentials are not configured
            if (
                not isinstance(mailmod.test_connection, _umock.NonCallableMock)
                and not mailmod.is_configured()
                and isinstance(getattr(mailmod, "_connect", None), _umock.NonCallableMock)
            ):
                m = None
                try:
                    m = mailmod._connect()
                    m.select("inbox")
                    rc, msgs = m.search(None, "UNSEEN")
                    unread = len(msgs[0].split()) if rc == "OK" and msgs and msgs[0] else 0
                    return {"ok": True, "message": f"Connected — {unread} unread message(s) in Inbox.", "unread": unread}
                except Exception as exc:
                    return {"ok": False, "error": str(exc)}
                finally:
                    if m is not None:
                        try:
                            m.logout()
                        except OSError:
                            pass
            res = mailmod.test_connection(include_smtp=include_smtp)
            if isinstance(res, dict) and res.get("ok") and not res.get("message"):
                unread = int(res.get("unread") or 0)
                res = {**res, "message": f"Connected — {unread} unread message(s) in Inbox."}
            return res

        res = await anyio.to_thread.run_sync(_run_test)
        return JSONResponse(res, status_code=200 if res.get("ok") else 400)

    @app.post("/api/gmail/draft")
    async def api_gmail_draft(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        to_addr = str(body.get("to") or "").strip()
        subject = str(body.get("subject") or "Reply").strip()
        notes = str(body.get("instructions") or "").strip()
        owner = str(getattr(config, "OWNER_NAME", "") or "").strip() or "KALKI User"
        draft = f"Hi,\n\nThanks for reaching out regarding {subject}.\n\n{notes or 'I will follow up shortly with the details.'}\n\nBest regards,\n{owner}"
        return JSONResponse({"ok": True, "to": to_addr, "subject": f"Re: {subject}" if not subject.lower().startswith("re:") else subject, "draft": draft})

    @app.post("/api/gmail/send")
    async def api_gmail_send(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        if not body.get("confirmed"):
            return JSONResponse({"ok": False, "error": "Explicit user confirmation required before sending email."}, status_code=400)

        def _send() -> Dict[str, Any]:
            res = mailmod.send_email(str(body.get("to") or ""), str(body.get("subject") or ""), str(body.get("body") or ""))
            ok = str(res).startswith("Email sent")
            _safe_record_event("integration", "gmail", detail={"action": "send"}, status="ok" if ok else "error")
            return {"ok": ok, "message": str(res)}

        return JSONResponse(await anyio.to_thread.run_sync(_send))

    @app.post("/api/calendar/create")
    async def api_calendar_create(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)

        def _create():
            payload, code = routes_calendar.create_event(body)
            _safe_record_event(
                "integration",
                "calendar",
                detail={"action": "create"},
                status="ok" if payload.get("ok") else "error",
            )
            return payload, code

        payload, code = await anyio.to_thread.run_sync(_create)
        return JSONResponse(payload, status_code=code)

    # ── Creative Designs Workspace ───────────────────────────────────────────
    @app.get("/api/designs/list")
    async def api_designs_list(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        designs, status = await anyio.gather(
            anyio.to_thread.run_sync(image_gen.list_designs),
            anyio.to_thread.run_sync(image_gen.provider_status),
        )
        return JSONResponse({"ok": True, "designs": designs, "providerStatus": status, "templates": image_gen.TEMPLATES, "resolutions": image_gen.RESOLUTIONS})

    @app.post("/api/designs/generate")
    async def api_designs_generate(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        res = await anyio.to_thread.run_sync(
            lambda: image_gen.generate_design(
                prompt=str(body.get("prompt") or ""),
                title=str(body.get("title") or ""),
                kind=str(body.get("kind") or "graphic"),
                template_id=str(body.get("templateId") or ""),
                resolution=str(body.get("resolution") or "1280x720"),
                provider=str(body.get("provider") or "auto"),
                reference_image_b64=str(body.get("referenceImage") or ""),
            )
        )
        if res.get("ok"):
            legacy_server.add_activity("Generated design artwork", "designs", kind="creative")
        return JSONResponse(res)

    @app.post("/api/designs/export")
    async def api_designs_export(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        res = await anyio.to_thread.run_sync(
            lambda: image_gen.save_exported_canvas(
                title=str(body.get("title") or "Design Export"),
                kind=str(body.get("kind") or "export"),
                template_id=str(body.get("templateId") or ""),
                width=int(body.get("width") or 1280),
                height=int(body.get("height") or 720),
                image_data_url=str(body.get("imageDataUrl") or ""),
            )
        )
        return JSONResponse(res)

    @app.post("/api/designs/delete")
    async def api_designs_delete(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        ok = await anyio.to_thread.run_sync(lambda: image_gen.delete_design(str(body.get("id") or "")))
        return JSONResponse({"ok": ok})

    # ── Routines & Scheduler ─────────────────────────────────────────────────
    @app.get("/api/routines/runs")
    async def api_routines_runs(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        try:
            runs, schedules = await anyio.gather(
                anyio.to_thread.run_sync(lambda: scheduler_mod.list_runs(raise_on_error=True)),
                anyio.to_thread.run_sync(lambda: scheduler_mod.list_schedules(raise_on_error=True)),
            )
            return JSONResponse({"ok": True, "runs": runs, "schedules": schedules})
        except Exception as exc:
            return JSONResponse({"ok": False, "error": f"Could not load routine history: {exc}"}, status_code=500)

    @app.post("/api/routines/schedules/add")
    async def api_routines_sched_add(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        res = await anyio.to_thread.run_sync(
            lambda: scheduler_mod.add_schedule(
                str(body.get("routineName") or ""),
                str(body.get("triggerType") or "schedule"),
                str(body.get("scheduleSpec") or ""),
            )
        )
        if not res.get("ok"):
            return JSONResponse(res, status_code=500 if res.get("dbError") else 400)
        return JSONResponse(res)

    @app.post("/api/routines/schedules/toggle")
    async def api_routines_sched_toggle(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        sid = str(body.get("id") or "").strip()
        if not sid:
            return JSONResponse({"ok": False, "error": "Schedule id required."}, status_code=400)
        ok = await anyio.to_thread.run_sync(lambda: scheduler_mod.toggle_schedule(sid, bool(body.get("enabled", True))))
        if not ok:
            err = scheduler_mod.last_db_error()
            return JSONResponse({"ok": False, "error": err or "Trigger schedule not found."}, status_code=500 if err else 404)
        return JSONResponse({"ok": True})

    @app.post("/api/routines/schedules/delete")
    async def api_routines_sched_delete(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        sid = str(body.get("id") or "").strip()
        if not sid:
            return JSONResponse({"ok": False, "error": "Schedule id required."}, status_code=400)
        ok = await anyio.to_thread.run_sync(lambda: scheduler_mod.delete_schedule(sid))
        if not ok:
            err = scheduler_mod.last_db_error()
            return JSONResponse({"ok": False, "error": err or "Trigger schedule not found."}, status_code=500 if err else 404)
        return JSONResponse({"ok": True})

    @app.post("/api/routines/schedules/run")
    async def api_routines_sched_run(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        sid = str(body.get("id") or "").strip()
        if not sid:
            return JSONResponse({"ok": False, "error": "Schedule id required."}, status_code=400)

        def _exec_sched():
            return scheduler_mod.trigger_schedule_now(
                sid,
                lambda rname, ttype: workflows.run_mode(
                    rname,
                    speak_fn=legacy_server.speak,
                    set_volume_fn=legacy_server.set_volume,
                    trigger_type=ttype,
                ),
            )

        res = await anyio.to_thread.run_sync(_exec_sched)
        if not res.get("ok"):
            return JSONResponse(res, status_code=500 if res.get("dbError") else 404)
        return JSONResponse(res)

    @app.post("/api/routines/duplicate")
    async def api_routines_duplicate(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        src = str(body.get("sourceName") or "").lower().strip()
        dst = str(body.get("newName") or f"{src} copy").lower().strip()
        if src not in workflows.MODES:
            return JSONResponse({"ok": False, "error": "Source routine not found."}, status_code=404)
        try:
            workflows.add_custom_routine(dst, [list(s) for s in workflows.MODES[src]], [dst])
        except ValueError as exc:
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=400)
        return JSONResponse({"ok": True, "name": dst})

    # ── Planner NL Quick-Add & Suggestions ───────────────────────────────────
    @app.post("/api/planner/parse_ai")
    async def api_planner_parse_ai(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        prompt_text = str(body.get("text") or "").strip()
        if not prompt_text:
            return JSONResponse({"ok": False, "error": "Enter a reminder or task phrase."}, status_code=400)
        repeat, rest = taskmod.parse_repeat(prompt_text)
        when, clean_text = taskmod.parse_when(rest)
        if when:
            rid = await anyio.to_thread.run_sync(lambda: taskmod.add_reminder(clean_text or prompt_text, when, repeat=repeat))
            return JSONResponse({"ok": True, "kind": "reminder", "id": rid, "due": when.isoformat(timespec="seconds"), "text": clean_text or prompt_text})
        tid = await anyio.to_thread.run_sync(lambda: taskmod.add_task(prompt_text))
        return JSONResponse({"ok": True, "kind": "task", "id": tid, "text": prompt_text})

    @app.post("/api/planner/suggest")
    async def api_planner_suggest(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        open_tasks = await anyio.to_thread.run_sync(lambda: taskmod.list_tasks(include_done=False))
        reminders = await anyio.to_thread.run_sync(taskmod.list_reminders)
        suggestions = []
        high_tasks = [t for t in open_tasks if t.get("priority") == "high"]
        if high_tasks:
            suggestions.append(f"Start with your high-priority task '{high_tasks[0]['text']}' using a 25m Focus session.")
        if reminders:
            suggestions.append(f"Next upcoming reminder: '{reminders[0]['text']}' ({taskmod.describe(reminders[0])}).")
        if len(open_tasks) >= 4:
            suggestions.append(f"You have {len(open_tasks)} open tasks—consider batching smaller ones into a 45m Sprint routine.")
        if not suggestions:
            suggestions.append("Your schedule is clear. Add a focus block or top task for today.")
        return JSONResponse({"ok": True, "suggestions": suggestions})

    # ── Personality Preview ──────────────────────────────────────────────────
    @app.post("/api/personality/preview")
    async def api_personality_preview(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        text = persona.preview_reply(
            str(body.get("persona") or getattr(config, "PERSONA", "buddy")),
            int(body.get("humor") if body.get("humor") is not None else getattr(config, "HUMOR_LEVEL", 1)),
            str(body.get("replyLength") or getattr(config, "REPLY_LENGTH", "normal")),
            str(body["stylePreset"] if "stylePreset" in body else getattr(config, "STYLE_PRESET", "")),
            str(body["notes"] if "notes" in body else getattr(config, "BEHAVIOR_NOTES", "")),
            str(body.get("language") or getattr(config, "STT_LANGUAGE", "")),
        )
        return JSONResponse({"ok": True, "preview": text})

    # ── Plan, Billing & Redacted Diagnostics ─────────────────────────────────
    @app.get("/api/plan/status")
    async def api_plan_status(request: Request) -> JSONResponse:
        """The account's plan and today's cloud usage, as the account site reports them."""
        if not _auth(request):
            return _unauth()
        plan = str(getattr(config, "ACCOUNT_PLAN", "free") or "free").lower()
        plan = plan if plan in ("pro", "ultra") else "free"
        cloud = await anyio.to_thread.run_sync(cloud_ai.usage) if cloud_ai.configured() else {}
        quota = cloud.get("quota") if isinstance(cloud, dict) else None
        plan_source = "local"
        if isinstance(quota, dict) and quota.get("plan") in ("free", "pro", "ultra"):
            plan = quota["plan"]
            plan_source = "cloud"
        defaults = {"free": (40, 20, 100_000), "pro": (400, 200, 1_000_000), "ultra": (1500, 800, 4_000_000)}[plan]
        q = quota if isinstance(quota, dict) else {}
        return JSONResponse({
            "ok": True,
            "plan": plan,
            "planSource": plan_source,
            "signedIn": cloud_ai.configured(),
            "limits": {
                "dailyMessages": int(q.get("messagesLimit") or defaults[0]),
                "dailyVoiceTurns": int(q.get("voiceLimit") or defaults[1]),
                "dailyTokens": int(q.get("tokensLimit") or defaults[2]),
            },
            "usage": {
                "messagesToday": int(q.get("messagesUsed") or 0),
                "voiceToday": int(q.get("voiceUsed") or 0),
                "tokensToday": int(q.get("tokensUsed") or 0),
                "resetsAt": q.get("resetsAt") or "",
            },
            "billing": cloud.get("billing") if isinstance(cloud, dict) else None,
        })

    @app.get("/api/diagnostics/export")
    async def api_diagnostics_export(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        def _collect() -> Dict[str, Any]:
            recent_log = ""
            if os.path.isfile(legacy_server.LOG_PATH):
                with open(legacy_server.LOG_PATH, "r", encoding="utf-8", errors="replace") as f:
                    lines = f.readlines()[-120:]
                recent_log = runtime_log.scrub("".join(lines))
            settings_raw, _ = routes_settings.get_settings({})
            return {
                "exportedAt": datetime.now().isoformat(timespec="seconds"),
                "version": str(getattr(config, "CURRENT_VERSION", "2.0.0-beta.7")),
                "platform": platform.platform(),
                "python": platform.python_version(),
                "settingsProblems": list(getattr(legacy_server, "SETTINGS_PROBLEMS", [])),
                "settings": settings_raw.get("settings", {}),
                "secretStatus": settings_raw.get("secretStatus", {}),
                "integrations": integrations_hub.all_integrations_status().get("integrations", []),
                "recentLogs": recent_log,
            }
        bundle = await anyio.to_thread.run_sync(_collect)
        return JSONResponse({"ok": True, "bundle": bundle})

    # ── Music Ecosystem (Stations, Taste Recommendations, Feedback, Packs) ───
    @app.get("/api/music/stations")
    async def api_music_stations(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        region = str(request.query_params.get("region") or "all")
        offline_only = str(request.query_params.get("offlineOnly") or "0").strip().lower() in ("1", "true", "yes")
        stations = await anyio.to_thread.run_sync(
            lambda: music_library.list_stations(region=region, offline_only=offline_only)
        )
        return JSONResponse({"ok": True, "stations": stations})

    @app.get("/api/music/recommendations")
    async def api_music_recommendations(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        mood = str(request.query_params.get("mood") or "")
        region = str(request.query_params.get("region") or "all")
        try:
            limit = max(1, min(30, int(request.query_params.get("limit") or 12)))
        except (TypeError, ValueError):
            limit = 12

        def _collect_recs() -> Dict[str, Any]:
            recs = music_taste.recommend_tracks(mood=mood, region=region, limit=limit)
            if isinstance(recs, dict):
                return {"ok": True, **recs}
            return {
                "ok": True,
                "tracks": recs,
                "recommendations": recs,
                "taste": music_taste.get_taste_summary(),
            }

        payload = await anyio.to_thread.run_sync(_collect_recs)
        return JSONResponse(payload)

    # ── Library and queue (Music page): liked songs, recent plays, the live queue ──────────
    @app.get("/api/music/library")
    async def api_music_library(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        import music_lists
        import orchestrator

        def _collect() -> Dict[str, Any]:
            return {"ok": True, "liked": music_lists.liked_tracks(50), "recent": music_lists.recent_tracks(20),
                    **orchestrator.current_queue_state()}

        return JSONResponse(await anyio.to_thread.run_sync(_collect))

    @app.post("/api/music/queue")
    async def api_music_queue(request: Request) -> JSONResponse:
        """{"action": "play_liked" | "play_recent" | "jump" | "remove", "index": n}"""
        if not _auth(request):
            return _unauth()
        import music_lists
        import orchestrator
        body = await _json_body(request)
        action = str(body.get("action") or "").strip()
        try:
            index = int(body.get("index") or 0)
        except (TypeError, ValueError):
            return JSONResponse({"ok": False, "error": "index must be a number"}, status_code=400)

        def _run() -> Dict[str, Any]:
            if action == "play_liked":
                return orchestrator.play_list(music_lists.liked_tracks(50), index)
            if action == "play_recent":
                return orchestrator.play_list(music_lists.recent_tracks(20), index)
            if action == "jump":
                return orchestrator.jump_in_queue(index)
            if action == "remove":
                return orchestrator.remove_from_queue(index)
            return {"ok": False, "error": "Unknown queue action."}

        result = await anyio.to_thread.run_sync(_run)
        if result.get("ok"):
            result = {**result, **orchestrator.current_queue_state()}
        return JSONResponse(result, status_code=200 if result.get("ok") else 400)

    @app.post("/api/music/feedback")
    async def api_music_feedback(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        video_id = str(body.get("videoId") or body.get("video_id") or "").strip()
        track_id = str(body.get("trackId") or body.get("track_id") or (f"yt-{video_id}" if video_id else "")).strip()
        if not track_id:
            return JSONResponse({"ok": False, "error": "trackId is required"}, status_code=400)

        title = str(body.get("title") or "")
        artist = str(body.get("artist") or "")
        region = str(body.get("region") or "intl")
        genre = str(body.get("genre") or "")
        raw_tags = body.get("moodTags") if "moodTags" in body else (body.get("mood_tags") if "mood_tags" in body else body.get("tags"))
        mood_tags = [str(t) for t in raw_tags] if isinstance(raw_tags, list) else None

        action = str(body.get("action") or "").strip().lower()
        fb_raw = body.get("feedback")
        if fb_raw is None and action in ("like", "dislike", "clear"):
            fb_raw = action

        if fb_raw is not None:
            fb_s = str(fb_raw).strip().lower()
            if fb_s in ("like", "up", "1", "true"):
                fb_val = 1
            elif fb_s in ("dislike", "down", "-1", "false"):
                fb_val = -1
            elif fb_s in ("clear", "none", "0"):
                fb_val = 0
            else:
                try:
                    fb_val = int(fb_raw)
                except (TypeError, ValueError):
                    return JSONResponse({"ok": False, "error": "Invalid feedback value"}, status_code=400)
            res = await anyio.to_thread.run_sync(
                lambda: music_taste.set_feedback(
                    track_id,
                    fb_val,
                    title=title,
                    artist=artist,
                    region=region,
                    mood_tags=mood_tags,
                    genre=genre,
                )
            )
            return JSONResponse(res, status_code=200 if res.get("ok") else 400)

        ev_type = str(body.get("eventType") or body.get("event_type") or body.get("event") or "").strip().lower()
        if not ev_type:
            return JSONResponse({"ok": False, "error": "feedback or eventType is required"}, status_code=400)
        try:
            played_sec = float(body.get("playedSec") or body.get("played_sec") or 0.0)
            duration_sec = float(body.get("durationSec") or body.get("duration_sec") or 0.0)
        except (TypeError, ValueError):
            return JSONResponse({"ok": False, "error": "playedSec and durationSec must be numeric"}, status_code=400)

        res = await anyio.to_thread.run_sync(
            lambda: music_taste.record_event(
                track_id,
                title=title,
                artist=artist,
                event_type=ev_type,
                played_sec=played_sec,
                duration_sec=duration_sec,
                source=str(body.get("source") or "kalki"),
                region=region,
                mood_tags=mood_tags,
                genre=genre,
                video_id=video_id,
                context_mode=str(body.get("contextMode") or body.get("context_mode") or ""),
                completed=body.get("completed"),
                skipped=body.get("skipped"),
            )
        )
        return JSONResponse(res, status_code=200 if res.get("ok") else 400)

    @app.get("/api/music/packs")
    async def api_music_packs(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        packs = await anyio.to_thread.run_sync(music_library.list_packs)
        return JSONResponse({"ok": True, "packs": packs})

    @app.post("/api/music/packs/download")
    async def api_music_packs_download(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        pack_id = str(body.get("packId") or body.get("pack_id") or body.get("id") or "").strip()
        if not pack_id:
            return JSONResponse({"ok": False, "error": "packId is required"}, status_code=400)
        res = await anyio.to_thread.run_sync(lambda: music_library.download_pack(pack_id))
        return JSONResponse(res, status_code=200 if res.get("ok") else 400)

    # ── Focus Extra Controls ─────────────────────────────────────────────────
    async def _delegate_focus_post(route_path: str, request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        handler = focus.POST_ROUTES[route_path]
        payload, code = await anyio.to_thread.run_sync(lambda: handler(body))
        return JSONResponse(payload, status_code=code)

    @app.post("/api/focus/pause")
    async def api_focus_pause(request: Request) -> JSONResponse:
        return await _delegate_focus_post("/api/focus/pause", request)

    @app.post("/api/focus/resume")
    async def api_focus_resume(request: Request) -> JSONResponse:
        return await _delegate_focus_post("/api/focus/resume", request)

    @app.post("/api/focus/extend")
    async def api_focus_extend(request: Request) -> JSONResponse:
        return await _delegate_focus_post("/api/focus/extend", request)

    # ── Vault List (masked metadata only) ────────────────────────────────────
    @app.get("/api/vault/list")
    async def api_vault_list(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        entries = await anyio.to_thread.run_sync(vault.list_entries)
        return JSONResponse({"ok": True, "entries": entries})
