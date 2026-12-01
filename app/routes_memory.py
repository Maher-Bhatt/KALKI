"""HTTP routes for long-term memory. Handlers take the body and return (payload, status)."""

from typing import Any, Callable, Dict, Optional, Tuple

import semantic_memory

Result = Tuple[Dict[str, Any], int]


def _bad(message: str) -> Result:
    return {"ok": False, "error": message}, 400


def _clean_fields(body: Dict[str, Any]) -> Tuple[Dict[str, Any], Optional[str]]:
    """Validate the optional fields. Returns (fields, error)."""
    fields: Dict[str, Any] = {}
    if body.get("importance") is not None:
        try:
            importance = int(body["importance"])
        except (TypeError, ValueError):
            return {}, "importance must be a number from 1 to 10"
        if not 1 <= importance <= 10:
            return {}, "importance must be a number from 1 to 10"
        fields["importance"] = importance
    if body.get("tags") is not None:
        if not isinstance(body["tags"], list) or not all(isinstance(tag, str) for tag in body["tags"]):
            return {}, "tags must be a list of words"
        fields["tags"] = body["tags"]
    if body.get("type") is not None:
        if not isinstance(body["type"], str):
            return {}, "type must be text"
        fields["memory_type"] = body["type"]
    return fields, None


def _public_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": doc.get("id"),
        "text": doc.get("text", ""),
        "tags": doc.get("tags", []),
        "importance": doc.get("importance", 5),
        "type": doc.get("type", "fact"),
        "topic": doc.get("topic", (doc.get("tags", ["General"])[0] if doc.get("tags") else "General")),
        "metadata": doc.get("metadata", {}),
        "created_at": doc.get("created_at", ""),
    }


def list_memories(body: Dict[str, Any]) -> Result:
    return {"ok": True, "memories": semantic_memory.memory.list_all()}, 200


def search_memories(body: Dict[str, Any]) -> Result:
    query = str(body.get("query") or body.get("q") or "").strip()
    try:
        top_k = max(1, min(50, int(body.get("limit") or body.get("top_k") or 20)))
    except (TypeError, ValueError):
        top_k = 20
    if not query:
        return list_memories(body)
    hits = semantic_memory.memory.search(query, top_k=top_k, allow_network=False)
    q_low = query.lower()
    # Supplement BM25 hits with substring/topic/tag matches so partial words match reliably
    all_docs = semantic_memory.memory.list_all()
    seen_ids = {h.get("id") for h in hits}
    merged = [_public_doc(h) for h in hits]
    q_terms = [w for w in q_low.split() if len(w) >= 2]
    for doc in all_docs:
        if doc.get("id") in seen_ids:
            continue
        hay = f"{doc.get('text', '')} {doc.get('topic', '')} {' '.join(doc.get('tags') or [])}".lower()
        if q_low in hay or (q_terms and any(t in hay for t in q_terms)):
            seen_ids.add(doc.get("id"))
            merged.append(doc)
    return {"ok": True, "memories": merged[:top_k]}, 200


def add_memory(body: Dict[str, Any]) -> Result:
    text = str(body.get("text") or body.get("fact") or "").strip()
    if not text:
        return _bad("text required")
    fields, error = _clean_fields(body)
    if error:
        return _bad(error)
    fields.setdefault("importance", 5)
    fields.setdefault("memory_type", "fact")
    fields.setdefault("tags", [])
    return {"ok": True, "id": semantic_memory.memory.add_memory(text, **fields)}, 200


def update_memory(body: Dict[str, Any]) -> Result:
    doc_id = body.get("id")
    text = str(body.get("text") or "").strip()
    if doc_id in (None, "") or not text:
        return _bad("id and text required")
    fields, error = _clean_fields(body)
    if error:
        return _bad(error)
    return {"ok": semantic_memory.memory.update_memory(doc_id, text, **fields)}, 200


def delete_memory(body: Dict[str, Any]) -> Result:
    doc_id = body.get("id") if "id" in body else body.get("doc_id")
    if doc_id in (None, ""):
        return _bad("id required")
    return {"ok": semantic_memory.memory.delete_memory(doc_id)}, 200


def sync_snapshot(body: Dict[str, Any]) -> Result:
    return {"ok": True, "memories": semantic_memory.memory.sync_snapshot()}, 200


def sync_apply(body: Dict[str, Any]) -> Result:
    items = body.get("items")
    if not isinstance(items, list):
        return _bad("items list required")
    return {"ok": True, "applied": semantic_memory.memory.apply_sync_items(items)}, 200


POST_ROUTES: Dict[str, Callable[[Dict[str, Any]], Result]] = {
    "/api/memory/list": list_memories,
    "/api/memory/search": search_memories,
    "/api/memory/add": add_memory,
    "/api/memory/update": update_memory,
    "/api/memory/delete": delete_memory,
    "/api/memory/sync_snapshot": sync_snapshot,
    "/api/memory/sync_apply": sync_apply,
}
