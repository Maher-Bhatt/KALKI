"""Unified Integrations Hub: OBS Studio (WS v5), Discord, Telegram, Gmail, Twitch, and Kick."""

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
    if val and not val.startswith(("PASTE_", "your_")):
        return val
    try:
        from core import api_vault
        v = str(api_vault.get_secret(key) or "").strip()
        if v and not v.startswith(("PASTE_", "your_")):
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


# ── OBS Studio (WebSocket v5) ──────────────────────────────────────────────────

def obs_call(request_type: str, request_data: Optional[Dict[str, Any]] = None, *, timeout: float = 4.0) -> Dict[str, Any]:
    url = str(getattr(config, "OBS_WS_URL", "") or "ws://127.0.0.1:4455").strip()
    password = _secret("OBS_WS_PASSWORD")
    if not url.startswith(("ws://", "wss://")):
        return {"ok": False, "error": "OBS WebSocket URL must start with ws:// or wss://"}
    try:
        from websockets.sync.client import connect as ws_connect
    except Exception as exc:
        return {"ok": False, "error": f"WebSocket client unavailable: {exc}"}

    try:
        with ws_connect(url, open_timeout=timeout, close_timeout=2.0) as ws:
            hello = json.loads(ws.recv(timeout=timeout))
            if hello.get("op") != 0:
                return {"ok": False, "error": "Unexpected OBS WebSocket handshake."}
            hello_d = hello.get("d") or {}
            ident_d: Dict[str, Any] = {"rpcVersion": int(hello_d.get("rpcVersion") or 1)}
            auth_info = hello_d.get("authentication")
            if auth_info:
                if not password:
                    return {"ok": False, "needsConfig": True, "error": "OBS WebSocket requires a password."}
                secret_hash = base64.b64encode(
                    hashlib.sha256((password + str(auth_info.get("salt") or "")).encode("utf-8")).digest()
                ).decode("ascii")
                ident_d["authentication"] = base64.b64encode(
                    hashlib.sha256((secret_hash + str(auth_info.get("challenge") or "")).encode("utf-8")).digest()
                ).decode("ascii")
            ws.send(json.dumps({"op": 1, "d": ident_d}))
            ident_resp = json.loads(ws.recv(timeout=timeout))
            if ident_resp.get("op") != 2:
                return {"ok": False, "error": "OBS rejected WebSocket identification/password."}
            req_id = uuid.uuid4().hex[:10]
            ws.send(json.dumps({
                "op": 6,
                "d": {"requestType": request_type, "requestId": req_id, "requestData": request_data or {}},
            }))
            while True:
                msg = json.loads(ws.recv(timeout=timeout))
                if msg.get("op") == 7 and (msg.get("d") or {}).get("requestId") == req_id:
                    d = msg["d"]
                    st = d.get("requestStatus") or {}
                    if not st.get("result"):
                        return {"ok": False, "error": st.get("comment") or f"OBS error code {st.get('code')}"}
                    return {"ok": True, "data": d.get("responseData") or {}}
    except Exception as exc:
        return {"ok": False, "error": f"OBS unreachable at {url}: {exc}"}


def obs_snapshot() -> Dict[str, Any]:
    scenes_res = obs_call("GetSceneList")
    if not scenes_res.get("ok"):
        save_state("obs", connected=False, status="disconnected", last_tested_at=time.time(), last_error=scenes_res.get("error", ""))
        return {"ok": False, "connected": False, "error": scenes_res.get("error"), "scenes": [], "currentScene": "", "streaming": False, "recording": False}
    stream_res = obs_call("GetStreamStatus")
    rec_res = obs_call("GetRecordStatus")
    inputs_res = obs_call("GetInputList")
    cur_scene = scenes_res["data"].get("currentProgramSceneName") or ""
    scenes = [s.get("sceneName") for s in (scenes_res["data"].get("scenes") or []) if isinstance(s, dict) and s.get("sceneName")]
    sources: List[Dict[str, Any]] = []
    if cur_scene:
        items_res = obs_call("GetSceneItemList", {"sceneName": cur_scene})
        if items_res.get("ok"):
            sources = [
                {
                    "id": it.get("sceneItemId"),
                    "name": it.get("sourceName"),
                    "enabled": bool(it.get("sceneItemEnabled")),
                }
                for it in (items_res["data"].get("sceneItems") or [])
                if isinstance(it, dict)
            ]
    streaming = bool((stream_res.get("data") or {}).get("outputActive")) if stream_res.get("ok") else False
    recording = bool((rec_res.get("data") or {}).get("outputActive")) if rec_res.get("ok") else False
    save_state(
        "obs",
        connected=True,
        status="connected",
        account_label=str(getattr(config, "OBS_WS_URL", "ws://127.0.0.1:4455")),
        permissions=["scenes", "sources", "audio", "stream_control", "record_control"],
        last_tested_at=time.time(),
        last_error="",
    )
    return {
        "ok": True,
        "connected": True,
        "currentScene": cur_scene,
        "scenes": list(reversed(scenes)),
        "sources": sources,
        "inputs": (inputs_res.get("data") or {}).get("inputs", []) if inputs_res.get("ok") else [],
        "streaming": streaming,
        "recording": recording,
        "streamTimecode": (stream_res.get("data") or {}).get("outputTimecode", "") if stream_res.get("ok") else "",
    }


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


# ── Twitch & Kick ──────────────────────────────────────────────────────────────

def twitch_snapshot() -> Dict[str, Any]:
    cid = _secret("TWITCH_CLIENT_ID")
    tok = _secret("TWITCH_ACCESS_TOKEN")
    channel = str(getattr(config, "TWITCH_CHANNEL", "") or "").strip().lstrip("@")
    if not cid or not tok:
        return {"ok": False, "connected": False, "needsConfig": True, "error": "Add Twitch Client ID & Access Token to connect."}
    hdrs = {"Client-Id": cid, "Authorization": f"Bearer {tok}"}
    ures = _http_json("https://api.twitch.tv/helix/users" + (f"?login={urllib.parse.quote(channel)}" if channel else ""), headers=hdrs)
    if not ures.get("ok"):
        save_state("twitch", connected=False, status="error", last_tested_at=time.time(), last_error=ures.get("error", ""))
        return {"ok": False, "connected": False, "error": ures.get("error")}
    users = (ures.get("data") or {}).get("data") or []
    user = users[0] if users else {}
    uid = user.get("id", "")
    login = user.get("login") or channel
    stream_info: Dict[str, Any] = {"live": False, "title": "", "viewers": 0, "game": ""}
    if uid:
        sres = _http_json(f"https://api.twitch.tv/helix/streams?user_id={urllib.parse.quote(str(uid))}", headers=hdrs)
        slist = (sres.get("data") or {}).get("data") or [] if sres.get("ok") else []
        if slist:
            s = slist[0]
            stream_info = {
                "live": True,
                "title": s.get("title", ""),
                "viewers": int(s.get("viewer_count") or 0),
                "game": s.get("game_name", ""),
                "startedAt": s.get("started_at", ""),
            }
    save_state("twitch", connected=True, status="connected", account_label=f"twitch.tv/{login}", permissions=["stream_info", "chat_announce", "moderation"], last_tested_at=time.time(), last_error="")
    return {"ok": True, "connected": True, "channel": login, "broadcasterId": uid, **stream_info}


def twitch_announce(message: str, broadcaster_id: str = "") -> Dict[str, Any]:
    snap = twitch_snapshot()
    if not snap.get("ok"):
        return snap
    cid, tok = _secret("TWITCH_CLIENT_ID"), _secret("TWITCH_ACCESS_TOKEN")
    bid = str(broadcaster_id or snap.get("broadcasterId") or "")
    if not bid:
        return {"ok": False, "error": "Missing Twitch broadcaster ID."}
    res = _http_json(
        f"https://api.twitch.tv/helix/chat/announcements?broadcaster_id={urllib.parse.quote(bid)}&moderator_id={urllib.parse.quote(bid)}",
        method="POST",
        headers={"Client-Id": cid, "Authorization": f"Bearer {tok}"},
        body={"message": str(message or "")[:500], "color": "primary"},
    )
    return {"ok": res.get("ok", False), "error": res.get("error", "")}


def twitch_moderate(action: str, target_user: str, duration: int = 300, reason: str = "") -> Dict[str, Any]:
    snap = twitch_snapshot()
    if not snap.get("ok"):
        return snap
    cid, tok = _secret("TWITCH_CLIENT_ID"), _secret("TWITCH_ACCESS_TOKEN")
    bid = str(snap.get("broadcasterId") or "")
    ures = _http_json(f"https://api.twitch.tv/helix/users?login={urllib.parse.quote(target_user.lstrip('@'))}", headers={"Client-Id": cid, "Authorization": f"Bearer {tok}"})
    ulist = (ures.get("data") or {}).get("data") or [] if ures.get("ok") else []
    if not ulist:
        return {"ok": False, "error": f"Twitch user '{target_user}' not found."}
    tid = ulist[0]["id"]
    payload: Dict[str, Any] = {"data": {"user_id": tid, "reason": reason or "Moderated via KALKI"}}
    if action == "timeout":
        payload["data"]["duration"] = max(1, min(1209600, int(duration)))
    res = _http_json(
        f"https://api.twitch.tv/helix/moderation/bans?broadcaster_id={urllib.parse.quote(bid)}&moderator_id={urllib.parse.quote(bid)}",
        method="POST",
        headers={"Client-Id": cid, "Authorization": f"Bearer {tok}"},
        body=payload,
    )
    return {"ok": res.get("ok", False), "error": res.get("error", "")}


def kick_snapshot() -> Dict[str, Any]:
    channel = str(getattr(config, "KICK_CHANNEL", "") or "").strip().lstrip("@")
    tok = _secret("KICK_ACCESS_TOKEN")
    if not channel:
        return {"ok": False, "connected": False, "needsConfig": True, "error": "Enter your Kick channel slug first."}
    hdrs = {"Authorization": f"Bearer {tok}"} if tok else {}
    res = _http_json(f"https://kick.com/api/v2/channels/{urllib.parse.quote(channel)}", headers=hdrs, timeout=6.0)
    if not res.get("ok"):
        save_state("kick", connected=False, status="error", account_label=channel, last_tested_at=time.time(), last_error=res.get("error", ""))
        return {"ok": False, "connected": False, "channel": channel, "error": res.get("error")}
    d = res.get("data") or {}
    ls = d.get("livestream") or {}
    save_state("kick", connected=True, status="connected", account_label=f"kick.com/{channel}", permissions=["channel_stats"] + (["chat_write"] if tok else []), last_tested_at=time.time(), last_error="")
    return {
        "ok": True,
        "connected": True,
        "channel": channel,
        "live": bool(ls),
        "title": ls.get("session_title", "") if isinstance(ls, dict) else "",
        "viewers": int(ls.get("viewer_count") or 0) if isinstance(ls, dict) else 0,
        "followers": int(d.get("followers_count") or 0),
    }


def kick_send_chat(message: str) -> Dict[str, Any]:
    channel = str(getattr(config, "KICK_CHANNEL", "") or "").strip().lstrip("@")
    tok = _secret("KICK_ACCESS_TOKEN")
    if not channel or not tok:
        return {"ok": False, "needsConfig": True, "error": "Kick channel and OAuth access token required to post chat messages."}
    res = _http_json(
        "https://api.kick.com/public/v1/chat",
        method="POST",
        headers={"Authorization": f"Bearer {tok}"},
        body={"content": str(message or "")[:500], "type": "user"},
    )
    return {"ok": res.get("ok", False), "error": res.get("error", "")}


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
        return {"ok": bool(inbox.get("ok")), "connected": bool(inbox.get("ok")), "mode": "imap_smtp", "messages": inbox.get("emails", []), "error": inbox.get("error", "")}
    summary = gcal.gmail_summary(5)
    return {"ok": True, "connected": True, "mode": "oauth_readonly", "summary": summary, "messages": []}


# ── Unified Status / Actions ───────────────────────────────────────────────────

def all_integrations_status() -> Dict[str, Any]:
    import gcal
    import mail as mailmod
    import spotify_mod
    import github_mod

    saved = _get_saved_map()
    obs_url = str(getattr(config, "OBS_WS_URL", "") or "ws://127.0.0.1:4455")
    discord_cfg = bool(_secret("DISCORD_BOT_TOKEN") or _secret("DISCORD_WEBHOOK_URL"))
    tg_cfg = bool(_secret("TELEGRAM_BOT_TOKEN"))
    gmail_cfg = bool(mailmod.is_configured() or gcal.has_google_token())
    twitch_cfg = bool(_secret("TWITCH_CLIENT_ID") and _secret("TWITCH_ACCESS_TOKEN"))
    kick_cfg = bool(getattr(config, "KICK_CHANNEL", ""))

    def _entry(pid: str, name: str, category: str, configured: bool, acct: str, perms: List[str], oauth_url: str = "") -> Dict[str, Any]:
        st = saved.get(pid, {})
        connected = bool(st.get("connected")) if pid in saved else configured
        return {
            "id": pid,
            "name": name,
            "category": category,
            "enabled": st.get("enabled", True),
            "configured": configured,
            "connected": connected if configured or pid == "obs" else False,
            "status": st.get("status") or ("configured" if configured else "disconnected"),
            "accountLabel": st.get("accountLabel") or acct,
            "permissions": perms,
            "lastTestedAt": st.get("lastTestedAt"),
            "lastError": st.get("lastError") or "",
            "oauthUrl": oauth_url,
        }

    items = [
        _entry("discord", "Discord", "social", discord_cfg, str(getattr(config, "DISCORD_DEFAULT_GUILD_ID", "")), ["guilds", "channels", "announcements (approval)"], discord_oauth_url()),
        _entry("telegram", "Telegram", "social", tg_cfg, str(getattr(config, "TELEGRAM_USER_ID", "") or getattr(config, "TELEGRAM_DEFAULT_CHAT_ID", "")), ["bot_polling", "announcements (approval)"]),
        _entry("gmail", "Gmail", "productivity", gmail_cfg, str(getattr(config, "EMAIL_ADDRESS", "")), ["read_inbox", "search", "draft_reply", "send_email (approval)"]),
        _entry("twitch", "Twitch", "streaming", twitch_cfg, str(getattr(config, "TWITCH_CHANNEL", "")), ["stream_metrics", "chat_announce (approval)", "moderation (approval)"]),
        _entry("kick", "Kick", "streaming", kick_cfg, str(getattr(config, "KICK_CHANNEL", "")), ["channel_stats", "chat_write (approval)"]),
        _entry("obs", "OBS Studio", "streaming", bool(obs_url), obs_url, ["scenes", "sources", "audio", "go_live (approval)"]),
        _entry("calendar", "Google / iCal Calendar", "productivity", gcal.is_configured(), "OAuth / iCal", ["read_events", "create_event (approval)"]),
        _entry("spotify", "Spotify", "media", spotify_mod.is_configured(), "Spotify OAuth", ["playback_control"]),
        _entry("github", "GitHub", "developer", bool(_secret("GITHUB_TOKEN")), "PAT", ["repos", "issues"]),
    ]
    return {"ok": True, "integrations": items}


def test_integration(provider_id: str) -> Dict[str, Any]:
    pid = str(provider_id or "").lower().strip()
    if pid == "obs":
        return obs_snapshot()
    if pid == "discord":
        return discord_test()
    if pid == "telegram":
        return telegram_test()
    if pid == "twitch":
        return twitch_snapshot()
    if pid == "kick":
        return kick_snapshot()
    if pid == "gmail":
        res = gmail_summary_payload()
        save_state("gmail", connected=bool(res.get("connected")), status="connected" if res.get("connected") else "error", last_tested_at=time.time(), last_error=res.get("error", ""))
        return res
    import routes_settings
    if pid == "calendar":
        r, _ = routes_settings.test_google({})
        return r
    if pid == "spotify":
        r, _ = routes_settings.test_spotify({})
        return r
    return {"ok": False, "error": f"Unknown integration '{provider_id}'"}


def toggle_integration(provider_id: str, enabled: bool) -> Dict[str, Any]:
    pid = str(provider_id or "").lower().strip()
    save_state(pid, enabled=enabled)
    return {"ok": True, "id": pid, "enabled": enabled}


def disconnect_integration(provider_id: str) -> Dict[str, Any]:
    pid = str(provider_id or "").lower().strip()
    key_map = {
        "discord": ["DISCORD_BOT_TOKEN", "DISCORD_WEBHOOK_URL"],
        "telegram": ["TELEGRAM_BOT_TOKEN"],
        "twitch": ["TWITCH_CLIENT_ID", "TWITCH_ACCESS_TOKEN"],
        "kick": ["KICK_ACCESS_TOKEN"],
        "obs": ["OBS_WS_PASSWORD"],
        "gmail": ["EMAIL_APP_PASSWORD"],
    }
    keys = key_map.get(pid, [])
    if keys:
        import routes_settings
        routes_settings.save_settings({"clearKeys": keys})
    save_state(pid, connected=False, status="disconnected", account_label="", last_error="")
    return {"ok": True, "id": pid}
