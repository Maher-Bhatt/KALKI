"""Thread-safe WebSocket event hub bridging sync server threads to /ws/events clients."""

import asyncio
from contextlib import suppress
import logging
import threading
import time
from typing import Any, Callable, Dict, Optional, Tuple

_logger = logging.getLogger(__name__)

_lock = threading.Lock()
_subscribers: Dict[int, Tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = {}
_next_id = 1

_status_dirty = threading.Event()
_stop_event = threading.Event()
_status_builder: Optional[Callable[[], Dict[str, Any]]] = None
_loop_started = False
_last_status_sig: Optional[str] = None


def subscribe(loop: asyncio.AbstractEventLoop, maxsize: int = 128) -> Tuple[int, asyncio.Queue]:
    """Register an asyncio queue for the calling WebSocket connection."""
    global _next_id
    q: asyncio.Queue = asyncio.Queue(maxsize=maxsize)
    with _lock:
        sub_id = _next_id
        _next_id += 1
        _subscribers[sub_id] = (loop, q)
    return sub_id, q


def unsubscribe(sub_id: int) -> None:
    """Remove a WebSocket subscriber."""
    with _lock:
        _subscribers.pop(sub_id, None)


def subscriber_count() -> int:
    with _lock:
        return len(_subscribers)


def _enqueue(q: asyncio.Queue, event: Dict[str, Any]) -> None:
    if q.full():
        with suppress(asyncio.QueueEmpty):
            q.get_nowait()
    with suppress(asyncio.QueueFull):
        q.put_nowait(event)


def publish(event_type: str, data: Any = None) -> None:
    """Publish an event to every connected /ws/events subscriber without blocking."""
    with _lock:
        targets = list(_subscribers.values())
    if not targets:
        return
    payload = {"type": event_type, "data": data, "ts": time.time()}
    for loop, q in targets:
        if not loop.is_closed():
            with suppress(RuntimeError):
                loop.call_soon_threadsafe(_enqueue, q, payload)


def notify_status() -> None:
    """Wake the status emitter so connected /ws/events clients receive a fresh snapshot."""
    _status_dirty.set()


def set_status_builder(builder: Callable[[], Dict[str, Any]]) -> None:
    """Register the function that produces the /api/status snapshot."""
    global _status_builder
    _status_builder = builder


def _status_signature(payload: Dict[str, Any]) -> str:
    import json
    volatile_free = {k: v for k, v in payload.items() if k not in ("uptimeSec", "timeFull")}
    focus_val = volatile_free.get("focus")
    if isinstance(focus_val, dict):
        volatile_free["focus"] = {
            fk: fv for fk, fv in focus_val.items() if fk not in ("remainingSec", "serverTime")
        }
    return json.dumps(volatile_free, sort_keys=True, default=str)


def emit_status_now(force: bool = True) -> None:
    """Build and broadcast one status snapshot when subscribers are connected."""
    global _last_status_sig
    builder = _status_builder
    if builder is None or subscriber_count() == 0:
        return
    try:
        payload = builder()
    except Exception as exc:
        _logger.debug("status snapshot failed: %s", exc)
        return
    try:
        sig = _status_signature(payload)
    except Exception:
        sig = None
    if not force and sig is not None and sig == _last_status_sig:
        return
    _last_status_sig = sig
    publish("status", payload)


def start_status_loop(
    builder: Optional[Callable[[], Dict[str, Any]]] = None,
    interval_sec: float = 2.0,
) -> None:
    """Start the background status emitter thread once."""
    global _loop_started
    if builder is not None:
        set_status_builder(builder)
    with _lock:
        if _loop_started:
            return
        _loop_started = True
        _stop_event.clear()

    def _run() -> None:
        last_periodic = 0.0
        while not _stop_event.is_set():
            triggered = _status_dirty.wait(timeout=0.4)
            if _stop_event.is_set():
                break
            now = time.monotonic()
            if triggered:
                # Coalesce bursts of state changes within a 50ms window.
                _status_dirty.clear()
                time.sleep(0.05)
                _status_dirty.clear()
                if subscriber_count() > 0:
                    emit_status_now(force=True)
                    last_periodic = time.monotonic()
            elif now - last_periodic >= interval_sec:
                last_periodic = now
                if subscriber_count() > 0:
                    emit_status_now(force=False)

    threading.Thread(target=_run, daemon=True, name="ws-status-hub").start()


def stop() -> None:
    """Stop the background status emitter thread (mainly for tests/shutdown)."""
    global _loop_started
    _stop_event.set()
    _status_dirty.set()
    with _lock:
        _loop_started = False
