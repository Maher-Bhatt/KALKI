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
import analytics_mod
import config
import db
import image_gen
import integrations_hub
import mail as mailmod
import oversight
import persona
import routes_settings
import runtime_log
import runtime_security
import scheduler_mod
import tasks as taskmod
import workflows

_log = logging.getLogger("kalki.routes_ecosystem")


def _extract_token(headers: Any, query_params: Any) -> str:
    auth = headers.get("authorization") or headers.get("Authorization") or ""
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    tok = headers.get("x-kalki-token") or headers.get("X-KALKI-Token") or ""
    if tok:
        return tok.strip()
    return str(query_params.get("token") or "").strip()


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
        return runtime_security.token_matches(_extract_token(request.headers, request.query_params))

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
        limit = int(request.query_params.get("limit") or 150)
        items = await anyio.to_thread.run_sync(
            lambda: oversight.recent_alerts(limit=limit, include_dismissed=include_dismissed, kind=kind)
        )
        return JSONResponse({"ok": True, "alerts": items})

    @app.post("/api/alerts/ack")
    async def api_alerts_ack(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        body = await _json_body(request)
        ok = await anyio.to_thread.run_sync(lambda: oversight.acknowledge_alert(str(body.get("id") or "")))
        return JSONResponse({"ok": ok})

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
        cnt = await anyio.to_thread.run_sync(oversight.clear_alerts)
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
        res = await anyio.to_thread.run_sync(lambda: integrations_hub.test_integration(str(body.get("id") or "")))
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
    async def api_gmail_inbox(request: Request) -> JSONResponse:
        if not _auth(request):
            return _unauth()
        return JSONResponse(await anyio.to_thread.run_sync(integrations_hub.gmail_summary_payload))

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
        res = await anyio.to_thread.run_sync(
            lambda: mailmod.send_email(str(body.get("to") or ""), str(body.get("subject") or ""), str(body.get("body") or ""))
        )
        ok = str(res).startswith("Email sent")
        return JSONResponse({"ok": ok, "message": str(res)})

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
        if not _auth(request):
            return _unauth()
        plan = str(getattr(config, "ACCOUNT_PLAN", "free") or "free").lower()
        usage = {}
        try:
            ai_path = os.path.join(legacy_server.DATA_DIR, "ai_usage.json")
            if os.path.isfile(ai_path):
                with open(ai_path, "r", encoding="utf-8") as f:
                    usage = json.load(f)
        except Exception as exc:
            _log.debug("plan usage read error: %s", exc)
        if not isinstance(usage, dict):
            usage = {}
        today_calls = int(((usage.get("daily") or {}).get(datetime.now().strftime("%Y-%m-%d")) or {}).get("calls", 0) or 0)
        usage = {**usage, "messagesToday": today_calls}
        return JSONResponse({
            "ok": True,
            "plan": plan,
            "limits": {
                "dailyMessages": 60 if plan == "free" else 500,
                "dailyVoiceTurns": 40 if plan == "free" else 300,
                "voicesUnlocked": 1 if plan == "free" else 7,
            },
            "usage": usage,
            "billingConfigured": bool(os.environ.get("RAZORPAY_KEY_ID") or os.environ.get("LEMONSQUEEZY_CHECKOUT_URL")),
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
