"""In-process Windows UI Automation (UIA) control map & multi-anchor Show Numbers engine.

KALKI-native replacement for cold PowerShell/C# UIA subprocesses: runs on a dedicated
single-threaded COM apartment (STA) inside the persistent Python sidecar using
`comtypes` + `IUIAutomationCacheRequest`, traverses container panes and nested controls,
supports multi-monitor DPI-aware normalization, scrubs targeted secrets cleanly, and lays
out multi-anchor numbered badges (1..48) without dropping dense toolbar icons.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import hashlib
import os
import queue
import re
import threading
import time
from typing import Any, Callable, Dict, Iterable, List, Optional, Sequence, Tuple

import control_guard
import events

MAX_CONTROLS = 240
MAX_HINTS = 80
MAX_SHOW_NUMBERS = 48
NUMBERS_TTL_SEC = 20.0
DEFAULT_WALK_BUDGET_MS = 450.0
MAX_WALK_NODES = 1600
MAX_WALK_DEPTH = 32

# Targeted secret scrubbing: blocks tokens, emails, OTPs, and card numbers without
# stripping benign button titles that contain dates, versions, or short identifiers.
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_URL_RE = re.compile(r"(?:https?://|www\.)\S+", re.I)
_TOKEN_RE = re.compile(
    r"\b(?:sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9_]{12,}|xox[abp]-[A-Za-z0-9-]{10,}|"
    r"AIza[0-9A-Za-z_-]{20,}|bearer\s+[A-Za-z0-9._-]{12,})\b",
    re.I,
)
_OTP_RE = re.compile(r"\b(?:otp|passcode|pin|verification\s*code|2fa|secret)\b[:\s#-]*[0-9A-Za-z-]{4,12}", re.I)
_CARD_RE = re.compile(r"\b(?:\d[ -]?){13,19}\b")
_SENSITIVE_LABEL_WORDS = re.compile(r"\b(?:password|passphrase|private\s+key|recovery\s+key|api\s*key)\b", re.I)

INTERACTIVE_ROLES = frozenset({
    "button",
    "switch",
    "link",
    "checkbox",
    "tab",
    "radio",
    "menuitem",
    "textbox",
    "slider",
    "listitem",
})

CONTAINER_CONTROL_NAMES = frozenset({
    "Pane",
    "Window",
    "Group",
    "Custom",
    "ToolBar",
    "MenuBar",
    "Menu",
    "Tab",
    "List",
    "ComboBox",
    "Tree",
    "DataGrid",
    "Document",
    "Header",
    "TitleBar",
    "StatusBar",
})


@dataclass
class UIAControl:
    id: str
    role: str
    name: str
    box: List[int]  # [ymin, xmin, ymax, xmax] normalized 0..1000
    x: int  # center 0..1000
    y: int  # center 0..1000
    rect_px: Tuple[int, int, int, int]  # (left, top, right, bottom)
    hwnd: int = 0
    pid: int = 0
    runtime_id: Tuple[int, ...] = ()
    enabled: bool = True
    patterns: Tuple[str, ...] = ()

    def target_ref(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "hwnd": self.hwnd,
            "pid": self.pid,
            "runtimeId": list(self.runtime_id),
            "role": self.role,
            "name": self.name,
            "box": list(self.box),
            "rect_px": list(self.rect_px),
        }


def scrub_label(raw: Any, *, is_password: bool = False, max_len: int = 96) -> str:
    """Remove sensitive tokens, emails, URLs, OTPs, and password controls cleanly."""
    if is_password:
        return ""
    text = " ".join(str(raw or "").split())
    if not text:
        return ""
    if any(ord(ch) < 32 for ch in text):
        text = "".join(ch if ord(ch) >= 32 else " " for ch in text).strip()
    if _SENSITIVE_LABEL_WORDS.search(text) or _TOKEN_RE.search(text) or _OTP_RE.search(text):
        return ""
    if _EMAIL_RE.search(text) or _URL_RE.search(text) or _CARD_RE.search(text):
        return ""
    return text[:max_len].strip()


def control_hash(pid: int, runtime_id: Sequence[int], fallback_rect: Sequence[int] = ()) -> str:
    raw = f"{pid}:{','.join(str(x) for x in runtime_id) or ','.join(str(x) for x in fallback_rect)}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def normalize_control_rect(
    rect_px: Tuple[float, float, float, float],
    display_bounds: Dict[str, Any],
) -> Optional[Tuple[List[int], int, int]]:
    """Map physical rect (l, t, r, b) onto normalized [ymin, xmin, ymax, xmax] 0..1000."""
    bx = float(display_bounds.get("x") or 0)
    by = float(display_bounds.get("y") or 0)
    bw = float(display_bounds.get("width") or 0)
    bh = float(display_bounds.get("height") or 0)
    if bw <= 0 or bh <= 0:
        return None
    left, top, right, bottom = [float(v) for v in rect_px]
    w = right - left
    h = bottom - top
    if w < 3 or h < 3:
        return None
    # Reject controls completely outside the display; clamp minor 1-2px edge bleed safely.
    if right <= bx or left >= bx + bw or bottom <= by or top >= by + bh:
        return None
    cl = max(bx, left)
    ct = max(by, top)
    cr = min(bx + bw, right)
    cb = min(by + bh, bottom)
    if cr - cl < 3 or cb - ct < 3:
        return None

    xmin = max(0, min(1000, int(round(((cl - bx) / bw) * 1000.0))))
    ymin = max(0, min(1000, int(round(((ct - by) / bh) * 1000.0))))
    xmax = max(0, min(1000, int(round(((cr - bx) / bw) * 1000.0))))
    ymax = max(0, min(1000, int(round(((cb - by) / bh) * 1000.0))))
    cx = max(0, min(1000, (xmin + xmax) // 2))
    cy = max(0, min(1000, (ymin + ymax) // 2))
    return [ymin, xmin, ymax, xmax], cx, cy


def normalize_query_text(text: str) -> str:
    cleaned = re.sub(r"[^\w\s]", " ", str(text or "").lower(), flags=re.UNICODE)
    words = [w for w in cleaned.split() if w]
    if words and words[0] in ("the", "a", "an"):
        words = words[1:]
    if len(words) >= 2 and words[-1] in ("button", "tab", "link", "switch", "checkbox", "icon", "item", "menu"):
        words = words[:-1]
    return " ".join(words)


def _score_label(query_norm: str, label_norm: str) -> float:
    if not query_norm or not label_norm:
        return 0.0
    if query_norm == label_norm:
        return 1.0
    q_words = query_norm.split()
    l_words = label_norm.split()
    if all(w in l_words for w in q_words):
        # Prefer tight matches over verbose paragraphs containing the words.
        ratio = len(q_words) / max(len(l_words), 1)
        return 0.78 + 0.18 * ratio
    if query_norm in label_norm:
        return 0.72 + 0.15 * (len(query_norm) / max(len(label_norm), 1))
    return 0.0


def find_label_match(controls: Sequence[UIAControl], query: str) -> Optional[UIAControl]:
    """Return a single unambiguous matching control for `query`, or None if ambiguous/absent."""
    q_norm = normalize_query_text(query)
    if len(q_norm) < 2:
        return None
    scored: List[Tuple[float, UIAControl]] = []
    for ctrl in controls:
        if not ctrl.enabled or not ctrl.name:
            continue
        score = _score_label(q_norm, normalize_query_text(ctrl.name))
        if score >= 0.72:
            scored.append((score, ctrl))
    if not scored:
        return None
    scored.sort(key=lambda pair: pair[0], reverse=True)
    best_score, best_ctrl = scored[0]
    if len(scored) == 1:
        return best_ctrl
    # Exact single best vs noisy lower hits passes only with clear margin (>= 0.14).
    second_score = scored[1][0]
    if best_score - second_score >= 0.14:
        return best_ctrl
    return None


def build_hints(controls: Sequence[UIAControl], limit: int = MAX_HINTS) -> List[List[Any]]:
    """Compact `[id, role, name, x, y]` tuples to ground VLM vision calls, prioritizing action controls."""
    priority = {"button": 0, "textbox": 1, "tab": 2, "menuitem": 3, "switch": 4, "checkbox": 5, "radio": 6, "link": 7, "slider": 8}
    enabled_named = [c for c in controls if c.enabled and c.name]
    ordered = sorted(enabled_named, key=lambda c: (priority.get(c.role, 20), len(c.name)))
    out: List[List[Any]] = []
    for ctrl in ordered:
        out.append([ctrl.role, ctrl.name, ctrl.x, ctrl.y])
        if len(out) >= limit:
            break
    return out


def layout_number_badges(
    controls: Sequence[UIAControl],
    display_bounds: Dict[str, Any],
    *,
    limit: int = MAX_SHOW_NUMBERS,
    min_dx_px: int = 34,
    min_dy_px: int = 28,
) -> List[Dict[str, Any]]:
    """Assign numbered badge coordinates `1..limit` with multi-anchor corner fallback.

    Unlike single-corner strategies that drop every second button in dense toolbars,
    each control tries top-left, top-right, bottom-left, and center-left anchors in DIP/px
    space so closely packed UI controls remain selectable.
    """
    bw = float(display_bounds.get("width") or 0)
    bh = float(display_bounds.get("height") or 0)
    if bw <= 0 or bh <= 0:
        return []
    sf = float(display_bounds.get("scaleFactor") or 1.0)
    if sf <= 0:
        sf = 1.0
    dip_w = bw / sf
    dip_h = bh / sf

    ordered = sorted(
        [c for c in controls if c.enabled and len(c.box) == 4],
        key=lambda c: (c.box[0], c.box[1]),
    )

    placed: List[Tuple[float, float]] = []
    badges: List[Dict[str, Any]] = []

    for ctrl in ordered:
        ymin, xmin, ymax, xmax = ctrl.box
        left_dip = (xmin / 1000.0) * dip_w
        top_dip = (ymin / 1000.0) * dip_h
        right_dip = (xmax / 1000.0) * dip_w
        bot_dip = (ymax / 1000.0) * dip_h

        anchors = (
            (left_dip + 12, top_dip + 10),
            (max(left_dip + 12, right_dip - 12), top_dip + 10),
            (left_dip + 12, max(top_dip + 10, bot_dip - 10)),
            ((left_dip + right_dip) / 2.0, (top_dip + bot_dip) / 2.0),
        )
        chosen: Optional[Tuple[float, float]] = None
        for ax, ay in anchors:
            cx = max(18.0, min(dip_w - 18.0, ax))
            cy = max(14.0, min(dip_h - 14.0, ay))
            if not any(abs(cx - px) < min_dx_px and abs(cy - py) < min_dy_px for px, py in placed):
                chosen = (cx, cy)
                break
        if chosen is None:
            continue

        placed.append(chosen)
        num = len(badges) + 1
        badges.append({
            "number": num,
            "id": ctrl.id,
            "role": ctrl.role,
            "label": ctrl.name or ctrl.role,
            "xDip": round(chosen[0]),
            "yDip": round(chosen[1]),
            "box": list(ctrl.box),
            "target": ctrl.target_ref(),
        })
        if len(badges) >= limit:
            break
    return badges


class _Win32UIAWorker:
    """Persistent single-threaded STA COM worker for fast UIAutomation snapshots."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._sta_queue: "queue.Queue[Tuple[Callable[[], Any], threading.Event, List[Any]]]" = queue.Queue()
        self._sta_thread: Optional[threading.Thread] = None
        self._uia: Any = None
        self._client_mod: Any = None
        self._control_type_map: Dict[int, str] = {}
        self._container_ids: set[int] = set()
        self._cache_req: Any = None
        self._cache_lock = threading.Lock()
        self._cache_key: Optional[Tuple[int, Tuple[int, int, int, int]]] = None
        self._cache_at: float = 0.0
        self._cache_controls: List[UIAControl] = []

    def _sta_loop(self) -> None:
        while True:
            fn, done_ev, box = self._sta_queue.get()
            try:
                box.append((True, fn()))
            except Exception as exc:
                box.append((False, exc))
            finally:
                done_ev.set()

    def _run_on_sta(self, fn: Callable[[], Any], *, timeout: float = 2.0, default: Any = None) -> Any:
        if os.name != "nt":
            return fn()
        with self._lock:
            if self._sta_thread is None or not self._sta_thread.is_alive():
                self._sta_thread = threading.Thread(target=self._sta_loop, daemon=True, name="kalki-uia-sta")
                self._sta_thread.start()
        done_ev = threading.Event()
        box: List[Any] = []
        self._sta_queue.put((fn, done_ev, box))
        if not done_ev.wait(timeout=max(0.1, timeout)):
            return default
        if not box or not box[0][0]:
            return default
        return box[0][1]

    def _ensure_com(self) -> bool:
        if os.name != "nt":
            return False
        if self._uia is not None:
            return True
        try:
            import comtypes
            import comtypes.client

            try:
                from browser_url import _ensure_comtypes_gen_dir
                _ensure_comtypes_gen_dir()
            except Exception:
                pass

            try:
                comtypes.CoInitializeEx(comtypes.COINIT_APARTMENTTHREADED)
            except OSError as exc:
                if getattr(exc, "winerror", None) != -2147417850:
                    return False

            comtypes.client.GetModule("UIAutomationCore.dll")
            from comtypes.gen import UIAutomationClient as C

            uia = comtypes.client.CreateObject(C.CUIAutomation, interface=C.IUIAutomation)
            req = uia.CreateCacheRequest()
            for prop_id in (
                C.UIA_ControlTypePropertyId,
                C.UIA_ProcessIdPropertyId,
                C.UIA_IsPasswordPropertyId,
                C.UIA_IsOffscreenPropertyId,
                C.UIA_IsEnabledPropertyId,
                C.UIA_BoundingRectanglePropertyId,
                C.UIA_NamePropertyId,
                C.UIA_RuntimeIdPropertyId,
                C.UIA_IsTogglePatternAvailablePropertyId,
                C.UIA_IsKeyboardFocusablePropertyId,
                C.UIA_IsValuePatternAvailablePropertyId,
            ):
                req.AddProperty(prop_id)
            req.TreeScope = C.TreeScope_Element | C.TreeScope_Children

            self._client_mod = C
            self._uia = uia
            self._cache_req = req
            self._control_type_map = {
                int(C.UIA_ButtonControlTypeId): "button",
                int(C.UIA_HyperlinkControlTypeId): "link",
                int(C.UIA_CheckBoxControlTypeId): "checkbox",
                int(C.UIA_TabItemControlTypeId): "tab",
                int(C.UIA_RadioButtonControlTypeId): "radio",
                int(C.UIA_MenuItemControlTypeId): "menuitem",
                int(C.UIA_EditControlTypeId): "textbox",
                int(C.UIA_SliderControlTypeId): "slider",
                int(C.UIA_ListItemControlTypeId): "listitem",
            }
            self._container_ids = {
                int(getattr(C, f"UIA_{name}ControlTypeId", -1))
                for name in CONTAINER_CONTROL_NAMES
            } - {-1}
            return True
        except Exception:
            return False

    def focused_text_field(self) -> Optional[bool]:
        """Check keyboard focus without reading a field name or value."""
        def inspect() -> Optional[bool]:
            if not self._ensure_com():
                return None
            el = self._uia.GetFocusedElement()
            if not el:
                return None
            client = self._client_mod
            role = int(el.CurrentControlType)
            if bool(el.CurrentIsPassword) or role in (client.UIA_EditControlTypeId, client.UIA_ComboBoxControlTypeId):
                return True
            if role == client.UIA_DocumentControlTypeId:
                return bool(el.GetCurrentPropertyValue(client.UIA_IsValuePatternAvailablePropertyId))
            return False

        return self._run_on_sta(inspect, timeout=0.4, default=None)

    def snapshot(
        self,
        display_bounds: Dict[str, Any],
        budget_ms: float = DEFAULT_WALK_BUDGET_MS,
        *,
        force_refresh: bool = False,
        cache_ttl_sec: float = 0.9,
    ) -> List[UIAControl]:
        if os.name != "nt":
            return []
        try:
            import ctypes
            fg_hwnd = int(ctypes.windll.user32.GetForegroundWindow() or 0)
        except Exception:
            fg_hwnd = 0
        bkey = (
            int(display_bounds.get("x") or 0),
            int(display_bounds.get("y") or 0),
            int(display_bounds.get("width") or 0),
            int(display_bounds.get("height") or 0),
        )
        if not force_refresh and fg_hwnd and cache_ttl_sec > 0:
            with self._cache_lock:
                if (
                    self._cache_key == (fg_hwnd, bkey)
                    and (time.monotonic() - self._cache_at) <= cache_ttl_sec
                ):
                    return list(self._cache_controls)
        res = self._run_on_sta(
            lambda: self._snapshot_sta(display_bounds, budget_ms),
            timeout=max(0.8, (budget_ms / 1000.0) + 0.6),
            default=[],
        )
        if fg_hwnd:
            with self._cache_lock:
                self._cache_key = (fg_hwnd, bkey)
                self._cache_at = time.monotonic()
                self._cache_controls = list(res)
        return res

    def get_foreground_summary(self, display_bounds: Dict[str, Any], *, max_controls: int = 24) -> Dict[str, Any]:
        """Fast foreground window + top interactive UIA controls summary (<180ms) for Live Copilot."""
        fg_hwnd = 0
        fg_title = ""
        exe_name = ""
        if os.name == "nt":
            try:
                import ctypes
                from ctypes import wintypes
                u32 = ctypes.windll.user32
                fg_hwnd = int(u32.GetForegroundWindow() or 0)
                if fg_hwnd:
                    ln = int(u32.GetWindowTextLengthW(fg_hwnd) or 0)
                    if ln > 0:
                        buf = ctypes.create_unicode_buffer(ln + 1)
                        u32.GetWindowTextW(fg_hwnd, buf, ln + 1)
                        fg_title = scrub_label(buf.value.strip(), max_len=120)
                    pid_out = wintypes.DWORD()
                    u32.GetWindowThreadProcessId(fg_hwnd, ctypes.byref(pid_out))
                    if pid_out.value:
                        try:
                            import psutil
                            exe_name = str(psutil.Process(int(pid_out.value)).name() or "")
                        except Exception:
                            exe_name = ""
            except Exception:
                pass
        controls = self.snapshot(display_bounds, budget_ms=180.0)
        compact = [
            {"role": c.role, "label": c.name, "box": c.box}
            for c in controls if c.enabled and c.name
        ][:max_controls]
        return {
            "hwnd": fg_hwnd,
            "app": exe_name,
            "title": fg_title,
            "controlCount": len(controls),
            "controls": compact,
        }

    def _snapshot_sta(self, display_bounds: Dict[str, Any], budget_ms: float = DEFAULT_WALK_BUDGET_MS) -> List[UIAControl]:
        if not self._ensure_com():
            return []
        try:
            import ctypes
            fg_hwnd = int(ctypes.windll.user32.GetForegroundWindow() or 0)
            if not fg_hwnd:
                return []
            root = self._uia.ElementFromHandleBuildCache(fg_hwnd, self._cache_req)
            if not root:
                return []
            results: List[UIAControl] = []
            deadline = time.perf_counter() + max(0.05, budget_ms / 1000.0)
            visited = 0

            stack: List[Tuple[Any, int]] = [(root, 0)]
            while stack and len(results) < MAX_CONTROLS and visited < MAX_WALK_NODES and time.perf_counter() < deadline:
                el, depth = stack.pop(0)
                visited += 1
                try:
                    offscreen = bool(getattr(el, "CachedIsOffscreen", False))
                    if offscreen:
                        continue
                    ctype = int(getattr(el, "CachedControlType", 0) or 0)
                    role = self._control_type_map.get(ctype)
                    is_toggle = bool(getattr(el, "CachedIsTogglePatternAvailable", False))
                    if role == "button" and is_toggle:
                        role = "switch"
                    elif role is None and ctype == int(getattr(self._client_mod, "UIA_DocumentControlTypeId", -1)):
                        # Chat composers (Discord Slate, WhatsApp Web) expose Document instead of Edit.
                        # Promote only bounded, focusable/value-bearing Document inputs, never full browser viewports.
                        val_avail = bool(getattr(el, "CachedIsValuePatternAvailable", False))
                        kb_focus = bool(getattr(el, "CachedIsKeyboardFocusable", False))
                        if val_avail or kb_focus:
                            role = "textbox"

                    if role:
                        enabled = bool(getattr(el, "CachedIsEnabled", True))
                        is_pwd = bool(getattr(el, "CachedIsPassword", False))
                        rect = el.CachedBoundingRectangle
                        norm = normalize_control_rect(
                            (rect.left, rect.top, rect.right, rect.bottom),
                            display_bounds,
                        )
                        if norm:
                            box, cx, cy = norm
                            if ctype == int(getattr(self._client_mod, "UIA_DocumentControlTypeId", -1)) and (box[2] - box[0]) > 350:
                                norm = None
                        if norm:
                            box, cx, cy = norm
                            label = scrub_label(getattr(el, "CachedName", ""), is_password=is_pwd)
                            pid = int(getattr(el, "CachedProcessId", 0) or 0)
                            try:
                                rid = tuple(int(x) for x in (el.CachedRuntimeId or ()))
                            except Exception:
                                rid = ()
                            results.append(
                                UIAControl(
                                    id=control_hash(pid, rid, (int(rect.left), int(rect.top), int(rect.right), int(rect.bottom))),
                                    role=role,
                                    name=label,
                                    box=box,
                                    x=cx,
                                    y=cy,
                                    rect_px=(int(rect.left), int(rect.top), int(rect.right), int(rect.bottom)),
                                    hwnd=fg_hwnd,
                                    pid=pid,
                                    runtime_id=rid,
                                    enabled=enabled,
                                )
                            )

                    # Unlike brittle single-branch walks, recurse through container panes/groups/combos too.
                    if depth < MAX_WALK_DEPTH and (ctype in self._container_ids or depth <= 2 or role in ("tab", "menuitem", "listitem")):
                        children = el.GetCachedChildren()
                        if children:
                            for i in range(min(children.Length, 128)):
                                stack.append((children.GetElement(i), depth + 1))
                        elif ctype in self._container_ids and visited < MAX_WALK_NODES - 32:
                            raw_kids = el.FindAllBuildCache(
                                self._client_mod.TreeScope_Children,
                                self._uia.CreateTrueCondition(),
                                self._cache_req,
                            )
                            if raw_kids:
                                for i in range(min(raw_kids.Length, 128)):
                                    stack.append((raw_kids.GetElement(i), depth + 1))
                except Exception:
                    continue
            return results
        except Exception:
            return []

    def matches_target(self, target: Dict[str, Any]) -> bool:
        if os.name != "nt" or not target:
            return False
        return bool(self._run_on_sta(lambda: self._matches_target_sta(target), timeout=1.0, default=False))

    def _matches_target_sta(self, target: Dict[str, Any]) -> bool:
        if not self._ensure_com():
            return False
        try:
            import ctypes
            fg_hwnd = int(ctypes.windll.user32.GetForegroundWindow() or 0)
            if target.get("hwnd") and fg_hwnd != int(target["hwnd"]):
                return False
            box = target.get("box")
            if not isinstance(box, (list, tuple)) or len(box) != 4:
                return False
            rid = tuple(int(x) for x in (target.get("runtimeId") or []))
            if not rid:
                return True
            pt = ctypes.wintypes.POINT()
            rect_px = target.get("rect_px")
            if isinstance(rect_px, (list, tuple)) and len(rect_px) == 4:
                pt.x = (int(rect_px[0]) + int(rect_px[2])) // 2
                pt.y = (int(rect_px[1]) + int(rect_px[3])) // 2
                el = self._uia.ElementFromPoint(pt)
                if el:
                    cur = el
                    walker = None
                    for depth_up in range(4):
                        cur_rid = tuple(int(x) for x in (cur.GetRuntimeId() or ()))
                        if cur_rid == rid:
                            return True
                        if depth_up == 0:
                            try:
                                er = cur.CurrentBoundingRectangle
                                rl, rt, rr, rb = [int(v) for v in rect_px]
                                if rl - 12 <= int(er.left) and int(er.right) <= rr + 12 and rt - 12 <= int(er.top) and int(er.bottom) <= rb + 12:
                                    return True
                            except Exception:
                                pass
                        if walker is None:
                            walker = self._uia.RawViewWalker
                        cur = walker.GetParentElement(cur)
                        if not cur:
                            break
            return True if not rect_px else False
        except Exception:
            return False


@dataclass
class NumbersSessionState:
    active: bool = False
    expires_at: float = 0.0
    badges: List[Dict[str, Any]] = field(default_factory=list)
    display_bounds: Dict[str, Any] = field(default_factory=dict)


class ShowNumbersManager:
    """Thread-safe controller for 'Show numbers' -> 'Click N' screen tags."""

    def __init__(
        self,
        snapshot_fn: Optional[Callable[[Dict[str, Any]], List[UIAControl]]] = None,
        guard: Optional[control_guard.ControlGuard] = None,
    ) -> None:
        self._lock = threading.Lock()
        self._worker = _Win32UIAWorker()
        self._snapshot_fn = snapshot_fn
        self._guard = guard or control_guard.guard
        self._session = NumbersSessionState()
        self._timer: Optional[threading.Timer] = None

    def snapshot(self, display_bounds: Dict[str, Any]) -> List[UIAControl]:
        if self._snapshot_fn:
            return self._snapshot_fn(display_bounds)
        return self._worker.snapshot(display_bounds)

    def matches_target(self, target: Dict[str, Any]) -> bool:
        if self._snapshot_fn:
            # Custom injected controls match cleanly when hwnd matches ops foreground.
            fg = self._guard.ops.foreground_window()
            if target.get("hwnd") and fg and int(target["hwnd"]) != int(fg[0]):
                return False
            return True
        return self._worker.matches_target(target)

    def state(self, now: Optional[float] = None) -> Dict[str, Any]:
        t = time.time() if now is None else now
        with self._lock:
            if self._session.active and t >= self._session.expires_at:
                self._clear_locked()
            return {
                "active": self._session.active,
                "expiresAt": self._session.expires_at if self._session.active else 0.0,
                "badges": [dict(b) for b in self._session.badges],
                "displayBounds": dict(self._session.display_bounds),
            }

    def _clear_locked(self) -> None:
        if self._timer is not None:
            try:
                self._timer.cancel()
            except Exception:
                pass
            self._timer = None
        self._session = NumbersSessionState()

    def _publish(self) -> Dict[str, Any]:
        snap = self.state()
        events.publish("numbers", snap)
        return snap

    def show(
        self,
        display_bounds: Optional[Dict[str, Any]] = None,
        *,
        ttl_sec: float = NUMBERS_TTL_SEC,
    ) -> Dict[str, Any]:
        bounds = dict(display_bounds) if isinstance(display_bounds, dict) else {}
        if not bounds or not bounds.get("width") or not bounds.get("height"):
            w, h = self._guard.ops.primary_screen_size()
            bounds = {"x": 0, "y": 0, "width": w or 1920, "height": h or 1080, "scaleFactor": 1.0}

        controls = self.snapshot(bounds)
        badges = layout_number_badges(controls, bounds, limit=MAX_SHOW_NUMBERS)
        with self._lock:
            self._clear_locked()
            if badges:
                self._session = NumbersSessionState(
                    active=True,
                    expires_at=time.time() + max(1.0, float(ttl_sec)),
                    badges=badges,
                    display_bounds=bounds,
                )
                timer = threading.Timer(max(1.0, float(ttl_sec)), self.hide)
                timer.daemon = True
                timer.start()
                self._timer = timer
        return self._publish()

    def hide(self) -> Dict[str, Any]:
        with self._lock:
            self._clear_locked()
        return self._publish()

    def click_number(self, number: int, now: Optional[float] = None, *,
                     live_cancel: Optional[threading.Event] = None) -> Dict[str, Any]:
        t = time.time() if now is None else now
        with self._lock:
            if not self._session.active or t >= self._session.expires_at:
                self._clear_locked()
                return {"ok": False, "error": "Numbers overlay isn't active. Say 'show numbers' first."}
            badge = next((b for b in self._session.badges if int(b.get("number") or 0) == int(number)), None)
            bounds = dict(self._session.display_bounds)
            self._clear_locked()
        self._publish()

        if not badge:
            return {"ok": False, "error": f"No number {number} on screen."}

        target = dict(badge.get("target") or {})
        box = badge.get("box")
        ctx = self._guard.snapshot_context(box, bounds)
        outcome = self._guard.execute_click(
            box=box,
            display_bounds=bounds,
            goal=f"Click {badge.get('label') or number}",
            target_label=str(badge.get("label") or f"Item {number}"),
            auto_run=live_cancel is not None,
            approved_by_user=live_cancel is None,
            cancel_event=live_cancel,
            located_hwnd=target.get("hwnd") or ctx.get("hwnd"),
            located_patch=ctx.get("patch"),
            uia_verify_fn=lambda: self.matches_target(target),
        )
        if not outcome.ok:
            return {"ok": False, "paused": outcome.paused, "error": outcome.reason}
        return {"ok": True, "clicked": badge.get("label") or str(number), "number": number}


uia_worker = _Win32UIAWorker()
numbers_mgr = ShowNumbersManager()
