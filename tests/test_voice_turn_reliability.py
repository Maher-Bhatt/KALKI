"""Regression tests for voice turn speed, multi-turn thread persistence, and empty-reply guards."""
import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import os  # noqa: E402
import sys  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_DIR = os.path.join(ROOT, "app")
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

import db  # noqa: E402
import server  # noqa: E402
import threads  # noqa: E402
import tools  # noqa: E402
import voice_turn  # noqa: E402


def test_explicit_new_thread_id_never_pulls_unrelated_old_thread(tmp_path):
    prev_db = db.current_path()
    db.configure(os.path.join(str(tmp_path), "kalki_test.db"))
    db.open_store(str(tmp_path))
    threads.set_active(None)
    try:
        threads.append_exchange("old question", "old answer", "voice", thread_id="t_old")

        # Fresh UI thread not yet persisted must return empty history instead of stealing t_old.
        assert threads.recent_context(limit=12, thread_id="t_fresh_ui") == []

        # Writing to that explicit UI thread ID creates the parent row cleanly and recalls all turns.
        saved_id = threads.append_exchange("first turn", "first reply", "voice", thread_id="t_fresh_ui")
        assert saved_id == "t_fresh_ui"
        threads.append_exchange("second turn", "second reply", "voice", thread_id="t_fresh_ui")
        threads.append_exchange("third turn", "third reply", "voice", thread_id="t_fresh_ui")

        ctx = threads.recent_context(limit=12, thread_id="t_fresh_ui")
        assert [m["content"] for m in ctx] == [
            "first turn",
            "first reply",
            "second turn",
            "second reply",
            "third turn",
            "third reply",
        ]
    finally:
        threads.set_active(None)
        db.configure(prev_db)


def test_voice_tools_schema_trims_bloat_and_adds_intent_matched_tools():
    selected = server._voice_tools_schema("what is the time and lower my volume", tools.TOOLS_SCHEMA)
    names = {t["function"]["name"] for t in selected}
    assert "system_control" in names
    assert len(selected) <= 16
    assert "discord_action" not in names

    mail_selected = server._voice_tools_schema("read my unread gmail inbox", tools.TOOLS_SCHEMA)
    mail_names = {t["function"]["name"] for t in mail_selected}
    assert "read_emails" in mail_names


def test_voice_style_is_uncapped_and_avoids_markdown_dumps():
    assert "zero artificial word caps" in voice_turn.VOICE_STYLE.lower()
    assert "1 to 2 crisp" not in voice_turn.VOICE_STYLE.lower()
    assert "bullet" in voice_turn.VOICE_STYLE.lower()
