"""Prepare a new offline candidate set from individually approved KALKI examples.

The review file contains {"approved":{"receipt":"sha256-of-file"},"withdrawn":[]}.
It is supplied by a separate reviewer, never generated from a chat directory.
Only explicit input files are read. No network, accounts, chat store or model calls.
"""
import argparse
import hashlib
import json
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

BLOCK = re.compile(
    r"[@\\<>]|://|www\.|(?:^|\s)/\w+/|[\x00-\x09\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\ufeff]"
    r"|(?:\d[\s().+-]*){6}|[a-z\d_-]{30,}|\b(?:sk[-_]|ghp_|AIza|gsk_|eyJ|pk_live)"
    r"|\b(?:api.?key|password|passcode|secret|token|cookie|bearer|authorization|private key|otp|cvv"
    r"|aadhaar|screenshot|attachment|clipboard)\b|\x60{3}", re.I,
)


def candidate(raw, policy, now):
    if len(raw) > 20000:
        raise ValueError
    row = json.loads(raw)
    if set(row) != {"schema", "scope", "receipt", "approvedAt", "messages"}:
        raise ValueError
    if row["schema"] != "kalki.review.v1" or row["scope"] != "one-example-model-training":
        raise ValueError
    receipt = row["receipt"]
    if str(UUID(receipt, version=4)) != receipt:
        raise ValueError
    if not isinstance(policy["withdrawn"], list) or receipt in policy["withdrawn"]:
        raise ValueError
    if policy["approved"].get(receipt) != hashlib.sha256(raw).hexdigest():
        raise ValueError
    when = datetime.fromisoformat(row["approvedAt"].replace("Z", "+00:00"))
    if not now - timedelta(days=30) <= when <= now:
        raise ValueError
    messages = row["messages"]
    if not isinstance(messages, list) or len(messages) != 2:
        raise ValueError
    for msg, role in zip(messages, ("user", "assistant"), strict=True):
        if set(msg) != {"role", "content"} or msg["role"] != role:
            raise ValueError
        text = unicodedata.normalize("NFKC", msg["content"]).strip()
        if not 3 <= len(text) <= 2000 or BLOCK.search(text):
            raise ValueError
        msg["content"] = text
    return messages


def prepare(files, policy, destination):
    """Reject the entire batch on an unreviewed, changed, expired or withdrawn row."""
    groups = {"train": [], "validation": []}
    seen = set()
    now = datetime.now(timezone.utc)
    for path in files:
        if path.is_symlink() or path.suffix != ".jsonl" or path.stat().st_size > 20000:
            raise ValueError
        messages = candidate(path.read_bytes(), policy, now)
        prompt = " ".join(messages[0]["content"].casefold().split())
        key = hashlib.sha256(prompt.encode()).digest()
        if key in seen:
            continue
        seen.add(key)
        split = "validation" if key[0] < 26 else "train"
        groups[split].append(json.dumps({"messages": messages}, ensure_ascii=False) + "\n")
    if not seen:
        raise ValueError
    destination.mkdir(mode=0o700, exist_ok=False)
    for split, rows in groups.items():
        with (destination / (split + ".jsonl")).open("x", encoding="utf-8", newline="\n") as out:
            out.writelines(rows)
    return len(seen)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--review", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()
    try:
        count = prepare(args.files, json.loads(args.review.read_bytes()), args.out)
    except (AttributeError, KeyError, ValueError, OSError, TypeError, RecursionError):
        parser.error("Batch rejected. Check files, approval hashes, consent dates and destination.")
    print(f"Prepared {count} unique examples for offline review.")
