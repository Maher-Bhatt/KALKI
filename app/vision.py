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


VISION_MODELS = [
    # Groq active vision models — ordered by speed -> capability
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "meta-llama/llama-4-maverick-17b-128e-instruct",
]

SYSTEM_VISION = (
    "You are KALKI, an intelligent desktop AI assistant. Analyze the provided screenshot "
    "clearly and directly, answer the user's question accurately, and keep explanations practical."
)

SYSTEM_UI_GUIDE = (
    "You are KALKI's autonomous visual desktop agent. Analyze the screenshot + [UIA_HINTS] and decide the SINGLE NEXT step toward the user's goal. Respond ONLY with a valid JSON object:\n"
    "{\n"
    '  "status": "found" | "done" | "uncertain",\n'
    '  "action": "click" | "type" | "key" | "scroll",\n'
    '  "instruction": "Short natural spoken description of this step (1 crisp sentence).",\n'
    '  "target_label": "Short control or field name (2-5 words)",\n'
    '  "box": [ymin, xmin, ymax, xmax] | null,\n'
    '  "text": "Exact string to type when action is type",\n'
    '  "press_enter": true | false,\n'
    '  "keys": ["ctrl", "l"],\n'
    '  "direction": "down" | "up"\n'
    "}\n"
    "Rules:\n"
    "- box MUST be integers 0..1000 normalized to this image (ymin < ymax, xmin < xmax).\n"
    "- For clicking buttons/tabs/links/items: action='click' with accurate box.\n"
    "- For filling search bars or text inputs: action='type' with input box (so KALKI focuses it first), exact 'text', and 'press_enter' true if submitting search.\n"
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
    """Capture the target display (or primary display) and downscale to a reasonable payload width."""
    if not HAS_PIL:
        return None
    try:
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
        max_w = 1440
        if img.width > max_w:
            ratio = max_w / img.width
            img = img.resize((max_w, int(img.height * ratio)), Image.Resampling.LANCZOS)
        return img
    except Exception as e:
        print(f"[screenshot] error: {e}")
        return None


def screenshot_b64(display_bounds: Optional[Dict[str, Any]] = None) -> Optional[str]:
    """Capture the target screen and encode it as a base64 JPEG string."""
    img = take_screenshot(display_bounds=display_bounds)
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
        return str(data["choices"][0]["message"]["content"]).strip()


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
                "gemini-2.5-flash",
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
    box = _clamp_box(parsed.get("box")) if status == "found" and parsed.get("box") is not None else None
    if status == "found" and action == "click" and box is None:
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


def find_ui_element_on_screen(
    goal: str,
    step_history: Optional[List[Dict[str, Any]]] = None,
    display_bounds: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Resolve UI targets via: (1) local UIA tree, (2) local Windows OCR, (3) VLM with UIA hints."""
    if not vision_allowed():
        return {"ok": False, "status": "error", "instruction": PLAN_NOTICE, "box": None}
    bounds = dict(display_bounds) if isinstance(display_bounds, dict) else {"x": 0, "y": 0, "width": 1920, "height": 1080}
    target_phrase = _extract_target_phrase(goal)
    controls = []
    hints: List[List[Any]] = []
    t_uia0 = time.perf_counter() if hasattr(os, "name") else 0.0
    try:
        import uia_map
        controls = uia_map.uia_worker.snapshot(bounds)
        if controls:
            hints = uia_map.build_hints(controls)
            if target_phrase and not step_history:
                hit = uia_map.find_label_match(controls, target_phrase)
                if hit:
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

    # Tier 2: zero-install local Windows OCR fuzzy match for explicit single-step labels.
    if target_phrase and not step_history:
        try:
            import ocr_native
            from calculator_vision import keypad_box

            _, words = ocr_native.recognize_image(img)
            key_box = keypad_box(img, words, target_phrase)
            if key_box:
                return {
                    "ok": True, "status": "found", "source": "calculator",
                    "instruction": f"Press {target_phrase} in Calculator.",
                    "target_label": target_phrase, "box": key_box,
                }
            ocr_hit = ocr_native.match_ocr_words(words, target_phrase, *img.size)
            if ocr_hit and ocr_hit.get("box"):
                return {
                    "ok": True,
                    "status": "found",
                    "source": "ocr",
                    "instruction": f"Click {ocr_hit['text']}.",
                    "target_label": str(ocr_hit["text"])[:80],
                    "box": list(ocr_hit["box"]),
                }
        except Exception:
            pass

    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=82, optimize=True)
    img_b64 = base64.b64encode(buf.getvalue()).decode()

    history_lines = []
    for idx, step in enumerate(step_history or [], 1):
        lbl = step.get("target_label") or step.get("instruction") or ""
        if lbl:
            history_lines.append(f"{idx}. {lbl}")
    history_block = "\nCompleted steps so far:\n" + "\n".join(history_lines[-6:]) if history_lines else ""
    hints_block = (
        "\nDetected UI controls [role, label, x, y] in 0..1000 coordinates:\n"
        + json.dumps(hints[:36], ensure_ascii=False)
        if hints
        else ""
    )
    prompt = f"User goal: {goal.strip()}{history_block}{hints_block}\nLocate the next UI control to click."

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

    return {"ok": True, "source": "vision", **parsed}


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
    img_b64 = screenshot_b64()
    if not img_b64:
        return {"reply": "Screen capture isn't available right now.", "mode": "error"}

    answer = ask_vision(question, img_b64)
    if answer:
        return {"reply": answer, "mode": "vision"}

    text = ocr_screen() or ""
    if not text:
        return {
            "reply": "I captured the screen but couldn't read it via vision or OCR.",
            "mode": "error",
        }
    return {"reply": "", "mode": "ocr", "ocr": text, "question": question}
