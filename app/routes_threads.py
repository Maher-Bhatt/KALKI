"""HTTP routes for conversations. Handlers take the body and return (payload, status)."""

from typing import Any, Callable, Dict, Optional, Tuple

import search_fts
import threads

Result = Tuple[Dict[str, Any], int]


def list_threads(body: Dict[str, Any]) -> Result:
    raw_since = body.get("since")
    since: Optional[int] = None
    if raw_since is not None:
        if isinstance(raw_since, bool) or not isinstance(raw_since, (int, float)):
            return {"ok": False, "error": "since must be a number"}, 400
        since = int(raw_since)
    raw_ids = body.get("ids")
    if raw_ids is not None and not isinstance(raw_ids, list):
        return {"ok": False, "error": "ids must be a list"}, 400
    try:
        items = threads.list_all(since=since, ids=raw_ids, summary=bool(body.get("summary")))
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}, 400
    return {"ok": True, "threads": items}, 200


def save_thread(body: Dict[str, Any]) -> Result:
    try:
        threads.save(body.get("thread"), replace_messages=bool(body.get("replaceMessages")))
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}, 400
    return {"ok": True}, 200


def truncate_thread(body: Dict[str, Any]) -> Result:
    return {"ok": threads.truncate(str(body.get("id") or ""), str(body.get("messageId") or ""))}, 200


def delete_thread(body: Dict[str, Any]) -> Result:
    return {"ok": threads.delete(str(body.get("id") or ""))}, 200


def clear_threads(body: Dict[str, Any]) -> Result:
    threads.clear_unpinned()
    return {"ok": True}, 200


def search_threads(body: Dict[str, Any]) -> Result:
    q = str(body.get("q") or body.get("query") or "").strip()
    limit = body.get("limit", 20)
    include_archived = bool(body.get("includeArchived"))
    return {
        "ok": True,
        "query": q,
        "threads": search_fts.search_chats(q, limit=limit, include_archived=include_archived),
    }, 200


POST_ROUTES: Dict[str, Callable[[Dict[str, Any]], Result]] = {
    "/api/threads/list": list_threads,
    "/api/threads/save": save_thread,
    "/api/threads/truncate": truncate_thread,
    "/api/threads/delete": delete_thread,
    "/api/threads/clear": clear_threads,
    "/api/threads/search": search_threads,
}
