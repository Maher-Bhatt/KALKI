"""KALKI Live Copilot — bidirectional voice & screen session over Gemini Live API.

100% original KALKI implementation designed specifically for Windows desktop safety:
- Ephemeral token auth via `/api/desktop/ai/live-token` (Pro/Ultra hosted).
- 16 kHz mono PCM input, 260 ms server VAD, context window compression, session resumption.
- Barge-in increments an isolated `generation` counter and cancels pending playback/ControlGuard actions
  WITHOUT tearing down the WebSocket or clearing `sessionResumption.handle`.
- Deterministic pre-LLM local interception (`quick_actions` + safe `local_commands`) runs before
  streaming text/commands to Live AI.
- Single active modality per session (`AUDIO` by default with transcripts enabled, or explicit `TEXT`).
"""

from __future__ import annotations

import asyncio
import base64
from collections import deque
from dataclasses import dataclass, field
import json
import threading
import time
from typing import Any, Callable, Deque, Dict, List, Optional, Set, Tuple

import cloud_ai
import control_guard
import events
import quick_actions
import tool_policy

DEFAULT_LIVE_MODEL = "models/gemini-3.8-live"
FALLBACK_LIVE_MODELS = (
    DEFAULT_LIVE_MODEL,
    "models/gemini-2.5-flash-native-audio-preview-12-2025",
    "models/gemini-2.5-flash-native-audio-latest",
)
DIRECT_WS_BASE = (
    "wss://generativelanguage.googleapis.com/ws/"
    "google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent"
)
CONSTRAINED_WS_BASE = (
    "wss://generativelanguage.googleapis.com/ws/"
    "google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained"
)
VAD_SILENCE_MS = 260
VAD_PREFIX_PADDING_MS = 120
MAX_SEEN_CALL_IDS = 256
MAX_SCREEN_FPS = 1.0
MAX_SCREEN_FRAME_BYTES = 262_144

# Curated non-blocking tool declarations exposed during Live Copilot sessions.
LIVE_TOOL_DECLARATIONS: List[Dict[str, Any]] = [
    {
        "name": "click_screen_element",
        "description": "Find an interactive button/link/field on screen using UIA, WinRT OCR, or vision and highlight it for the user to click.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "target": {"type": "STRING", "description": "Button, link, tab, or field label to locate and click."},
                "goal": {"type": "STRING", "description": "Short reason for clicking this element."},
            },
            "required": ["target"],
        },
    },
    {
        "name": "show_numbers",
        "description": "Overlay numbered badges 1..48 on interactive UI elements in the foreground window so the user can say 'click N'.",
        "behavior": "NON_BLOCKING",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "hide_numbers",
        "description": "Dismiss the numbered UI badges overlay.",
        "behavior": "NON_BLOCKING",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "ocr_screen",
        "description": "Read visible screen text locally using Windows WinRT OCR.",
        "behavior": "NON_BLOCKING",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
]


@dataclass
class LiveState:
    active: bool = False
    phase: str = "off"  # off | connecting | listening | speaking | thinking | paused | error
    modality: str = "AUDIO"
    streaming_mic: bool = False
    streaming_screen: bool = False
    generation: int = 0
    model: str = DEFAULT_LIVE_MODEL
    transcript: str = ""
    reply_text: str = ""
    last_error: str = ""
    has_resumption: bool = False
    tools_run: int = 0
    history: List[Dict[str, str]] = field(default_factory=list)


def _valid_modality(raw: Optional[str]) -> str:
    return "TEXT" if str(raw or "").strip().upper() == "TEXT" else "AUDIO"


def build_setup_payload(
    *,
    model: str = DEFAULT_LIVE_MODEL,
    modality: str = "AUDIO",
    system_prompt: str = "",
    resumption_handle: str = "",
    voice_name: str = "Aoede",
) -> Dict[str, Any]:
    """Construct the Gemini 3.8 Live Bidi `setup` JSON frame."""
    mod = _valid_modality(modality)
    gen_cfg: Dict[str, Any] = {"responseModalities": [mod]}
    if mod == "AUDIO":
        gen_cfg["speechConfig"] = {
            "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}
        }

    setup: Dict[str, Any] = {
        "model": model if model.startswith("models/") else f"models/{model}",
        "generationConfig": gen_cfg,
        "realtimeInputConfig": {
            "automaticActivityDetection": {
                "disabled": False,
                "silenceDurationMs": VAD_SILENCE_MS,
                "prefixPaddingMs": VAD_PREFIX_PADDING_MS,
            }
        },
        "contextWindowCompression": {"slidingWindow": {}},
        "sessionResumption": {"handle": resumption_handle} if resumption_handle else {},
        "tools": [{"functionDeclarations": LIVE_TOOL_DECLARATIONS}],
    }
    if system_prompt.strip():
        setup["systemInstruction"] = {"parts": [{"text": system_prompt.strip()[:4000]}]}
    if mod == "AUDIO":
        setup["inputAudioTranscription"] = {}
        setup["outputAudioTranscription"] = {}
    return {"setup": setup}


class LiveCopilotSession:
    """Thread-safe controller bridging KALKI Desktop with Gemini 3.8 Live WebSocket."""

    def __init__(
        self,
        *,
        token_provider: Optional[Callable[[], Dict[str, Any]]] = None,
        local_handler: Optional[Callable[[str], Optional[Tuple[bool, str]]]] = None,
        tool_executor: Optional[Callable[[str, Dict[str, Any], threading.Event], Dict[str, Any]]] = None,
        on_audio_chunk: Optional[Callable[[bytes], None]] = None,
        on_audio_clear: Optional[Callable[[], None]] = None,
    ) -> None:
        self._lock = threading.RLock()
        self._state = LiveState()
        self._resumption_handle: str = ""
        self._seen_order: Deque[str] = deque(maxlen=MAX_SEEN_CALL_IDS)
        self._seen_set: Set[str] = set()
        self._cancel_event = threading.Event()
        self._stop_requested = threading.Event()
        self._reconnect_needed = False
        self._last_screen_at = 0.0

        self._token_provider = token_provider
        self._local_handler = local_handler
        self._tool_executor = tool_executor
        self._on_audio_chunk = on_audio_chunk
        self._on_audio_clear = on_audio_clear
        self._audio_listeners: List[Tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = []

        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._out_queue: Optional[asyncio.Queue] = None
        self._worker_thread: Optional[threading.Thread] = None

    def register_audio_listener(self, loop: asyncio.AbstractEventLoop, queue: asyncio.Queue) -> Callable[[], None]:
        entry = (loop, queue)
        with self._lock:
            self._audio_listeners.append(entry)

        def _unsub() -> None:
            with self._lock:
                if entry in self._audio_listeners:
                    self._audio_listeners.remove(entry)

        return _unsub

    def _emit_audio_event(self, payload: Dict[str, Any]) -> None:
        with self._lock:
            targets = list(self._audio_listeners)
        for loop, q in targets:
            if loop.is_closed():
                continue
            try:
                loop.call_soon_threadsafe(q.put_nowait, payload)
            except Exception:
                pass

    def state(self) -> Dict[str, Any]:
        with self._lock:
            s = self._state
            return {
                "active": s.active,
                "phase": s.phase,
                "modality": s.modality,
                "streamingMic": s.streaming_mic,
                "streamingScreen": s.streaming_screen,
                "generation": s.generation,
                "model": s.model,
                "transcript": s.transcript,
                "replyText": s.reply_text,
                "lastError": s.last_error,
                "hasResumption": bool(self._resumption_handle),
                "toolsRun": s.tools_run,
            }

    def _publish(self) -> Dict[str, Any]:
        snap = self.state()
        events.publish("live", snap)
        return snap

    def _resolve_connection_creds(self) -> Dict[str, Any]:
        if self._token_provider:
            return self._token_provider()
        # Hosted credentials are issued only after a server-side membership check.
        return cloud_ai.fetch_live_token()

    def _record_call_id(self, call_id: str) -> bool:
        """Return True if call_id is fresh; False if duplicate. Bounded LRU-FIFO eviction at MAX_SEEN_CALL_IDS."""
        if not call_id:
            return True
        with self._lock:
            if call_id in self._seen_set:
                return False
            if len(self._seen_order) == self._seen_order.maxlen:
                evicted = self._seen_order.popleft()
                self._seen_set.discard(evicted)
            self._seen_order.append(call_id)
            self._seen_set.add(call_id)
            return True

    def try_local_shortcut(self, text: str) -> Optional[str]:
        """Execute deterministic screen/control follow-ups before asking Live LLM."""
        raw = str(text or "").strip()
        if not raw:
            return None
        clean = raw.lower().strip(" .,!?")
        handler = self._local_handler or (
            lambda txt: quick_actions.handle_screen_and_followup_command(txt.lower().strip(" .,!?"), txt)
        )
        res = handler(raw)
        if res is None:
            return None
        ok, reply = res if isinstance(res, tuple) and len(res) >= 2 else (True, str(res))
        if ok:
            with self._lock:
                self._state.transcript = raw[:200]
                if reply:
                    self._state.reply_text = str(reply)[:400]
            self._publish()
            return str(reply or f"Done ({clean}).")
        return None

    def handle_barge_in(self) -> Dict[str, Any]:
        """Interrupt active speech/tool actions immediately WITHOUT dropping WS or clearing resumption_handle."""
        with self._lock:
            self._state.generation += 1
            self._cancel_event.set()
            self._cancel_event = threading.Event()
            if self._state.active:
                self._state.phase = "listening"
            gen = self._state.generation
        if self._on_audio_clear:
            try:
                self._on_audio_clear()
            except Exception:
                pass
        self._emit_audio_event({"type": "clear", "generation": gen})
        try:
            import tts_service
            tts_service.stop_speaking()
        except Exception:
            pass
        self._publish()
        return {"ok": True, "generation": gen, "hasResumption": bool(self._resumption_handle)}

    def start(
        self,
        *,
        modality: str = "AUDIO",
        screen: bool = False,
        mic: bool = True,
        connect_ws: bool = True,
    ) -> Dict[str, Any]:
        with self._lock:
            if self._state.active:
                if self._state.streaming_screen and not screen:
                    self._cancel_event.set()
                    self._cancel_event = threading.Event()
                    self._state.generation += 1
                self._state.streaming_screen = bool(screen)
                self._state.streaming_mic = bool(mic)
                return {"ok": True, **self._publish()}
            if self._worker_thread and self._worker_thread.is_alive():
                return {"ok": False, "error": "Previous session is closing. Try again in a moment."}
            creds = self._resolve_connection_creds()
            if not creds.get("ok"):
                err = str(creds.get("error") or "Could not start Live Copilot.")
                self._state.active = False
                self._state.phase = "error"
                self._state.last_error = err
                self._publish()
                return {"ok": False, "error": err, **self.state()}

            self._stop_requested.clear()
            self._cancel_event = threading.Event()
            self._reconnect_needed = False
            self._state.active = True
            self._state.transcript = ""
            self._state.reply_text = ""
            self._state.phase = "connecting" if connect_ws else "listening"
            self._state.modality = _valid_modality(modality)
            self._state.streaming_mic = bool(mic)
            self._state.streaming_screen = bool(screen)
            self._state.model = str(creds.get("model") or DEFAULT_LIVE_MODEL)
            self._state.last_error = ""
            snap = self._publish()

        if connect_ws:
            t = threading.Thread(target=self._run_ws_thread, args=(creds,), daemon=True, name="kalki-live-ws")
            self._worker_thread = t
            t.start()
        return {"ok": True, **snap}

    def stop(self) -> Dict[str, Any]:
        with self._lock:
            self._stop_requested.set()
            self._cancel_event.set()
            self._cancel_event = threading.Event()
            self._resumption_handle = ""
            self._state.generation += 1
            gen = self._state.generation
            self._state.active = False
            self._state.phase = "off"
            self._state.streaming_mic = False
            self._state.streaming_screen = False
            self._state.has_resumption = False
            self._reconnect_needed = False
            loop = self._loop
            q = self._out_queue
        if loop and q and not loop.is_closed():
            try:
                loop.call_soon_threadsafe(q.put_nowait, None)
            except Exception:
                pass
        if self._on_audio_clear:
            try:
                self._on_audio_clear()
            except Exception:
                pass
        self._emit_audio_event({"type": "clear", "generation": gen})
        return {"ok": True, **self._publish()}

    def _enqueue_frame(self, payload: Dict[str, Any]) -> bool:
        with self._lock:
            if not self._state.active or self._loop is None or self._out_queue is None or self._loop.is_closed():
                return False
            loop = self._loop
            q = self._out_queue
        try:
            loop.call_soon_threadsafe(q.put_nowait, payload)
            return True
        except Exception:
            return False

    def feed_audio_pcm16(self, pcm_bytes: bytes) -> bool:
        """Stream raw 16kHz mono PCM bytes to Live session."""
        if not pcm_bytes:
            return False
        with self._lock:
            if not self._state.active or not self._state.streaming_mic:
                return False
        encoded = base64.b64encode(pcm_bytes).decode("ascii")
        return self._enqueue_frame({
            "realtimeInput": {"audio": {"data": encoded, "mimeType": "audio/pcm;rate=16000"}}
        })

    def feed_screen_frame(self, jpeg_bytes: bytes, now: Optional[float] = None) -> bool:
        """Stream throttled (<= 1 FPS) JPEG screen frame while Live screen awareness is opted in."""
        if not jpeg_bytes or len(jpeg_bytes) > MAX_SCREEN_FRAME_BYTES:
            return False
        ts = time.monotonic() if now is None else now
        with self._lock:
            if not self._state.active or not self._state.streaming_screen:
                return False
            if ts - self._last_screen_at < (1.0 / MAX_SCREEN_FPS):
                return False
            self._last_screen_at = ts
        encoded = base64.b64encode(jpeg_bytes).decode("ascii")
        return self._enqueue_frame({
            "realtimeInput": {"video": {"data": encoded, "mimeType": "image/jpeg"}}
        })

    def send_text(self, text: str) -> Dict[str, Any]:
        """Process text input: try local pre-LLM shortcut first, else stream via realtimeInput.text."""
        clean = str(text or "").strip()
        if not clean:
            return {"ok": False, "error": "Empty text."}
        with self._lock:
            if not self._state.active:
                return {"ok": False, "error": "Live Copilot is off."}
        local_reply = self.try_local_shortcut(clean)
        if local_reply is not None:
            return {"ok": True, "local": True, "reply": local_reply}
        queued = self._enqueue_frame({"realtimeInput": {"text": clean}})
        return {"ok": queued, "local": False}

    def process_server_message(self, msg: Dict[str, Any]) -> Dict[str, Any]:
        """Handle one parsed Gemini Live server frame deterministically (used in live loop & unit tests)."""
        actions: Dict[str, Any] = {
            "interrupted": False,
            "goAway": False,
            "resumptionUpdated": False,
            "audioBytes": 0,
            "toolCalls": [],
        }
        if not isinstance(msg, dict):
            return actions

        with self._lock:
            gen_at_entry = self._state.generation

        # 1. Session resumption handle update (preserve even across interrupts)
        resum = msg.get("sessionResumptionUpdate")
        if isinstance(resum, dict):
            new_handle = str(resum.get("newHandle") or "").strip()
            if resum.get("resumable") and new_handle:
                with self._lock:
                    self._resumption_handle = new_handle
                    self._state.has_resumption = True
                actions["resumptionUpdated"] = True

        # 2. GoAway signal -> schedule clean reconnect reusing stored handle
        if isinstance(msg.get("goAway"), dict):
            with self._lock:
                self._reconnect_needed = True
            actions["goAway"] = True

        # 3. Server content: audio parts, transcripts, interruption, turnComplete
        sc = msg.get("serverContent")
        if isinstance(sc, dict):
            if sc.get("interrupted") is True:
                self.handle_barge_in()
                actions["interrupted"] = True
                return actions

            in_tx = sc.get("inputTranscription")
            if isinstance(in_tx, dict) and in_tx.get("text"):
                txt = str(in_tx["text"]).strip()
                with self._lock:
                    self._state.transcript = txt[:240]
                # Pre-LLM shortcut intercept on finalized voice utterance when non-empty
                if txt:
                    self.try_local_shortcut(txt)

            out_tx = sc.get("outputTranscription")
            if isinstance(out_tx, dict) and out_tx.get("text"):
                with self._lock:
                    if self._state.generation == gen_at_entry:
                        self._state.reply_text = str(out_tx["text"]).strip()[:400]

            model_turn = sc.get("modelTurn")
            if isinstance(model_turn, dict):
                parts = model_turn.get("parts") or []
                for part in parts:
                    if not isinstance(part, dict):
                        continue
                    with self._lock:
                        if self._state.generation != gen_at_entry:
                            break
                    inline = part.get("inlineData")
                    if isinstance(inline, dict) and inline.get("data"):
                        try:
                            raw_audio = base64.b64decode(inline["data"])
                        except Exception:
                            raw_audio = b""
                        if raw_audio:
                            actions["audioBytes"] += len(raw_audio)
                            with self._lock:
                                if self._state.generation == gen_at_entry:
                                    self._state.phase = "speaking"
                            if self._on_audio_chunk:
                                self._on_audio_chunk(raw_audio)
                            self._emit_audio_event({
                                "type": "audio",
                                "data": base64.b64encode(raw_audio).decode("ascii"),
                                "generation": gen_at_entry,
                            })
                    if isinstance(part.get("text"), str) and part["text"].strip():
                        with self._lock:
                            if self._state.generation == gen_at_entry:
                                self._state.reply_text = part["text"].strip()[:400]

            if sc.get("turnComplete") is True and msg.get("interactionStatus") in (None, "IDLE"):
                with self._lock:
                    if self._state.active:
                        self._state.phase = "listening"

        # 4. Async tool calls with bounded ID dedupe + policy enforcement
        tc = msg.get("toolCall")
        if isinstance(tc, dict):
            fcalls = tc.get("functionCalls") or []
            for fc in fcalls:
                if not isinstance(fc, dict):
                    continue
                cid = str(fc.get("id") or "")
                cname = str(fc.get("name") or "").strip()
                cargs = fc.get("args") if isinstance(fc.get("args"), dict) else {}
                if cid and not self._record_call_id(cid):
                    continue
                actions["toolCalls"].append({"id": cid, "name": cname, "args": cargs})
                with self._lock:
                    cancel_ev = self._cancel_event
                    cur_gen = self._state.generation
                threading.Thread(
                    target=self._run_tool_and_reply,
                    args=(cid, cname, cargs, cur_gen, cancel_ev),
                    daemon=True,
                    name=f"live-tool-{cname}",
                ).start()

        self._publish()
        return actions

    def _run_tool_and_reply(
        self,
        call_id: str,
        name: str,
        args: Dict[str, Any],
        expected_gen: int,
        cancel_ev: threading.Event,
    ) -> None:
        # Never hold the state lock across OCR, network calls or slow UI automation.
        with self._lock:
            if self._state.generation != expected_gen or cancel_ev.is_set() or not self._state.active:
                return
        try:
            result = self._execute_single_tool(name, args, cancel_ev)
        except Exception:
            result = {"ok": False, "error": "The desktop tool could not complete."}
        with self._lock:
            if self._state.generation != expected_gen or cancel_ev.is_set() or not self._state.active:
                return
            if result.get("ok"):
                self._state.tools_run += 1

        self._enqueue_frame({
            "toolResponse": {
                "functionResponses": [
                    {
                        "id": call_id,
                        "name": name,
                        "response": result,
                    }
                ]
            }
        })

    def _execute_single_tool(self, name: str, args: Dict[str, Any], cancel_ev: threading.Event) -> Dict[str, Any]:
        if cancel_ev.is_set():
            return {"ok": False, "cancelled": True}
        if self._tool_executor:
            return self._tool_executor(name, args, cancel_ev)

        # Live tool names map to the existing desktop policy. Model-generated
        # requests must not act as user confirmation for clicks or app launches.
        policy_name = {
            "show_numbers": "screen_numbers", "hide_numbers": "screen_numbers",
            "ocr_screen": "inspect_screen", "click_screen_element": "guide_on_screen",
        }.get(name)
        if not policy_name:
            return {"ok": False, "error": "Use a direct desktop command to confirm this action."}
        with self._lock:
            if not self._state.active or (name != "hide_numbers" and not self._state.streaming_screen):
                return {"ok": False, "error": "Start screen sharing first."}
        reason = tool_policy.refusal(policy_name, args)
        if reason or tool_policy.needs_approval(policy_name, args):
            return {"ok": False, "error": reason or "This action requires confirmation."}

        if name == "show_numbers":
            import uia_map
            snap = uia_map.numbers_mgr.show()
            return {"ok": True, "count": len(snap.get("badges") or [])}
        if name == "hide_numbers":
            import uia_map
            uia_map.numbers_mgr.hide()
            return {"ok": True}
        if name == "ocr_screen":
            import vision
            res = vision.ocr_screen()
            if cancel_ev.is_set() or not res or res.startswith("[OCR error]"):
                return {"ok": False, "error": "No readable text available."}
            return {"ok": True, "text": res[:2500]}
        if name == "click_screen_element":
            import screen_guide
            if cancel_ev.is_set():
                return {"ok": False, "cancelled": True}
            target = str(args.get("target") or "").strip()
            if not target:
                return {"ok": False, "error": "Specify a control to highlight."}
            snap = screen_guide.guide.start(f"click {target}", blocking=True, auto_run=False)
            return {"ok": snap.get("status") == "pointing", "status": snap.get("status")}
        return {"ok": False, "error": f"Unknown Live tool: {name}"}

    def _ws_uri_for_creds(self, creds: Dict[str, Any]) -> str:
        ws_url = str(creds.get("wsUrl") or "").strip()
        if creds.get("token"):
            sep = "&" if "?" in ws_url else "?"
            return f"{ws_url or CONSTRAINED_WS_BASE}{sep}access_token={creds['token']}"
        api_key = str(creds.get("apiKey") or "").strip()
        sep = "&" if "?" in ws_url else "?"
        return f"{ws_url or DIRECT_WS_BASE}{sep}key={api_key}"

    def _run_ws_thread(self, initial_creds: Dict[str, Any]) -> None:
        try:
            asyncio.run(self._ws_main(initial_creds))
        except Exception:
            with self._lock:
                if not self._stop_requested.is_set():
                    self._state.phase = "error"
                    self._state.last_error = "Live connection failed. Start a new session."
        finally:
            with self._lock:
                self._state.active = False
                self._state.streaming_mic = False
                self._state.streaming_screen = False
                self._state.has_resumption = False
                self._resumption_handle = ""
                self._cancel_event.set()
                self._loop = self._out_queue = None
                if self._state.phase != "error":
                    self._state.phase = "off"
            self._publish()

    async def _ws_main(self, initial_creds: Dict[str, Any]) -> None:
        import websockets  # type: ignore

        loop = asyncio.get_running_loop()
        q: asyncio.Queue = asyncio.Queue()
        with self._lock:
            self._loop = loop
            self._out_queue = q

        creds = initial_creds
        retries = 0
        fallback_idx = 0
        while not self._stop_requested.is_set():
            uri = self._ws_uri_for_creds(creds)
            got_server_frame = False
            try:
                async with websockets.connect(uri, max_size=8 * 1024 * 1024, ping_interval=20, ping_timeout=20) as ws:
                    with self._lock:
                        if self._stop_requested.is_set():
                            return
                        self._reconnect_needed = False
                        self._state.phase = "listening"
                        handle = self._resumption_handle
                        mod = self._state.modality
                        mdl = self._state.model
                    self._publish()

                    setup = build_setup_payload(model=mdl, modality=mod, resumption_handle=handle)
                    await ws.send(json.dumps(setup))

                    async def _sender() -> None:
                        while not self._stop_requested.is_set() and not self._reconnect_needed:
                            item = await q.get()
                            if item is None:
                                return
                            if "video" in item.get("realtimeInput", {}) and not self.state()["streamingScreen"]:
                                continue
                            if self._stop_requested.is_set():
                                return
                            await ws.send(json.dumps(item))

                    async def _receiver() -> None:
                        nonlocal got_server_frame
                        async for raw in ws:
                            if self._stop_requested.is_set():
                                return
                            try:
                                parsed = json.loads(raw) if isinstance(raw, (str, bytes)) else {}
                            except Exception:
                                continue
                            got_server_frame = True
                            self.process_server_message(parsed)
                            if self._reconnect_needed:
                                return

                    sender_task = asyncio.create_task(_sender())
                    recv_task = asyncio.create_task(_receiver())
                    done, pending = await asyncio.wait(
                        {sender_task, recv_task}, return_when=asyncio.FIRST_COMPLETED
                    )
                    for t in pending:
                        t.cancel()
                    for t in done:
                        exc = t.exception()
                        if exc and not self._stop_requested.is_set() and not self._reconnect_needed:
                            raise exc
                    if not got_server_frame and not self._reconnect_needed and not self._stop_requested.is_set():
                        raise RuntimeError("Live WebSocket closed before setup completed.")
            except Exception as exc:
                if self._stop_requested.is_set():
                    break
                if not got_server_frame and not self._resumption_handle and fallback_idx + 1 < len(FALLBACK_LIVE_MODELS):
                    fallback_idx += 1
                    with self._lock:
                        self._state.model = FALLBACK_LIVE_MODELS[fallback_idx]
                    next_creds = self._resolve_connection_creds()
                    if next_creds.get("ok"):
                        creds = next_creds
                        self._publish()
                        await asyncio.sleep(0.2)
                        continue
                with self._lock:
                    if not self._resumption_handle or retries >= 2:
                        self._state.active = False
                        self._state.phase = "error"
                        self._state.last_error = f"Live connection interrupted ({str(exc)[:100] or 'socket closed'})."
                        self._publish()
                        return
                    self._state.phase = "connecting"
                self._publish()
                retries += 1
                await asyncio.sleep(0.8)
                self._reconnect_needed = True

            if not self._reconnect_needed or self._stop_requested.is_set():
                break
            # Re-resolve fresh creds on reconnect if resumption is active
            next_creds = self._resolve_connection_creds()
            if not next_creds.get("ok"):
                raise RuntimeError("Live authorization expired")
            creds = next_creds

        with self._lock:
            self._loop = None
            self._out_queue = None
            if not self._state.active:
                self._state.phase = "off"
        self._publish()


live_copilot = LiveCopilotSession()
