import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import hashlib  # noqa: E402
import importlib.util  # noqa: E402
import json  # noqa: E402
from datetime import datetime, timedelta, timezone  # noqa: E402
from pathlib import Path  # noqa: E402
from uuid import uuid4  # noqa: E402

import pytest  # noqa: E402

_PREPARE_PATH = Path(__file__).resolve().parents[1] / "tools" / "prepare_training.py"
_SPEC = importlib.util.spec_from_file_location("_kalki_prepare_training", _PREPARE_PATH)
assert _SPEC and _SPEC.loader
_MOD = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(_MOD)
prepare = _MOD.prepare


def test_offline_review_gate(tmp_path):
    receipt = str(uuid4())
    sample = tmp_path / "fixture.jsonl"
    example = {
        "schema": "kalki.review.v1",
        "scope": "one-example-model-training",
        "receipt": receipt,
        "approvedAt": datetime.now(timezone.utc).isoformat(),
        "messages": [
            {"role": "user", "content": "What is a triangle?"},
            {"role": "assistant", "content": "A shape with three sides."},
        ],
    }
    out = tmp_path / "batch"

    def approve():
        sample.write_text(json.dumps(example) + "\n", encoding="utf-8")
        return {"approved": {receipt: hashlib.sha256(sample.read_bytes()).hexdigest()}, "withdrawn": []}

    policy = approve()
    with pytest.raises(ValueError):
        prepare([sample], {**policy, "withdrawn": [receipt]}, out)
    with pytest.raises(ValueError):
        prepare([sample], {**policy, "approved": {}}, out)
    sample.write_bytes(sample.read_bytes() + b" ")
    with pytest.raises(ValueError):
        prepare([sample], policy, out)
    assert not out.exists()
    assert prepare([sample, sample], approve(), out) == 1
    merged = "".join(p.read_text(encoding="utf-8") for p in out.iterdir())
    assert json.loads(merged) == {"messages": example["messages"]}
    assert receipt not in merged
    example["approvedAt"] = (datetime.now(timezone.utc) - timedelta(days=31)).isoformat()
    with pytest.raises(ValueError):
        prepare([sample], approve(), tmp_path / "old")
    example["approvedAt"] = datetime.now(timezone.utc).isoformat()
    example["messages"][0]["content"] = "test@example.invalid"
    with pytest.raises(ValueError):
        prepare([sample], approve(), tmp_path / "sensitive")
