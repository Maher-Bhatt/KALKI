"""Unified Integrations Hub: Discord, Telegram, Gmail, Calendar, Spotify, and GitHub."""

import base64
import hashlib
import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any, Dict, List, Optional

import config
import db

_log = logging.getLogger("kalki.integrations")


def _secret(key: str) -> str:
    val = str(getattr(config, key, "") or "").strip()
    if val and not val.lower().startswith(("paste_", "your_")):
        return val
    try:
        from core import api_vault
        v = str(api_vault.get_secret(key) or "").strip()
        if v and not v.lower().startswith(("paste_", "your_")):
            return v
    except Exception as exc:
        _log.debug("secret read %s: %s", key, exc)
    return ""


def _http_json(
    url: str,
    *,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    body: Optional[Dict[str, Any]] = None,
    timeout: float = 8.0,
) -> Dict[str, Any]:
    hdrs = {"User-Agent": "KALKI/2.0", "Accept": "application/json", **(headers or {})}
    data = None
    if body is not None:
        hdrs["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", "replace").strip()
            return {"ok": True, "status": resp.status, "data": json.loads(raw) if raw else {}}
    except urllib.error.HTTPError as exc:
        err_text = exc.read().decode("utf-8", "replace")[:240]
        return {"ok": False, "status": exc.code, "error": f"HTTP {exc.code}: {err_text}"}
    except Exception as exc:
        return {"ok": False, "status": 0, "error": str(exc)}


def save_state(
    integration_id: str,
    *,
    enabled: Optional[bool] = None,
    connected: Optional[bool] = None,
    status: Optional[str] = None,
    account_label: Optional[str] = None,
    config_obj: Optional[Dict[str, Any]] = None,
    permissions: Optional[List[str]] = None,
    last_tested_at: Optional[float] = None,
    last_error: Optional[str] = None,
) -> None:
    if not db.current_path():
        return
    now = time.time()
    try:
        with db.connect() as conn:
            row = conn.execute("SELECT * FROM integrations_state WHERE id = ?", (integration_id,)).fetchone()
            cur = dict(row) if row else {
                "id": integration_id,
                "enabled": 1,
                "connected": 0,
                "status": "disconnected",
                "account_label": "",
                "config_json": "{}",
                "permissions_json": "[]",
                "last_tested_at": None,
                "last_error": "",
            }
            if enabled is not None:
                cur["enabled"] = 1 if enabled else 0
            if connected is not None:
                cur["connected"] = 1 if connected else 0
            if status is not None:
                cur["status"] = str(status)[:40]
            if account_label is not None:
                cur["account_label"] = str(account_label)[:140]
            if config_obj is not None:
                cur["config_json"] = json.dumps(config_obj, default=str)[:4000]
            if permissions is not None:
                cur["permissions_json"] = json.dumps(permissions, default=str)[:1000]
            if last_tested_at is not None:
                cur["last_tested_at"] = last_tested_at
            if last_error is not None:
                cur["last_error"] = str(last_error)[:400]
            conn.execute(
                """INSERT INTO integrations_state
                   (id, enabled, connected, status, account_label, config_json, permissions_json, last_tested_at, last_error, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(id) DO UPDATE SET
                     enabled=excluded.enabled, connected=excluded.connected, status=excluded.status,
                     account_label=excluded.account_label, config_json=excluded.config_json,
                     permissions_json=excluded.permissions_json, last_tested_at=excluded.last_tested_at,
                     last_error=excluded.last_error, updated_at=excluded.updated_at""",
                (
                    integration_id,
                    cur["enabled"],
                    cur["connected"],
                    cur["status"],
                    cur["account_label"],
                    cur["config_json"],
                    cur["permissions_json"],
                    cur["last_tested_at"],
                    cur["last_error"],
                    now,
                ),
            )
    except Exception as exc:
        _log.debug("save_state error (%s): %s", integration_id, exc)


def _get_saved_map() -> Dict[str, Dict[str, Any]]:
    if not db.current_path():
        return {}
    try:
        with db.connect() as conn:
            rows = conn.execute("SELECT * FROM integrations_state").fetchall()
        out: Dict[str, Dict[str, Any]] = {}
        for r in rows:
            out[r["id"]] = {
                "id": r["id"],
                "enabled": bool(r["enabled"]),
                "connected": bool(r["connected"]),
                "status": r["status"],
                "accountLabel": r["account_label"],
                "lastTestedAt": r["last_tested_at"],
                "lastError": r["last_error"],
            }
        return out
    except Exception as exc:
        _log.debug("_get_saved_map error: %s", exc)
        return {}


# ── Discord ────────────────────────────────────────────────────────────────────

def discord_oauth_url() -> str:
    cid = str(getattr(config, "DISCORD_CLIENT_ID", "") or "").strip()
    if not cid:
        return ""
    params = urllib.parse.urlencode({"client_id": cid, "permissions": "2048", "scope": "bot identify guilds"})
    return f"https://discord.com/oauth2/authorize?{params}"


def discord_test() -> Dict[str, Any]:
    token = _secret("DISCORD_BOT_TOKEN")
    webhook = _secret("DISCORD_WEBHOOK_URL")
    if token:
        res = _http_json("https://discord.com/api/v10/users/@me", headers={"Authorization": f"Bot {token}"})
        if res.get("ok"):
            user = res["data"]
            label = f"Bot @{user.get('username', 'discord')}"
            save_state("discord", connected=True, status="connected", account_label=label, permissions=["guilds", "channels", "send_messages"], last_tested_at=time.time(), last_error="")
            return {"ok": True, "connected": True, "mode": "bot", "accountLabel": label, "oauthUrl": discord_oauth_url()}
        save_state("discord", connected=False, status="error", last_tested_at=time.time(), last_error=res.get("error", ""))
        return {"ok": False, "connected": False, "error": res.get("error"), "oauthUrl": discord_oauth_url()}
    if webhook and webhook.startswith("https://"):
        res = _http_json(webhook)
        if res.get("ok"):
            label = f"Webhook · {(res['data'] or {}).get('name', 'Channel')}"
            save_state("discord", connected=True, status="connected", account_label=label, permissions=["webhook_announce"], last_tested_at=time.time(), last_error="")
            return {"ok": True, "connected": True, "mode": "webhook", "accountLabel": label, "oauthUrl": discord_oauth_url()}
        save_state("discord", connected=False, status="error", last_tested_at=time.time(), last_error=res.get("error", ""))
        return {"ok": False, "connected": False, "error": res.get("error")}
    return {"ok": False, "connected": False, "needsConfig": True, "error": "Add a Discord Bot Token or Webhook URL to connect.", "oauthUrl": discord_oauth_url()}


def discord_list_guilds() -> Dict[str, Any]:
    token = _secret("DISCORD_BOT_TOKEN")
    if not token:
        return {"ok": False, "needsConfig": True, "error": "Discord Bot Token required to list servers.", "guilds": []}
    res = _http_json("https://discord.com/api/v10/users/@me/guilds", headers={"Authorization": f"Bot {token}"})
    if not res.get("ok"):
        return {"ok": False, "error": res.get("error"), "guilds": []}
    guilds = [{"id": str(g.get("id")), "name": g.get("name", "")} for g in (res.get("data") or []) if isinstance(g, dict)]
    return {"ok": True, "guilds": guilds}


def discord_list_channels(guild_id: str) -> Dict[str, Any]:
    token = _secret("DISCORD_BOT_TOKEN")
    gid = str(guild_id or getattr(config, "DISCORD_DEFAULT_GUILD_ID", "") or "").strip()
    if not token or not gid:
        return {"ok": False, "error": "Bot token and server ID are required.", "channels": []}
    res = _http_json(f"https://discord.com/api/v10/guilds/{urllib.parse.quote(gid)}/channels", headers={"Authorization": f"Bot {token}"})
    if not res.get("ok"):
        return {"ok": False, "error": res.get("error"), "channels": []}
    text_channels = [
        {"id": str(c.get("id")), "name": f"#{c.get('name', '')}"}
        for c in (res.get("data") or [])
        if isinstance(c, dict) and c.get("type") in (0, 5)
    ]
    return {"ok": True, "channels": text_channels}


def discord_send_message(content: str, channel_id: str = "") -> Dict[str, Any]:
    msg = str(content or "").strip()
    if not msg:
        return {"ok": False, "error": "Message content cannot be empty."}
    token = _secret("DISCORD_BOT_TOKEN")
    cid = str(channel_id or getattr(config, "DISCORD_DEFAULT_CHANNEL_ID", "") or "").strip()
    webhook = _secret("DISCORD_WEBHOOK_URL")
    if token and cid:
        res = _http_json(
            f"https://discord.com/api/v10/channels/{urllib.parse.quote(cid)}/messages",
            method="POST",
            headers={"Authorization": f"Bot {token}"},
            body={"content": msg[:1900]},
        )
        return {"ok": res.get("ok", False), "error": res.get("error", ""), "deliveredVia": "bot"}
    if webhook and webhook.startswith("https://"):
        res = _http_json(webhook, method="POST", body={"content": msg[:1900]})
        return {"ok": res.get("ok", False), "error": res.get("error", ""), "deliveredVia": "webhook"}
    return {"ok": False, "needsConfig": True, "error": "Configure a Discord Bot Token + Channel ID or a Webhook URL first."}


# ── Telegram ───────────────────────────────────────────────────────────────────

def telegram_test() -> Dict[str, Any]:
    token = _secret("TELEGRAM_BOT_TOKEN")
    if not token:
        return {"ok": False, "connected": False, "needsConfig": True, "error": "Add a Telegram Bot Token first."}
    res = _http_json(f"https://api.telegram.org/bot{urllib.parse.quote(token)}/getMe")
    if res.get("ok") and isinstance(res.get("data"), dict) and res["data"].get("ok"):
        bot = res["data"].get("result") or {}
        label = f"@{bot.get('username', 'bot')}"
        save_state("telegram", connected=True, status="connected", account_label=label, permissions=["receive_updates", "send_messages"], last_tested_at=time.time(), last_error="")
        return {"ok": True, "connected": True, "accountLabel": label}
    err = res.get("error") or "Invalid Telegram bot token."
    save_state("telegram", connected=False, status="error", last_tested_at=time.time(), last_error=err)
    return {"ok": False, "connected": False, "error": err}


def telegram_send_message(text: str, chat_id: str = "") -> Dict[str, Any]:
    token = _secret("TELEGRAM_BOT_TOKEN")
    target = str(chat_id or getattr(config, "TELEGRAM_DEFAULT_CHAT_ID", "") or getattr(config, "TELEGRAM_USER_ID", "") or "").strip()
    if not token or not target:
        return {"ok": False, "needsConfig": True, "error": "Telegram Bot Token and Chat/User ID are required."}
    res = _http_json(
        f"https://api.telegram.org/bot{urllib.parse.quote(token)}/sendMessage",
        method="POST",
        body={"chat_id": target, "text": str(text or "")[:4000]},
    )
    ok = bool(res.get("ok") and (res.get("data") or {}).get("ok"))
    return {"ok": ok, "error": "" if ok else (res.get("error") or "Telegram send failed")}


# ── Gmail Helper ───────────────────────────────────────────────────────────────

def gmail_summary_payload() -> Dict[str, Any]:
    import mail as mailmod
    import gcal
    imap_ok = mailmod.is_configured()
    oauth_ok = gcal.has_google_token()
    if not imap_ok and not oauth_ok:
        return {"ok": False, "connected": False, "needsConfig": True, "error": "Connect Gmail via App Password or Google OAuth in Integrations."}
    if imap_ok:
        inbox = mailmod.check_inbox(limit=10, only_unread=False)
        ok = bool(inbox.get("ok", "error" not in inbox))
        if ok or not oauth_ok:
            return {
                "ok": ok,
                "connected": ok,
                "mode": "imap_smtp",
                "messages": inbox.get("emails", []),
                "count": inbox.get("count", len(inbox.get("emails", []))),
                "error": inbox.get("error", ""),
            }
    res = gcal.gmail_important_unread(limit=10)
    if isinstance(res, dict) and "error" in res:
        return {"ok": False, "connected": False, "mode": "oauth_readonly", "messages": [], "error": res["error"]}
    emails = (res or {}).get("emails", []) if isinstance(res, dict) else []
    if emails:
        parts = []
        for e in emails[:4]:
            sender = (e.get("from", "").split("<")[0].strip().strip('"')[:30] or e.get("from", "")[:30])
            subj = e.get("subject", "")[:60]
            marker = "! " if e.get("important") else ""
            parts.append(f"{marker}from {sender}: {subj}")
        summary = (f"{len(emails)} important unread. " + "; ".join(parts) + ".")[:600]
    else:
        summary = gcal.gmail_summary(5)
    return {
        "ok": True,
        "connected": True,
        "mode": "oauth_readonly",
        "summary": summary,
        "messages": emails,
        "count": (res or {}).get("count", len(emails)),
    }


# ── Unified Status / Actions ───────────────────────────────────────────────────

def all_integrations_status() -> Dict[str, Any]:
    import gcal
    import mail as mailmod
    import spotify_mod
    import github_mod

    saved = _get_saved_map()
    discord_cfg = bool(_secret("DISCORD_BOT_TOKEN") or _secret("DISCORD_WEBHOOK_URL"))
    tg_cfg = bool(_secret("TELEGRAM_BOT_TOKEN"))
    gmail_cfg = bool(mailmod.is_configured() or gcal.has_google_token())

    def _entry(pid: str, name: str, category: str, configured: bool, acct: str, perms: List[str], oauth_url: str = "") -> Dict[str, Any]:
        st = saved.get(pid, {})
        connected = bool(st.get("connected")) if pid in saved else configured
        return {
            "id": pid,
            "name": name,
            "category": category,
            "enabled": st.get("enabled", True),
            "configured": configured,
            "connected": connected if configured else False,
            "status": st.get("status") or ("configured" if configured else "disconnected"),
            "accountLabel": st.get("accountLabel") or acct,
            "permissions": perms,
            "lastTestedAt": st.get("lastTestedAt"),
            "lastError": st.get("lastError") or "",
            "oauthUrl": oauth_url,
        }

    items = [
        _entry("discord", "Discord", "social", discord_cfg, str(getattr(config, "DISCORD_DEFAULT_GUILD_ID", "")), ["guilds", "channels", "messages (approval)"], discord_oauth_url()),
        _entry("telegram", "Telegram", "social", tg_cfg, str(getattr(config, "TELEGRAM_USER_ID", "") or getattr(config, "TELEGRAM_DEFAULT_CHAT_ID", "")), ["bot_polling", "messages (approval)"]),
        _entry("gmail", "Gmail", "productivity", gmail_cfg, str(getattr(config, "EMAIL_ADDRESS", "")), ["read_inbox", "search", "draft_reply", "send_email (approval)"]),
        _entry("calendar", "Google / iCal Calendar", "productivity", gcal.is_configured(), "OAuth / iCal", ["read_events", "create_event (approval)"]),
        _entry("spotify", "Spotify", "media", spotify_mod.is_configured(), "Spotify OAuth", ["playback_control"]),
        _entry("github", "GitHub", "developer", bool(_secret("GITHUB_TOKEN")), "PAT", ["repos", "issues"]),
    ]
    return {"ok": True, "integrations": items}


def _normalize_provider_id(provider_id: str) -> str:
    pid = str(provider_id or "").lower().strip()
    return "gmail" if pid == "email" else pid


def test_integration(provider_id: str) -> Dict[str, Any]:
    pid = _normalize_provider_id(provider_id)
    if pid == "discord":
        return discord_test()
    if pid == "telegram":
        return telegram_test()
    if pid == "gmail":
        res = gmail_summary_payload()
        save_state("gmail", connected=bool(res.get("connected")), status="connected" if res.get("connected") else "error", last_tested_at=time.time(), last_error=res.get("error", ""))
        return res
    import routes_settings
    if pid == "calendar":
        r, _ = routes_settings.test_google({})
        return {**r, "detail": r.get("detail") or r.get("message") or ("Calendar connected" if r.get("ok") else "")}
    if pid == "spotify":
        r, _ = routes_settings.test_spotify({})
        return {**r, "detail": r.get("detail") or r.get("message") or ("Spotify configured" if r.get("ok") else "")}
    if pid == "github":
        tok = _secret("GITHUB_TOKEN")
        if not tok:
            return {"ok": False, "connected": False, "error": "Set GITHUB_TOKEN in Settings -> GitHub first."}
        res = _http_json("https://api.github.com/user", headers={"Authorization": f"Bearer {tok}"})
        ok = bool(res.get("ok"))
        login = ((res.get("data") or {}) if isinstance(res.get("data"), dict) else {}).get("login") or ""
        save_state("github", connected=ok, status="connected" if ok else "error",
                   account_label=f"@{login}" if login else "", last_tested_at=time.time(),
                   last_error="" if ok else (res.get("error") or "GitHub auth failed"))
        return {"ok": ok, "connected": ok, "accountLabel": f"@{login}" if login else "",
                "detail": f"Connected as @{login}" if ok and login else (res.get("error") or "GitHub check finished"),
                "error": "" if ok else (res.get("error") or "GitHub auth failed")}
    return {"ok": False, "error": f"Unknown integration '{provider_id}'"}


def toggle_integration(provider_id: str, enabled: bool) -> Dict[str, Any]:
    pid = _normalize_provider_id(provider_id)
    save_state(pid, enabled=enabled)
    return {"ok": True, "id": pid, "enabled": enabled}


def disconnect_integration(provider_id: str) -> Dict[str, Any]:
    pid = _normalize_provider_id(provider_id)
    key_map = {
        "discord": ["DISCORD_BOT_TOKEN", "DISCORD_WEBHOOK_URL"],
        "telegram": ["TELEGRAM_BOT_TOKEN"],
        "gmail": ["EMAIL_ADDRESS", "EMAIL_APP_PASSWORD"],
        "github": ["GITHUB_TOKEN"],
        "spotify": ["SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET"],
        "calendar": ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "ICAL_FEED_URL"],
    }
    keys = key_map.get(pid, [])
    if keys:
        import routes_settings
        routes_settings.save_settings({"clearKeys": keys})
    if pid in ("calendar", "gmail"):
        try:
            import gcal
            if pid == "calendar" and gcal.TOKEN_PATH and __import__("os").path.exists(gcal.TOKEN_PATH):
                __import__("os").remove(gcal.TOKEN_PATH)
        except Exception as exc:
            _log.debug("disconnect token cleanup: %s", exc)
    save_state(pid, connected=False, status="disconnected", account_label="", last_error="")
    return {"ok": True, "id": pid}
