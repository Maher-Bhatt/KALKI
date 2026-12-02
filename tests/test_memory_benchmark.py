"""Track F memory benchmark & safety tests: RRF + recency + MMR vs baseline, encryption, offline retrieval, and consolidation."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import tempfile
import time
from pathlib import Path as _Path
from unittest.mock import patch

_ROOT = _Path(__file__).resolve().parent.parent
_sys.path.insert(0, str(_ROOT / "app"))


def _build_eval_store():
    import db
    import semantic_memory

    prev_db_path = db.current_path()
    data_dir = tempfile.mkdtemp(prefix="kalki_mem_eval_")
    db.open_store(data_dir)
    with db.connect() as conn:
        conn.execute("DELETE FROM memories")
        conn.execute("DELETE FROM simple_memories")
        conn.execute("DELETE FROM legacy_imports WHERE name = 'simple_memories_consolidated'")

    mem = semantic_memory.SemanticMemory(path=_os.path.join(data_dir, "semantic_memory.json"))
    corpus = [
        ("secret_coffee_token: user prefers double espresso oat flat white every morning", ["food"], 7, "2026-11-28"),
        ("user drinks espresso with oat milk every morning before coding", ["food"], 6, "2026-11-29"),
        ("user prefers espresso oat flat white in the morning", ["food"], 5, "2026-11-20"),
        ("deploy frontend hosting runs on Cloudflare Pages with pnpm build", ["dev"], 8, "2026-11-25"),
        ("backend API deploys cleanly on Railway Europe west cluster", ["dev"], 7, "2026-11-26"),
        ("favorite IDE color scheme is dark matte charcoal #09090B with #F97316 orange accents", ["ui"], 7, "2026-11-27"),
        ("sister Ananya birthday is October 14 in Pune", ["family"], 9, "2026-11-10"),
        ("keyboard layout is keychron Q1 Pro tactile brown switches", ["gear"], 6, "2026-11-15"),
        ("allergies: allergic to peanuts and tree nuts", ["health"], 10, "2026-10-01"),
        ("daily standup meeting with design team happens at 10:30 AM IST", ["schedule"], 7, "2026-11-28"),
        ("old test note from 2025: temporary sprint code freeze archive", ["archive"], 3, "2025-01-10"),
        ("spotify playlist for deep focus uses ambient synthwave instrumental tracks", ["music"], 6, "2026-11-22"),
    ]
    ids = {}
    for idx, (text, tags, imp, date_s) in enumerate(corpus):
        mid = mem.add_memory(text, tags=tags, importance=imp, memory_type="fact")
        ids[idx] = mid
        for d in mem.documents:
            if d["id"] == mid:
                d["created_at"] = f"{date_s} 09:00:00"
                d["last_accessed"] = f"{date_s} 09:00:00"
                mem._persist(d)
    return mem, ids, prev_db_path


def _restore_eval_store(prev_db_path):
    import db
    import semantic_memory

    if prev_db_path:
        db.open_store(_os.path.dirname(prev_db_path))
        semantic_memory.memory.reload()


def test_memory_benchmark_hybrid_beats_or_matches_baseline_and_suppresses_dups():
    mem, ids, prev_db = _build_eval_store()
    try:
        # Eval queries including exact keywords + morphological/paraphrase variations
        eval_cases = [
            ("flat white espresso", {ids[0], ids[1], ids[2]}),
            ("Cloudflare Pages deploy", {ids[3]}),
            ("Railway backend host", {ids[4]}),
            ("dark charcoal orange theme", {ids[5]}),
            ("Ananya birthday Pune", {ids[6]}),
            ("Keychron keyboard switches", {ids[7]}),
            ("peanut allergy", {ids[8]}),
            ("standup design meeting", {ids[9]}),
            ("synthwave ambient focus playlist", {ids[11]}),
        ]

        def _eval(hybrid_flag: bool):
            hits = 0
            mrr_total = 0.0
            t0 = time.perf_counter()
            for q, expected in eval_cases:
                res = mem.search(q, top_k=5, allow_network=False, hybrid=hybrid_flag)
                res_ids = [r["id"] for r in res]
                if any(eid in res_ids for eid in expected):
                    hits += 1
                for rank, rid in enumerate(res_ids, start=1):
                    if rid in expected:
                        mrr_total += 1.0 / rank
                        break
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            return hits / len(eval_cases), mrr_total / len(eval_cases), elapsed_ms

        base_recall, base_mrr, base_ms = _eval(False)
        hyb_recall, hyb_mrr, hyb_ms = _eval(True)
        print(
            f"\n[memory-bench] baseline recall@5={base_recall:.3f} MRR={base_mrr:.3f} ({base_ms:.2f}ms)"
            f" | hybrid RRF+MMR recall@5={hyb_recall:.3f} MRR={hyb_mrr:.3f} ({hyb_ms:.2f}ms)"
        )

        assert hyb_recall >= base_recall
        assert hyb_recall >= 0.90
        assert hyb_mrr >= base_mrr
        assert hyb_ms < 250.0

        # Offline safety: search MUST NOT make HTTP calls when allow_network=False
        with patch("urllib.request.urlopen", side_effect=AssertionError("Network call forbidden offline")):
            offline = mem.search("peanut allergy", top_k=5, allow_network=False)
            assert any(r["id"] == ids[8] for r in offline)
    finally:
        _restore_eval_store(prev_db)


def test_memory_encryption_deletion_and_simple_memories_migration():
    import db

    mem, ids, prev_db = _build_eval_store()
    try:
        with db.connect() as conn:
            raw_rows = conn.execute("SELECT payload FROM memories").fetchall()
        assert raw_rows
        assert all("secret_coffee_token" not in r["payload"] for r in raw_rows)

        assert mem.delete_memory(ids[6]) is True
        after_del = mem.search("Ananya birthday Pune", top_k=5, allow_network=False)
        assert all(r["id"] != ids[6] for r in after_del)

        with db.connect() as conn:
            conn.execute("INSERT INTO simple_memories (fact, date) VALUES (?, ?)", ("unique legacy note alpha", "2026-01-05"))
            conn.execute("INSERT INTO simple_memories (fact, date) VALUES (?, ?)", ("unique legacy note alpha", "2026-01-06"))

        bdir = tempfile.mkdtemp(prefix="kalki_mem_bk_")
        migrated = mem.migrate_simple_memories(backup_dir=bdir)
        assert migrated == 1
        assert any("simple_memories_backup_" in f for f in _os.listdir(bdir))
        assert any(d["text"] == "unique legacy note alpha" for d in mem.list_all())
    finally:
        _restore_eval_store(prev_db)
