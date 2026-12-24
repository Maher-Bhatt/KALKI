"""KALKI's local data store: one SQLite file with versioned migrations.

Rules that keep user data safe:
- Every schema change is a numbered migration, applied in one transaction.
- An existing store is copied before it's upgraded.
- A store from a newer KALKI is refused, never modified.
- Old JSON files are imported once and left exactly as they were, so going back
  to an older version still finds them.
"""

import json
import os
import sqlite3
import threading
from pathlib import Path
from contextlib import contextmanager
from datetime import datetime
from typing import Any, Callable, Dict, Iterator, List, Optional, Tuple

MIGRATIONS: List[Tuple[int, str]] = [
    (1, """
    CREATE TABLE tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        added TEXT NOT NULL,
        done INTEGER NOT NULL DEFAULT 0,
        completed TEXT
    );
    CREATE TABLE reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        due TEXT NOT NULL,
        fired INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX reminders_pending ON reminders (fired, due);
    CREATE TABLE notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '[]',
        ts TEXT NOT NULL,
        date TEXT NOT NULL
    );
    CREATE INDEX notes_date ON notes (date);
    CREATE TABLE legacy_imports (
        name TEXT PRIMARY KEY,
        imported_at TEXT NOT NULL,
        imported INTEGER NOT NULL,
        skipped INTEGER NOT NULL
    );
    """),
    (2, """
    CREATE TABLE history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        ts TEXT NOT NULL
    );
    CREATE TABLE simple_memories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fact TEXT NOT NULL,
        date TEXT NOT NULL
    );
    CREATE TABLE memories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        payload TEXT NOT NULL
    );
    CREATE TABLE activity (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        source TEXT NOT NULL,
        kind TEXT NOT NULL,
        time REAL NOT NULL,
        undone INTEGER NOT NULL DEFAULT 0
    );
    """),
    (3, """
    CREATE TABLE threads (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        pinned INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        model TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX threads_recent ON threads (updated_at);
    CREATE TABLE thread_messages (
        pos INTEGER PRIMARY KEY AUTOINCREMENT,
        thread_id TEXT NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
        msg_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        ts INTEGER NOT NULL,
        extra TEXT NOT NULL DEFAULT '{}',
        UNIQUE (thread_id, msg_id)
    );
    """),
    (4, """
    ALTER TABLE reminders ADD COLUMN repeat TEXT NOT NULL DEFAULT '';
    ALTER TABLE reminders ADD COLUMN fired_at TEXT;
    """),
    (5, """
    CREATE TABLE focus_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        started REAL NOT NULL,
        planned_minutes INTEGER NOT NULL,
        ended REAL,
        completed INTEGER NOT NULL DEFAULT 0,
        announced INTEGER NOT NULL DEFAULT 0,
        label TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX focus_sessions_started ON focus_sessions (started);
    """),
    (6, """
    CREATE VIRTUAL TABLE notes_fts USING fts5(
        text,
        tags,
        content='notes',
        content_rowid='id',
        tokenize='unicode61 remove_diacritics 2'
    );
    CREATE TRIGGER notes_fts_ai AFTER INSERT ON notes BEGIN
        INSERT INTO notes_fts(rowid, text, tags) VALUES (new.id, new.text, new.tags);
    END;
    CREATE TRIGGER notes_fts_ad AFTER DELETE ON notes BEGIN
        INSERT INTO notes_fts(notes_fts, rowid, text, tags) VALUES ('delete', old.id, old.text, old.tags);
    END;
    CREATE TRIGGER notes_fts_au AFTER UPDATE ON notes BEGIN
        INSERT INTO notes_fts(notes_fts, rowid, text, tags) VALUES ('delete', old.id, old.text, old.tags);
        INSERT INTO notes_fts(rowid, text, tags) VALUES (new.id, new.text, new.tags);
    END;
    INSERT INTO notes_fts(notes_fts) VALUES('rebuild');

    CREATE VIRTUAL TABLE threads_fts USING fts5(
        id UNINDEXED,
        title,
        tokenize='unicode61 remove_diacritics 2'
    );
    CREATE TRIGGER threads_fts_ai AFTER INSERT ON threads BEGIN
        INSERT INTO threads_fts(rowid, id, title) VALUES (new.rowid, new.id, new.title);
    END;
    CREATE TRIGGER threads_fts_ad AFTER DELETE ON threads BEGIN
        DELETE FROM threads_fts WHERE rowid = old.rowid;
    END;
    CREATE TRIGGER threads_fts_au AFTER UPDATE ON threads BEGIN
        DELETE FROM threads_fts WHERE rowid = old.rowid;
        INSERT INTO threads_fts(rowid, id, title) VALUES (new.rowid, new.id, new.title);
    END;
    INSERT INTO threads_fts(rowid, id, title) SELECT rowid, id, title FROM threads;

    CREATE VIRTUAL TABLE thread_messages_fts USING fts5(
        thread_id UNINDEXED,
        msg_id UNINDEXED,
        content,
        content='thread_messages',
        content_rowid='pos',
        tokenize='unicode61 remove_diacritics 2'
    );
    CREATE TRIGGER thread_messages_fts_ai AFTER INSERT ON thread_messages BEGIN
        INSERT INTO thread_messages_fts(rowid, thread_id, msg_id, content) VALUES (new.pos, new.thread_id, new.msg_id, new.content);
    END;
    CREATE TRIGGER thread_messages_fts_ad AFTER DELETE ON thread_messages BEGIN
        INSERT INTO thread_messages_fts(thread_messages_fts, rowid, thread_id, msg_id, content) VALUES ('delete', old.pos, old.thread_id, old.msg_id, old.content);
    END;
    CREATE TRIGGER thread_messages_fts_au AFTER UPDATE ON thread_messages BEGIN
        INSERT INTO thread_messages_fts(thread_messages_fts, rowid, thread_id, msg_id, content) VALUES ('delete', old.pos, old.thread_id, old.msg_id, old.content);
        INSERT INTO thread_messages_fts(rowid, thread_id, msg_id, content) VALUES (new.pos, new.thread_id, new.msg_id, new.content);
    END;
    INSERT INTO thread_messages_fts(thread_messages_fts) VALUES('rebuild');
    """),
    (7, """
    CREATE TABLE action_executions (
        id TEXT PRIMARY KEY,
        thread_id TEXT NOT NULL DEFAULT '',
        turn_id TEXT NOT NULL DEFAULT '',
        tool_name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        args_json TEXT NOT NULL DEFAULT '{}',
        risk TEXT NOT NULL DEFAULT 'read',
        status TEXT NOT NULL DEFAULT 'pending',
        approval_id TEXT NOT NULL DEFAULT '',
        result_summary TEXT NOT NULL DEFAULT '',
        error TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'chat',
        duration_ms INTEGER NOT NULL DEFAULT 0,
        created_at REAL NOT NULL,
        finished_at REAL
    );
    CREATE INDEX action_executions_recent ON action_executions (created_at DESC);

    CREATE TABLE alerts (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        severity TEXT NOT NULL DEFAULT 'info',
        title TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'system',
        meta_json TEXT NOT NULL DEFAULT '{}',
        acknowledged INTEGER NOT NULL DEFAULT 0,
        dismissed INTEGER NOT NULL DEFAULT 0,
        created_at REAL NOT NULL
    );
    CREATE INDEX alerts_recent ON alerts (created_at DESC);

    CREATE TABLE designs (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL DEFAULT 'graphic',
        template_id TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        prompt TEXT NOT NULL DEFAULT '',
        provider TEXT NOT NULL DEFAULT '',
        width INTEGER NOT NULL DEFAULT 1280,
        height INTEGER NOT NULL DEFAULT 720,
        file_path TEXT NOT NULL DEFAULT '',
        preview_data TEXT NOT NULL DEFAULT '',
        meta_json TEXT NOT NULL DEFAULT '{}',
        created_at REAL NOT NULL
    );
    CREATE INDEX designs_recent ON designs (created_at DESC);

    CREATE TABLE integrations_state (
        id TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL DEFAULT 1,
        connected INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'disconnected',
        account_label TEXT NOT NULL DEFAULT '',
        config_json TEXT NOT NULL DEFAULT '{}',
        permissions_json TEXT NOT NULL DEFAULT '[]',
        last_tested_at REAL,
        last_error TEXT NOT NULL DEFAULT '',
        updated_at REAL NOT NULL
    );

    CREATE TABLE routine_runs (
        id TEXT PRIMARY KEY,
        routine_name TEXT NOT NULL,
        trigger_type TEXT NOT NULL DEFAULT 'manual',
        status TEXT NOT NULL DEFAULT 'running',
        steps_json TEXT NOT NULL DEFAULT '[]',
        error TEXT NOT NULL DEFAULT '',
        duration_ms INTEGER NOT NULL DEFAULT 0,
        started_at REAL NOT NULL,
        finished_at REAL
    );
    CREATE INDEX routine_runs_recent ON routine_runs (started_at DESC);

    CREATE TABLE routine_schedules (
        id TEXT PRIMARY KEY,
        routine_name TEXT NOT NULL,
        trigger_type TEXT NOT NULL DEFAULT 'schedule',
        schedule_spec TEXT NOT NULL DEFAULT '',
        enabled INTEGER NOT NULL DEFAULT 1,
        last_run_at REAL,
        created_at REAL NOT NULL
    );

    CREATE TABLE analytics_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ok',
        duration_ms INTEGER NOT NULL DEFAULT 0,
        value REAL NOT NULL DEFAULT 0,
        meta_json TEXT NOT NULL DEFAULT '{}',
        created_at REAL NOT NULL
    );
    CREATE INDEX analytics_events_recent ON analytics_events (created_at DESC, category);

    ALTER TABLE tasks ADD COLUMN due_at TEXT;
    ALTER TABLE tasks ADD COLUMN priority TEXT NOT NULL DEFAULT 'medium';
    ALTER TABLE tasks ADD COLUMN category TEXT NOT NULL DEFAULT 'general';

    ALTER TABLE activity ADD COLUMN status TEXT NOT NULL DEFAULT 'completed';
    ALTER TABLE activity ADD COLUMN detail TEXT NOT NULL DEFAULT '';
    ALTER TABLE activity ADD COLUMN meta_json TEXT NOT NULL DEFAULT '{}';
    """),
    (8, """
    ALTER TABLE routine_schedules ADD COLUMN last_run_key TEXT NOT NULL DEFAULT '';
    CREATE INDEX IF NOT EXISTS routine_schedules_active
        ON routine_schedules (enabled, trigger_type);
    CREATE TABLE IF NOT EXISTS routine_schedule_claims (
        schedule_id TEXT NOT NULL REFERENCES routine_schedules (id) ON DELETE CASCADE,
        occurrence_key TEXT NOT NULL,
        claimed_at REAL NOT NULL,
        PRIMARY KEY (schedule_id, occurrence_key)
    );
    """),
    (9, """
    CREATE TABLE IF NOT EXISTS music_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        track_id TEXT NOT NULL,
        video_id TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        artist TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'kalki',
        region TEXT NOT NULL DEFAULT 'intl',
        mood_tags TEXT NOT NULL DEFAULT '[]',
        genre TEXT NOT NULL DEFAULT '',
        event_type TEXT NOT NULL DEFAULT 'start',
        played_sec REAL NOT NULL DEFAULT 0.0,
        duration_sec REAL NOT NULL DEFAULT 0.0,
        completed INTEGER NOT NULL DEFAULT 0,
        skipped INTEGER NOT NULL DEFAULT 0,
        feedback INTEGER NOT NULL DEFAULT 0,
        context_mode TEXT NOT NULL DEFAULT '',
        day_bucket TEXT NOT NULL DEFAULT '',
        created_at REAL NOT NULL
    );
    CREATE INDEX IF NOT EXISTS music_history_recent ON music_history (created_at DESC);
    CREATE INDEX IF NOT EXISTS music_history_track ON music_history (track_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS music_taste_profile (
        key TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        weight REAL NOT NULL DEFAULT 0.0,
        plays INTEGER NOT NULL DEFAULT 0,
        completions INTEGER NOT NULL DEFAULT 0,
        skips INTEGER NOT NULL DEFAULT 0,
        likes INTEGER NOT NULL DEFAULT 0,
        dislikes INTEGER NOT NULL DEFAULT 0,
        last_played_at REAL NOT NULL DEFAULT 0.0,
        updated_at REAL NOT NULL
    );
    CREATE INDEX IF NOT EXISTS music_taste_category ON music_taste_profile (category, weight DESC);
    """),
    (10, """
    CREATE INDEX IF NOT EXISTS alerts_active_unread ON alerts (dismissed, acknowledged, created_at DESC);
    CREATE INDEX IF NOT EXISTS alerts_active_kind ON alerts (dismissed, kind, created_at DESC);
    """),
]
SCHEMA_VERSION = MIGRATIONS[-1][0]

_path: Optional[str] = None
_write_lock = threading.RLock()


class StoreError(Exception):
    """The store can't be used safely. The message is written for the user."""


def configure(path: Optional[str]) -> None:
    global _path
    _path = path


def current_path() -> Optional[str]:
    return _path


def _open() -> sqlite3.Connection:
    if not _path:
        raise StoreError("KALKI's data store isn't open yet.")
    os.makedirs(os.path.dirname(os.path.abspath(_path)), exist_ok=True)
    conn = sqlite3.connect(_path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """A connection that commits on success, rolls back on error, and always closes."""
    conn = _open()
    try:
        with _write_lock:
            yield conn
            conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _version(conn: sqlite3.Connection) -> int:
    return conn.execute("PRAGMA user_version").fetchone()[0]


def _statements(script: str) -> Iterator[str]:
    """Split a script so each statement runs inside our own transaction.
    (sqlite3.executescript would commit first, which breaks rollback.)"""
    buffer = ""
    for line in script.splitlines(keepends=True):
        buffer += line
        if sqlite3.complete_statement(buffer):
            if buffer.strip():
                yield buffer
            buffer = ""
    if buffer.strip():
        yield buffer


def migrate() -> int:
    """Apply pending migrations, each one all-or-nothing. Returns the new version."""
    with _write_lock:
        conn = _open()
        conn.isolation_level = None
        try:
            current = _version(conn)
            for version, script in MIGRATIONS:
                if version <= current:
                    continue
                conn.execute("BEGIN IMMEDIATE")
                try:
                    for statement in _statements(script):
                        conn.execute(statement)
                    conn.execute(f"PRAGMA user_version = {int(version)}")
                    conn.execute("COMMIT")
                except Exception:
                    conn.execute("ROLLBACK")
                    raise
                current = version
            return current
        finally:
            conn.close()


def _copy_database(source: sqlite3.Connection, destination_path: str) -> None:
    target = sqlite3.connect(destination_path)
    try:
        source.backup(target)
    finally:
        target.close()


def _stamp() -> str:
    return datetime.now().strftime("%Y%m%d_%H%M%S_%f")


def _prepare_existing_store() -> None:
    if not _path or not os.path.exists(_path) or os.path.getsize(_path) == 0:
        return
    conn = _open()
    try:
        version = _version(conn)
        if version > SCHEMA_VERSION:
            raise StoreError("This data was saved by a newer version of KALKI. Update KALKI to open it.")
        check = conn.execute("PRAGMA quick_check").fetchone()[0]
        if check != "ok":
            raise StoreError(f"KALKI's data store is damaged ({check}). Restore a backup.")
        if version < SCHEMA_VERSION:
            _copy_database(conn, f"{_path}.v{version}.{_stamp()}.bak")
    except sqlite3.DatabaseError as exc:
        raise StoreError(f"KALKI's data store can't be read: {exc}") from exc
    finally:
        conn.close()


def _task_row(item: Dict[str, Any]) -> Tuple:
    return (item.get("id"), str(item["text"]), str(item.get("added") or _now()),
            1 if item.get("done") else 0, item.get("completed"))


def _reminder_row(item: Dict[str, Any]) -> Tuple:
    return (item.get("id"), str(item["text"]), str(item["due"]), 1 if item.get("fired") else 0)


def _note_row(item: Dict[str, Any]) -> Tuple:
    stamp = str(item.get("ts") or _now())
    tags = item.get("tags")
    return (item.get("id"), str(item["text"]), json.dumps(tags if isinstance(tags, list) else []),
            stamp, str(item.get("date") or stamp[:10]))


def _history_row(item: Dict[str, Any]) -> Tuple:
    return (None, str(item["role"]), str(item["content"]), _now())


def _simple_memory_row(item: Dict[str, Any]) -> Tuple:
    return (None, str(item["fact"]), str(item.get("date") or _now()[:10]))


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


_LEGACY: Dict[str, Tuple[str, Callable[[Dict[str, Any]], Tuple], str]] = {
    "tasks": ("tasks.json", _task_row, "tasks (id, text, added, done, completed)"),
    "reminders": ("reminders.json", _reminder_row, "reminders (id, text, due, fired)"),
    "notes": ("notes.json", _note_row, "notes (id, text, tags, ts, date)"),
    "history": ("history.json", _history_row, "history (id, role, content, ts)"),
    "memory": ("memory.json", _simple_memory_row, "simple_memories (id, fact, date)"),
}


def _import_one(name: str, data_dir: str, report: Dict[str, Dict]) -> None:
    filename, to_row, target = _LEGACY[name]
    path = os.path.join(data_dir, filename)
    with connect() as conn:
        if conn.execute("SELECT 1 FROM legacy_imports WHERE name = ?", (name,)).fetchone():
            return
        if not os.path.exists(path):
            return
        try:
            with open(path, "r", encoding="utf-8") as handle:
                items = json.load(handle)
            if not isinstance(items, list):
                raise ValueError("expected a list")
        except (OSError, ValueError) as exc:
            # Keep the file and try again next start, in case it gets repaired.
            report["failed"][name] = f"{filename}: {exc}"
            return

        placeholders = ", ".join("?" * (target.count(",") + 1))
        imported = skipped = 0
        for item in items:
            try:
                row = to_row(item)
                cursor = conn.execute(f"INSERT OR IGNORE INTO {target} VALUES ({placeholders})", row)
                if cursor.rowcount == 0:
                    raise ValueError("duplicate id")
                imported += 1
            except (KeyError, TypeError, AttributeError, ValueError, sqlite3.Error):
                skipped += 1
        conn.execute("INSERT INTO legacy_imports VALUES (?, ?, ?, ?)", (name, _now(), imported, skipped))
        report["imported"][name] = imported
        report["skipped"][name] = skipped


def open_store(data_dir: str) -> Dict[str, Dict]:
    """Prepare the store for use. Returns what the JSON import did."""
    if not _path:
        configure(os.path.join(data_dir, "kalki.db"))
    _prepare_existing_store()
    migrate()
    report: Dict[str, Dict] = {"imported": {}, "skipped": {}, "failed": {}}
    for name in _LEGACY:
        _import_one(name, data_dir, report)
    return report


def reimport_legacy(names: List[str], data_dir: str) -> None:
    """Replace these tables from their JSON files, for an old-format backup or a
    cloud restore. The tables are only cleared if the file can actually be read."""
    for name in names:
        filename, _, target = _LEGACY[name]
        path = os.path.join(data_dir, filename)
        with open(path, "r", encoding="utf-8") as handle:
            if not isinstance(json.load(handle), list):
                raise StoreError(f"{filename} isn't in the expected format.")
        with connect() as conn:
            conn.execute(f"DELETE FROM {target.split(' ')[0]}")
            conn.execute("DELETE FROM legacy_imports WHERE name = ?", (name,))
        report: Dict[str, Dict] = {"imported": {}, "skipped": {}, "failed": {}}
        _import_one(name, data_dir, report)
        if report["failed"]:
            raise StoreError(report["failed"][name])


def mark_imported(name: str, imported: int, skipped: int = 0) -> None:
    with connect() as conn:
        conn.execute("INSERT OR REPLACE INTO legacy_imports VALUES (?, ?, ?, ?)", (name, _now(), imported, skipped))


def was_imported(name: str) -> bool:
    with connect() as conn:
        return conn.execute("SELECT 1 FROM legacy_imports WHERE name = ?", (name,)).fetchone() is not None


def backup_to(destination_path: str) -> None:
    """Write a consistent copy, including changes still in the write-ahead log."""
    conn = _open()
    try:
        _copy_database(conn, destination_path)
    finally:
        conn.close()


def _validate_copy(path: str) -> None:
    try:
        conn = sqlite3.connect(Path(path).absolute().as_uri() + "?mode=ro", uri=True)
    except sqlite3.Error as exc:
        raise StoreError(f"That backup can't be opened: {exc}") from exc
    try:
        if conn.execute("PRAGMA quick_check").fetchone()[0] != "ok":
            raise StoreError("That backup is damaged, so nothing was restored.")
        if conn.execute("PRAGMA user_version").fetchone()[0] > SCHEMA_VERSION:
            raise StoreError("That backup is from a newer version of KALKI. Update KALKI first.")
    except sqlite3.DatabaseError as exc:
        raise StoreError("That file isn't a KALKI data backup, so nothing was restored.") from exc
    finally:
        conn.close()


def restore_from(source_path: str) -> None:
    """Replace the live data with a backup. Validates first, keeps a safety copy."""
    _validate_copy(source_path)
    with _write_lock:
        live = _open()
        source = sqlite3.connect(Path(source_path).absolute().as_uri() + "?mode=ro", uri=True)
        try:
            _copy_database(live, f"{_path}.before-restore.{_stamp()}.bak")
            source.backup(live)
        finally:
            source.close()
            live.close()
    migrate()

