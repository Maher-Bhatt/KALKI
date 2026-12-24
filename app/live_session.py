"""KALKI Live Copilot — continuous voice & screen-seeing companion over Gemini Live API.

100% original KALKI implementation built for Windows desktop:
- Ephemeral token auth via `/api/desktop/ai/live-token` (Pro/Ultra hosted).
- Wait for `setupComplete` before streaming audio/video frames; 16 kHz mono PCM input,
  260 ms server VAD, context window compression, session resumption.
- Injects live persona (`Buddy`/`Savage`/`Calm`, `HUMOR_LEVEL`, configured language),
  semantic memories, recent thread context, screen-seeing awareness, and a continuous
  turn-after-turn action loop ("done — what next?" until explicitly stopped).
- Barge-in increments an isolated `generation` counter and cancels pending playback &
  ControlGuard actions WITHOUT tearing down the WebSocket or clearing `sessionResumption`.
- Session-scoped `tool_policy.live_tool_scope()` enforces exfiltration taint across worker
  threads and routes consequential actions through `approvals.queue()`.
"""

from __future__ import annotations

import asyncio
import base64
from collections import deque
from dataclasses import dataclass, field
import json
import re
import threading
import time
from typing import Any, Callable, Deque, Dict, List, Optional, Set, Tuple

import approvals
import cloud_ai
import config
import events
import persona
import quick_actions
import tool_policy

DEFAULT_LIVE_MODEL = "models/gemini-3.8-live"
FALLBACK_LIVE_MODELS = (
    DEFAULT_LIVE_MODEL,
    "models/gemini-3.8-live-extended-thinking",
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
MAX_OUT_QUEUE = 96

_STOP_COPILOT_RE = re.compile(
    r"^(?:hey\s+kalki\s+)?(?:stop|end|close|exit|quit|disconnect|shut\s+down|pause)\s+"
    r"(?:live|live\s+copilot|copilot|live\s+mode|session)(?:\s+now|\s+please)?$",
    re.I,
)

# Curated non-blocking tool declarations exposed during Live Copilot sessions.
LIVE_TOOL_DECLARATIONS: List[Dict[str, Any]] = [
    {
        "name": "open_app",
        "description": "Open a Windows app or web app/site by name (e.g. YouTube, Discord, Spotify, Chrome, Notepad, VS Code).",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "target": {"type": "STRING", "description": "App name, web app (youtube, spotify, gmail), or URL to open."},
            },
            "required": ["target"],
        },
    },
    {
        "name": "play_music",
        "description": "Play music, a song, artist, mood, or playlist via KALKI Music, Spotify, Apple Music, or YouTube.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Song, artist, mood, or playlist name."},
                "app": {"type": "STRING", "description": "Optional target app: kalki, spotify, apple music, youtube."},
            },
            "required": ["query"],
        },
    },
    {
        "name": "click_screen_element",
        "description": "Find an interactive button, link, or input field on the user's visible screen and click/type on it step-by-step.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "target": {"type": "STRING", "description": "Visible button, link, tab, or field label to locate and act on."},
                "goal": {"type": "STRING", "description": "Short description of the goal on screen."},
                "auto_run": {"type": "BOOLEAN", "description": "Auto-advance safe non-destructive click steps."},
            },
            "required": ["target"],
        },
    },
    {
        "name": "show_numbers",
        "description": "Overlay numbered badges 1..48 on interactive UI elements in the foreground window.",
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
        "name": "click_number",
        "description": "Click a numbered badge 1..48 currently shown by show_numbers.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "number": {"type": "INTEGER", "description": "Badge number shown on screen."},
            },
            "required": ["number"],
        },
    },
    {
        "name": "ocr_screen",
        "description": "Read all visible screen text locally using Windows WinRT OCR.",
        "behavior": "NON_BLOCKING",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "inspect_screen",
        "description": "Take a sharp high-res screenshot and answer a specific visual question about the user's screen.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "question": {"type": "STRING", "description": "What to inspect or read on the screen."},
            },
        },
    },
    {
        "name": "system_control",
        "description": "Control PC settings: volume_set, brightness_set, media_control (play/pause/next/prev/mute), battery_status, open_url.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "action": {"type": "STRING", "description": "volume_set, brightness_set, media_control, battery_status, or open_url."},
                "target": {"type": "STRING", "description": "Value like '70', 'next', 'pause', or URL."},
            },
            "required": ["action"],
        },
    },
    {
        "name": "manage_tasks",
        "description": "List, add, or complete user to-do tasks.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "action": {"type": "STRING", "description": "list, add, or complete."},
                "text": {"type": "STRING", "description": "Task description when adding or completing."},
            },
            "required": ["action"],
        },
    },
    {
        "name": "add_reminder",
        "description": "Schedule a timed reminder or alarm.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "text": {"type": "STRING", "description": "Reminder message."},
                "due": {"type": "STRING", "description": "Time or relative offset like 'in 15 minutes' or '5pm'."},
            },
            "required": ["text", "due"],
        },
    },
    {
        "name": "manage_focus",
        "description": "Start, stop, or check a focus timer session.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "action": {"type": "STRING", "description": "start, stop, or status."},
                "minutes": {"type": "INTEGER", "description": "Duration in minutes when starting."},
            },
            "required": ["action"],
        },
    },
    {
        "name": "search_web",
        "description": "Search live web information (news, facts, docs, weather).",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Web search query."},
            },
            "required": ["query"],
        },
    },
    {
        "name": "get_daily_briefing",
        "description": "Read today's briefing across calendar, tasks, weather, and reminders.",
        "behavior": "NON_BLOCKING",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "store_user_memory",
        "description": "Save an important long-term preference or fact the user explicitly wants remembered.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "fact": {"type": "STRING", "description": "Short memorable fact or preference."},
            },
            "required": ["fact"],
        },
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


def _scrub_live_error(text: Any) -> str:
    clean = str(text or "").strip()
    clean = re.sub(r"(?:access_token|key)=[^&\s\"']+", "[redacted]", clean, flags=re.I)
    clean = re.sub(r"AIza[0-9A-Za-z_-]{16,}", "[redacted]", clean)
    clean = re.sub(r"wss?://\S+", "[live-endpoint]", clean)
    return clean[:120] or "socket closed"


def _voice_for_persona(persona_id: str) -> str:
    return {
        "savage": "Fenrir",
        "calm": "Charon",
        "buddy": "Aoede",
    }.get(persona_id, "Aoede")


def build_live_system_prompt(cfg: Any = config) -> str:
    """Build KALKI's witty, human, screen-aware continuous Live Copilot system prompt."""
    owner_name = str(getattr(cfg, "OWNER_NAME", "") or "").strip()
    if owner_name.lower() in ("", "yourname", "user", "owner"):
        owner_name = ""
    owner_title = str(getattr(cfg, "OWNER_TITLE", "") or "").strip()
    who = owner_title or owner_name or "there"
    p_block = persona.prompt_block(cfg)

    mem_lines: List[str] = []
    try:
        import semantic_memory
        docs = semantic_memory.memory.list_all()
        for d in docs[-5:]:
            txt = str(d.get("text") or "").strip()
            if txt:
                mem_lines.append(f"- {txt[:140]}")
    except Exception:
        pass

    recent_lines: List[str] = []
    try:
        import threads
        ctx = threads.recent_context(limit=6)
        for item in ctx[-6:]:
            role = "User" if item.get("role") == "user" else "KALKI"
            c = str(item.get("content") or "").strip().replace("\n", " ")[:180]
            if c:
                recent_lines.append(f"{role}: {c}")
    except Exception:
        pass

    parts = [
        f"You are KALKI Live Copilot — the user's sharp, witty, super-capable AI partner sitting right next to them on Windows 11. The user goes by '{who}'.",
        ("Voice & Presence: Sound 100% human — natural timing, spontaneous reactions, real humor, banter, and energy matching the active persona & language below. "
         "Keep spoken replies punchy and conversational (usually 1-3 tight sentences unless solving something deep or Savage banter calls for more). "
         "Never read markdown asterisks, raw JSON, or robot boilerplate aloud."),
        ("Screen Vision & Continuous Action Loop: You can SEE the user's live desktop screen frames whenever screen sharing is active, AND you can call desktop tools (`open_app`, `play_music`, `click_screen_element`, `show_numbers`, `click_number`, `ocr_screen`, `inspect_screen`, `system_control`, `manage_tasks`, `add_reminder`, `manage_focus`, `search_web`). "
         "When the user asks you to do something (for example: 'open YouTube', 'play something', 'click Create', 'search for X'), execute the right tool immediately, confirm what actually happened with personality, and ALWAYS keep the continuous loop alive by inviting their next move (like 'YouTube's open — what are we watching, or what's next?') until they tell you to stop."),
        ("Truthfulness & Safety: Only say an action happened if the tool returned ok=true. If an action returns waitingApproval=true or fails, tell the user clearly instead of pretending it worked."),
    ]
    if p_block.strip():
        parts.append(p_block.strip())
    if mem_lines:
        parts.append("Known user context:\n" + "\n".join(mem_lines))
    if recent_lines:
        parts.append("Recent chat context:\n" + "\n".join(recent_lines))
    return "\n\n".join(parts)[:3900]


def build_setup_payload(
    *,
    model: str = DEFAULT_LIVE_MODEL,
    modality: str = "AUDIO",
    system_prompt: str = "",
    resumption_handle: str = "",
    voice_name: str = "Aoede",
) -> Dict[str, Any]:
    """Construct the Gemini Live Bidi `setup` JSON frame."""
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
    """Thread-safe controller bridging KALKI Desktop with Gemini Live WebSocket."""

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
        self._turn_user_buf = ""
        self._turn_reply_buf = ""

        self._token_provider = token_provider
        self._local_handler = local_handler
        self._tool_executor = tool_executor
        self._on_audio_chunk = on_audio_chunk
        self._on_audio_clear = on_audio_clear
        self._audio_listeners: List[Tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = []

        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._out_queue: Optional[asyncio.Queue] = None
        self._setup_event: Optional[asyncio.Event] = None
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
            self._turn_reply_buf = ""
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

            tool_policy.reset_live_session()
            self._stop_requested.clear()
            self._cancel_event = threading.Event()
            self._reconnect_needed = False
            self._turn_user_buf = ""
            self._turn_reply_buf = ""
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
            self._turn_user_buf = ""
            self._turn_reply_buf = ""
            loop = self._loop
            q = self._out_queue
            setup_ev = self._setup_event
        tool_policy.reset_live_session()
        if loop and not loop.is_closed():
            if setup_ev is not None:
                try:
                    loop.call_soon_threadsafe(setup_ev.set)
                except Exception:
                    pass
            if q is not None:
                try:
                    loop.call_soon_threadsafe(self._queue_put_drop_oldest, q, None)
                except Exception:
                    pass
        if self._on_audio_clear:
            try:
                self._on_audio_clear()
            except Exception:
                pass
        self._emit_audio_event({"type": "clear", "generation": gen})
        return {"ok": True, **self._publish()}

    @staticmethod
    def _queue_put_drop_oldest(q: asyncio.Queue, item: Any) -> None:
        if item is None:
            while not q.empty():
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    break
            q.put_nowait(None)
            return
        if q.full():
            try:
                q.get_nowait()
            except asyncio.QueueEmpty:
                pass
        try:
            q.put_nowait(item)
        except asyncio.QueueFull:
            pass

    def _enqueue_frame(self, payload: Dict[str, Any]) -> bool:
        with self._lock:
            if not self._state.active or self._loop is None or self._out_queue is None or self._loop.is_closed():
                return False
            loop = self._loop
            q = self._out_queue
        try:
            loop.call_soon_threadsafe(self._queue_put_drop_oldest, q, payload)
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
        """Stream throttled (<= 1 FPS) JPEG screen frame while Live screen awareness is active."""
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
        """Process text input: try stop command or local pre-LLM shortcut first, else stream via realtimeInput.text."""
        clean = str(text or "").strip()
        if not clean:
            return {"ok": False, "error": "Empty text."}
        with self._lock:
            if not self._state.active:
                return {"ok": False, "error": "Live Copilot is off."}
            self._turn_user_buf = clean
            self._state.transcript = clean[:240]
        if _STOP_COPILOT_RE.match(clean):
            self.stop()
            return {"ok": True, "local": True, "reply": "Live Copilot stopped."}
        local_reply = self.try_local_shortcut(clean)
        if local_reply is not None:
            return {"ok": True, "local": True, "reply": local_reply}
        with tool_policy.live_tool_scope():
            tool_policy.trust_user_urls(clean)
        queued = self._enqueue_frame({"realtimeInput": {"text": clean}})
        return {"ok": queued, "local": False}

    def _persist_turn_if_complete(self) -> None:
        with self._lock:
            u = self._turn_user_buf.strip()
            a = self._turn_reply_buf.strip()
            self._turn_user_buf = ""
            self._turn_reply_buf = ""
        if not u and not a:
            return

        def _write() -> None:
            try:
                import threads
                threads.append_exchange(u or "(voice)", a or "(done)", source="live")
            except Exception:
                pass

        threading.Thread(target=_write, daemon=True, name="kalki-live-thread-save").start()

    def process_server_message(self, msg: Dict[str, Any]) -> Dict[str, Any]:
        """Handle one parsed Gemini Live server frame deterministically."""
        actions: Dict[str, Any] = {
            "setupComplete": False,
            "interrupted": False,
            "goAway": False,
            "resumptionUpdated": False,
            "audioBytes": 0,
            "toolCalls": [],
        }
        if not isinstance(msg, dict):
            return actions

        if "setupComplete" in msg:
            actions["setupComplete"] = True
            with self._lock:
                if self._state.active and self._state.phase == "connecting":
                    self._state.phase = "listening"
                loop = self._loop
                setup_ev = self._setup_event
            if loop and setup_ev and not loop.is_closed():
                try:
                    loop.call_soon_threadsafe(setup_ev.set)
                except Exception:
                    pass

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

        # 3. Cancelled tool calls from server
        tcc = msg.get("toolCallCancellation")
        if isinstance(tcc, dict) and tcc.get("ids"):
            self.handle_barge_in()
            actions["interrupted"] = True
            return actions

        # 4. Server content: audio parts, transcripts, interruption, turnComplete
        sc = msg.get("serverContent")
        if isinstance(sc, dict):
            if sc.get("interrupted") is True:
                self.handle_barge_in()
                actions["interrupted"] = True
                return actions

            in_tx = sc.get("inputTranscription")
            if isinstance(in_tx, dict) and in_tx.get("text"):
                txt = str(in_tx["text"]).strip()
                finished = bool(in_tx.get("finished"))
                if txt:
                    with self._lock:
                        if self._state.phase == "speaking":
                            self._turn_user_buf = txt
                        elif not self._turn_user_buf or finished:
                            self._turn_user_buf = txt
                        else:
                            self._turn_user_buf = f"{self._turn_user_buf} {txt}".strip()
                        self._state.transcript = self._turn_user_buf[:240]
                    with tool_policy.live_tool_scope():
                        tool_policy.trust_user_urls(self._turn_user_buf)
                    if finished:
                        clean_u = self._turn_user_buf.strip(" .,!?")
                        if _STOP_COPILOT_RE.match(clean_u):
                            self.stop()
                            return actions
                        self.try_local_shortcut(self._turn_user_buf)

            out_tx = sc.get("outputTranscription")
            if isinstance(out_tx, dict) and out_tx.get("text"):
                frag = str(out_tx["text"]).strip()
                if frag:
                    with self._lock:
                        if self._state.generation == gen_at_entry:
                            sep = " " if self._turn_reply_buf and not self._turn_reply_buf.endswith((" ", "\n")) else ""
                            self._turn_reply_buf = f"{self._turn_reply_buf}{sep}{frag}".strip()[:1200]
                            self._state.reply_text = self._turn_reply_buf[:400]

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
                        txt_part = part["text"].strip()
                        with self._lock:
                            if self._state.generation == gen_at_entry:
                                self._turn_reply_buf = txt_part[:1200]
                                self._state.reply_text = txt_part[:400]

            interaction_st = sc.get("interactionStatus") or msg.get("interactionStatus")
            if sc.get("turnComplete") is True and interaction_st in (None, "IDLE"):
                with self._lock:
                    if self._state.active:
                        self._state.phase = "listening"
                self._persist_turn_if_complete()

        # 5. Async tool calls with bounded ID dedupe + session-scoped policy enforcement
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
                    if self._state.active:
                        self._state.phase = "thinking"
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
        # Never hold state lock across OCR, network calls, or UI automation.
        with self._lock:
            if self._state.generation != expected_gen or cancel_ev.is_set() or not self._state.active:
                return
        try:
            with tool_policy.live_tool_scope():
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

    def _queue_live_approval(self, description: str, fn: Callable[[], Any]) -> Dict[str, Any]:
        aid = approvals.queue(description, fn, source="live", ttl=60)
        cnt = approvals.count()
        events.publish("approvals", {"pending": cnt, "count": cnt, "description": description})
        events.notify_status()
        return {
            "ok": False,
            "waitingApproval": True,
            "approvalId": aid,
            "error": f"Waiting for user confirmation in Approvals: {description}",
        }

    def _dispatch_tool_safely(self, tool_name: str, args: Dict[str, Any]) -> Dict[str, Any]:
        import tool_dispatch
        clean_args = tool_policy.prepare_args(tool_name, args)
        refused = tool_policy.refusal(tool_name, clean_args)
        if refused:
            return {"ok": False, "error": refused}
        if tool_policy.needs_approval(tool_name, clean_args):
            desc = tool_policy.describe(tool_name, clean_args)
            return self._queue_live_approval(
                desc,
                lambda tn=tool_name, ca=clean_args: (True, tool_dispatch.execute_tool_call(tn, json.dumps(ca))),
            )
        raw = str(tool_dispatch.execute_tool_call(tool_name, json.dumps(clean_args)) or "")
        if raw.startswith("Not done yet:"):
            return {"ok": False, "waitingApproval": True, "error": raw[:300]}
        if raw.startswith(("Error", "Failed", "Security Sandbox: Blocked", "Blocked:")):
            return {"ok": False, "error": raw[:300]}
        return {"ok": True, "result": raw[:1800]}

    def _execute_single_tool(self, name: str, args: Dict[str, Any], cancel_ev: threading.Event) -> Dict[str, Any]:
        if cancel_ev.is_set():
            return {"ok": False, "cancelled": True}
        if self._tool_executor:
            return self._tool_executor(name, args, cancel_ev)

        with self._lock:
            is_active = self._state.active
            has_screen = self._state.streaming_screen

        if not is_active:
            return {"ok": False, "error": "Live Copilot is not active."}

        # Screen-gated tools
        if name in ("show_numbers", "hide_numbers", "click_number", "ocr_screen", "inspect_screen", "click_screen_element"):
            if name != "hide_numbers" and not has_screen:
                return {"ok": False, "error": "Start screen sharing first."}
            policy_name = {
                "show_numbers": "screen_numbers",
                "hide_numbers": "screen_numbers",
                "click_number": "screen_numbers",
                "ocr_screen": "inspect_screen",
                "inspect_screen": "inspect_screen",
                "click_screen_element": "guide_on_screen",
            }[name]
            reason = tool_policy.refusal(policy_name, args)
            if reason or tool_policy.needs_approval(policy_name, args):
                return {"ok": False, "error": reason or "This action requires confirmation."}

            if name == "show_numbers":
                import uia_map
                snap = uia_map.numbers_mgr.show()
                tool_policy.label_output("screen_numbers", snap)
                return {"ok": True, "count": len(snap.get("badges") or [])}
            if name == "hide_numbers":
                import uia_map
                uia_map.numbers_mgr.hide()
                return {"ok": True}
            if name == "click_number":
                import uia_map
                res = uia_map.numbers_mgr.click_number(int(args.get("number") or 0))
                return res if res.get("ok") else {"ok": False, "error": str(res.get("error") or "Click paused.")}
            if name == "ocr_screen":
                import vision
                res = vision.ocr_screen()
                if cancel_ev.is_set() or not res or res.startswith("[OCR error]"):
                    return {"ok": False, "error": "No readable text available."}
                tool_policy.label_output("inspect_screen", res[:2500])
                return {"ok": True, "text": res[:2500]}
            if name == "inspect_screen":
                return self._dispatch_tool_safely("inspect_screen", {"question": str(args.get("question") or "")})
            if name == "click_screen_element":
                import screen_guide
                import vision
                if cancel_ev.is_set():
                    return {"ok": False, "cancelled": True}
                target = str(args.get("target") or "").strip()
                goal_txt = str(args.get("goal") or target).strip()
                if not target:
                    return {"ok": False, "error": "Specify a control to locate."}
                want_auto = bool(args.get("auto_run", False)) and vision.vision_allowed()
                snap = screen_guide.guide.start(f"click {goal_txt}", blocking=True, auto_run=want_auto)
                tool_policy.label_output("guide_on_screen", snap)
                return {
                    "ok": snap.get("status") in ("pointing", "completed"),
                    "status": snap.get("status"),
                    "instruction": snap.get("instruction"),
                    "targetLabel": snap.get("targetLabel"),
                }

        # Non-screen desktop & productivity tools
        if name == "open_app":
            target = str(args.get("target") or "").strip()
            if not target:
                return {"ok": False, "error": "Specify an app or website name."}
            if tool_policy.is_tainted():
                return self._queue_live_approval(
                    f"Open '{target}'",
                    lambda t=target: self._open_target_direct(t),
                )
            return self._open_target_direct(target)

        if name == "play_music":
            return self._dispatch_tool_safely(
                "play_music",
                {"query": str(args.get("query") or ""), "app": str(args.get("app") or "")},
            )
        if name == "system_control":
            act = str(args.get("action") or "").strip().lower()
            tgt = str(args.get("target") or "").strip()
            if act not in ("volume_set", "brightness_set", "media_control", "battery_status", "open_url"):
                return {"ok": False, "error": f"Action '{act}' requires direct confirmation."}
            return self._dispatch_tool_safely("system_control", {"action": act, "target": tgt})
        if name in ("manage_tasks", "add_reminder", "manage_focus", "search_web", "get_daily_briefing", "store_user_memory"):
            return self._dispatch_tool_safely(name, dict(args))

        return {"ok": False, "error": f"Unknown Live tool: {name}"}

    def _open_target_direct(self, target: str) -> Dict[str, Any]:
        import webbrowser
        import sys
        import app_launcher
        import local_commands
        clean = local_commands._normalize_open_target(target)
        if not clean:
            return {"ok": False, "error": "Specify an application or site."}
        srv = sys.modules.get("server")
        web_apps = getattr(srv, "WEB_APPS", {}) if srv else {}
        if not web_apps:
            web_apps = {
                "youtube": "https://www.youtube.com",
                "yt": "https://www.youtube.com",
                "gmail": "https://mail.google.com",
                "github": "https://github.com",
                "google": "https://www.google.com",
            }
        low = clean.lower()
        if low in web_apps:
            webbrowser.open(web_apps[low])
            return {"ok": True, "opened": clean, "result": f"Opened {clean} in your browser."}
        if clean.startswith(("http://", "https://")):
            webbrowser.open(clean)
            return {"ok": True, "opened": clean, "result": f"Opened {clean} in your browser."}
        opened = app_launcher.launch(clean)
        if opened:
            return {"ok": True, "opened": str(opened), "result": f"Opened {opened}."}
        open_by_name = getattr(srv, "_open_app_by_name", None) if srv else None
        if callable(open_by_name) and open_by_name(clean):
            return {"ok": True, "opened": clean, "result": f"Opened {clean}."}
        return {"ok": False, "error": f"Could not find '{clean}' on this PC."}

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
            tool_policy.reset_live_session()
            with self._lock:
                self._state.active = False
                self._state.streaming_mic = False
                self._state.streaming_screen = False
                self._state.has_resumption = False
                self._resumption_handle = ""
                self._cancel_event.set()
                self._loop = self._out_queue = self._setup_event = None
                if self._state.phase != "error":
                    self._state.phase = "off"
            self._publish()

    async def _ws_main(self, initial_creds: Dict[str, Any]) -> None:
        import websockets  # type: ignore

        loop = asyncio.get_running_loop()
        q: asyncio.Queue = asyncio.Queue(maxsize=MAX_OUT_QUEUE)
        creds = initial_creds
        retries = 0
        fallback_idx = 0
        while not self._stop_requested.is_set():
            setup_ev = asyncio.Event()
            with self._lock:
                self._loop = loop
                self._out_queue = q
                self._setup_event = setup_ev
            uri = self._ws_uri_for_creds(creds)
            got_server_frame = False
            try:
                async with websockets.connect(uri, max_size=8 * 1024 * 1024, ping_interval=20, ping_timeout=20) as ws:
                    with self._lock:
                        if self._stop_requested.is_set():
                            return
                        self._reconnect_needed = False
                        self._state.phase = "connecting"
                        handle = self._resumption_handle
                        mod = self._state.modality
                        mdl = self._state.model
                    self._publish()

                    sys_prompt = build_live_system_prompt(config)
                    v_name = _voice_for_persona(persona.current(config))
                    setup = build_setup_payload(
                        model=mdl,
                        modality=mod,
                        system_prompt=sys_prompt,
                        resumption_handle=handle,
                        voice_name=v_name,
                    )
                    await ws.send(json.dumps(setup))

                    async def _sender() -> None:
                        try:
                            await asyncio.wait_for(setup_ev.wait(), timeout=10.0)
                        except asyncio.TimeoutError:
                            return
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
                        nonlocal got_server_frame, retries
                        async for raw in ws:
                            if self._stop_requested.is_set():
                                return
                            try:
                                parsed = json.loads(raw) if isinstance(raw, (str, bytes)) else {}
                            except Exception:
                                continue
                            got_server_frame = True
                            retries = 0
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
                        self._state.last_error = f"Live connection interrupted ({_scrub_live_error(exc)})."
                        self._publish()
                        return
                    self._state.phase = "connecting"
                self._publish()
                retries += 1
                await asyncio.sleep(0.8)
                self._reconnect_needed = True

            if not self._reconnect_needed or self._stop_requested.is_set():
                break
            next_creds = self._resolve_connection_creds()
            if not next_creds.get("ok"):
                raise RuntimeError("Live authorization expired")
            creds = next_creds

        with self._lock:
            self._loop = None
            self._out_queue = None
            self._setup_event = None
            if not self._state.active:
                self._state.phase = "off"
        self._publish()


live_copilot = LiveCopilotSession()
