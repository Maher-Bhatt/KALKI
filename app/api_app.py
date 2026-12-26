"""FastAPI + WebSocket sidecar application preserving KALKI's local security contract."""
import contextlib

import asyncio
import json
import logging
import os
import threading
import time
import urllib.parse
from typing import Any, Dict, List, Optional, Tuple

_log = logging.getLogger("kalki.api")

import anyio
from fastapi import FastAPI, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, StreamingResponse

import analytics_mod
import events
import routes_ecosystem
import runtime_security
import search_fts
import server as legacy_server
import version as kalki_version
import voice_turn

MAX_BODY_BYTES = getattr(legacy_server.Handler, "MAX_BODY", 32 * 1024 * 1024)


def _record_voice_analytics(category: str, provider: str, latency_ms: float, status: str = "ok") -> None:
    """Safely persist STT/TTS telemetry without ever failing or slowing responses."""
    try:
        clean_ms = max(0.0, round(float(latency_ms), 1))
        analytics_mod.record_event(
            category,
            str(provider or "unknown"),
            numeric_value=clean_ms,
            status=status,
            duration_ms=int(round(clean_ms)),
        )
    except Exception as exc:
        _log.debug("voice analytics record failed: %s", exc)


def _parse_byte_range(range_header: Optional[str], file_size: int) -> Tuple[bool, int, int]:
    """Parse an HTTP Range header ('bytes=...') -> (valid, start, end) inclusive."""
    if not range_header:
        return True, 0, max(0, file_size - 1)
    raw = str(range_header).strip()
    if not raw.lower().startswith("bytes=") or file_size <= 0:
        return False, 0, 0
    spec = raw[6:].split(",", 1)[0].strip()
    start_s, sep, end_s = spec.partition("-")
    if not sep or (not start_s and not end_s):
        return False, 0, 0
    try:
        if not start_s:
            suffix = int(end_s)
            if suffix <= 0:
                return False, 0, 0
            start = max(0, file_size - suffix)
            end = file_size - 1
        else:
            start = int(start_s)
            end = int(end_s) if end_s else (file_size - 1)
            if start < 0 or start >= file_size or end < start:
                return False, 0, 0
            end = min(end, file_size - 1)
        return True, start, end
    except ValueError:
        return False, 0, 0


def _request_port(scope: Dict[str, Any]) -> int:
    srv = scope.get("server")
    if isinstance(srv, (tuple, list)) and len(srv) >= 2 and srv[1]:
        try:
            return int(srv[1])
        except (TypeError, ValueError):
            return int(getattr(legacy_server.config, "PORT", 5050))
    return int(getattr(legacy_server.config, "PORT", 5050))


def _own_authorities(port: int) -> set:
    return {f"127.0.0.1:{port}", f"localhost:{port}", f"[::1]:{port}"}


def _host_allowed(headers: Any, port: int) -> bool:
    host = (headers.get("host") or "").strip().lower()
    return host in _own_authorities(port)


def _origin_allowed(headers: Any, port: int) -> bool:
    origin = headers.get("origin")
    if origin is None:
        return True
    return origin.strip().lower() in {f"http://{a}" for a in _own_authorities(port)}


def _extract_token(headers: Any) -> str:
    return headers.get(runtime_security.TOKEN_HEADER.lower()) or headers.get(runtime_security.TOKEN_HEADER) or ""


def _websocket_token(websocket: WebSocket) -> str:
    # Electron's WebSocket client cannot set custom handshake headers.
    return _extract_token(websocket.headers) or websocket.query_params.get("token", "")


def _is_public_path(path: str) -> bool:
    return path in legacy_server.Handler.PUBLIC_GET_PATHS or path.startswith("/assets/")


def _cors_headers(origin: str | None, port: int) -> Dict[str, str]:
    headers = {
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, X-KALKI-Token",
    }
    if origin is not None and origin.strip().lower() in {f"http://{a}" for a in _own_authorities(port)}:
        headers["Access-Control-Allow-Origin"] = origin
        headers["Vary"] = "Origin"
    return headers


def _client_ip_from_scope(scope: Dict[str, Any]) -> str:
    client = scope.get("client")
    if isinstance(client, (tuple, list)) and client:
        return str(client[0])
    return "127.0.0.1"


def create_app() -> FastAPI:
    app = FastAPI(title="KALKI Sidecar API", version=kalki_version.DISPLAY_VERSION)
    legacy_server.events.set_status_builder(legacy_server.build_status_payload)

    @app.middleware("http")
    async def _security_and_cors(request: Request, call_next):
        port = _request_port(request.scope)
        path = request.url.path or "/"
        origin = request.headers.get("origin")
        cors = _cors_headers(origin, port)

        if not _host_allowed(request.headers, port) or not _origin_allowed(request.headers, port):
            return JSONResponse({"ok": False, "error": "forbidden"}, status_code=403)

        if request.method == "OPTIONS":
            return Response(status_code=204, headers=cors)

        content_len_hdr = (request.headers.get("content-length") or "").strip()
        if content_len_hdr.isdigit() and int(content_len_hdr) > MAX_BODY_BYTES:
            return JSONResponse({"ok": False, "error": "request too large"}, status_code=413, headers=cors)

        if not (request.method == "GET" and _is_public_path(path)):
            token = _extract_token(request.headers)
            if not runtime_security.token_matches(token):
                return JSONResponse({"ok": False, "error": "authentication required"}, status_code=401, headers=cors)

        response = await call_next(request)
        for k, v in cors.items():
            response.headers.setdefault(k, v)
        return response

    @app.get("/api/health")
    async def health() -> Dict[str, Any]:
        return legacy_server.health_payload()

    @app.get("/api/status")
    async def status_route(hidden: Optional[str] = None, client: str = "") -> Dict[str, Any]:
        if hidden is None or str(hidden).strip() == "":
            hidden_arg: Optional[bool] = None
        else:
            hidden_arg = str(hidden).strip().lower() in ("1", "true", "yes")
        return await anyio.to_thread.run_sync(
            legacy_server.build_status_payload,
            hidden_arg,
            client == "listener",
        )

    @app.get("/api/search/all")
    async def search_all_get(q: str = "", query: str = "", limit: int = 20) -> Dict[str, Any]:
        term = (q or query or "").strip()
        return await anyio.to_thread.run_sync(search_fts.search_all, term, limit)

    @app.post("/api/search/all")
    async def search_all_post(request: Request) -> Response:
        raw = await request.body()
        if len(raw) > MAX_BODY_BYTES:
            return JSONResponse({"ok": False, "error": "request too large"}, status_code=413)
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "request body must be a JSON object"}, status_code=400)
        term = str(body.get("q") or body.get("query") or "").strip()
        limit = body.get("limit", 20)
        payload = await anyio.to_thread.run_sync(search_fts.search_all, term, limit)
        return JSONResponse(payload)

    @app.get("/api/tts/voices")
    async def tts_voices_route() -> Dict[str, Any]:
        return await anyio.to_thread.run_sync(legacy_server.tts_voices_payload)

    @app.post("/api/tts/language_voice")
    async def tts_language_voice(request: Request) -> JSONResponse:
        """Pick the voice used for one language ("" = automatic, same gender as the main voice)."""
        if not runtime_security.token_matches(_extract_token(request.headers)):
            return JSONResponse({"ok": False, "error": "unauthorized"}, status_code=401)
        try:
            body = json.loads((await request.body()).decode("utf-8") or "{}")
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "request body must be a JSON object"}, status_code=400)
        import locale_voices
        lang = str(body.get("language") or getattr(legacy_server.config, "STT_LANGUAGE", "en-IN"))
        try:
            voice = locale_voices.choose(lang, str(body.get("voice") or ""))
        except ValueError as exc:
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=400)
        return JSONResponse({"ok": True, "language": locale_voices.language_key(lang), "voice": voice})

    @app.post("/api/media/seek")
    async def media_seek(request: Request) -> JSONResponse:
        """Jump the playing track to {"position": seconds}."""
        try:
            body = json.loads((await request.body()).decode("utf-8") or "{}")
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "request body must be a JSON object"}, status_code=400)
        ok = await anyio.to_thread.run_sync(legacy_server.media_mod.seek, body.get("position"))
        return JSONResponse({"ok": bool(ok), **({} if ok else {"error": "This player doesn't allow seeking."})})

    @app.post("/api/media/app_volume")
    async def media_app_volume(request: Request) -> JSONResponse:
        """Nudge only the playing app's volume by {"step": -50..50}."""
        try:
            body = json.loads((await request.body()).decode("utf-8") or "{}")
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "request body must be a JSON object"}, status_code=400)
        result = await anyio.to_thread.run_sync(legacy_server.media_mod.app_volume_step, body.get("step"))
        return JSONResponse(result)

    @app.get("/api/media/lyrics")
    async def media_lyrics(title: str = "", artist: str = "", duration: float = 0.0) -> Dict[str, Any]:
        """Synced lyrics for a track (LRCLIB, cached locally)."""
        import lyrics
        return await anyio.to_thread.run_sync(lyrics.get, title, artist, duration)

    @app.post("/api/voice/speak_raw")
    async def voice_speak_raw(request: Request) -> Response:
        raw = await request.body()
        if len(raw) > 32_768:
            return JSONResponse({"ok": False, "error": "request too large"}, status_code=413)
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "object required"}, status_code=400)
        text = str(body.get("text") or "").strip()
        if not text:
            return JSONResponse({"ok": False, "error": "text required"}, status_code=400)

        def _synth():
            t0 = time.perf_counter()
            if body.get("localOnly") is True:
                data, mime, provider, err = voice_turn.speech_audio_bytes(text, local_only=True)
            else:
                data, mime, provider, err = voice_turn.speech_audio_bytes(text)
            latency_ms = (time.perf_counter() - t0) * 1000.0
            _record_voice_analytics(
                "voice_tts",
                provider or "unknown",
                latency_ms,
                status="ok" if data is not None else "error",
            )
            return data, mime, provider, err

        data, mime, provider, err = await anyio.to_thread.run_sync(_synth)
        if data is None:
            return JSONResponse({"ok": False, "error": err or "Speech unavailable"}, status_code=503)
        return Response(
            content=data,
            media_type=mime,
            headers={"X-KALKI-TTS-Provider": provider, "Cache-Control": "no-store"},
        )

    @app.post("/api/voice/transcribe")
    async def voice_transcribe_route(request: Request) -> Response:
        raw = await request.body()
        if len(raw) > MAX_BODY_BYTES:
            return JSONResponse({"ok": False, "error": "request too large"}, status_code=413)
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "object required"}, status_code=400)

        def _run_stt():
            # Start the local voice worker while speech is transcribed.
            with contextlib.suppress(Exception):
                legacy_server.warm_tts_voice()
            t0 = time.perf_counter()
            payload, code = voice_turn.transcribe_route(body)
            latency_ms = (time.perf_counter() - t0) * 1000.0
            if code == 200:
                provider = str(payload.get("engine") or payload.get("provider") or "unknown")
                _record_voice_analytics(
                    "voice_stt",
                    provider,
                    latency_ms,
                    status="ok" if payload.get("ok") else "error",
                )
            return payload, code

        payload, code = await anyio.to_thread.run_sync(_run_stt)
        return JSONResponse(payload, status_code=code)

    @app.post("/api/voice/speak")
    async def voice_speak_route(request: Request) -> Response:
        raw = await request.body()
        if len(raw) > 32_768:
            return JSONResponse({"ok": False, "error": "request too large"}, status_code=413)
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "object required"}, status_code=400)

        def _run_tts():
            t0 = time.perf_counter()
            payload, code = voice_turn.speak_route(body)
            latency_ms = (time.perf_counter() - t0) * 1000.0
            if code == 200:
                provider = str(payload.get("provider") or "unknown")
                _record_voice_analytics(
                    "voice_tts",
                    provider,
                    latency_ms,
                    status="ok" if payload.get("ok") else "error",
                )
            return payload, code

        payload, code = await anyio.to_thread.run_sync(_run_tts)
        return JSONResponse(payload, status_code=code)

    @app.get("/api/guide/state")
    async def guide_state_route() -> Dict[str, Any]:
        import screen_guide
        return screen_guide.guide.state()

    @app.post("/api/guide/start")
    async def guide_start_route(request: Request) -> Response:
        import vision
        if not vision.vision_allowed():
            return JSONResponse({"ok": False, "error": vision.PLAN_NOTICE, "code": "PLAN_REQUIRED"}, status_code=403)
        import screen_guide
        raw = await request.body()
        if len(raw) > 32_768:
            return JSONResponse({"ok": False, "error": "request too large"}, status_code=413)
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "object required"}, status_code=400)
        goal = str(body.get("goal") or "").strip()
        if not goal:
            return JSONResponse({"ok": False, "error": "goal required"}, status_code=400)
        bounds = body.get("displayBounds") if isinstance(body.get("displayBounds"), dict) else None
        snap = await anyio.to_thread.run_sync(
            lambda: screen_guide.guide.start(
                goal,
                display_bounds=bounds,
                blocking=bool(body.get("blocking", False)),
                auto_run=bool(body.get("autoRun", False)),
            )
        )
        return JSONResponse({"ok": True, **snap})

    @app.post("/api/guide/auto_run")
    async def guide_auto_run_route(request: Request) -> Response:
        import screen_guide
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        enabled = bool(body.get("enabled", True)) if isinstance(body, dict) else True
        snap = await anyio.to_thread.run_sync(lambda: screen_guide.guide.set_auto_run(enabled))
        return JSONResponse({"ok": True, **snap})

    @app.post("/api/guide/next")
    async def guide_next_route(request: Request) -> Response:
        import screen_guide
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            body = {}
        reason = str(body.get("reason") or "manual")
        bounds = body.get("displayBounds") if isinstance(body.get("displayBounds"), dict) else None
        snap = await anyio.to_thread.run_sync(
            lambda: screen_guide.guide.advance(reason=reason, display_bounds=bounds, blocking=bool(body.get("blocking", False)))
        )
        return JSONResponse({"ok": True, **snap})

    @app.post("/api/guide/stop")
    async def guide_stop_route() -> Dict[str, Any]:
        import screen_guide
        return {"ok": True, **screen_guide.guide.stop(reason="user")}

    @app.post("/api/guide/click_step")
    async def guide_click_step_route(request: Request) -> Response:
        import screen_guide
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        bounds = body.get("displayBounds") if isinstance(body, dict) and isinstance(body.get("displayBounds"), dict) else None
        snap = await anyio.to_thread.run_sync(lambda: screen_guide.guide.click_current_step(display_bounds=bounds))
        return JSONResponse(snap, status_code=200 if snap.get("ok") else 400)

    @app.post("/api/guide/resume")
    async def guide_resume_route(request: Request) -> Response:
        import screen_guide
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        bounds = body.get("displayBounds") if isinstance(body, dict) and isinstance(body.get("displayBounds"), dict) else None
        snap = await anyio.to_thread.run_sync(lambda: screen_guide.guide.resume_paused(display_bounds=bounds))
        return JSONResponse(snap, status_code=200 if snap.get("ok") else 400)

    @app.post("/api/guide/overlay_state")
    async def guide_overlay_state_route(request: Request) -> Response:
        import control_guard
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "object required"}, status_code=400)
        notch_rect = body.get("notch") if isinstance(body.get("notch"), dict) else None
        pet_rect = body.get("pet") if isinstance(body.get("pet"), dict) else None
        control_guard.guard.set_overlay_rects(notch=notch_rect, pet=pet_rect)
        return JSONResponse({"ok": True})

    @app.post("/api/guide/overlay_ack")
    async def guide_overlay_ack_route(request: Request) -> Response:
        import control_guard
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "object required"}, status_code=400)
        hide_id = str(body.get("hideId") or "")
        acked = control_guard.guard.ack_overlay_hide(hide_id, ok=bool(body.get("ok", True)))
        return JSONResponse({"ok": acked})

    @app.get("/api/guide/numbers/state")
    async def guide_numbers_state_route() -> Dict[str, Any]:
        import uia_map
        return uia_map.numbers_mgr.state()

    @app.post("/api/guide/numbers/show")
    async def guide_numbers_show_route(request: Request) -> Response:
        import uia_map
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        bounds = body.get("displayBounds") if isinstance(body, dict) and isinstance(body.get("displayBounds"), dict) else None
        snap = await anyio.to_thread.run_sync(lambda: uia_map.numbers_mgr.show(display_bounds=bounds))
        return JSONResponse({"ok": True, **snap})

    @app.post("/api/guide/numbers/hide")
    async def guide_numbers_hide_route() -> Dict[str, Any]:
        import uia_map
        return {"ok": True, **uia_map.numbers_mgr.hide()}

    @app.post("/api/guide/numbers/click")
    async def guide_numbers_click_route(request: Request) -> Response:
        import uia_map
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        num = int(body.get("number") or 0) if isinstance(body, dict) else 0
        if num <= 0:
            return JSONResponse({"ok": False, "error": "Valid number 1..48 required."}, status_code=400)
        res = await anyio.to_thread.run_sync(lambda: uia_map.numbers_mgr.click_number(num))
        return JSONResponse(res, status_code=200 if res.get("ok") else 400)

    @app.get("/api/live/state")
    async def live_state_route() -> Dict[str, Any]:
        import live_session
        return live_session.live_copilot.state()

    @app.post("/api/live/start")
    async def live_start_route(request: Request) -> Response:
        import vision
        if not vision.vision_allowed():
            return JSONResponse({"ok": False, "error": vision.PLAN_NOTICE, "code": "PLAN_REQUIRED"}, status_code=403)
        import live_session
        try:
            body = await request.json()
        except ValueError:
            return JSONResponse({"ok": False, "error": "Valid JSON required."}, status_code=400)
        if not isinstance(body, dict) or any(
            not isinstance(body.get(key), bool) for key in ("mic", "screen")
        ):
            return JSONResponse({"ok": False, "error": "Explicit microphone and screen choices required."}, status_code=400)
        res = await anyio.to_thread.run_sync(
            lambda: live_session.live_copilot.start(
                modality=str(body.get("modality") or "AUDIO"),
                screen=bool(body.get("screen", False)),
                mic=bool(body.get("mic", True)),
            )
        )
        return JSONResponse(res, status_code=200 if res.get("ok") else 400)

    @app.post("/api/live/stop")
    async def live_stop_route() -> Dict[str, Any]:
        import live_session
        return await anyio.to_thread.run_sync(live_session.live_copilot.stop)

    @app.post("/api/live/barge-in")
    async def live_barge_in_route() -> Dict[str, Any]:
        import live_session
        return await anyio.to_thread.run_sync(live_session.live_copilot.handle_barge_in)

    @app.post("/api/live/text")
    async def live_text_route(request: Request) -> Response:
        import live_session
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        txt = str((body or {}).get("text") or "").strip() if isinstance(body, dict) else ""
        if not txt:
            return JSONResponse({"ok": False, "error": "text required"}, status_code=400)
        res = await anyio.to_thread.run_sync(lambda: live_session.live_copilot.send_text(txt))
        return JSONResponse(res, status_code=200 if res.get("ok") else 400)

    @app.post("/api/live/audio")
    async def live_audio_route(request: Request) -> Response:
        import base64
        import live_session
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        b64 = str((body or {}).get("audio") or "") if isinstance(body, dict) else ""
        if not b64:
            return JSONResponse({"ok": False, "error": "audio base64 required"}, status_code=400)
        try:
            pcm = base64.b64decode(b64)
        except Exception:
            return JSONResponse({"ok": False, "error": "invalid base64 audio"}, status_code=400)
        ok = live_session.live_copilot.feed_audio_pcm16(pcm)
        return JSONResponse({"ok": ok}, status_code=200 if ok else 409)

    @app.post("/api/live/screen")
    async def live_screen_route(request: Request) -> Response:
        import base64
        import live_session
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        b64 = str((body or {}).get("image") or "") if isinstance(body, dict) else ""
        if not b64:
            return JSONResponse({"ok": False, "error": "image base64 required"}, status_code=400)
        try:
            jpeg = base64.b64decode(b64)
        except Exception:
            return JSONResponse({"ok": False, "error": "invalid base64 image"}, status_code=400)
        ok = live_session.live_copilot.feed_screen_frame(jpeg)
        return JSONResponse({"ok": ok}, status_code=200 if ok else 429)

    @app.get("/api/system/foreground_rect")
    async def system_foreground_rect_route() -> Dict[str, Any]:
        import media_mod
        return await anyio.to_thread.run_sync(media_mod.foreground_window_rect)

    @app.post("/api/pet/react")
    async def pet_react_route(request: Request) -> Response:
        import persona
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        is_obj = isinstance(body, dict)
        try:
            hits = int(body.get("hits", 1) or 1) if is_obj else 1
        except Exception:
            hits = 1
        action = str(body.get("action") or "hit") if is_obj else "hit"
        threshold = None
        if is_obj and "threshold" in body:
            try:
                threshold = max(5, min(10, int(body.get("threshold") or 6)))
            except Exception:
                threshold = 6
        armed = bool(body.get("armed")) if (is_obj and "armed" in body) else None
        res = persona.pet_poke_reply(
            legacy_server.config, hits=hits, action=action, threshold=threshold, armed=armed
        )
        return JSONResponse(res)

    @app.post("/api/security/check_link")
    async def security_check_link_route(request: Request) -> Response:
        import webscan
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        url = str(body.get("url") or "").strip() if isinstance(body, dict) else ""
        if not url:
            return JSONResponse({"ok": False, "error": "url required"}, status_code=400)
        res = await anyio.to_thread.run_sync(webscan.check_link_safety, url)
        return JSONResponse(res, status_code=200 if res.get("ok") else 400)

    @app.post("/api/music/volume")
    async def music_volume_route(request: Request) -> Response:
        import orchestrator
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        try:
            vol = int(body.get("volume", 85)) if isinstance(body, dict) else 85
        except (TypeError, ValueError):
            return JSONResponse({"ok": False, "error": "volume must be numeric"}, status_code=400)
        return JSONResponse(orchestrator.set_music_volume(vol))

    @app.get("/api/music/stream")
    async def music_stream_route(videoId: str = "", trackId: str = "", request: Request = None) -> Response:  # type: ignore[assignment]
        import urllib.request as _urlreq
        import urllib.error as _urlerr
        import orchestrator

        info = await anyio.to_thread.run_sync(
            lambda: orchestrator.resolve_audio_stream_info(video_id=videoId, track_id=trackId)
        )
        if not info:
            return JSONResponse({"ok": False, "error": "No stream available"}, status_code=404)

        rng = request.headers.get("range") if request else None
        local_path = str(info.get("localPath") or "").strip()
        if local_path:
            if not os.path.isfile(local_path):
                _log.warning("offline audio file missing: %s", local_path)
                return JSONResponse({"ok": False, "error": "Offline audio track not found"}, status_code=404)
            try:
                file_size = os.path.getsize(local_path)
            except OSError as exc:
                _log.warning("offline audio stat failed (%s): %s", local_path, exc)
                return JSONResponse({"ok": False, "error": "Offline audio track unreadable"}, status_code=404)

            media_type = str(info.get("mime") or "audio/mpeg")
            if rng:
                valid, start, end = _parse_byte_range(rng, file_size)
                if not valid:
                    return Response(
                        status_code=416,
                        headers={"Content-Range": f"bytes */{file_size}", "Accept-Ranges": "bytes"},
                    )
                length = end - start + 1
                status_code = 206
                resp_headers = {
                    "Cache-Control": "no-store",
                    "Accept-Ranges": "bytes",
                    "Content-Range": f"bytes {start}-{end}/{file_size}",
                    "Content-Length": str(length),
                }
            else:
                start = 0
                length = file_size
                status_code = 200
                resp_headers = {
                    "Cache-Control": "no-store",
                    "Accept-Ranges": "bytes",
                    "Content-Length": str(file_size),
                }

            def _iter_local_bytes():
                try:
                    with open(local_path, "rb") as fh:
                        fh.seek(start)
                        remaining = length
                        while remaining > 0:
                            chunk = fh.read(min(32768, remaining))
                            if not chunk:
                                break
                            remaining -= len(chunk)
                            yield chunk
                except OSError as exc:
                    _log.warning("offline audio stream read failed (%s): %s", local_path, exc)

            return StreamingResponse(_iter_local_bytes(), status_code=status_code, media_type=media_type, headers=resp_headers)

        if not info.get("url"):
            return JSONResponse({"ok": False, "error": "No stream available"}, status_code=404)

        target_url = info["url"]
        req_headers = dict(info.get("headers") or {})
        req_headers.setdefault("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)")
        if rng:
            req_headers["Range"] = rng

        try:
            upstream = await anyio.to_thread.run_sync(
                lambda: _urlreq.urlopen(_urlreq.Request(target_url, headers=req_headers), timeout=15)
            )
        except (_urlerr.HTTPError, _urlerr.URLError, OSError) as exc:
            _log.warning("audio stream upstream failed (%s): %s", target_url, exc)
            # Fallback to curated radio stream if remote URL rejects/expires
            fb = orchestrator.BUILTIN_AUDIO_FALLBACKS[0]
            try:
                upstream = await anyio.to_thread.run_sync(
                    lambda: _urlreq.urlopen(_urlreq.Request(fb["url"], headers={"User-Agent": "KALKI-Desktop/2.0"}), timeout=12)
                )
            except Exception as fb_exc:
                _log.warning("audio stream fallback failed: %s", fb_exc)
                return JSONResponse({"ok": False, "error": f"Audio stream failed: {exc} / {fb_exc}"}, status_code=502)

        resp_headers = {"Cache-Control": "no-store", "Accept-Ranges": "bytes"}
        for hdr in ("Content-Range", "Content-Length"):
            val = upstream.headers.get(hdr)
            if val:
                resp_headers[hdr] = val
        media_type = upstream.headers.get("Content-Type") or info.get("mime") or "audio/mpeg"
        status_code = getattr(upstream, "status", 200) or 200

        def _iter_bytes():
            try:
                while True:
                    chunk = upstream.read(32768)
                    if not chunk:
                        break
                    yield chunk
            finally:
                try:
                    upstream.close()
                except Exception as exc:
                    _ = exc

        return StreamingResponse(_iter_bytes(), status_code=status_code, media_type=media_type, headers=resp_headers)

    @app.get("/api/system/volume")
    async def system_volume_get() -> Dict[str, Any]:
        details_fn = getattr(legacy_server, "get_volume_details", None)
        if callable(details_fn):
            info = await anyio.to_thread.run_sync(details_fn)
            return {"ok": True, **info}
        lvl = await anyio.to_thread.run_sync(legacy_server.get_volume)
        muted = await anyio.to_thread.run_sync(legacy_server.get_mute)
        return {
            "ok": True,
            "level": lvl,
            "muted": muted,
            "supported": bool(legacy_server.PYCAW_OK and lvl is not None),
            "backend": "pycaw" if legacy_server.PYCAW_OK else "",
            "reason": "" if (legacy_server.PYCAW_OK and lvl is not None) else "No active Windows speaker endpoint found.",
        }

    @app.post("/api/system/volume")
    async def system_volume_set(request: Request) -> Response:
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        before = await anyio.to_thread.run_sync(legacy_server._volume_snapshot)
        if isinstance(body, dict) and ("muted" in body or "mute" in body):
            mute_val = body["muted"] if "muted" in body else body["mute"]
            ok = await anyio.to_thread.run_sync(legacy_server.set_mute, bool(mute_val))
            if ok:
                legacy_server._offer_volume_undo(before, "Muted the PC" if mute_val else "Unmuted the PC")
            return JSONResponse({"ok": ok, "muted": legacy_server.get_mute(), "level": legacy_server.get_volume()})
        try:
            level = max(0, min(100, int((body or {}).get("level", 50))))
        except (TypeError, ValueError):
            return JSONResponse({"ok": False, "error": "level must be 0..100"}, status_code=400)
        ok = await anyio.to_thread.run_sync(legacy_server.set_volume, level)
        if ok:
            legacy_server._offer_volume_undo(before, f"Set the volume to {level}%")
        cur = await anyio.to_thread.run_sync(legacy_server.get_volume)
        muted = await anyio.to_thread.run_sync(legacy_server.get_mute)
        return JSONResponse({"ok": ok, "level": cur if cur is not None else level, "muted": muted}, status_code=200 if ok else 500)

    @app.get("/api/system/brightness")
    async def system_brightness_get() -> Dict[str, Any]:
        level = await anyio.to_thread.run_sync(legacy_server.get_brightness)
        info = await anyio.to_thread.run_sync(legacy_server.get_brightness_details)
        if level is not None:
            info = {**info, "supported": True, "level": level}
        return {"ok": bool(info.get("supported")), **info}

    @app.post("/api/system/brightness")
    async def system_brightness_set(request: Request) -> Response:
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        try:
            level = max(0, min(100, int((body or {}).get("level", 50))))
        except (TypeError, ValueError):
            return JSONResponse({"ok": False, "error": "level must be 0..100"}, status_code=400)
        before = await anyio.to_thread.run_sync(legacy_server.get_brightness)
        ok, msg = await anyio.to_thread.run_sync(legacy_server.set_brightness, level)
        if ok:
            legacy_server._offer_brightness_undo(before, f"Set the brightness to {level}%")
        return JSONResponse({"ok": ok, "level": level, "message": msg}, status_code=200 if ok else 400)

    @app.get("/api/system/capabilities")
    async def system_capabilities(request: Request) -> JSONResponse:
        if not runtime_security.token_matches(_extract_token(request.headers)):
            return JSONResponse({"ok": False, "error": "unauthorized"}, status_code=401)
        data = await anyio.to_thread.run_sync(legacy_server.get_system_capabilities)
        return JSONResponse(data)

    @app.get("/api/system/bluetooth")
    async def system_bluetooth_get(request: Request) -> JSONResponse:
        if not runtime_security.token_matches(_extract_token(request.headers)):
            return JSONResponse({"ok": False, "error": "unauthorized"}, status_code=401)
        data = await anyio.to_thread.run_sync(legacy_server.get_radios_status)
        return JSONResponse({"ok": True, **data})

    @app.post("/api/system/bluetooth")
    async def system_bluetooth_set(request: Request) -> JSONResponse:
        if not runtime_security.token_matches(_extract_token(request.headers)):
            return JSONResponse({"ok": False, "error": "unauthorized"}, status_code=401)
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict) or "enabled" not in body:
            return JSONResponse({"ok": False, "error": "enabled boolean required"}, status_code=400)
        before = (await anyio.to_thread.run_sync(legacy_server.get_radios_status)).get("bluetoothOn")
        ok, msg = await anyio.to_thread.run_sync(legacy_server.set_bluetooth_enabled, bool(body["enabled"]))
        if ok and before is not None and bool(before) != bool(body["enabled"]):
            legacy_server._offer_bluetooth_undo(before, f"Turned Bluetooth {'on' if body['enabled'] else 'off'}")
        radios = await anyio.to_thread.run_sync(legacy_server.get_radios_status)
        return JSONResponse({"ok": ok, "message": msg, **radios}, status_code=200 if ok else 400)

    @app.post("/api/system/power")
    async def system_power_action(request: Request) -> JSONResponse:
        if not runtime_security.token_matches(_extract_token(request.headers)):
            return JSONResponse({"ok": False, "error": "unauthorized"}, status_code=401)
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict) or body.get("confirmed") is not True:
            return JSONResponse({"ok": False, "error": "Explicit confirmed: true required."}, status_code=400)
        act = str(body.get("action") or "").strip().lower()
        if act == "lock":
            initiated, win_err, msg = await anyio.to_thread.run_sync(legacy_server.lock_workstation_native)
            return JSONResponse({"ok": initiated, "action": "lock", "winError": win_err, "message": msg}, status_code=200 if initiated else 500)
        if act == "sleep":
            ok, msg = await anyio.to_thread.run_sync(legacy_server.sleep_workstation_native)
            return JSONResponse({"ok": ok, "action": "sleep", "message": msg}, status_code=200 if ok else 500)
        return JSONResponse({"ok": False, "error": "Unsupported power action (use 'lock' or 'sleep')."}, status_code=400)

    @app.post("/api/system/lock_workstation")
    async def system_lock_workstation(request: Request) -> Response:
        if not runtime_security.token_matches(_extract_token(request.headers)):
            return JSONResponse({"ok": False, "initiated": False, "error": "unauthorized"}, status_code=401)
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict) or body.get("confirmed") is not True or body.get("source") != "companion_rage":
            return JSONResponse({"ok": False, "initiated": False, "error": "Explicit confirmed companion_rage source required."}, status_code=400)
        initiated, win_error, message = await anyio.to_thread.run_sync(legacy_server.lock_workstation_native)
        return JSONResponse(
            {"ok": initiated, "initiated": initiated, "winError": win_error, "error": "" if initiated else message},
            status_code=200 if initiated else 500,
        )

    @app.post("/api/greeting/startup")
    async def api_greeting_startup(request: Request) -> JSONResponse:
        if not runtime_security.token_matches(_extract_token(request.headers)):
            return JSONResponse({"ok": False, "error": "unauthorized"}, status_code=401)
        raw = await request.body()
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            body = {}
        reason = str(body.get("reason") or "boot")[:24]
        try:
            hidden_sec = float(body.get("hiddenSec") or 0.0)
        except Exception:
            hidden_sec = 0.0
        # Reopening the window greets (and in Savage mode, roasts) only when the user turned it on.
        if not getattr(legacy_server.config, "GREET_ON_START", True) or (
            reason == "reopen" and not getattr(legacy_server.config, "WELCOME_BACK_GREETING", False)
        ):
            return JSONResponse({"ok": True, "enabled": False, "shouldSpeak": False, "text": "", "reason": reason})
        with contextlib.suppress(Exception):
            legacy_server.warm_tts_voice(force=True)
        import persona as _persona
        import threads as _threads
        import cloud_ai as _cloud
        import orchestrator as _orchestrator

        def _greeting_context() -> str:
            parts: List[str] = []
            try:
                recent = _threads.list_threads(limit=2)
                titles = [str(t.get("title") or "").strip() for t in recent if str(t.get("title") or "").strip() and str(t.get("title") or "").lower() != "new conversation"]
                if titles:
                    parts.append("Recent: " + titles[0][:60])
            except Exception as exc:
                _log.debug("greeting context threads: %s", exc)
            try:
                import briefing as _briefing
                if reason == "boot" and getattr(legacy_server.config, "BRIEFING_ON_START", True) and _briefing.due_today():
                    # Never mark_spoken() here: reading context must not consume the user's daily briefing.
                    parts.append("First launch today")
            except Exception as exc:
                _log.debug("greeting context briefing: %s", exc)
            try:
                import tasks as _tasks
                from datetime import datetime as _dt
                open_tasks = _tasks.list_tasks(include_done=False)
                if open_tasks:
                    parts.append(f"{len(open_tasks)} open task{'s' if len(open_tasks) != 1 else ''}")
                now_dt = _dt.now()
                due_cnt = 0
                next_rem = None
                for rem in _tasks.list_reminders(include_fired=False):
                    try:
                        due_dt = _dt.fromisoformat(str(rem.get("due") or ""))
                    except Exception:
                        continue
                    if due_dt <= now_dt:
                        due_cnt += 1
                    elif due_dt.date() == now_dt.date() and next_rem is None:
                        next_rem = rem
                if due_cnt:
                    parts.append(f"{due_cnt} due reminder{'s' if due_cnt != 1 else ''}")
                elif next_rem and next_rem.get("text"):
                    parts.append(f"Next reminder: {str(next_rem['text'])[:45]}")
            except Exception as exc:
                _log.debug("greeting context tasks/reminders: %s", exc)
            try:
                cached_events = legacy_server.STATE.get("cached_today_events") or []
                if isinstance(cached_events, list) and cached_events:
                    ev0 = cached_events[0]
                    if isinstance(ev0, dict):
                        ev_name = str(ev0.get("summary") or ev0.get("title") or "").strip()
                        ev_when = str(ev0.get("when") or "").strip()
                        if ev_name:
                            parts.append(f"Next event: {ev_name[:50]}" + (f" ({ev_when})" if ev_when else ""))
            except Exception as exc:
                _log.debug("greeting context calendar: %s", exc)
            try:
                now_ts = time.time()
                w_line = legacy_server.STATE.get("cached_weather")
                w_ts = float(legacy_server.STATE.get("cached_weather_ts") or 0.0)
                if w_line and (now_ts - w_ts) < 1800.0:
                    parts.append(f"Weather: {str(w_line)[:60]}")
                elif (now_ts - w_ts) >= 300.0:
                    city = str(getattr(legacy_server.config, "OWNER_CITY", "") or "").strip()
                    if city and city != "YourCity":
                        w_box: List[Optional[str]] = []

                        def _fetch_w() -> None:
                            try:
                                w_box.append(legacy_server.fetch_weather_line(timeout=1.0, location=city))
                            except Exception:
                                w_box.append(None)

                        wt = threading.Thread(target=_fetch_w, daemon=True, name="greeting-weather")
                        wt.start()
                        wt.join(timeout=0.5)
                        legacy_server.STATE["cached_weather_ts"] = now_ts
                        if w_box and w_box[0]:
                            legacy_server.STATE["cached_weather"] = w_box[0]
                            parts.append(f"Weather: {str(w_box[0])[:60]}")
            except Exception as exc:
                _log.debug("greeting context weather: %s", exc)
            try:
                mem = legacy_server.get_memory_prompt("preferences projects goals", allow_network=False)
                if mem:
                    parts.append(mem.replace("\n", " ")[:180])
            except Exception as exc:
                _log.debug("greeting context memory: %s", exc)
            return " | ".join(parts)

        def _valid_key(attr: str) -> str:
            val = str(getattr(legacy_server.config, attr, "") or "").strip()
            if not val or val.upper().startswith(("PASTE_", "YOUR_")):
                return ""
            return val

        def _fast_ai_greeting(prompt_txt: str) -> str | None:
            import urllib.request
            msgs = [{"role": "user", "content": prompt_txt}]
            gkey = _valid_key("GROQ_API_KEY")
            if gkey:
                try:
                    mdl = legacy_server._pick_groq_model(fast=True)
                    payload = json.dumps({"model": mdl, "messages": msgs, "max_tokens": 85, "temperature": 0.95}).encode("utf-8")
                    req = urllib.request.Request(
                        "https://api.groq.com/openai/v1/chat/completions",
                        data=payload,
                        headers={"Authorization": f"Bearer {gkey}", "Content-Type": "application/json", "User-Agent": "KALKI/2.0"},
                        method="POST",
                    )
                    with urllib.request.urlopen(req, timeout=2.8) as r:
                        data = json.loads(r.read().decode("utf-8"))
                        txt = str(data["choices"][0]["message"].get("content") or "").strip()
                        if txt:
                            return txt
                except Exception as exc:
                    _log.debug("groq ai greeting skipped: %s", exc)

            gem_key = _valid_key("GEMINI_API_KEY")
            if gem_key:
                try:
                    gem_body: Dict[str, Any] = {
                        "contents": [{"parts": [{"text": prompt_txt}]}],
                        "generationConfig": {"temperature": 0.95, "maxOutputTokens": 95},
                    }
                    if _persona.current(legacy_server.config) == "savage":
                        gem_body["safetySettings"] = [
                            {"category": "HARM_CATEGORY_HARASSMENT", "threshold": "BLOCK_NONE"},
                            {"category": "HARM_CATEGORY_SEXUALLY_EXPLICIT", "threshold": "BLOCK_NONE"},
                        ]
                    g_url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={urllib.parse.quote(gem_key)}"
                    req = urllib.request.Request(
                        g_url,
                        data=json.dumps(gem_body).encode("utf-8"),
                        headers={"Content-Type": "application/json", "User-Agent": "KALKI/2.0"},
                        method="POST",
                    )
                    with urllib.request.urlopen(req, timeout=2.8) as r:
                        g_data = json.loads(r.read().decode("utf-8"))
                        cands = g_data.get("candidates") or []
                        txt = "".join(
                            p.get("text", "") for p in ((cands[0].get("content") or {}).get("parts") or [])
                        ).strip() if cands else ""
                        if txt:
                            return txt
                except Exception as exc:
                    _log.debug("gemini ai greeting skipped: %s", exc)

            okey = _valid_key("OPENAI_API_KEY")
            if okey:
                try:
                    payload = json.dumps({"model": "gpt-4o-mini", "messages": msgs, "max_tokens": 85, "temperature": 0.95}).encode("utf-8")
                    req = urllib.request.Request(
                        "https://api.openai.com/v1/chat/completions",
                        data=payload,
                        headers={"Authorization": f"Bearer {okey}", "Content-Type": "application/json", "User-Agent": "KALKI/2.0"},
                        method="POST",
                    )
                    with urllib.request.urlopen(req, timeout=2.8) as r:
                        data = json.loads(r.read().decode("utf-8"))
                        txt = str(data["choices"][0]["message"].get("content") or "").strip()
                        if txt:
                            return txt
                except Exception as exc:
                    _log.debug("openai ai greeting skipped: %s", exc)

            if _cloud.configured():
                cloud_box: List[str] = []

                def _call_cloud() -> None:
                    try:
                        res_txt = str(_cloud.ask_chat(msgs, fast=True, max_tokens=85) or "").strip()
                        if res_txt:
                            cloud_box.append(res_txt)
                    except Exception as exc:
                        _log.debug("cloud ai greeting skipped: %s", exc)

                ct = threading.Thread(target=_call_cloud, daemon=True, name="greeting-cloud-ai")
                ct.start()
                ct.join(timeout=4.0)
                if cloud_box:
                    return cloud_box[0]
            return None

        ctx_hint = await anyio.to_thread.run_sync(_greeting_context)
        g = await anyio.to_thread.run_sync(
            lambda: _persona.startup_greeting(
                legacy_server.config,
                reason,
                hidden_sec,
                context_hint=ctx_hint,
                ai_fn=_fast_ai_greeting,
            )
        )
        enabled = bool(getattr(legacy_server.config, "GREET_ON_START", True))
        quiet = _orchestrator.is_quiet_now()
        should_speak = enabled and not quiet and bool(body.get("speak", True))
        legacy_server.events.publish("greeting", {"text": g["text"], "mood": g["mood"], "reason": g["reason"]})
        return JSONResponse({"ok": True, "enabled": enabled, "shouldSpeak": should_speak, **g})

    @app.post("/api/chat")
    async def chat_route(request: Request) -> Response:
        raw = await request.body()
        if len(raw) > MAX_BODY_BYTES:
            return JSONResponse({"ok": False, "error": "request too large"}, status_code=413)
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            body = {}
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "request body must be a JSON object"}, status_code=400)

        stream_req = bool(body.get("stream", False))
        if not stream_req:
            result_box: List[Any] = []
            done = threading.Event()

            def _sync_worker() -> None:
                try:
                    result_box.append(legacy_server.run_chat_turn(body, emit=None))
                except Exception as exc:
                    result_box.append(({"ok": False, "error": str(exc)}, 500))
                finally:
                    done.set()

            threading.Thread(target=_sync_worker, daemon=True, name="chat-turn").start()
            await anyio.to_thread.run_sync(done.wait)
            payload, code = result_box[0]
            return JSONResponse(payload, status_code=code)

        # Streaming: run the ENTIRE generator lifecycle on ONE dedicated OS thread so
        # threading.local state in tool_policy and _tool_cards never crosses threads.
        loop = asyncio.get_running_loop()
        q: asyncio.Queue = asyncio.Queue()
        cancel_event = threading.Event()

        def _emit(frame: Dict[str, Any]) -> None:
            chunk = f"data: {json.dumps(frame)}\n\n".encode("utf-8")
            loop.call_soon_threadsafe(q.put_nowait, ("chunk", chunk))

        def _stream_worker() -> None:
            try:
                res = legacy_server.run_chat_turn(body, emit=_emit, cancel_event=cancel_event)
                if res is not None:
                    payload, code = res
                    loop.call_soon_threadsafe(q.put_nowait, ("early", (payload, code)))
            except Exception as exc:
                loop.call_soon_threadsafe(q.put_nowait, ("early", ({"ok": False, "error": str(exc)}, 500)))
            finally:
                loop.call_soon_threadsafe(q.put_nowait, ("eof", None))

        threading.Thread(target=_stream_worker, daemon=True, name="chat-stream").start()

        first_kind, first_val = await q.get()
        if first_kind == "early":
            payload, code = first_val
            return JSONResponse(payload, status_code=code)
        if first_kind == "eof":
            return JSONResponse({"ok": True, "reply": ""})

        async def _sse_gen():
            try:
                yield first_val
                while True:
                    if await request.is_disconnected():
                        cancel_event.set()
                        break
                    kind, val = await q.get()
                    if kind == "eof":
                        break
                    if kind == "early":
                        payload, _ = val
                        yield f"data: {json.dumps(payload)}\n\n".encode("utf-8")
                        break
                    if kind == "chunk":
                        yield val
            finally:
                cancel_event.set()

        return StreamingResponse(
            _sse_gen(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache"},
        )

    @app.websocket("/ws/events")
    async def ws_events(websocket: WebSocket) -> None:
        port = _request_port(websocket.scope)
        if (
            not _host_allowed(websocket.headers, port)
            or not _origin_allowed(websocket.headers, port)
            or not runtime_security.token_matches(_websocket_token(websocket))
        ):
            await websocket.close(code=1008)
            return

        await websocket.accept()
        loop = asyncio.get_running_loop()
        legacy_server.events.start_status_loop(
            lambda: legacy_server.build_status_payload(None, False, False)
        )
        sub_id, q = legacy_server.events.subscribe(loop)
        try:
            initial = await anyio.to_thread.run_sync(legacy_server.build_status_payload, None, False, False)
            await websocket.send_json({"type": "status", "data": initial, "ts": time.time()})

            async def _writer() -> None:
                while True:
                    event = await q.get()
                    await websocket.send_json(event)

            async def _reader() -> None:
                while True:
                    raw_msg = await websocket.receive_text()
                    try:
                        msg = json.loads(raw_msg) if raw_msg else {}
                    except Exception:
                        msg = {"type": raw_msg}
                    mtype = msg.get("type") if isinstance(msg, dict) else ""
                    if mtype == "ping":
                        await websocket.send_json({"type": "pong", "ts": time.time()})
                    elif mtype == "ack_wake":
                        with legacy_server._state_lock:
                            legacy_server.STATE["wake_pending"] = False
                    elif mtype == "refresh":
                        snap = await anyio.to_thread.run_sync(legacy_server.build_status_payload, None, False, False)
                        await websocket.send_json({"type": "status", "data": snap, "ts": time.time()})

            writer_task = asyncio.create_task(_writer())
            reader_task = asyncio.create_task(_reader())
            done, pending = await asyncio.wait(
                [writer_task, reader_task],
                return_when=asyncio.FIRST_COMPLETED,
            )
            for task in pending:
                task.cancel()
            for task in done:
                exc = task.exception()
                if exc and not isinstance(exc, WebSocketDisconnect):
                    raise exc
        except WebSocketDisconnect:
            return
        finally:
            legacy_server.events.unsubscribe(sub_id)

    @app.websocket("/ws/voice")
    async def ws_voice(websocket: WebSocket) -> None:
        port = _request_port(websocket.scope)
        if (
            not _host_allowed(websocket.headers, port)
            or not _origin_allowed(websocket.headers, port)
            or not runtime_security.token_matches(_websocket_token(websocket))
        ):
            await websocket.close(code=1008)
            return

        await websocket.accept()
        loop = asyncio.get_running_loop()
        active_cancel: threading.Event | None = None
        try:
            await websocket.send_json({"type": "ready", "ts": time.time()})
            while True:
                raw_msg = await websocket.receive_text()
                try:
                    msg = json.loads(raw_msg)
                except Exception:
                    await websocket.send_json({"type": "error", "data": {"error": "invalid json"}})
                    continue
                if not isinstance(msg, dict):
                    await websocket.send_json({"type": "error", "data": {"error": "object required"}})
                    continue

                mtype = msg.get("type") or "turn"
                if mtype == "ping":
                    await websocket.send_json({"type": "pong", "ts": time.time()})
                    continue
                if mtype == "stop":
                    if active_cancel is not None:
                        active_cancel.set()
                    stopped = await anyio.to_thread.run_sync(legacy_server.stop_speaking)
                    await websocket.send_json({"type": "stopped", "data": {"ok": stopped}})
                    continue
                if mtype != "turn":
                    await websocket.send_json({"type": "error", "data": {"error": f"unknown message type: {mtype}"}})
                    continue

                turn_body = dict(msg)
                turn_body.setdefault("stream", True)
                turn_body.setdefault("voiceMode", True)
                if "messages" not in turn_body and msg.get("text"):
                    turn_body["messages"] = [{"role": "user", "content": str(msg["text"])}]
                if "source" not in turn_body:
                    turn_body["source"] = "voice-mode"

                q: asyncio.Queue = asyncio.Queue()
                cancel_event = threading.Event()
                active_cancel = cancel_event

                def _emit_ws(frame: Dict[str, Any]) -> None:
                    if "tool" in frame:
                        ev = {"type": "tool", "data": frame["tool"]}
                    elif frame.get("done"):
                        ev = {"type": "done", "data": frame}
                    else:
                        ev = {"type": "token", "data": frame}
                    loop.call_soon_threadsafe(q.put_nowait, ("event", ev))

                def _voice_worker() -> None:
                    try:
                        res = legacy_server.run_chat_turn(turn_body, emit=_emit_ws, cancel_event=cancel_event)
                        if res is not None and not cancel_event.is_set():
                            payload, code = res
                            if code >= 400 or payload.get("ok") is False:
                                loop.call_soon_threadsafe(q.put_nowait, ("event", {"type": "error", "data": payload}))
                            else:
                                loop.call_soon_threadsafe(q.put_nowait, ("event", {"type": "done", "data": payload}))
                    except Exception as exc:
                        if not cancel_event.is_set():
                            loop.call_soon_threadsafe(q.put_nowait, ("event", {"type": "error", "data": {"error": str(exc)}}))
                    finally:
                        loop.call_soon_threadsafe(q.put_nowait, ("eof", None))

                threading.Thread(target=_voice_worker, daemon=True, name="ws-voice-turn").start()
                r_task = asyncio.create_task(websocket.receive_text())
                try:
                    while True:
                        q_task = asyncio.create_task(q.get())
                        done, _ = await asyncio.wait(
                            [q_task, r_task],
                            return_when=asyncio.FIRST_COMPLETED,
                        )
                        if q_task in done:
                            kind, val = q_task.result()
                            if kind == "eof":
                                break
                            await websocket.send_json(val)
                        else:
                            q_task.cancel()
                            ctrl_raw = r_task.result()
                            r_task = asyncio.create_task(websocket.receive_text())
                            try:
                                ctrl = json.loads(ctrl_raw)
                            except Exception:
                                ctrl = {}
                            if isinstance(ctrl, dict) and ctrl.get("type") == "stop":
                                cancel_event.set()
                                stopped = await anyio.to_thread.run_sync(legacy_server.stop_speaking)
                                await websocket.send_json({"type": "stopped", "data": {"ok": stopped}})
                                break
                            elif isinstance(ctrl, dict) and ctrl.get("type") == "ping":
                                await websocket.send_json({"type": "pong", "ts": time.time()})
                finally:
                    r_task.cancel()
                active_cancel = None
        except WebSocketDisconnect:
            if active_cancel is not None:
                active_cancel.set()
            return

    @app.websocket("/ws/live")
    async def ws_live(websocket: WebSocket) -> None:
        import base64
        import live_session

        port = _request_port(websocket.scope)
        if (
            not _host_allowed(websocket.headers, port)
            or not _origin_allowed(websocket.headers, port)
            or not runtime_security.token_matches(_websocket_token(websocket))
        ):
            await websocket.close(code=1008)
            return

        await websocket.accept()
        loop = asyncio.get_running_loop()
        q: asyncio.Queue = asyncio.Queue()
        unsub = live_session.live_copilot.register_audio_listener(loop, q)

        async def _pump_audio() -> None:
            while True:
                item = await q.get()
                await websocket.send_json(item)

        async def _recv_client() -> None:
            while True:
                raw_msg = await websocket.receive_text()
                try:
                    msg = json.loads(raw_msg)
                except Exception:
                    continue
                if not isinstance(msg, dict):
                    continue
                mtype = msg.get("type")
                if mtype == "audio" and isinstance(msg.get("data"), str):
                    try:
                        live_session.live_copilot.feed_audio_pcm16(base64.b64decode(msg["data"]))
                    except Exception:
                        pass
                elif mtype == "screen" and isinstance(msg.get("data"), str):
                    try:
                        live_session.live_copilot.feed_screen_frame(base64.b64decode(msg["data"]))
                    except Exception:
                        pass
                elif mtype == "text" and isinstance(msg.get("text"), str):
                    await anyio.to_thread.run_sync(lambda t=msg["text"]: live_session.live_copilot.send_text(t))
                elif mtype == "barge_in":
                    await anyio.to_thread.run_sync(live_session.live_copilot.handle_barge_in)
                elif mtype == "ping":
                    await websocket.send_json({"type": "pong", "ts": time.time()})

        pump_task = asyncio.create_task(_pump_audio())
        recv_task = asyncio.create_task(_recv_client())
        try:
            await websocket.send_json({"type": "ready", "state": live_session.live_copilot.state()})
            done, pending = await asyncio.wait(
                {pump_task, recv_task}, return_when=asyncio.FIRST_COMPLETED
            )
            for t in pending:
                t.cancel()
        except WebSocketDisconnect:
            return
        finally:
            unsub()
            pump_task.cancel()
            recv_task.cancel()

    routes_ecosystem.register_routes(app, legacy_server)

    @app.api_route("/{full_path:path}", methods=["GET", "POST", "PUT", "DELETE", "HEAD"])
    async def legacy_bridge(full_path: str, request: Request) -> Response:
        raw_body = await request.body()
        if len(raw_body) > MAX_BODY_BYTES:
            return JSONResponse({"ok": False, "error": "request too large"}, status_code=413)
        target = request.url.path or "/"
        if request.url.query:
            target = f"{target}?{request.url.query}"
        port = _request_port(request.scope)
        client_ip = _client_ip_from_scope(request.scope)
        hdrs = dict(request.headers)
        status, resp_headers, resp_body = await anyio.to_thread.run_sync(
            legacy_server.dispatch_legacy_http,
            request.method,
            target,
            hdrs,
            raw_body,
            client_ip,
            port,
        )
        response = Response(content=resp_body, status_code=status)
        for k, v in resp_headers:
            kl = k.lower()
            if kl in ("connection", "transfer-encoding", "keep-alive", "content-length"):
                continue
            response.headers.append(k, v)
        return response

    return app
