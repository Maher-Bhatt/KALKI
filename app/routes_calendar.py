"""Google Calendar routes, moved out of server.py."""

import os
import subprocess
import sys
import threading
from typing import Any, Callable, Dict, List, Tuple

import config
import gcal
import routes_settings

Result = Tuple[Dict[str, Any], int]

_config: Dict[str, Any] = {"base_dir": None, "log": print}


def configure(base_dir: str, log: Callable[[str], None]) -> None:
    _config.update(base_dir=base_dir, log=log)


def format_events(events: Any) -> List[Dict[str, Any]]:
    """Calendar events in the shape the screens use."""
    if not isinstance(events, list):
        return []
    out = []
    for event in events:
        if not isinstance(event, dict):
            continue
        start = (event.get("start") or {})
        end = (event.get("end") or {})
        start_time = start.get("dateTime") or start.get("date") or ""
        end_time = end.get("dateTime") or end.get("date") or ""
        when = start_time
        if hasattr(gcal, "_format_when"):
            try:
                when = gcal._format_when(event)
            except Exception:
                when = start_time
        title = event.get("summary") or "Untitled event"
        out.append({
            "id": event.get("id", ""), "summary": title, "title": title,
            "startTime": start_time, "endTime": end_time, "start": when, "when": when,
            "location": event.get("location") or "", "htmlLink": event.get("htmlLink") or "",
            "description": event.get("description") or "",
        })
    return out


def status(body: Dict[str, Any]) -> Result:
    connected = gcal.is_configured()
    source = "google" if gcal.has_google_token() else ("ical" if gcal._ical_feed_url() else None)
    events = []
    if connected:
        try:
            events = format_events(gcal.today_events())
        except Exception as exc:
            _config["log"](f"[Calendar] couldn't read today's events: {exc}")
            return {"ok": True, "connected": True, "source": source, "icalUrl": gcal._ical_feed_url(), "events": [], "error": "Today's events couldn't be read."}, 200
    return {"ok": True, "connected": connected, "source": source, "icalUrl": gcal._ical_feed_url(), "events": events}, 200


def connect_ical(body: Dict[str, Any]) -> Result:
    """Save and immediately test an iCal (.ics) feed URL (zero-key calendar sync)."""
    url = str(body.get("url") or "").strip()
    if url.startswith("webcal://"):
        url = "https://" + url[9:]
    if not url:
        config.ICAL_FEED_URL = ""
        gcal._ical_cache.update({"url": "", "ts": 0.0, "items": []})
        try:
            routes_settings.persist_user_settings({"ICAL_FEED_URL": ""})
        except Exception as exc:
            _ = exc
        return {"ok": True, "connected": gcal.is_configured(), "events": []}, 200
    if not gcal._safe_ical_url(url):
        return {"ok": False, "error": "Invalid or private calendar URL. Use a public https:// .ics link."}, 400
    items = gcal.ical_events(url=url, force=True)
    config.ICAL_FEED_URL = url
    try:
        routes_settings.persist_user_settings({"ICAL_FEED_URL": url})
    except Exception as exc:
        _ = exc
    return {
        "ok": True,
        "connected": True,
        "source": "ical",
        "count": len(items),
        "events": format_events(gcal.upcoming_events(12)),
        "message": f"Synced iCal feed ({len(items)} events found).",
    }, 200


def today(body: Dict[str, Any]) -> Result:
    source = "google" if gcal.has_google_token() else ("ical" if gcal._ical_feed_url() else None)
    raw = gcal.today_events()
    err = raw.get("error") if isinstance(raw, dict) else ""
    return {
        "ok": True,
        "connected": gcal.is_configured(),
        "source": source,
        "icalUrl": gcal._ical_feed_url(),
        "error": err,
        "events": format_events(raw),
        "summary": gcal.events_summary(raw),
    }, 200


def upcoming(body: Dict[str, Any]) -> Result:
    try:
        count = max(1, min(50, int(body.get("n") or 5)))
    except (TypeError, ValueError):
        return {"ok": False, "error": "n must be a number"}, 400
    raw = gcal.upcoming_events(count)
    return {"ok": True, "connected": gcal.is_configured(), "events": format_events(raw),
            "summary": gcal.events_summary(raw, when_label="upcoming")}, 200


def connect(body: Dict[str, Any]) -> Result:
    """Start Google's sign-in in the browser cleanly or report missing OAuth client config honestly."""
    log = _config["log"]
    client_id = str(getattr(config, "GOOGLE_CLIENT_ID", "") or "").strip()
    client_secret = str(getattr(config, "GOOGLE_CLIENT_SECRET", "") or "").strip()
    project_id = str(getattr(config, "GOOGLE_PROJECT_ID", "") or "kalki-desktop").strip()
    if client_id and client_secret and gcal.CRED_PATH and not os.path.exists(gcal.CRED_PATH):
        try:
            routes_settings.write_google_credentials(gcal.CRED_PATH, client_id, client_secret, project_id)
        except OSError as exc:
            log(f"[Calendar] couldn't write Google's sign-in file: {exc}")
            return {"ok": False, "error": f"Couldn't save Google OAuth file: {exc}"}, 200

    has_creds_file = bool(gcal.CRED_PATH and os.path.exists(gcal.CRED_PATH))
    if not has_creds_file:
        return {
            "ok": False,
            "needsConfig": True,
            "error": "Google OAuth keys aren't configured yet. Paste a free iCal (.ics) feed link above to sync without API keys, or configure Google keys under Integrations → Advanced.",
        }, 200

    try:
        import socket as _sock
        with _sock.socket(_sock.AF_INET, _sock.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            oauth_port = s.getsockname()[1]
        _, InstalledAppFlow, _ = gcal._lazy_imports()
        flow = InstalledAppFlow.from_client_secrets_file(
            gcal.CRED_PATH, gcal.SCOPES, redirect_uri=f"http://localhost:{oauth_port}/"
        )
        auth_url, _ = flow.authorization_url(prompt="consent", access_type="offline")
    except Exception as exc:
        return {"ok": False, "needsConfig": True, "error": f"Google OAuth unavailable: {exc}"}, 200

    def sign_in():
        try:
            log("[Calendar] Starting Google sign-in...")
            creds = flow.run_local_server(port=oauth_port, open_browser=False)
            gcal._atomic_pickle_dump(creds, gcal.TOKEN_PATH)
            log("[Calendar] Google sign-in finished.")
        except Exception as exc:
            log(f"[Calendar] Google sign-in didn't finish: {exc}")

    threading.Thread(target=sign_in, daemon=True).start()
    return {
        "ok": True,
        "authUrl": auth_url,
        "port": oauth_port,
        "message": "Finish Google sign-in in your browser window.",
    }, 200


def create_event(body: Dict[str, Any]) -> Result:
    summary = str(body.get("summary") or "").strip()
    start_iso = str(body.get("startTime") or body.get("start_time_iso") or "").strip()
    try:
        duration_mins = max(5, min(720, int(body.get("durationMins") or body.get("duration_mins") or 60)))
    except (TypeError, ValueError):
        return {"ok": False, "error": "durationMins must be numeric"}, 400
    if not summary or not start_iso:
        return {"ok": False, "error": "summary and startTime are required"}, 400
    msg = gcal.create_calendar_event(summary, start_iso, duration_mins)
    if str(msg).startswith("Failed"):
        return {"ok": False, "error": msg}, 400
    return {"ok": True, "message": msg}, 200


GET_ROUTES = {"/api/calendar/status": status}

POST_ROUTES = {
    "/api/calendar/status": status,
    "/api/calendar/today": today,
    "/api/calendar/upcoming": upcoming,
    "/api/calendar/connect": connect,
    "/api/calendar/ical": connect_ical,
    "/api/calendar/create": create_event,
}
