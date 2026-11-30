"""Full-text search (SQLite FTS5) for notes & chats, plus in-memory decrypted memory search."""

import json
import re
from typing import Any, Dict, List

import db
import semantic_memory


def build_fts_query(raw: str) -> str:
    """Turn arbitrary user text into a safe FTS5 MATCH query using prefix tokens.

    Punctuation and FTS operators are stripped so malformed queries never raise
    ``sqlite3.OperationalError``; each word becomes ``"word"*`` joined by ``AND``.
    """
    tokens = re.findall(r"[^\W_]+", str(raw or "").strip(), flags=re.UNICODE)
    if not tokens:
        return ""
    seen = []
    for tok in tokens[:12]:
        low = tok.lower()
        if low not in seen:
            seen.append(low)
    return " AND ".join(f'"{t}"*' for t in seen)


def _has_special_chars(raw: str) -> bool:
    return bool(re.search(r"[%_\\*\"':(){}\[\]\-]", str(raw or "")))


def _clamp_limit(limit: Any, default: int = 20, max_limit: int = 100) -> int:
    try:
        n = int(limit)
    except (TypeError, ValueError):
        n = default
    return max(1, min(n, max_limit))


def _row_to_note(row: Any) -> Dict[str, Any]:
    tags_raw = row["tags"] if "tags" in row.keys() else "[]"
    try:
        tags = json.loads(tags_raw or "[]")
    except Exception:
        tags = []
    out: Dict[str, Any] = {
        "id": row["id"],
        "text": row["text"],
        "tags": tags,
        "ts": row["ts"],
        "date": row["date"],
    }
    if "snippet" in row.keys() and row["snippet"] is not None:
        out["snippet"] = row["snippet"]
    return out


def search_notes(query: str = "", tag: str = "", limit: int = 50) -> List[Dict[str, Any]]:
    """Search notes using FTS5 first, falling back to literal LIKE for symbols/mid-word queries."""
    q = str(query or "").strip()
    clean_tag = str(tag or "").strip().lstrip("#").lower()
    cap = _clamp_limit(limit, default=50, max_limit=500)

    if q and not _has_special_chars(q):
        fts_q = build_fts_query(q)
        if fts_q:
            with db.connect() as conn:
                rows = conn.execute(
                    """
                    SELECT
                        n.id,
                        n.text,
                        n.tags,
                        n.ts,
                        n.date,
                        snippet(notes_fts, 0, '[', ']', '...', 12) AS snippet
                    FROM notes_fts
                    JOIN notes n ON n.id = notes_fts.rowid
                    WHERE notes_fts MATCH ?
                    ORDER BY bm25(notes_fts) ASC, n.ts DESC, n.id DESC
                    LIMIT ?
                    """,
                    (fts_q, cap * 2),
                ).fetchall()
            matched = [_row_to_note(r) for r in rows]
            if clean_tag:
                matched = [n for n in matched if clean_tag in n["tags"]]
            if matched:
                return matched[:cap]

    # Literal LIKE fallback (for empty query, tag-only, special characters like 0% or a_b, or mid-word substrings)
    where: List[str] = []
    params: List[Any] = []
    if q:
        q_low = q.lower()
        like = "%" + q_low.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        where.append("(lower(text) LIKE ? ESCAPE '\\' OR lower(tags) LIKE ? ESCAPE '\\')")
        params.extend([like, like])
    sql = "SELECT id, text, tags, ts, date FROM notes"
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY ts DESC, id DESC LIMIT ?"
    params.append(cap * 2 if clean_tag else cap)
    with db.connect() as conn:
        rows = conn.execute(sql, tuple(params)).fetchall()
    matched = [_row_to_note(r) for r in rows]
    if clean_tag:
        matched = [n for n in matched if clean_tag in n["tags"]]
    return matched[:cap]


def search_chats(query: str = "", limit: int = 20, include_archived: bool = False) -> List[Dict[str, Any]]:
    """Search conversation titles and messages via FTS5, deduplicated per thread."""
    q = str(query or "").strip()
    if not q:
        return []
    cap = _clamp_limit(limit, default=20, max_limit=100)
    fts_q = build_fts_query(q)
    archive_clause = "" if include_archived else " AND COALESCE(t.archived, 0) = 0"

    hits: Dict[str, Dict[str, Any]] = {}

    if fts_q and not _has_special_chars(q):
        with db.connect() as conn:
            msg_rows = conn.execute(
                f"""
                SELECT
                    t.id AS id,
                    t.title AS title,
                    t.updated_at AS updated_at,
                    t.pinned AS pinned,
                    t.archived AS archived,
                    t.model AS model,
                    m.msg_id AS msg_id,
                    m.role AS role,
                    m.ts AS msg_ts,
                    snippet(thread_messages_fts, 2, '[', ']', '...', 14) AS snippet,
                    bm25(thread_messages_fts) AS rank
                FROM thread_messages_fts
                JOIN thread_messages m ON m.pos = thread_messages_fts.rowid
                JOIN threads t ON t.id = m.thread_id
                WHERE thread_messages_fts MATCH ?{archive_clause}
                ORDER BY bm25(thread_messages_fts) ASC, m.ts DESC
                LIMIT ?
                """,
                (fts_q, cap * 4),
            ).fetchall()

            title_rows = conn.execute(
                f"""
                SELECT
                    t.id AS id,
                    t.title AS title,
                    t.updated_at AS updated_at,
                    t.pinned AS pinned,
                    t.archived AS archived,
                    t.model AS model,
                    snippet(threads_fts, 1, '[', ']', '...', 10) AS snippet,
                    bm25(threads_fts) AS rank
                FROM threads_fts
                JOIN threads t ON t.id = threads_fts.id
                WHERE threads_fts MATCH ?{archive_clause}
                ORDER BY bm25(threads_fts) ASC, t.updated_at DESC
                LIMIT ?
                """,
                (fts_q, cap * 2),
            ).fetchall()

        for row in msg_rows:
            tid = row["id"]
            if tid in hits:
                continue
            hits[tid] = {
                "id": tid,
                "title": row["title"],
                "updatedAt": row["updated_at"],
                "pinned": bool(row["pinned"]),
                "archived": bool(row["archived"]),
                "model": row["model"],
                "snippet": row["snippet"] or row["title"],
                "matchedMessageId": row["msg_id"],
                "matchedRole": row["role"],
                "score": float(-row["rank"]) if row["rank"] is not None else 1.0,
            }
        for row in title_rows:
            tid = row["id"]
            title_score = (float(-row["rank"]) if row["rank"] is not None else 1.0) + 0.5
            if tid not in hits:
                hits[tid] = {
                    "id": tid,
                    "title": row["title"],
                    "updatedAt": row["updated_at"],
                    "pinned": bool(row["pinned"]),
                    "archived": bool(row["archived"]),
                    "model": row["model"],
                    "snippet": row["snippet"] or row["title"],
                    "matchedMessageId": None,
                    "matchedRole": "title",
                    "score": title_score,
                }
            elif title_score > hits[tid]["score"]:
                hits[tid]["score"] = title_score

    if not hits:
        q_low = q.lower()
        like = "%" + q_low.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        with db.connect() as conn:
            msg_rows = conn.execute(
                f"""
                SELECT t.id, t.title, t.updated_at, t.pinned, t.archived, t.model,
                       m.msg_id, m.role, m.content
                FROM thread_messages m
                JOIN threads t ON t.id = m.thread_id
                WHERE lower(m.content) LIKE ? ESCAPE '\\'{archive_clause}
                ORDER BY t.updated_at DESC, m.pos DESC
                LIMIT ?
                """,
                (like, cap * 3),
            ).fetchall()
            title_rows = conn.execute(
                f"""
                SELECT t.id, t.title, t.updated_at, t.pinned, t.archived, t.model
                FROM threads t
                WHERE lower(t.title) LIKE ? ESCAPE '\\'{archive_clause}
                ORDER BY t.updated_at DESC
                LIMIT ?
                """,
                (like, cap),
            ).fetchall()
        for row in msg_rows:
            tid = row["id"]
            if tid in hits:
                continue
            content = str(row["content"] or "")
            idx = content.lower().find(q_low)
            start = max(0, idx - 32) if idx >= 0 else 0
            snippet = content[start : start + 120]
            if start > 0:
                snippet = "..." + snippet
            if start + 120 < len(content):
                snippet += "..."
            hits[tid] = {
                "id": tid,
                "title": row["title"],
                "updatedAt": row["updated_at"],
                "pinned": bool(row["pinned"]),
                "archived": bool(row["archived"]),
                "model": row["model"],
                "snippet": snippet,
                "matchedMessageId": row["msg_id"],
                "matchedRole": row["role"],
                "score": 1.0,
            }
        for row in title_rows:
            tid = row["id"]
            if tid not in hits:
                hits[tid] = {
                    "id": tid,
                    "title": row["title"],
                    "updatedAt": row["updated_at"],
                    "pinned": bool(row["pinned"]),
                    "archived": bool(row["archived"]),
                    "model": row["model"],
                    "snippet": row["title"],
                    "matchedMessageId": None,
                    "matchedRole": "title",
                    "score": 1.5,
                }

    ordered = sorted(hits.values(), key=lambda x: (x["score"], x["updatedAt"]), reverse=True)
    return ordered[:cap]


def search_memories(query: str = "", limit: int = 20) -> List[Dict[str, Any]]:
    """Search decrypted memories strictly in RAM — never persisted in any FTS index."""
    q = str(query or "").strip()
    if not q:
        return []
    cap = _clamp_limit(limit, default=20, max_limit=100)
    q_low = q.lower()
    tokens = [t.lower() for t in re.findall(r"[^\W_]+", q, flags=re.UNICODE)]
    docs = semantic_memory.memory.list_all()
    scored: List[tuple] = []

    for doc in docs:
        text = str(doc.get("text") or "")
        tags = [str(t) for t in (doc.get("tags") or [])]
        topic = str(doc.get("topic") or "")
        haystack = f"{text}\n{topic}\n{' '.join(tags)}".lower()

        score = 0.0
        if q_low in haystack:
            score += 3.0
        if tokens:
            hits = sum(1 for tok in tokens if tok in haystack)
            if hits == len(tokens):
                score += 2.0
            elif hits > 0 and len(tokens) > 1:
                score += hits / len(tokens)
        if score <= 0.0:
            continue
        importance = float(doc.get("importance") or 5)
        score *= 1.0 + (importance - 5.0) * 0.04
        scored.append((score, doc))

    scored.sort(key=lambda item: (item[0], item[1].get("created_at") or ""), reverse=True)
    return [
        {
            "id": d["id"],
            "text": d["text"],
            "tags": d.get("tags", []),
            "topic": d.get("topic", "General"),
            "type": d.get("type", "fact"),
            "importance": d.get("importance", 5),
            "createdAt": d.get("created_at", ""),
        }
        for _, d in scored[:cap]
    ]


def search_all(query: str = "", limit: int = 20) -> Dict[str, Any]:
    """Unified search across chats (FTS5), notes (FTS5), and memories (RAM-only)."""
    q = str(query or "").strip()
    cap = _clamp_limit(limit, default=20, max_limit=100)
    if not q:
        return {"ok": True, "query": "", "chats": [], "notes": [], "memories": []}
    return {
        "ok": True,
        "query": q,
        "chats": search_chats(q, limit=cap),
        "notes": search_notes(q, limit=cap),
        "memories": search_memories(q, limit=cap),
    }
