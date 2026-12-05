"""Every Settings control must change real behaviour; a value nothing reads is a bug."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import glob  # noqa: E402
import re  # noqa: E402
from unittest import mock

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "app"))
import server  # noqa: E402

SETTINGS_TSX = os.path.join(ROOT, "desktop", "src", "renderer", "src", "pages", "Settings.tsx")
# Files that only declare or store settings; reading a key there doesn't make it do anything.
_DECLARE_ONLY = ("config.py", "config.example.py", "routes_settings.py", "settings_schema.py", "kalki_setup_wizard.py")


def _readers():
    texts = []
    for f in glob.glob(os.path.join(ROOT, "app", "**", "*.py"), recursive=True):
        if os.sep + "dist" + os.sep in f or os.path.basename(f) in _DECLARE_ONLY:
            continue
        texts.append(open(f, encoding="utf-8", errors="ignore").read())
    for f in glob.glob(os.path.join(ROOT, "desktop", "src", "**", "*.ts*"), recursive=True):
        if f.endswith("Settings.tsx"):
            continue
        texts.append(open(f, encoding="utf-8", errors="ignore").read())
    return "\n".join(texts)


def test_every_saved_setting_is_read_somewhere():
    src = open(SETTINGS_TSX, encoding="utf-8").read()
    keys = set(re.findall(r"save\(\{\s*\[?([A-Z][A-Z0-9_]+)", src))
    readers = _readers()
    unread = sorted(k for k in keys if k not in readers)
    assert not unread, f"Settings saves values nothing reads: {unread}"


def test_removed_fake_controls_stay_removed():
    src = open(SETTINGS_TSX, encoding="utf-8").read()
    for gone in ("SCREENSAVER_ENABLED", "LOG_TRANSCRIPTS", "MODEL_VISION", "THEME_MOTION", "THEME_GLOW", "THEME_PRESET"):
        assert gone not in src, gone


def _route(setting, prompt):
    keys = {"GEMINI_API_KEY": "g", "GROQ_API_KEY": "q", "OPENAI_API_KEY": "", "ANTHROPIC_API_KEY": ""}
    with mock.patch.object(server.config, "MODEL_CHAT", setting, create=True), \
            mock.patch.multiple(server.config, create=True, **keys), \
            mock.patch.object(server, "is_provider_healthy", lambda _p: True), \
            mock.patch.object(server, "_pick_groq_model", lambda fast=True: "groq-fast" if fast else "groq-big"), \
            mock.patch.object(server.learning, "preferred_model", lambda c, complex_: c[-1]):
        return server.resolve_auto_model(prompt)


def test_chat_route_local_always_uses_ollama():
    assert _route("local", "explain quantum tunnelling in depth please") == "ollama"


def test_chat_route_fast_and_smart_skip_learned_choice():
    # The learned picker would return the last candidate; forced tiers ignore it.
    assert _route("fast", "hi") == "gemini-2.5-flash"
    assert _route("smart", "hi") == "gemini-2.5-flash"
    assert _route("auto", "hi") == "groq-fast"
