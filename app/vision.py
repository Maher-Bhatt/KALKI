"""
KALKI Vision Module
===================

Handles multi-monitor screen capture, OCR, live screen analysis, and visual UI
element localization across Gemini Flash, Groq Llama 4 Vision, and KALKI Cloud.
"""

import base64
import io
import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime
from typing import Any, Dict, List, Optional

BASE_DIR = os.path.dirname(os.path.abspath(
    sys.executable if getattr(sys, "frozen", False) else __file__
))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

import cloud_ai
import config
from model_defaults import GROQ_VISION
import persona
import screen_log

try:
    from PIL import Image, ImageGrab
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

try:
    import pytesseract
    HAS_OCR = True
except ImportError:
    HAS_OCR = False

PLAN_NOTICE = "Vision and Live Copilot require KALKI Pro or Ultra. Offline PC commands still work on Free."


def vision_allowed() -> bool:
    return str(getattr(config, "ACCOUNT_PLAN", "free")).lower() in ("pro", "ultra")


VISION_MODELS = [GROQ_VISION]

SYSTEM_VISION = (
    "You are KALKI, an intelligent desktop AI assistant. Analyze the provided screenshot "
    "clearly and directly, answer the user's question accurately, and keep explanations practical."
)

SYSTEM_UI_GUIDE = (
    "You are KALKI's autonomous visual desktop agent. Analyze the screenshot (with its yellow 0..1000 coordinate grid "
    "and orange [#id] UIA markers) + [UIA_CONTROLS] and decide the SINGLE NEXT step toward the user's goal. "
    "Respond ONLY with a valid JSON object:\n"
    "{\n"
    '  "status": "found" | "done" | "uncertain",\n'
    '  "action": "click" | "type" | "key" | "scroll",\n'
    '  "uia_id": integer | null,\n'
    '  "instruction": "Short natural spoken description of this step (1 crisp sentence).",\n'
    '  "target_label": "Exact visible control or field name",\n'
    '  "box": [ymin, xmin, ymax, xmax] | null,\n'
    '  "text": "Exact string to type when action is type",\n'
    '  "press_enter": true | false,\n'
    '  "keys": ["ctrl", "l"],\n'
    '  "direction": "down" | "up"\n'
    "}\n"
    "Rules:\n"
    "- Prefer matching an annotated [#id] control in [UIA_CONTROLS] by setting uia_id and copying its exact box.\n"
    "- Otherwise read box carefully from the yellow 0..1000 grid lines (top/left rulers show 200, 400, 600, 800; "
    "box MUST be integers 0..1000 normalized to this image, ymin < ymax, xmin < xmax).\n"
    "- Never guess a top channel/header if the control (like Discord's '+' Add a Server icon) is at the bottom-left server rail.\n"
    "- For filling search bars: action='type' with input box (so KALKI focuses it first), exact 'text', and 'press_enter' true if submitting search.\n"
    "- For composing a message or reply in a chat app (WhatsApp, Discord, Instagram, Telegram): first click the person/chat if not open, then action='type' on the message textbox with 'text' set to the drafted message and 'press_enter': false (NEVER submit yet), then locate the visible Send button only if sending was requested. For a draft alone report done after typing.\n"
    "- For shortcuts (e.g. ctrl+k, enter, escape): action='key' with lowercase key list.\n"
    "- For revealing hidden playlist/list items: action='scroll' with direction 'down' or 'up'.\n"
    "- If the goal is ALREADY complete (e.g. target song/playlist is visibly playing or created): set status='done' and box=null.\n"
    "- Never output markdown fences or commentary outside JSON."
)


def _valid_key(name: str) -> str:
    val = str(getattr(config, name, "") or "").strip()
    if not val or val.upper().startswith(("PASTE_", "YOUR_")):
        return ""
    return val


def take_screenshot(display_bounds: Optional[Dict[str, Any]] = None) -> Optional["Image.Image"]:
    """Capture the target display (or reuse fresh streamer frame when live streaming) and downscale."""
    if not HAS_PIL:
        return None
    try:
        if isinstance(display_bounds, dict):
            w_chk = int(display_bounds.get("width") or 0)
            h_chk = int(display_bounds.get("height") or 0)
            if w_chk <= 0 or h_chk <= 0:
                return None
        try:
            import screen_stream
            if screen_stream.screen_streamer.is_running():
                cached = screen_stream.screen_streamer.get_recent_image(display_bounds)
                if cached is not None:
                    screen_log.note_capture()
                    cached.thumbnail((1440, 1920), Image.Resampling.BILINEAR)
                    return cached
        except Exception:
            pass
        img = None
        if isinstance(display_bounds, dict):
            try:
                x = int(display_bounds["x"])
                y = int(display_bounds["y"])
                w = int(display_bounds["width"])
                h = int(display_bounds["height"])
                if w > 0 and h > 0:
                    img = ImageGrab.grab(bbox=(x, y, x + w, y + h), all_screens=True)
                else:
                    return None
            except Exception as exc:
                print(f"[screenshot region] capture failed: {exc}")
                return None
        if img is None:
            img = ImageGrab.grab(all_screens=False)
        screen_log.note_capture()
        try:
            import screen_stream
            if isinstance(display_bounds, dict):
                screen_stream.screen_streamer.cache_external_image(
                    img, (int(display_bounds["x"]), int(display_bounds["y"]), int(display_bounds["width"]), int(display_bounds["height"]))
                )
        except Exception:
            pass
        img.thumbnail((1440, 1920), Image.Resampling.BILINEAR)
        return img
    except Exception as e:
        print(f"[screenshot] error: {e}")
        return None


def screenshot_b64(display_bounds: Optional[Dict[str, Any]] = None) -> Optional[str]:
    """Capture the target screen and encode it as a base64 JPEG string."""
    return _encode_capture(take_screenshot(display_bounds=display_bounds))


def _encode_capture(img: Optional["Image.Image"]) -> Optional[str]:
    if img is None:
        return None
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=82, optimize=True)
    return base64.b64encode(buf.getvalue()).decode()


def screenshot_save(path: Optional[str] = None) -> Optional[str]:
    """Capture the screen and save it to `path` (or Desktop by default)."""
    img = take_screenshot()
    if img is None:
        return None
    if not path:
        desk = os.path.join(os.path.expanduser("~"), "Desktop")
        path = os.path.join(desk, f"kalki_screen_{datetime.now().strftime('%Y%m%d_%H%M%S')}.png")
    try:
        img.save(path)
        return path
    except Exception as e:
        print(f"[screenshot_save] error: {e}")
        return None


def ocr_screen(display_bounds: Optional[Dict[str, Any]] = None, img: Optional["Image.Image"] = None) -> Optional[str]:
    """Capture the screen and extract text using built-in Windows OCR (multi-locale) with fallback."""
    if img is None and not HAS_PIL:
        return None
    target_img = img if img is not None else take_screenshot(display_bounds=display_bounds)
    if target_img is None:
        return None
    try:
        import ocr_native
        txt = ocr_native.extract_text(target_img)
        if txt:
            return txt
    except Exception:
        pass
    if HAS_OCR:
        try:
            return pytesseract.image_to_string(target_img).strip()
        except Exception as e:
            return f"[OCR error] {e}"
    return None


def _call_openai_vision(
    url: str,
    api_key: str,
    model: str,
    question: str,
    img_b64: str,
    *,
    mime_type: str = "image/jpeg",
    system: str = "",
    json_mode: bool = False,
    max_tokens: int = 900,
    disable_thinking: bool = False,
) -> str:
    owner_title = str(getattr(config, "OWNER_TITLE", "") or "").strip()
    addr = f" Address the user naturally (call them '{owner_title}' when natural)." if owner_title else ""
    sys_msg = system or f"{SYSTEM_VISION}{addr}"
    clean_b64 = str(img_b64 or "").strip()
    if clean_b64.startswith("data:") and "," in clean_b64:
        header, clean_b64 = clean_b64.split(",", 1)
        m = re.match(r"data:([^;]+);", header)
        if m:
            mime_type = m.group(1)
    safe_mime = mime_type if str(mime_type).startswith("image/") else "image/jpeg"
    payload: Dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": sys_msg},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": question or "What is on my screen?"},
                    {"type": "image_url", "image_url": {"url": f"data:{safe_mime};base64,{clean_b64}"}},
                ],
            },
        ],
        "max_tokens": max_tokens,
        "temperature": 0.15 if json_mode else 0.35,
    }
    if disable_thinking:
        payload["reasoning_effort"] = "none"
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "KALKI-Desktop/2.0",
            "Accept": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.loads(r.read())
        return str(data["choices"][0]["message"].get("content") or "").strip()


def ask_vision(
    question: str,
    img_b64: str,
    *,
    mime_type: str = "image/jpeg",
    json_mode: bool = False,
    system: str = "",
    max_tokens: int = 900,
) -> Optional[str]:
    """Analyze an image across Gemini Vision, Groq Llama 4 Vision, and KALKI Cloud."""
    if not vision_allowed():
        return None
    gem_key = _valid_key("GEMINI_API_KEY")
    if gem_key:
        try:
            ans = _call_openai_vision(
                "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
                gem_key,
                "gemini-3.5-flash-lite",
                question,
                img_b64,
                mime_type=mime_type,
                system=system,
                json_mode=json_mode,
                max_tokens=max_tokens,
            )
            if ans:
                return ans
        except Exception as e:
            print(f"[vision gemini] error: {e}")

    groq_key = _valid_key("GROQ_API_KEY")
    if groq_key:
        for model in VISION_MODELS:
            try:
                ans = _call_openai_vision(
                    "https://api.groq.com/openai/v1/chat/completions",
                    groq_key,
                    model,
                    question,
                    img_b64,
                    mime_type=mime_type,
                    system=system,
                    json_mode=json_mode,
                    max_tokens=max_tokens,
                    disable_thinking=True,
                )
                if ans:
                    return ans
            except Exception as e:
                print(f"[vision {model}] error: {e}")

    if cloud_ai.configured():
        try:
            ans, _model = cloud_ai.ask_vision(
                question or "What is on my screen?",
                img_b64,
                mime_type=mime_type,
                system=system,
                json_mode=json_mode,
                max_tokens=max_tokens,
            )
            if ans:
                return ans
        except Exception as e:
            print(f"[vision cloud] error: {e}")

    return None


def _clamp_box(raw_box: Any) -> Optional[List[int]]:
    if not isinstance(raw_box, (list, tuple)) or len(raw_box) != 4:
        return None
    try:
        vals = [int(round(float(v))) for v in raw_box]
    except (TypeError, ValueError):
        return None
    ymin, xmin, ymax, xmax = [max(0, min(1000, v)) for v in vals]
    if ymin > ymax:
        ymin, ymax = ymax, ymin
    if xmin > xmax:
        xmin, xmax = xmax, xmin
    if ymax - ymin < 12:
        mid = (ymin + ymax) // 2
        ymin, ymax = max(0, mid - 10), min(1000, mid + 10)
    if xmax - xmin < 12:
        mid = (xmin + xmax) // 2
        xmin, xmax = max(0, mid - 10), min(1000, mid + 10)
    return [ymin, xmin, ymax, xmax]


def _parse_guide_json(raw: str) -> Optional[Dict[str, Any]]:
    text = str(raw or "").strip()
    if not text:
        return None
    fenced = re.search(r"\{.*\}", text, re.S)
    if fenced:
        text = fenced.group(0)
    try:
        parsed = json.loads(text)
    except Exception:
        return None
    if not isinstance(parsed, dict):
        return None
    status = str(parsed.get("status") or "uncertain").lower().strip()
    if status not in ("found", "done", "uncertain"):
        status = "found" if (parsed.get("box") or parsed.get("action") in ("type", "key", "scroll")) else "uncertain"
    action = str(parsed.get("action") or "click").lower().strip()
    if action not in ("click", "type", "key", "scroll"):
        action = "click"
    instruction = str(parsed.get("instruction") or "").strip()[:280]
    target_label = str(parsed.get("target_label") or "").strip()[:80]
    text_val = str(parsed.get("text") or "")[:300]
    press_enter = bool(parsed.get("press_enter", False))
    raw_keys = parsed.get("keys")
    keys_val = [str(k).strip().lower() for k in raw_keys[:4] if str(k).strip()] if isinstance(raw_keys, list) else []
    direction_val = "up" if str(parsed.get("direction") or "").lower().strip() == "up" else "down"
    raw_uid = parsed.get("uia_id")
    uia_id = int(raw_uid) if isinstance(raw_uid, (int, float)) and not isinstance(raw_uid, bool) and int(raw_uid) >= 0 else None
    box = _clamp_box(parsed.get("box")) if status == "found" and parsed.get("box") is not None else None
    if status == "found" and action == "click" and box is None and uia_id is None:
        status = "uncertain"
    if status == "found" and action == "type" and not text_val:
        status = "uncertain"
    if status == "found" and action == "key" and not keys_val:
        status = "uncertain"
    out: Dict[str, Any] = {
        "status": status,
        "action": action,
        "instruction": instruction,
        "target_label": target_label,
        "box": box,
    }
    if uia_id is not None:
        out["uia_id"] = uia_id
    if text_val:
        out["text"] = text_val
        out["press_enter"] = press_enter
    if keys_val:
        out["keys"] = keys_val
    if action == "scroll":
        out["direction"] = direction_val
    return out


def _extract_target_phrase(goal: str) -> str:
    raw = str(goal or "").strip()
    m = re.match(
        r"^(?:please\s+)?(?:click|tap|press|open|select|highlight|point\s+to)\s+(?:on\s+)?(?:the\s+)?(.+?)(?:\s+button|\s+tab|\s+link)?[.!?]*$",
        raw,
        re.I,
    )
    if m:
        return m.group(1).strip().strip('"\'')
    if 1 <= len(raw.split()) <= 3:
        return raw.strip('"\'')
    return ""


def _default_display_bounds() -> Dict[str, Any]:
    if os.name == "nt":
        try:
            import ctypes
            u32 = ctypes.windll.user32
            w = int(u32.GetSystemMetrics(0) or 0)
            h = int(u32.GetSystemMetrics(1) or 0)
            if w > 0 and h > 0:
                return {"x": 0, "y": 0, "width": w, "height": h}
        except Exception:
            pass
    return {"x": 0, "y": 0, "width": 1920, "height": 1080}


def _prioritize_controls(controls: List[Any], limit: int = 42) -> List[Any]:
    priority = {"button": 0, "textbox": 1, "tab": 2, "menuitem": 3, "switch": 4, "checkbox": 5, "radio": 6, "link": 7, "slider": 8}
    usable = [c for c in controls if getattr(c, "enabled", True) and getattr(c, "name", "") and len(getattr(c, "box", [])) == 4]
    ordered = sorted(usable, key=lambda c: (priority.get(getattr(c, "role", ""), 20), len(getattr(c, "name", ""))))
    return ordered[:limit]


def _annotate_vlm_screenshot(img: "Image.Image", indexed_controls: List[Any]) -> "Image.Image":
    """Return a copy annotated with a 0..1000 coordinate grid and orange [#id] UIA tags."""
    if not HAS_PIL or not isinstance(img, Image.Image):
        return img
    try:
        from PIL import ImageDraw
        canvas = img.convert("RGB").copy()
        draw = ImageDraw.Draw(canvas)
        w, h = canvas.size
        grid_color = (240, 200, 80)
        for tick in range(200, 1000, 200):
            gx = int(round((tick / 1000.0) * w))
            gy = int(round((tick / 1000.0) * h))
            draw.line([(gx, 0), (gx, h)], fill=grid_color, width=1)
            draw.line([(0, gy), (w, gy)], fill=grid_color, width=1)
            draw.rectangle([max(0, gx - 16), 2, min(w - 1, gx + 18), 16], fill=(20, 18, 14))
            draw.text((max(2, gx - 13), 3), str(tick), fill=(255, 225, 110))
            draw.rectangle([2, max(0, gy - 8), 32, min(h - 1, gy + 8)], fill=(20, 18, 14))
            draw.text((4, max(2, gy - 6)), str(tick), fill=(255, 225, 110))

        for idx, ctrl in enumerate(indexed_controls):
            ymin, xmin, ymax, xmax = ctrl.box
            # Skip huge container boxes that cover large screen regions
            if (ymax - ymin) > 350 and (xmax - xmin) > 350:
                continue
            bx = int(round((xmin / 1000.0) * w))
            by = int(round((ymin / 1000.0) * h))
            bx2 = int(round((xmax / 1000.0) * w))
            by2 = int(round((ymax / 1000.0) * h))
            draw.rectangle([bx, by, bx2, by2], outline=(255, 150, 40), width=1)
            tag = f"#{idx}"
            tw = 8 + len(tag) * 6
            ty = max(0, by - 13) if by >= 14 else min(h - 14, by2 + 1)
            tx = max(0, min(w - tw - 2, bx))
            draw.rectangle([tx, ty, tx + tw, ty + 13], fill=(235, 120, 20))
            draw.text((tx + 2, ty + 1), tag, fill=(15, 12, 10))
        return canvas
    except Exception:
        return img


def _same_box(a: Any, b: Any) -> bool:
    if not isinstance(a, (list, tuple)) or not isinstance(b, (list, tuple)) or len(a) != 4 or len(b) != 4:
        return False
    return all(abs(int(x) - int(y)) <= 12 for x, y in zip(a, b))


def _already_tried_step(step_history: Optional[List[Dict[str, Any]]], box: Any, label: str) -> bool:
    if not step_history:
        return False
    low_lbl = str(label or "").strip().lower()
    # Guard against 2-step A -> B -> A oscillation, checking last 3 recent steps.
    for prev in step_history[-3:]:
        if _same_box(prev.get("box"), box) and str(prev.get("target_label") or "").strip().lower() == low_lbl:
            return True
    return False


def find_ui_element_on_screen(
    goal: str,
    step_history: Optional[List[Dict[str, Any]]] = None,
    display_bounds: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Resolve UI targets via: (1) local UIA tree, (2) local Windows OCR, (3) grid+SoM VLM with UIA/OCR snap."""
    if not vision_allowed():
        return {"ok": False, "status": "error", "instruction": PLAN_NOTICE, "box": None}
    bounds = dict(display_bounds) if isinstance(display_bounds, dict) else _default_display_bounds()
    target_phrase = _extract_target_phrase(goal)
    controls = []
    indexed_controls = []
    hints: List[List[Any]] = []
    t_uia0 = time.perf_counter() if hasattr(os, "name") else 0.0
    try:
        import uia_map
        controls = uia_map.uia_worker.snapshot(bounds)
        if controls:
            hints = uia_map.build_hints(controls)
            indexed_controls = _prioritize_controls(controls, limit=40)
            if target_phrase:
                hit = uia_map.find_label_match(controls, target_phrase)
                if hit and not _already_tried_step(step_history, hit.box, hit.name or hit.role):
                    return {
                        "ok": True,
                        "status": "found",
                        "source": "uia",
                        "latency_ms": round((time.perf_counter() - t_uia0) * 1000.0, 2),
                        "instruction": f"Click {hit.name or hit.role}.",
                        "target_label": hit.name or hit.role,
                        "box": list(hit.box),
                        "uia_target": hit.target_ref(),
                    }
    except Exception:
        controls = []
        indexed_controls = []
        hints = []

    img = take_screenshot(display_bounds=display_bounds)
    if img is None:
        return {
            "ok": False,
            "status": "error",
            "instruction": "I couldn't capture your screen right now.",
            "target_label": "",
            "box": None,
        }

    ocr_words: List[Any] = []
    try:
        import ocr_native
        from calculator_vision import keypad_box

        _, ocr_words = ocr_native.recognize_image(img)
        # Tier 2: zero-install local Windows OCR fuzzy match for explicit UI labels on any step.
        if target_phrase:
            key_box = keypad_box(img, ocr_words, target_phrase)
            if key_box and not _already_tried_step(step_history, key_box, target_phrase):
                return {
                    "ok": True, "status": "found", "source": "calculator",
                    "instruction": f"Press {target_phrase} in Calculator.",
                    "target_label": target_phrase, "box": key_box,
                }
            ocr_hit = ocr_native.match_ocr_words(ocr_words, target_phrase, *img.size)
            if ocr_hit and ocr_hit.get("box") and not _already_tried_step(step_history, ocr_hit["box"], ocr_hit["text"]):
                return {
                    "ok": True,
                    "status": "found",
                    "source": "ocr",
                    "instruction": f"Click {ocr_hit['text']}.",
                    "target_label": str(ocr_hit["text"])[:80],
                    "box": list(ocr_hit["box"]),
                }
    except Exception:
        ocr_words = []

    vlm_img = _annotate_vlm_screenshot(img, indexed_controls)
    if vlm_img.mode not in ("RGB", "L"):
        vlm_img = vlm_img.convert("RGB")
    buf = io.BytesIO()
    vlm_img.save(buf, format="JPEG", quality=84, optimize=True)
    img_b64 = base64.b64encode(buf.getvalue()).decode()

    history_lines = []
    for idx, step in enumerate(step_history or [], 1):
        lbl = step.get("target_label") or step.get("instruction") or ""
        outcome = step.get("outcome") or ""
        if lbl:
            history_lines.append(f"{idx}. {lbl}" + (f" [{outcome}]" if outcome else ""))
    history_block = "\nCompleted steps so far:\n" + "\n".join(history_lines[-6:]) if history_lines else ""
    if indexed_controls:
        som_lines = [[i, c.role, c.name, list(c.box)] for i, c in enumerate(indexed_controls)]
        hints_block = (
            "\nAnnotated UIA controls [#id, role, label, box=[ymin,xmin,ymax,xmax]]:\n"
            + json.dumps(som_lines, ensure_ascii=False)
        )
    elif hints:
        hints_block = "\nDetected UI controls [role, label, x, y] in 0..1000 coordinates:\n" + json.dumps(hints[:36], ensure_ascii=False)
    else:
        hints_block = ""
    prompt = f"User goal: {goal.strip()}{history_block}{hints_block}\nLocate the SINGLE NEXT control or action."

    raw = ask_vision(prompt, img_b64, json_mode=True, system=SYSTEM_UI_GUIDE, max_tokens=500)
    if not raw:
        return {
            "ok": False,
            "status": "error",
            "instruction": "Vision didn't respond. Check your Gemini, Groq, or KALKI Cloud connection.",
            "target_label": "",
            "box": None,
        }

    parsed = _parse_guide_json(raw)
    if not parsed:
        return {
            "ok": True,
            "status": "uncertain",
            "instruction": raw[:220],
            "target_label": "",
            "box": None,
        }

    out: Dict[str, Any] = {"ok": True, "source": "vision", **parsed}
    uid = parsed.pop("uia_id", None)
    if out.get("status") == "found" and out.get("action") in ("click", "type"):
        # Ground VLM output back to exact UIA or OCR pixel geometry whenever possible.
        matched_ctrl = None
        if uid is not None and 0 <= uid < len(indexed_controls):
            cand = indexed_controls[uid]
            # Verify the label isn't completely unrelated before snapping
            if not out.get("target_label") or cand.name.lower() in out["target_label"].lower() or out["target_label"].lower() in cand.name.lower():
                matched_ctrl = cand
        if matched_ctrl is None and controls and out.get("target_label"):
            try:
                import uia_map
                matched_ctrl = uia_map.find_label_match(controls, out["target_label"])
            except Exception:
                matched_ctrl = None
        if matched_ctrl is not None:
            out["box"] = list(matched_ctrl.box)
            out["uia_target"] = matched_ctrl.target_ref()
            out["source"] = "uia+vision"
            return out

        if ocr_words and out.get("action") == "click" and out.get("target_label"):
            try:
                import ocr_native
                ocr_hit = ocr_native.match_ocr_words(ocr_words, out["target_label"], *img.size)
                if ocr_hit and ocr_hit.get("box"):
                    oy1, ox1, oy2, ox2 = ocr_hit["box"]
                    if (oy2 - oy1) < 24:
                        oy1 = max(0, oy1 - 6)
                        oy2 = min(1000, oy2 + 6)
                    if (ox2 - ox1) < 40:
                        ox1 = max(0, ox1 - 8)
                        ox2 = min(1000, ox2 + 8)
                    out["box"] = [oy1, ox1, oy2, ox2]
                    out["source"] = "ocr+vision"
            except Exception:
                pass

    return out


def analyze_user_image(img_b64: str, question: str = "", mime_type: str = "image/jpeg") -> Dict[str, str]:
    """Analyze an uploaded image."""
    if not vision_allowed():
        return {"reply": PLAN_NOTICE, "mode": "plan_required"}
    if not img_b64:
        return {"reply": "No image received.", "mode": "error"}
    answer = ask_vision(question or "What is this image showing? Explain clearly.", img_b64, mime_type=mime_type)
    if answer:
        return {"reply": answer, "mode": "vision"}
    return {"reply": "Vision API didn't respond. Try again or configure a Gemini/Groq key.", "mode": "error"}


def analyze_screen(question: str = "") -> Dict[str, str]:
    """High-level entry point to capture the screen and analyze it (vision -> OCR fallback)."""
    if not vision_allowed():
        return {"reply": PLAN_NOTICE, "mode": "plan_required"}
    if not getattr(config, "ALLOW_SCREEN_AWARENESS", True):
        return {"reply": "Screen awareness is off. Enable it in Privacy to inspect the screen.", "mode": "error"}
    frame = take_screenshot()
    img_b64 = _encode_capture(frame)
    if not img_b64:
        return {"reply": "Screen capture isn't available right now.", "mode": "error"}

    answer = ask_vision(question, img_b64)
    if answer:
        return {"reply": answer, "mode": "vision"}

    # Analyze exactly the same frame even if the user switches apps while waiting.
    text = ocr_screen(img=frame) or ""
    if not text:
        return {
            "reply": "I captured the screen but couldn't read it via vision or OCR.",
            "mode": "error",
        }
    return {"reply": "", "mode": "ocr", "ocr": text, "question": question}
