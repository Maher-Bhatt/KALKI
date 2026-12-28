import os
import json
import math
import time
import urllib.request
import urllib.parse
import uuid
from collections import Counter
import re
import threading
from datetime import datetime

import db
import secure_store

_lock = threading.RLock()


def get_embedding(text):
    """Retrieve embedding vector from OpenAI or Gemini."""
    text = text.strip()
    if not text:
        return None
    
    # Lazy import config to avoid import loops
    import config
    
    url = None
    headers = {"Content-Type": "application/json"}
    payload = {"input": text}
    
    openai_key = getattr(config, "OPENAI_API_KEY", "")
    gemini_key = getattr(config, "GEMINI_API_KEY", "")
    
    if openai_key and not openai_key.startswith("PASTE_"):
        url = "https://api.openai.com/v1/embeddings"
        headers["Authorization"] = f"Bearer {openai_key}"
        payload["model"] = "text-embedding-3-small"
    elif gemini_key and not gemini_key.startswith("PASTE_"):
        url = "https://generativelanguage.googleapis.com/v1beta/openai/embeddings"
        headers["Authorization"] = f"Bearer {gemini_key}"
        payload["model"] = "text-embedding-004"
        
    if not url:
        return None
        
    try:
        req = urllib.request.Request(
            url, 
            data=json.dumps(payload).encode("utf-8"), 
            headers=headers, 
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=5) as response:
            res = json.loads(response.read().decode("utf-8"))
            if "data" in res and len(res["data"]) > 0:
                return res["data"][0]["embedding"]
    except (OSError, ValueError, KeyError) as exc:
        import logging
        logging.getLogger(__name__).debug("Embedding request skipped: %s", exc)
    return None


def embeddings_configured():
    """True when vector search can really run. Otherwise search is keyword-only."""
    import config
    for name in ("OPENAI_API_KEY", "GEMINI_API_KEY"):
        key = getattr(config, name, "")
        if key and not key.startswith("PASTE_"):
            return True
    return False


def cosine_similarity(v1, v2):
    if not v1 or not v2: 
        return 0.0
    dot = sum(a * b for a, b in zip(v1, v2))
    mag1 = math.sqrt(sum(a * a for a in v1))
    mag2 = math.sqrt(sum(b * b for b in v2))
    if mag1 == 0 or mag2 == 0: 
        return 0.0
    return dot / (mag1 * mag2)


class SemanticMemory:
    """Long-term facts. Each memory is its own encrypted row, so one that can't be
    decrypted (say, after moving to another PC) simply stays stored, untouched,
    while everything else keeps working. Nothing rewrites the whole collection."""

    def __init__(self, path=None):
        # Only the old JSON file to import from. The data itself lives in SQLite.
        if path is None:
            path = os.path.join(os.environ.get("APPDATA", os.path.expanduser("~")), "KALKI", "semantic_memory.json")
        self.path = path
        self._documents = None
        self._unreadable = 0

    @property
    def documents(self):
        with _lock:
            if self._documents is None:
                self.reload()
            return self._documents

    @documents.setter
    def documents(self, value):
        self._documents = value

    def reload(self):
        """Read everything from the store again, for example after a restore."""
        documents, unreadable = [], 0
        with db.connect() as conn:
            rows = conn.execute("SELECT id, payload FROM memories ORDER BY id").fetchall()
        for row in rows:
            try:
                doc = json.loads(secure_store.unprotect(row["payload"]))
                doc["id"] = row["id"]
                documents.append(doc)
            except (secure_store.UnprotectError, ValueError):
                unreadable += 1
        with _lock:
            self._documents = documents
            self._unreadable = unreadable

    def unreadable_count(self):
        self.documents  # make sure the store has been read
        return self._unreadable

    @staticmethod
    def _payload(doc):
        return secure_store.protect(json.dumps({k: v for k, v in doc.items() if k != "id"}))

    def _insert(self, doc, doc_id=None):
        with db.connect() as conn:
            cursor = conn.execute("INSERT INTO memories (id, payload) VALUES (?, ?)", (doc_id, self._payload(doc)))
            return int(cursor.lastrowid)

    def _persist(self, doc):
        with db.connect() as conn:
            conn.execute("UPDATE memories SET payload = ? WHERE id = ?", (self._payload(doc), doc["id"]))

    def _read_legacy(self):
        with open(self.path, "r", encoding="utf-8") as handle:
            content = handle.read().strip()
        if secure_store.is_protected(content):
            content = secure_store.unprotect(content)
        docs = json.loads(content) if content else []
        if not isinstance(docs, list):
            raise ValueError("expected a list")
        return docs

    def reimport_legacy(self):
        """Replace memories from the old file, after an old-format backup restore.
        Reads the file first: if it can't be read, this raises and nothing changes."""
        self._read_legacy()
        with _lock:
            with db.connect() as conn:
                conn.execute("DELETE FROM memories")
                conn.execute("DELETE FROM legacy_imports WHERE name = 'semantic_memory'")
            self.reload()
            return self.import_legacy()

    def import_legacy(self):
        """Import the old JSON file once. Returns None if there's nothing to do.
        The file is left unchanged, and an unreadable one is retried next start."""
        marker = "semantic_memory"
        if db.was_imported(marker) or not os.path.exists(self.path):
            return None
        try:
            docs = self._read_legacy()
        except (OSError, ValueError, secure_store.UnprotectError) as exc:
            return {"failed": str(exc)}
        imported = skipped = 0
        with _lock:
            known = {d["id"] for d in self.documents}
            for doc in docs:
                if not isinstance(doc, dict) or not doc.get("text"):
                    skipped += 1
                    continue
                wanted = doc.get("id") if isinstance(doc.get("id"), int) and doc.get("id") not in known else None
                known.add(self._insert(doc, wanted))
                imported += 1
            db.mark_imported(marker, imported, skipped)
            self.reload()
        return {"imported": imported}

    def add_memory(self, text, tags=None, importance=5, memory_type="fact", topic=None, metadata=None, **kwargs):
        """
        Add a fact/memory.
        memory_type: 'fact' (long-term), 'pinned' (always in prompt), 'project' (current workspace docs)
        """
        # Only collapse repeated personal facts. Project chunks, user-edited
        # entries, pins and imported records retain their distinct identities.
        source = metadata.get("source") if isinstance(metadata, dict) else None
        dedupe = memory_type == "fact" and source in ("conversation", "asked") and not metadata.get("sync_id")
        def matching_id():
            key = " ".join(text.casefold().split())
            return next((doc["id"] for doc in self.documents
                         if doc.get("type", "fact") == "fact" and doc.get("id") is not None
                         and " ".join(str(doc.get("text", "")).casefold().split()) == key), None)

        if dedupe:
            with _lock:
                match = matching_id()
                if match is not None:
                    return match
        vector = get_embedding(text)
        with _lock:
            if dedupe:
                match = matching_id()
                if match is not None:
                    return match
            resolved_topic = topic or (tags[0] if tags and len(tags) > 0 else "General")
            resolved_tags = list(tags) if tags else ([resolved_topic] if resolved_topic else [])
            meta = dict(metadata) if isinstance(metadata, dict) else {}
            if "topic" not in meta:
                meta["topic"] = resolved_topic
            if not meta.get("sync_id"):
                meta["sync_id"] = f"mem_{uuid.uuid4().hex[:20]}"
            if not meta.get("updated_at"):
                meta["updated_at"] = int(time.time() * 1000)
                
            doc = {
                "text": text.strip(),
                "tags": resolved_tags,
                "importance": importance,  # scale 1-10
                "type": memory_type,
                "topic": resolved_topic,
                "metadata": meta,
                "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "last_accessed": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "vector": vector,
                **kwargs
            }
            doc["id"] = self._insert(doc)
            self.documents.append(doc)
            return doc["id"]

    def update_memory(self, doc_id, text, tags=None, importance=None, memory_type=None, topic=None, metadata=None):
        """Update an existing memory node safely (persist to SQLite before mutating RAM)."""
        try:
            target_id = int(doc_id)
        except (ValueError, TypeError):
            target_id = doc_id
        vector = get_embedding(text)
        with _lock:
            for idx, doc in enumerate(self.documents):
                if doc.get("id") == target_id:
                    candidate = dict(doc)
                    candidate["metadata"] = dict(doc.get("metadata") or {}) if metadata is None else (dict(metadata) if isinstance(metadata, dict) else {})
                    candidate["text"] = text.strip()
                    if tags is not None:
                        candidate["tags"] = list(tags)
                    if importance is not None:
                        candidate["importance"] = importance
                    if memory_type is not None:
                        candidate["type"] = memory_type
                    if topic is not None:
                        candidate["topic"] = topic
                    meta = candidate["metadata"]
                    if not meta.get("sync_id"):
                        meta["sync_id"] = f"mem_{uuid.uuid4().hex[:20]}"
                    if not (isinstance(metadata, dict) and metadata.get("updated_at")):
                        meta["updated_at"] = int(time.time() * 1000)
                    # Re-vectorize if content changed
                    candidate["vector"] = vector
                    self._persist(candidate)
                    self.documents[idx] = candidate
                    return True
            return False

    def delete_memory(self, doc_id):
        """Delete memory from storage."""
        try:
            target_id = int(doc_id)
        except (ValueError, TypeError):
            target_id = doc_id
        with _lock:
            remaining = [d for d in self.documents if d.get("id") != target_id]
            if len(remaining) == len(self.documents):
                return False
            with db.connect() as conn:
                conn.execute("DELETE FROM memories WHERE id = ?", (target_id,))
            self.documents = remaining
            return True

    def list_all(self):
        """Return all memories without vectors (for web serialization)."""
        with _lock:
            return [
                {
                    "id": d["id"],
                    "text": d["text"],
                    "tags": d.get("tags", []),
                    "importance": d.get("importance", 5),
                    "type": d.get("type", "fact"),
                    "topic": d.get("topic", (d.get("tags", ["General"])[0] if d.get("tags") else "General")),
                    "metadata": d.get("metadata", {}),
                    "created_at": d.get("created_at", "")
                }
                for d in self.documents
            ]

    def sync_snapshot(self):
        """Return sync-ready memory records with stable sync_id & updatedAt timestamps."""
        with _lock:
            now_ms = int(time.time() * 1000)
            out = []
            for d in self.documents:
                meta = d.setdefault("metadata", {})
                dirty = False
                if not meta.get("sync_id"):
                    meta["sync_id"] = f"mem_{uuid.uuid4().hex[:20]}"
                    dirty = True
                if not meta.get("updated_at"):
                    meta["updated_at"] = now_ms
                    dirty = True
                if dirty:
                    self._persist(d)
                out.append({
                    "id": str(meta["sync_id"]),
                    "updatedAt": int(meta["updated_at"]),
                    "text": d["text"],
                    "tags": d.get("tags", []),
                    "importance": d.get("importance", 5),
                    "type": d.get("type", "fact"),
                    "topic": d.get("topic", "General"),
                    "metadata": meta,
                })
            return out

    def apply_sync_items(self, items):
        """Apply pulled encrypted memory items (upserts & deletions) by sync_id."""
        applied = 0
        for item in items or []:
            if not isinstance(item, dict):
                continue
            sync_id = str(item.get("id") or "").strip()
            updated_at = int(item.get("updatedAt") or 0)
            if not sync_id or updated_at <= 0:
                continue
            deleted = bool(item.get("deleted"))
            existing = None
            with _lock:
                for d in self.documents:
                    if (d.get("metadata") or {}).get("sync_id") == sync_id:
                        existing = d
                        break
            local_ts = int(((existing or {}).get("metadata") or {}).get("updated_at") or 0)
            if deleted:
                if existing is not None and local_ts <= updated_at:
                    if self.delete_memory(existing["id"]):
                        applied += 1
                continue
            mem = item.get("memory")
            if not isinstance(mem, dict):
                continue
            text = str(mem.get("text") or "").strip()
            if not text:
                continue
            tags = mem.get("tags") if isinstance(mem.get("tags"), list) else None
            importance = mem.get("importance") if isinstance(mem.get("importance"), int) else 5
            mem_type = str(mem.get("type") or "fact")
            topic = str(mem.get("topic") or "General")
            meta = dict(mem.get("metadata") or {}) if isinstance(mem.get("metadata"), dict) else {}
            meta["sync_id"] = sync_id
            meta["updated_at"] = updated_at
            if existing is None:
                self.add_memory(text, tags=tags, importance=importance, memory_type=mem_type, topic=topic, metadata=meta)
                applied += 1
            elif updated_at > local_ts:
                if self.update_memory(existing["id"], text, tags=tags, importance=importance, memory_type=mem_type, topic=topic, metadata=meta):
                    applied += 1
        return applied

    def _tokenize(self, text):
        return re.findall(r'\w+', str(text or '').lower())

    @staticmethod
    def _trigram_vec(text: str) -> Counter:
        s = re.sub(r'\s+', ' ', str(text or '').lower().strip())
        if len(s) < 3:
            return Counter([s]) if s else Counter()
        return Counter(s[i : i + 3] for i in range(len(s) - 2))

    @staticmethod
    def _counter_cos(a: Counter, b: Counter) -> float:
        if not a or not b:
            return 0.0
        common = set(a.keys()) & set(b.keys())
        if not common:
            return 0.0
        dot = sum(a[k] * b[k] for k in common)
        ma = math.sqrt(sum(v * v for v in a.values()))
        mb = math.sqrt(sum(v * v for v in b.values()))
        return (dot / (ma * mb)) if ma and mb else 0.0

    @staticmethod
    def _recency_boost(doc: dict, now_ts: float) -> float:
        """Bounded recency multiplier in [0.85, 1.0]: recent memories get tiny lift without erasing timeless facts."""
        if doc.get("type") == "pinned":
            return 1.0
        stamp = doc.get("last_accessed") or doc.get("created_at") or ""
        ts = 0.0
        if stamp:
            for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
                try:
                    ts = datetime.strptime(str(stamp)[:19], fmt).timestamp()
                    break
                except ValueError:
                    continue
        if ts <= 0:
            upd_ms = (doc.get("metadata") or {}).get("updated_at")
            if isinstance(upd_ms, (int, float)) and upd_ms > 0:
                ts = float(upd_ms) / 1000.0
        if ts <= 0:
            return 0.92
        age_days = max(0.0, (now_ts - ts) / 86400.0)
        decay = max(0.0, min(0.15, (age_days / 180.0) * 0.15))
        return 1.0 - decay

    def _legacy_search(self, docs, pinned, query, top_k, q_vec, now_str):
        """Legacy baseline ranking kept for comparative offline benchmark."""
        scores = []
        if q_vec:
            for doc in docs:
                d_vec = doc.get("vector")
                if d_vec:
                    sim = cosine_similarity(q_vec, d_vec)
                    imp_w = 1.0 + (doc.get("importance", 5) - 5) * 0.05
                    scores.append((sim * imp_w, doc))
            scores.sort(key=lambda x: x[0], reverse=True)
            results = []
            for score, doc in scores[:top_k]:
                if score > 0.4:
                    doc["last_accessed"] = now_str
                    results.append(doc)
            merged = {d["id"]: d for d in pinned + results}.values()
            return list(merged)

        query_tokens = self._tokenize(query)
        if not query_tokens:
            return pinned
        N = len(docs)
        df = Counter()
        for doc in docs:
            for t in set(self._tokenize(doc["text"])):
                df[t] += 1
        idf = {t: math.log((N - df[t] + 0.5) / (df[t] + 0.5) + 1) for t in query_tokens}
        avgdl = sum(len(self._tokenize(d["text"])) for d in docs) / N if N else 1
        k1, b = 1.5, 0.75
        for doc in docs:
            tokens = self._tokenize(doc["text"])
            dl = len(tokens)
            tf = Counter(tokens)
            score = sum(
                idf[t] * ((tf[t] * (k1 + 1)) / (tf[t] + k1 * (1 - b + b * dl / avgdl)))
                for t in query_tokens if t in tf
            )
            score *= 1.0 + (doc.get("importance", 5) - 5) * 0.05
            scores.append((score, doc))
        scores.sort(key=lambda x: x[0], reverse=True)
        results = [doc for score, doc in scores[:top_k] if score > 0]
        merged = {d["id"]: d for d in pinned + results}.values()
        return list(merged)

    def migrate_simple_memories(self, backup_dir=None):
        """Safely consolidate any rows in plaintext simple_memories into encrypted memories table."""
        with _lock:
            self.documents
            with db.connect() as conn:
                rows = conn.execute("SELECT id, fact, date FROM simple_memories ORDER BY id").fetchall()
                existing_texts = {str(d.get("text") or "").strip().lower() for d in self.documents}
                records = [{"id": r["id"], "fact": r["fact"], "date": r["date"]} for r in rows]

            if not records:
                with db.connect() as conn:
                    conn.execute(
                        "INSERT OR IGNORE INTO legacy_imports (name, imported_at, imported, skipped) VALUES (?, ?, ?, ?)",
                        ("simple_memories_consolidated", datetime.now().isoformat(timespec="seconds"), 0, 0),
                    )
                return 0

            # Write clean local backup before mutating legacy rows
            bdir = backup_dir or os.path.dirname(self.path)
            os.makedirs(bdir, exist_ok=True)
            bpath = os.path.join(bdir, f"simple_memories_backup_{int(time.time())}.json")
            with open(bpath, "w", encoding="utf-8") as fh:
                json.dump(records, fh, indent=2, ensure_ascii=False)

            imported = 0
            skipped = 0
            for item in records:
                fact = str(item.get("fact") or "").strip()
                if not fact or fact.lower() in existing_texts:
                    skipped += 1
                    continue
                existing_texts.add(fact.lower())
                self.add_memory(
                    fact,
                    tags=["Migrated"],
                    importance=5,
                    memory_type="fact",
                    topic="General",
                    metadata={"legacy_date": item.get("date") or ""},
                )
                imported += 1

            with db.connect() as conn:
                conn.execute("DELETE FROM simple_memories")
                conn.execute(
                    "INSERT OR REPLACE INTO legacy_imports (name, imported_at, imported, skipped) VALUES (?, ?, ?, ?)",
                    ("simple_memories_consolidated", datetime.now().isoformat(timespec="seconds"), imported, skipped),
                )
            return imported

    def search(self, query, top_k=5, memory_type=None, allow_network=True, hybrid=True):
        """Hybrid RRF (BM25 + vector/trigram cosine) + bounded recency decay + MMR diversity selection."""
        with _lock:
            has_vectors = any(bool(d.get("vector")) for d in self.documents)
        q_vec = get_embedding(query) if (allow_network and has_vectors) else None
        with _lock:
            docs = self.documents
            if memory_type:
                docs = [d for d in docs if d.get("type") == memory_type]

            pinned = [d for d in docs if d.get("type") == "pinned"]
            if not docs:
                return pinned

            now_ts = time.time()
            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            if not hybrid:
                return self._legacy_search(docs, pinned, query, top_k, q_vec, now_str)

            query_tokens = self._tokenize(query)
            if not query_tokens and not q_vec:
                return pinned

            # 1) BM25 lexical scoring
            N = len(docs)
            df = Counter()
            tokenized_docs = []
            for doc in docs:
                toks = self._tokenize(doc.get("text", ""))
                tokenized_docs.append(toks)
                for t in set(toks):
                    df[t] += 1
            idf = {t: math.log((N - df[t] + 0.5) / (df[t] + 0.5) + 1) for t in query_tokens}
            avgdl = (sum(len(t) for t in tokenized_docs) / N) if N else 1.0
            k1, b = 1.5, 0.75

            bm25_ranked = []
            for doc, toks in zip(docs, tokenized_docs):
                dl = len(toks)
                tf = Counter(toks)
                bm25 = sum(
                    idf[t] * ((tf[t] * (k1 + 1)) / (tf[t] + k1 * (1 - b + b * dl / avgdl)))
                    for t in query_tokens if t in tf
                )
                if bm25 > 0:
                    bm25_ranked.append((doc["id"], bm25))
            bm25_ranked.sort(key=lambda x: x[1], reverse=True)
            bm25_rank = {doc_id: rank + 1 for rank, (doc_id, _) in enumerate(bm25_ranked)}

            # 2) Dense cosine (when vectors exist) fused with local character-trigram + token jaccard cosine (zero network!)
            q_tri = self._trigram_vec(query)
            q_tok_set = set(query_tokens)
            sem_ranked = []
            doc_vecs_local = {}
            for doc, toks in zip(docs, tokenized_docs):
                d_id = doc["id"]
                tri = self._trigram_vec(doc.get("text", ""))
                doc_vecs_local[d_id] = tri
                tri_sim = self._counter_cos(q_tri, tri)
                tok_set = set(toks)
                jacc = (len(q_tok_set & tok_set) / max(1, len(q_tok_set | tok_set))) if q_tok_set else 0.0
                vec_sim = cosine_similarity(q_vec, doc.get("vector")) if (q_vec and doc.get("vector")) else 0.0
                comb_sim = max(vec_sim, 0.55 * tri_sim + 0.45 * jacc)
                if comb_sim > 0.05:
                    sem_ranked.append((d_id, comb_sim))
            sem_ranked.sort(key=lambda x: x[1], reverse=True)
            sem_rank = {doc_id: rank + 1 for rank, (doc_id, _) in enumerate(sem_ranked)}

            # 3) RRF + importance + bounded recency decay
            K_RRF = 60.0
            fused = []
            by_id = {d["id"]: d for d in docs}
            candidate_ids = set(bm25_rank.keys()) | set(sem_rank.keys())
            for d_id in candidate_ids:
                doc = by_id[d_id]
                rrf = 0.0
                if d_id in bm25_rank:
                    rrf += 1.0 / (K_RRF + bm25_rank[d_id])
                if d_id in sem_rank:
                    rrf += 1.0 / (K_RRF + sem_rank[d_id])
                imp_w = 1.0 + (doc.get("importance", 5) - 5) * 0.04
                rec_w = self._recency_boost(doc, now_ts)
                fused.append((rrf * imp_w * rec_w, doc))
            fused.sort(key=lambda x: x[0], reverse=True)

            # 4) Maximal Marginal Relevance (MMR, lambda=0.78) to prevent duplicate near-identical facts
            max_score = fused[0][0] if fused else 1.0
            candidates = [(sc / max_score, doc) for sc, doc in fused[: max(top_k * 3, 15)]]
            selected = []
            lam = 0.78
            while candidates and len(selected) < top_k:
                best_idx = 0
                best_mmr = -1e9
                for idx, (rel, doc) in enumerate(candidates):
                    d_vec = doc_vecs_local.get(doc["id"]) or self._trigram_vec(doc.get("text", ""))
                    if not selected:
                        mmr_val = rel
                    else:
                        max_dup = max(
                            self._counter_cos(d_vec, doc_vecs_local.get(s["id"]) or self._trigram_vec(s.get("text", "")))
                            for s in selected
                        )
                        mmr_val = lam * rel - (1.0 - lam) * max_dup
                    if mmr_val > best_mmr:
                        best_mmr = mmr_val
                        best_idx = idx
                _, pick = candidates.pop(best_idx)
                pick["last_accessed"] = now_str
                if allow_network:
                    self._persist(pick)
                selected.append(pick)

            merged = {d["id"]: d for d in pinned[:2] + selected}.values()
            return list(merged)


# Global instance
memory = SemanticMemory()
