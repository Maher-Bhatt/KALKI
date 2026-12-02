"""AI Creative Designs workspace backend: real provider cascade + templates + saved asset library."""

import base64
import json
import logging
import os
import time
import urllib.error
import urllib.request
import uuid
from typing import Any, Dict, List, Optional

import config
import db

_log = logging.getLogger("kalki.designs")

TEMPLATES: List[Dict[str, Any]] = [
    {
        "id": "youtube_thumbnail",
        "kind": "youtube_thumbnail",
        "name": "YouTube Thumbnail",
        "width": 1280,
        "height": 720,
        "description": "High-contrast 16:9 key visual optimized for bold focal subject and clean title margin.",
        "promptHint": "high-contrast dramatic dark studio tech thumbnail scene, moody amber rim lighting, uncluttered left side for headline text, photorealistic",
    },
    {
        "id": "presentation_cover",
        "kind": "presentation_cover",
        "name": "Presentation Cover",
        "width": 1920,
        "height": 1080,
        "description": "Clean 16:9 hero backdrop for pitch decks, slides, notes, and docs.",
        "promptHint": "sleek minimal dark architectural backdrop with warm ambient rim light, uncluttered copy safe zone, high craft editorial design",
    },
    {
        "id": "wide_banner",
        "kind": "wide_banner",
        "name": "Wide Banner",
        "width": 1920,
        "height": 480,
        "description": "Wide panoramic header graphic suited for LinkedIn, GitHub profiles, Discord servers, or newsletters.",
        "promptHint": "ultrawide dark obsidian abstract geometric wave banner with warm amber gold light filaments, clean composition",
    },
    {
        "id": "social_graphic",
        "kind": "social_graphic",
        "name": "Social Post Square",
        "width": 1024,
        "height": 1024,
        "description": "Crisp 1:1 editorial card visual for Instagram, updates, or project showcases.",
        "promptHint": "editorial dark studio product graphic, sleek obsidian and champagne gold accents, clean focal object, high craft",
    },
    {
        "id": "background",
        "kind": "background",
        "name": "Desktop Wallpaper",
        "width": 1920,
        "height": 1080,
        "description": "Calm 16:9 dark atmospheric wallpaper built for clean Windows desktop focus.",
        "promptHint": "minimalist dark mountain twilight horizon with warm golden eclipse glow, atmospheric ambient scene, 4k wallpaper",
    },
]

RESOLUTIONS: List[str] = ["1024x1024", "1280x720", "1920x1080", "1792x1024", "1024x1792", "1920x480"]


def _designs_dir() -> str:
    import runtime_paths
    root = runtime_paths.prepare_runtime().user_data_dir
    d = os.path.join(root, "designs")
    os.makedirs(d, exist_ok=True)
    return d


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
        _log.debug("secret lookup %s: %s", key, exc)
    return ""


def provider_status() -> Dict[str, Any]:
    openai_ok = bool(_secret("OPENAI_API_KEY"))
    gemini_ok = bool(_secret("GEMINI_API_KEY"))
    rep_ok = bool(_secret("REPLICATE_API_TOKEN"))
    local_url = str(getattr(config, "LOCAL_IMAGE_URL", "") or "http://127.0.0.1:8188").strip()
    local_ok = False
    if local_url.startswith(("http://127.0.0.1", "http://localhost")):
        try:
            with urllib.request.urlopen(urllib.request.Request(local_url, method="GET"), timeout=0.6) as r:
                local_ok = r.status < 500
        except Exception:
            local_ok = False
    configured = [name for name, ok in (
        ("openai", openai_ok),
        ("gemini", gemini_ok),
        ("replicate", rep_ok),
        ("comfyui", local_ok),
    ) if ok]
    return {
        "configured": bool(configured),
        "openai": openai_ok,
        "gemini": gemini_ok,
        "replicate": rep_ok,
        "comfyui": local_ok,
        "local": local_ok,
        "providers": {
            "openai": openai_ok,
            "gemini": gemini_ok,
            "replicate": rep_ok,
            "comfyui": local_ok,
            "local": local_ok,
        },
        "activeProvider": configured[0] if configured else None,
        "localUrl": local_url,
    }


def _generate_openai(prompt: str, size: str, api_key: str) -> bytes:
    supported_size = size if size in ("1024x1024", "1792x1024", "1024x1792", "1536x1024", "1024x1536") else "1024x1024"
    for model_name in ("gpt-image-1", "dall-e-3"):
        payload = {"model": model_name, "prompt": prompt, "n": 1, "size": supported_size}
        if model_name == "dall-e-3":
            payload["response_format"] = "b64_json"
        req = urllib.request.Request(
            "https://api.openai.com/v1/images/generations",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                item = (data.get("data") or [{}])[0]
                if item.get("b64_json"):
                    return base64.b64decode(item["b64_json"])
                if item.get("url"):
                    with urllib.request.urlopen(item["url"], timeout=30) as dl:
                        return dl.read()
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", "replace")[:200]
            if model_name == "gpt-image-1":
                _log.debug("gpt-image-1 fallback to dall-e-3: %s", err_body)
                continue
            raise RuntimeError(f"OpenAI Images HTTP {exc.code}: {err_body}") from exc
    raise RuntimeError("OpenAI image generation returned no image data.")


def _generate_gemini(prompt: str, width: int, height: int, api_key: str) -> bytes:
    aspect = "16:9" if width > height else ("9:16" if height > width else "1:1")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key={api_key}"
    payload = {"instances": [{"prompt": prompt}], "parameters": {"sampleCount": 1, "aspectRatio": aspect}}
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            preds = data.get("predictions") or []
            b64 = preds[0].get("bytesBase64Encoded") if preds else None
            if not b64:
                raise RuntimeError("Imagen returned no image bytes.")
            return base64.b64decode(b64)
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", "replace")[:220]
        raise RuntimeError(f"Gemini Imagen HTTP {exc.code}: {err_body}") from exc


def generate_design(
    *,
    prompt: str,
    title: str = "",
    kind: str = "graphic",
    template_id: str = "",
    resolution: str = "1280x720",
    provider: str = "auto",
    reference_image_b64: str = "",
) -> Dict[str, Any]:
    clean_prompt = str(prompt or "").strip()
    if not clean_prompt:
        return {"ok": False, "error": "Enter a design prompt first."}

    try:
        w_str, h_str = str(resolution or "1280x720").lower().split("x", 1)
        width, height = max(256, min(4096, int(w_str))), max(256, min(4096, int(h_str)))
    except Exception:
        width, height = 1280, 720

    status = provider_status()
    if not status["configured"]:
        return {
            "ok": False,
            "needsConfig": True,
            "providerStatus": status,
            "error": "No AI image provider is connected yet. Add an OpenAI API key or Gemini API key in Settings -> AI & Keys (or start local ComfyUI) to generate real artwork.",
        }

    chosen = provider if provider != "auto" and status["providers"].get(provider) else status["activeProvider"]
    full_prompt = clean_prompt
    if template_id:
        tpl = next((t for t in TEMPLATES if t["id"] == template_id), None)
        if tpl and tpl["promptHint"] not in full_prompt:
            full_prompt = f"{clean_prompt}. Style reference: {tpl['promptHint']}"
    if reference_image_b64:
        full_prompt += " (guided by user reference image aesthetic)"

    t0 = time.perf_counter()
    try:
        if chosen == "openai":
            raw_bytes = _generate_openai(full_prompt, f"{width}x{height}", _secret("OPENAI_API_KEY"))
        elif chosen == "gemini":
            raw_bytes = _generate_gemini(full_prompt, width, height, _secret("GEMINI_API_KEY"))
        else:
            return {
                "ok": False,
                "needsConfig": True,
                "error": f"Selected image provider '{chosen}' requires OpenAI or Gemini API credentials configured in Settings -> AI & Keys.",
            }
    except Exception as exc:
        return {"ok": False, "error": str(exc), "provider": chosen}

    design_id = f"dsn_{uuid.uuid4().hex[:12]}"
    file_path = os.path.join(_designs_dir(), f"{design_id}.png")
    with open(file_path, "wb") as f:
        f.write(raw_bytes)
    preview_data = "data:image/png;base64," + base64.b64encode(raw_bytes).decode("ascii")
    clean_title = (title or clean_prompt[:48] or "Untitled Design").strip()
    now = time.time()
    dur_ms = int((time.perf_counter() - t0) * 1000)

    if db.current_path():
        with db.connect() as conn:
            conn.execute(
                """INSERT INTO designs (id, kind, template_id, title, prompt, provider, width, height, file_path, preview_data, meta_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (design_id, kind, template_id, clean_title, clean_prompt, chosen or "", width, height, file_path, preview_data,
                 json.dumps({"durationMs": dur_ms}), now),
            )
    return {
        "ok": True,
        "design": {
            "id": design_id,
            "kind": kind,
            "templateId": template_id,
            "title": clean_title,
            "prompt": clean_prompt,
            "provider": chosen,
            "width": width,
            "height": height,
            "filePath": file_path,
            "previewData": preview_data,
            "createdAt": now,
        },
    }


def save_exported_canvas(
    *,
    title: str,
    kind: str = "export",
    template_id: str = "",
    width: int = 1280,
    height: int = 720,
    image_data_url: str = "",
) -> Dict[str, Any]:
    if not image_data_url.startswith("data:image/"):
        return {"ok": False, "error": "Expected a PNG/JPEG data URL to save."}
    try:
        _, b64 = image_data_url.split(",", 1)
        raw_bytes = base64.b64decode(b64)
    except Exception as exc:
        return {"ok": False, "error": f"Invalid image data: {exc}"}
    design_id = f"dsn_{uuid.uuid4().hex[:12]}"
    file_path = os.path.join(_designs_dir(), f"{design_id}.png")
    with open(file_path, "wb") as f:
        f.write(raw_bytes)
    now = time.time()
    if db.current_path():
        stored_preview = image_data_url if len(image_data_url) <= 600000 else ""
        with db.connect() as conn:
            conn.execute(
                """INSERT INTO designs (id, kind, template_id, title, prompt, provider, width, height, file_path, preview_data, meta_json, created_at)
                   VALUES (?, ?, ?, ?, '', 'canvas_export', ?, ?, ?, ?, '{}', ?)""",
                (design_id, kind, template_id, title or "Exported Design", width, height, file_path, stored_preview, now),
            )
    return {"ok": True, "id": design_id, "filePath": file_path}


def list_designs(limit: int = 40) -> List[Dict[str, Any]]:
    if not db.current_path():
        return []
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM designs ORDER BY created_at DESC LIMIT ?", (max(1, min(100, int(limit))),)).fetchall()
    out = []
    for r in rows:
        preview = r["preview_data"] or ""
        if not preview and r["file_path"] and os.path.isfile(r["file_path"]):
            try:
                with open(r["file_path"], "rb") as f:
                    preview = "data:image/png;base64," + base64.b64encode(f.read()).decode("ascii")
            except OSError as exc:
                _log.debug("design file preview read failed: %s", exc)
        out.append({
            "id": r["id"],
            "kind": r["kind"],
            "templateId": r["template_id"],
            "title": r["title"],
            "prompt": r["prompt"],
            "provider": r["provider"],
            "width": r["width"],
            "height": r["height"],
            "filePath": r["file_path"],
            "previewData": preview,
            "createdAt": r["created_at"],
        })
    return out


def delete_design(design_id: str) -> bool:
    if not db.current_path():
        return False
    with db.connect() as conn:
        row = conn.execute("SELECT file_path FROM designs WHERE id = ?", (str(design_id),)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM designs WHERE id = ?", (str(design_id),))
    if row["file_path"] and os.path.isfile(row["file_path"]):
        try:
            os.remove(row["file_path"])
        except OSError as exc:
            _log.debug("delete design file failed: %s", exc)
    return True
