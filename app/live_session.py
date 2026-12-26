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
        "name": "get_screen_context",
        "description": "Fast read of the active foreground app, window title, and visible interactive UI controls (<180ms, zero vision cost).",
        "behavior": "NON_BLOCKING",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "screen_scroll",
        "description": "Scroll the active window or list up or down without running a full multi-step UI search.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "direction": {"type": "STRING", "description": "'down' or 'up'."},
                "amount": {"type": "INTEGER", "description": "Scroll intensity (default 480)."},
            },
            "required": ["direction"],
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
    {
        "name": "find_local_files",
        "description": "Search user folders (Downloads, Desktop, Documents, Videos, Pictures, Music) for local files or folders using fuzzy matching.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Partial filename or keywords (e.g. 'Instagram Reel Finder', 'latest video')."},
                "folder": {"type": "STRING", "description": "Optional folder: downloads, desktop, documents, videos, pictures, music."},
                "kind": {"type": "STRING", "description": "Optional type hint: video, audio, image, document, folder."},
                "limit": {"type": "INTEGER", "description": "Max matches (default 8)."},
            },
        },
    },
    {
        "name": "list_folder",
        "description": "List recent files and folders inside Downloads, Desktop, Documents, Videos, Pictures, or Music.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "folder": {"type": "STRING", "description": "Folder name (default downloads)."},
                "limit": {"type": "INTEGER", "description": "Max items (default 20)."},
            },
        },
    },
    {
        "name": "open_local_file",
        "description": "Find and open a local video, audio file, image, PDF, document, or folder from Downloads, Desktop, Documents, Videos, Pictures, or Music.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Filename or keywords (e.g. 'Instagram Reel Finder', 'latest download')."},
                "path": {"type": "STRING", "description": "Optional exact path returned by find_local_files."},
                "folder": {"type": "STRING", "description": "Optional folder hint: downloads, desktop, documents, videos, pictures, music."},
                "kind": {"type": "STRING", "description": "Optional type hint: video, audio, image, document, folder."},
                "reveal": {"type": "BOOLEAN", "description": "If true, open parent folder in Explorer and select the file."},
            },
        },
    },
    {
        "name": "guide_task",
        "description": "Execute a multi-step desktop UI workflow (e.g. open chat, find contact, compose draft in message box, or create server) automatically up to any risky Send/Delete pause.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "goal": {"type": "STRING", "description": "Full task goal in plain English."},
                "mode": {"type": "STRING", "description": "'auto' for navigation/UI flows or 'compose' for writing a draft message and pausing before Send."},
                "wait_sec": {"type": "INTEGER", "description": "Seconds to wait for steps to finish or pause (default 8)."},
            },
            "required": ["goal"],
        },
    },
    {
        "name": "screen_type",
        "description": "Click an input/message box on screen if needed and type text into it WITHOUT sending. If submit=true, types draft first and queues user confirmation before sending.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "text": {"type": "STRING", "description": "Text draft to type."},
                "target": {"type": "STRING", "description": "Optional visible textbox or chat label to click first."},
                "submit": {"type": "BOOLEAN", "description": "If true, queue a confirmation to send/submit after typing the draft."},
                "clear_first": {"type": "BOOLEAN", "description": "If true, select-all and clear the current textbox before typing (for revising a draft)."},
            },
            "required": ["text"],
        },
    },
    {
        "name": "screen_press",
        "description": "Press a keyboard shortcut or key combo (navigation keys run directly; Enter or submit shortcuts queue user confirmation).",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "keys": {"type": "ARRAY", "items": {"type": "STRING"}, "description": "Lowercase key names like ['enter'] or ['ctrl', 'tab']."},
                "target_label": {"type": "STRING", "description": "Short context description for the keypress."},
            },
            "required": ["keys"],
        },
    },
    {
        "name": "confirm_pending_action",
        "description": "Request cancellation of a waiting action. Approval requires the user to click Approve on screen.",
        "behavior": "NON_BLOCKING",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "decision": {"type": "STRING", "description": "Only 'deny' is accepted."},
                "approval_id": {"type": "STRING", "description": "Optional approval ID when multiple approvals are pending."},
            },
            "required": ["decision"],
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
    native_screen: bool = False
    thread_id: str = ""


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

    # The live transport caps instructions at 4k. Keep tool rules and speaking
    # style ahead of optional history. The tool schema already lists every tool.
    parts = [
        f"You are KALKI Live Copilot on Windows. Speak to {who[:60]} in natural sentences. No markdown or filler.",
        "Report only verified tool results. If paused or waitingApproval, describe the pending action plainly. "
        "Use confirm_pending_action only for denial. Approval requires a click in the app.",
        "Use open_app for sites/apps. For local files use open_local_file, find_local_files or list_folder, never web search. "
        "Use shared frames only while sharing. For video fullscreen click the player's visible Full screen control. "
        "On focused YouTube video use screen_press with ['f'] if needed. Never type in a text box for fullscreen. "
        "Check the result before retrying, since the shortcut toggles. "
        "Use guide_task(mode='compose') or screen_type with submit=True for drafts. Wait for approval before sending.",
        "Match the selected persona even on short replies. Ask what's next only when useful.",
        p_block.strip(),
    ]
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
        self._last_screen_at = float("-inf")
        self._screen_epoch = 0
        self._mic_epoch = 0
        self._turn_user_buf = ""
        self._turn_reply_buf = ""
        self._session_thread_id: Optional[str] = None
        self._connect_ws = False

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
                "nativeScreen": s.native_screen,
                "threadId": self._session_thread_id or s.thread_id,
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
                self._turn_user_buf = raw
                self._turn_reply_buf = str(reply or f"Done ({clean}).")
            self._commit_turn()
            self._publish()
            return str(reply or f"Done ({clean}).")
        return None

    def handle_barge_in(self) -> Dict[str, Any]:
        """Interrupt active speech/tool actions immediately WITHOUT dropping WS or clearing resumption_handle."""
        self._commit_turn(force_partial=True)
        with self._lock:
            self._state.generation += 1
            self._cancel_event.set()
            self._cancel_event = threading.Event()
            self._turn_reply_buf = ""
            self._turn_user_buf = ""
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

    def _start_native_screen_if_needed(self, want_screen: bool) -> bool:
        self._screen_epoch += 1
        self._last_screen_at = float("-inf")
        if not want_screen or not self._connect_ws:
            self._stop_native_screen()
            return False
        try:
            import os
            import screen_stream
            if os.name != "nt" or not screen_stream.HAS_PIL:
                return False
            epoch = self._screen_epoch

            def offer(jpg: bytes) -> bool:
                with self._lock:
                    return epoch == self._screen_epoch and self.feed_screen_frame(jpg)

            screen_stream.screen_streamer.start(offer)
            return True
        except Exception:
            return False

    def _stop_native_screen(self) -> None:
        try:
            import screen_stream
            screen_stream.screen_streamer.stop()
        except Exception:
            pass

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
                if self._state.streaming_screen != bool(screen):
                    self._state.streaming_screen = bool(screen)
                    self._state.native_screen = self._start_native_screen_if_needed(bool(screen))
                if self._state.streaming_mic != bool(mic):
                    self._mic_epoch += 1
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
            self._connect_ws = bool(connect_ws)
            self._stop_requested.clear()
            self._cancel_event = threading.Event()
            self._reconnect_needed = False
            self._turn_user_buf = ""
            self._turn_reply_buf = ""
            self._session_thread_id = None
            self._state.active = True
            self._state.transcript = ""
            self._state.reply_text = ""
            self._state.phase = "connecting" if connect_ws else "listening"
            self._state.modality = _valid_modality(modality)
            self._state.streaming_mic = bool(mic)
            self._state.streaming_screen = bool(screen)
            self._state.model = str(creds.get("model") or DEFAULT_LIVE_MODEL)
            self._state.last_error = ""
            self._state.native_screen = self._start_native_screen_if_needed(bool(screen))
            snap = self._publish()

        if connect_ws:
            t = threading.Thread(target=self._run_ws_thread, args=(creds,), daemon=True, name="kalki-live-ws")
            self._worker_thread = t
            t.start()
        return {"ok": True, **snap}

    def stop(self) -> Dict[str, Any]:
        self._commit_turn(force_partial=True)
        with self._lock:
            self._screen_epoch += 1
            self._mic_epoch += 1
            self._stop_native_screen()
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
            self._state.native_screen = False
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
            # Tag media inside the local queue only. A quick off/on must not replay
            # frames recorded before permission was withdrawn.
            media = payload.get("realtimeInput", {})
            item = payload
            if "video" in media or "audio" in media:
                epoch = self._screen_epoch if "video" in media else self._mic_epoch
                item = (epoch, payload)
        try:
            loop.call_soon_threadsafe(self._queue_put_drop_oldest, q, item)
            return True
        except Exception:
            return False

    def _current_payload(self, item: Any) -> Optional[Dict[str, Any]]:
        if not isinstance(item, tuple):
            return item
        epoch, payload = item
        with self._lock:
            if not self._state.active:
                return None
            if "video" in payload["realtimeInput"]:
                valid = self._state.streaming_screen and epoch == self._screen_epoch
            else:
                valid = self._state.streaming_mic and epoch == self._mic_epoch
            return payload if valid else None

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
            tool_policy.mark_live_screen_context()
            encoded = base64.b64encode(jpeg_bytes).decode("ascii")
            accepted = self._enqueue_frame({
                "realtimeInput": {"video": {"data": encoded, "mimeType": "image/jpeg"}}
            })
            if accepted:
                self._last_screen_at = ts
            return accepted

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

    def _commit_turn(self, *, force_partial: bool = False) -> None:
        with self._lock:
            u = self._turn_user_buf.strip()
            a = self._turn_reply_buf.strip()
            if not u and not a:
                return
            if not force_partial and (not u and not a):
                return
            self._turn_user_buf = ""
            self._turn_reply_buf = ""
            target_tid = self._session_thread_id

        user_line = u or "(voice)"
        reply_line = a or "(done)"

        def _write() -> None:
            saved_thread_id = target_tid
            try:
                import sys
                import threads
                saved_thread_id = threads.append_exchange(
                    user_line, reply_line, source="live", thread_id=target_tid
                )
                with self._lock:
                    self._session_thread_id = saved_thread_id
                    self._state.thread_id = saved_thread_id
                srv = sys.modules.get("server")
                seq_num = int(time.time() * 1000) % 1_000_000_000
                payload = {
                    "seq": seq_num,
                    "threadId": saved_thread_id,
                    "user": user_line,
                    "reply": reply_line,
                    "source": "live",
                    "ts": time.time(),
                }
                if srv is not None and hasattr(srv, "_state_lock") and hasattr(srv, "STATE"):
                    with srv._state_lock:
                        srv.STATE["conversation_seq"] = int(srv.STATE.get("conversation_seq") or 0) + 1
                        payload["seq"] = srv.STATE["conversation_seq"]
                        srv.STATE["recent_exchange"] = payload
                events.publish("exchange", payload)
                events.notify_status()
            except Exception:
                pass

        if self._connect_ws:
            threading.Thread(target=_write, daemon=True, name="kalki-live-thread-save").start()
        else:
            _write()

    def _persist_turn_if_complete(self) -> None:
        self._commit_turn(force_partial=False)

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
            if isinstance(in_tx, dict):
                txt = str(in_tx.get("text") or "").strip()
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
                if finished and self._turn_user_buf:
                    clean_u = self._turn_user_buf.strip(" .,!?")
                    if _STOP_COPILOT_RE.match(clean_u):
                        self.stop()
                        return actions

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
                tool_policy.clear_live_turn_trust()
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
        with self._lock:
            generation = self._state.generation
            cancellation = self._cancel_event

        def while_active():
            with self._lock:
                if not self._state.active or self._state.generation != generation or cancellation.is_set():
                    return False, "Live session ended or action was cancelled."
            with tool_policy.live_tool_scope():
                return fn()

        aid = approvals.queue(description, while_active, source="live", ttl=60)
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

    def _execute_single_tool(self, name: str, args: Dict[str, Any], cancel_ev: threading.Event, *,
                             screen_confirmed: bool = False) -> Dict[str, Any]:
        if cancel_ev.is_set():
            return {"ok": False, "cancelled": True}
        if self._tool_executor:
            return self._tool_executor(name, args, cancel_ev)

        with self._lock:
            is_active = self._state.active
            has_screen = self._state.streaming_screen

        if not is_active:
            return {"ok": False, "error": "Live Copilot is not active."}

        # Only the local approval callback can set screen_confirmed, never model arguments.
        if name in ("click_number", "click_screen_element", "guide_task", "screen_type"):
            if not has_screen:
                return {"ok": False, "error": "Start screen sharing first."}
            if not screen_confirmed:
                frozen = json.dumps(args, ensure_ascii=False, sort_keys=True)
                if len(frozen) > 1500:
                    return {"ok": False, "error": "Please break this action into smaller steps."}
                epoch = self._screen_epoch

                def perform():
                    if epoch != self._screen_epoch or cancel_ev.is_set():
                        return False, "Screen sharing changed. Request the action again."
                    result = self._execute_single_tool(name, json.loads(frozen), cancel_ev, screen_confirmed=True)
                    return bool(result.get("ok")), str(result.get("result") or result.get("instruction") or
                                                       result.get("error") or result.get("status") or "Done.")

                return self._queue_live_approval(f"Live {name}: {frozen}", perform)

        # Screen-gated tools
        if name == "get_screen_context":
            if not has_screen:
                return {"ok": False, "error": "Start screen sharing first."}
            try:
                import control_guard
                import uia_map
                w, h = control_guard.guard.ops.primary_screen_size()
                bounds = {"x": 0, "y": 0, "width": w or 1920, "height": h or 1080}
                summary = uia_map.uia_worker.get_foreground_summary(bounds)
                tool_policy.label_output("inspect_screen", summary)
                return {"ok": True, **summary}
            except Exception:
                return {"ok": False, "error": "Could not read foreground window context."}

        if name == "screen_scroll":
            if not has_screen:
                return {"ok": False, "error": "Start screen sharing first."}
            direction = "up" if str(args.get("direction") or "").strip().lower() == "up" else "down"
            amount = max(120, min(1200, int(args.get("amount") or 480)))
            quick_actions._win32_scroll(direction, amount)
            try:
                import screen_stream
                screen_stream.screen_streamer.trigger_now()
            except Exception:
                pass
            return {"ok": True, "result": f"Scrolled {direction}."}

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
            policy_args = {**args, "action": {"show_numbers": "show", "hide_numbers": "hide",
                                               "click_number": "click"}.get(name, name)}
            reason = tool_policy.refusal(policy_name, policy_args)
            if reason or (not screen_confirmed and tool_policy.needs_approval(policy_name, policy_args)):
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
                want_auto = bool(args.get("auto_run", True)) and vision.vision_allowed()
                clean_goal = goal_txt if re.match(r"^(?:click|tap|press|open|type|write|send|select|create|make|play|find|scroll)\b", goal_txt, re.I) else f"click {goal_txt}"
                snap = screen_guide.guide.start(clean_goal, blocking=True, auto_run=want_auto)
                tool_policy.label_output("guide_on_screen", snap)
                return {
                    "ok": snap.get("status") in ("pointing", "completed"),
                    "status": snap.get("status"),
                    "instruction": snap.get("instruction"),
                    "targetLabel": snap.get("targetLabel"),
                    "waitingApproval": snap.get("status") == "paused" and bool(snap.get("approvalId")),
                    "approvalId": snap.get("approvalId"),
                }

        # Non-screen desktop, messaging & local file tools
        if name == "guide_task":
            import screen_guide
            import vision
            if not has_screen:
                return {"ok": False, "error": "Start screen sharing first."}
            if not vision.vision_allowed():
                return {"ok": False, "error": "Visual UI automation requires Pro or Ultra."}
            goal_txt = str(args.get("goal") or "").strip()
            if not goal_txt:
                return {"ok": False, "error": "Specify the UI goal."}
            mode = str(args.get("mode") or "auto").strip().lower()
            wait_sec = float(args.get("wait_sec") or 8.0)
            screen_guide.guide.cancel_pending_approval()
            snap = screen_guide.guide.start(
                goal_txt,
                blocking=True,
                auto_run=True,
                draft_mode=(mode == "compose"),
            )
            if snap.get("active") and snap.get("status") not in ("paused", "completed", "error", "uncertain"):
                snap = screen_guide.guide.wait_until_settled(timeout_sec=wait_sec)
            tool_policy.label_output("guide_on_screen", snap)
            st = snap.get("status")
            waiting = st == "paused" and bool(snap.get("approvalId"))
            return {
                "ok": st in ("completed", "pointing") or waiting,
                "status": st,
                "instruction": snap.get("pauseReason") or snap.get("instruction"),
                "targetLabel": snap.get("targetLabel"),
                "waitingApproval": waiting,
                "approvalId": snap.get("approvalId"),
            }

        if name == "screen_type":
            import control_guard
            import screen_guide
            import vision
            if not has_screen:
                return {"ok": False, "error": "Start screen sharing first."}
            if not vision.vision_allowed():
                return {"ok": False, "error": "Screen typing requires Pro or Ultra."}
            draft_text = str(args.get("text") or "").strip()
            target_hint = str(args.get("target") or "").strip()
            want_submit = bool(args.get("submit", False))
            clear_first = bool(args.get("clear_first", False))
            if not draft_text:
                return {"ok": False, "error": "Specify text to type."}
            screen_guide.guide.cancel_pending_approval()
            if clear_first:
                with approvals.lock:
                    for aid_k in [k for k, v in approvals.pending.items() if v.get("source") in ("live", "guide") and "send" in str(v.get("description") or "").lower()]:
                        approvals.pending.pop(aid_k, None)
            fg = control_guard.guard.ops.foreground_window()
            fg_title = fg[1] if fg else ""
            if control_guard.is_sensitive_type_target(fg_title, target_hint, False):
                return {"ok": False, "error": "Blocked: cannot auto-type into password inputs or terminals."}
            if control_guard.active_human_input(control_guard.guard.ops.is_vk_down):
                return {"ok": False, "paused": True, "error": "Paused: user is actively using keyboard/mouse."}

            if target_hint:
                snap = screen_guide.guide.start(
                    f"click {target_hint}",
                    blocking=True,
                    auto_run=True,
                    draft_mode=True,
                )
                if snap.get("active") and snap.get("status") not in ("paused", "completed", "error", "uncertain"):
                    snap = screen_guide.guide.wait_until_settled(timeout_sec=4.5)
                if snap.get("status") == "paused":
                    return {
                        "ok": False,
                        "waitingApproval": bool(snap.get("approvalId")),
                        "approvalId": snap.get("approvalId"),
                        "error": str(snap.get("pauseReason") or "Paused before focusing input."),
                    }
                fg = control_guard.guard.ops.foreground_window()
                fg_title = fg[1] if fg else ""
                if control_guard.is_sensitive_type_target(fg_title, str(snap.get("targetLabel") or target_hint), False):
                    return {"ok": False, "error": "Blocked: focused target looks sensitive."}

            if clear_first:
                quick_actions._win32_chord((0x11, 0x41))  # Ctrl+A
                time.sleep(0.03)
                quick_actions._win32_chord((0x08,))  # Backspace
                time.sleep(0.04)

            if not screen_guide._win32_type_unicode(draft_text, press_enter=False):
                return {"ok": False, "error": "Could not type draft into active window."}

            if want_submit:
                preview = draft_text[:120] + ("…" if len(draft_text) > 120 else "")
                q_res = self._queue_live_approval(
                    f"Send typed message: {preview}",
                    lambda: (bool(quick_actions._win32_chord((0x0D,))), f"Sent message: {preview}"),
                )
                return {
                    "ok": True,
                    "typed": True,
                    "waitingApproval": True,
                    "approvalId": q_res.get("approvalId"),
                    "result": f"Typed draft '{preview}' without sending. Ask user to confirm before sending.",
                }
            return {"ok": True, "typed": True, "result": f"Typed draft ({len(draft_text)} chars) into field."}

        if name == "screen_press":
            import control_guard
            import screen_guide
            if not has_screen:
                return {"ok": False, "error": "Start screen sharing first."}
            raw_keys = args.get("keys")
            keys = [str(k).strip().lower() for k in (raw_keys if isinstance(raw_keys, list) else []) if str(k).strip()]
            if not keys:
                return {"ok": False, "error": "Specify keys to press."}
            combo = "+".join(keys)
            lbl = str(args.get("target_label") or combo).strip()
            if any(k not in quick_actions._VK_MAP for k in keys):
                return {"ok": False, "error": f"Unsupported key combo: {combo}"}
            with self._lock:
                request = self._turn_user_buf or self._state.transcript or ""
            outcome = control_guard.guard.check_action(
                "press", text=combo, target_label=lbl, goal=request, auto_run=True,
            )
            vks = tuple(quick_actions._VK_MAP[k] for k in keys)
            if not outcome.ok:
                if outcome.needs_approval:
                    return self._queue_live_approval(
                        f"Press '{combo}' ({lbl})",
                        lambda c=vks, lb=lbl: (bool(quick_actions._win32_chord(c)), f"Pressed {lb}."),
                    )
                return {"ok": False, "error": outcome.reason}
            if quick_actions._win32_chord(vks):
                return {"ok": True, "result": f"Pressed {combo}."}
            return {"ok": False, "error": f"Failed pressing {combo}."}

        if name == "confirm_pending_action":
            import screen_guide
            decision = str(args.get("decision") or "approve").strip().lower()
            aid = str(args.get("approval_id") or "").strip()
            with self._lock:
                utterance = self._turn_user_buf or self._state.transcript or ""
            waiting_items = approvals.waiting()
            if not waiting_items:
                if decision == "deny" and screen_guide.guide.state().get("active"):
                    screen_guide.guide.stop("user")
                    return {"ok": True, "result": "Cancelled Screen Guide."}
                return {"ok": False, "error": "There are no pending confirmations right now."}
            target_item = next((w for w in waiting_items if aid and w["id"] == aid), None)
            if not aid and len(waiting_items) == 1:
                target_item = waiting_items[0]
            if not target_item:
                return {"ok": False, "error": "Multiple actions are pending; ask user to choose on screen."}

            if decision != "deny":
                return {"ok": False, "waitingApproval": True, "approvalId": target_item["id"],
                        "error": "Please confirm this action on screen in Approvals."}
            else:
                if not approvals.is_negative(utterance):
                    return {"ok": False, "error": "Ask the user to confirm cancelling first."}
                payload, _ = approvals.decide(target_item["id"], "deny")
                if screen_guide.guide.state().get("status") == "paused":
                    screen_guide.guide.stop("user")
                return {"ok": True, "result": str(payload.get("result") or "Cancelled.")}

        if name == "open_app":
            target = str(args.get("target") or "").strip()
            if not target:
                return {"ok": False, "error": "Specify an app or website name."}
            if tool_policy.open_requires_approval(target, is_url=False):
                return self._queue_live_approval(
                    f"Open '{target}'",
                    lambda t=target: self._open_target_as_tuple(t),
                )
            return self._open_target_direct(target)

        if name in ("find_local_files", "list_folder", "open_local_file"):
            return self._dispatch_tool_safely(name, dict(args))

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
            if act == "open_url":
                clean_args = tool_policy.prepare_args("system_control", {"action": act, "target": tgt})
                tgt_clean = str(clean_args.get("target") or "").strip()
                if tool_policy.is_dangerous_open_target(tgt_clean):
                    return {"ok": False, "error": f"Blocked unsafe URL '{tgt}'."}
                if tool_policy.open_requires_approval(tgt_clean, is_url=True):
                    return self._queue_live_approval(
                        f"Open URL '{tgt_clean}'",
                        lambda u=tgt_clean: self._open_target_as_tuple(u),
                    )
                return self._open_target_direct(tgt_clean)
            return self._dispatch_tool_safely("system_control", {"action": act, "target": tgt})
        if name in ("manage_tasks", "add_reminder", "manage_focus", "search_web", "get_daily_briefing", "store_user_memory"):
            return self._dispatch_tool_safely(name, dict(args))

        return {"ok": False, "error": f"Unknown Live tool: {name}"}

    def _open_target_as_tuple(self, target: str) -> Tuple[bool, str]:
        res = self._open_target_direct(target)
        return bool(res.get("ok")), str(res.get("result") or res.get("error") or "Done.")

    def _open_target_direct(self, target: str) -> Dict[str, Any]:
        import os
        import webbrowser
        import sys
        import app_launcher
        import local_commands
        import local_files
        clean = local_commands._normalize_open_target(target)
        if not clean:
            return {"ok": False, "error": "Specify an application or site."}
        if tool_policy.is_dangerous_open_target(clean):
            return {"ok": False, "error": f"Blocked unsafe target '{clean}'."}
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
        ext_cand = os.path.splitext(clean)[1].lower()
        if ext_cand in local_files.SAFE_OPEN_EXTS and not clean.startswith(("http://", "https://", "www.")):
            local_res = local_files.open_local_file(clean)
            if local_res.get("ok") or local_res.get("blocked") or local_res.get("ambiguous"):
                return local_res
        if clean.startswith(("http://", "https://")):
            webbrowser.open(clean)
            return {"ok": True, "opened": clean, "result": f"Opened {clean} in your browser."}
        opened = app_launcher.launch(clean)
        if opened:
            return {"ok": True, "opened": str(opened), "result": f"Opened {opened}."}
        open_by_name = getattr(srv, "_open_app_by_name", None) if srv else None
        if callable(open_by_name) and open_by_name(clean):
            return {"ok": True, "opened": clean, "result": f"Opened {clean}."}
        found_local = local_files.find_local_files(clean, limit=3)
        if found_local.get("matches") and found_local["matches"][0]["score"] >= 0.72:
            return local_files.open_local_file(clean)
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
                self._screen_epoch += 1
                self._mic_epoch += 1
                self._stop_native_screen()
                self._state.active = False
                self._state.streaming_mic = False
                self._state.streaming_screen = False
                self._state.native_screen = False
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
                            item = self._current_payload(item)
                            if item is None:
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
