"""Topic-scoped auto memory extraction and local/cloud history persistence for KALKI."""
from __future__ import annotations

from datetime import datetime
import json
import os
import re
import sys
import time
import urllib.request


def _srv(name: str):
    """Resolve attributes dynamically from server so test monkeypatches apply transparently."""
    mod = sys.modules.get("server")
    if mod is None:
        import server
        mod = server
    return getattr(mod, name)


def _atomic_write_json(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    for attempt in range(5):
        try:
            os.replace(tmp, path)
            break
        except (PermissionError, OSError):
            if attempt == 4:
                raise
            time.sleep(0.05)


def load_memory():
    _srv("semantic_memory").memory.migrate_simple_memories()
    return [
        {"fact": d["text"], "date": (d.get("created_at") or "")[:10]}
        for d in _srv("semantic_memory").memory.list_all()
        if d.get("text")
    ]


def _cloud_sync_passphrase():
    return getattr(_srv("config"), "CLOUD_SYNC_PASSPHRASE", "")


def add_memory(fact):
    clean = str(fact or "").strip()
    if clean:
        _srv("semantic_memory").memory.migrate_simple_memories()
        existing = {str(d.get("text") or "").strip().lower() for d in _srv("semantic_memory").memory.list_all()}
        if clean.lower() not in existing:
            _srv("semantic_memory").memory.add_memory(clean, tags=["Personal"], importance=5, memory_type="fact", metadata={"source": "asked"})
    memories = load_memory()
    try:
        from core import cloud_sync
        cloud_sync.sync_memory_to_cloud(getattr(_srv("config"), "OWNER_NAME", "default_user"), memories, _cloud_sync_passphrase())
    except Exception as e:
        _srv("log")(f"cloud memory sync failed: {e}")
    return len(memories)


def get_memory_prompt(query="", allow_network: bool = True):
    try:
        mems = _srv("semantic_memory").memory.search(query, top_k=10, allow_network=allow_network) if query else []
        if not mems:
            all_docs = [d for d in _srv("semantic_memory").memory.list_all() if d.get("type", "fact") != "project"]
            all_docs.sort(
                key=lambda d: (
                    1 if d.get("type") == "pinned" else 0,
                    int(d.get("importance", 5) or 5),
                    str(d.get("last_accessed") or d.get("created_at") or ""),
                    int(d.get("id") or 0) if str(d.get("id") or "").isdigit() else 0,
                ),
                reverse=True,
            )
            mems = all_docs[:10]
        if not mems:
            return ""
        lines = "\n".join(f"- {m['text']}" for m in mems)
        return f"\n\nMEMORY BANK - known user context:\n{lines}"
    except Exception as e:
        _srv("log")(f"get_memory_prompt error: {e}")
        return ""

def load_history():
    """The recent exchanges the model sees, oldest first."""
    with _srv("db").connect() as conn:
        rows = conn.execute("SELECT role, content FROM history ORDER BY id DESC LIMIT ?", (int(_srv("config").MAX_HISTORY),)).fetchall()
    return [{"role": row["role"], "content": row["content"]} for row in reversed(rows)]


def append_history(user_text, assistant_text):
    """Save one exchange and trim to MAX_HISTORY, the same limit as before."""
    stamp = datetime.now().isoformat(timespec="seconds")
    with _srv("db").connect() as conn:
        conn.executemany("INSERT INTO history (role, content, ts) VALUES (?, ?, ?)",
                         [("user", user_text, stamp), ("assistant", assistant_text, stamp)])
        conn.execute("DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT ?)",
                     (int(_srv("config").MAX_HISTORY),))
    try:
        from core import cloud_sync
        cloud_sync.sync_history_to_cloud(getattr(_srv("config"), "OWNER_NAME", "default_user"), load_history(), _cloud_sync_passphrase())
    except Exception as e:
        _srv("log")(f"cloud history sync failed: {e}")


def _gemini_native_safety_settings():
    """Permissive non-hate/non-harm safety thresholds for native Gemini calls."""
    return [
        {"category": "HARM_CATEGORY_HARASSMENT", "threshold": "BLOCK_NONE"},
        {"category": "HARM_CATEGORY_HATE_SPEECH", "threshold": "BLOCK_LOW_AND_ABOVE"},
        {"category": "HARM_CATEGORY_SEXUALLY_EXPLICIT", "threshold": "BLOCK_ONLY_HIGH"},
        {"category": "HARM_CATEGORY_DANGEROUS_CONTENT", "threshold": "BLOCK_MEDIUM_AND_ABOVE"},
    ]


def _parse_extracted_facts(raw_content: str) -> list[tuple[str, str]]:
    """Parse JSON list of {'topic', 'fact'} pairs from an LLM extractor response."""
    txt = str(raw_content or "").strip()
    if not txt:
        return []
    if "```" in txt:
        txt = txt.split("```")[1]
        if txt.startswith("json"):
            txt = txt[4:]
    s_idx, e_idx = txt.find("["), txt.rfind("]")
    if s_idx == -1 or e_idx == -1:
        return []
    parsed = json.loads(txt[s_idx:e_idx + 1])
    if not isinstance(parsed, list):
        return []
    out: list[tuple[str, str]] = []
    for item in parsed:
        if isinstance(item, dict) and item.get("topic") and item.get("fact"):
            out.append((str(item["topic"]).strip(), str(item["fact"]).strip()))
    return out


def _auto_extract_topic_memory(user_text, reply_text=""):
    """
    Asynchronously extract topics ('Preferences', 'Projects', 'Personal', 'Work', 'Music', 'Tech')
    and key facts from conversation turns and store them into semantic_memory with tags=[topic] and metadata.
    """
    try:
        if not user_text or not isinstance(user_text, str):
            return
        user_text = user_text.strip()
        if len(user_text) < 4:
            return

        low_user = user_text.lower()
        ephemeral = {
            "hello", "hi", "hey", "hey kalki", "kalki", "ok", "okay", "thanks", "thank you",
            "yes", "no", "stop", "pause", "resume", "next", "prev", "previous", "mute", "unmute",
            "what time is it", "what's the time", "current time", "what day is it",
            "tell me a joke", "joke", "status", "who are you", "what can you do", "help",
            "clear", "exit", "quit", "reload"
        }
        if low_user in ephemeral or low_user.startswith(("volume ", "set volume ", "brightness ")):
            return

        extracted = []

        # 1. Fast LLM extraction using first available API key (Groq, OpenAI, Gemini, KALKI Cloud)
        groq_key = getattr(_srv("config"), "GROQ_API_KEY", "") or _srv("api_vault").get_secret("GROQ_API_KEY")
        openai_key = getattr(_srv("config"), "OPENAI_API_KEY", "") or _srv("api_vault").get_secret("OPENAI_API_KEY")
        gemini_key = getattr(_srv("config"), "GEMINI_API_KEY", "") or _srv("api_vault").get_secret("GEMINI_API_KEY")
        extract_prompt = (
            "Extract lasting personal facts, user preferences, project details, work info, "
            "music tastes, or tech stack mentions from this conversation turn as concise facts with their topic category.\n"
            "Allowed topics strictly: 'Preferences', 'Projects', 'Personal', 'Work', 'Music', 'Tech'.\n"
            "If there are no lasting facts or preferences to remember (e.g. casual chit-chat, simple command), "
            "return strictly an empty JSON list: []\n"
            "Otherwise return ONLY valid JSON array: [{\"topic\": \"...\", \"fact\": \"...\"}]\n\n"
            f"User: {user_text}\n"
            f"Assistant: {reply_text[:400] if reply_text else ''}\n"
            "JSON:"
        )

        if groq_key and not groq_key.startswith("PASTE_") and not groq_key.startswith("your_") and _srv("is_provider_healthy")("groq"):
            try:
                payload = json.dumps({
                    "model": _srv("_pick_groq_model")(fast=True),
                    "messages": [
                        {"role": "system", "content": "You are a concise fact extractor that outputs raw JSON only."},
                        {"role": "user", "content": extract_prompt}
                    ],
                    "temperature": 0.1,
                    "max_tokens": 200
                }).encode("utf-8")
                req = urllib.request.Request(
                    "https://api.groq.com/openai/v1/chat/completions",
                    data=payload,
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {groq_key}",
                        "User-Agent": "KALKI/2.0"
                    },
                    method="POST"
                )
                with urllib.request.urlopen(req, timeout=3.5) as resp:
                    if resp.status == 200:
                        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                        extracted.extend(_parse_extracted_facts(data["choices"][0]["message"]["content"]))
            except Exception as e:
                _srv("log")(f"memory extraction returned unreadable data: {e}")
                if _srv("_is_dead_key_error")(e):
                    _srv("mark_provider_failed")("groq", e)

        if not extracted and openai_key and not openai_key.startswith("PASTE_") and not openai_key.startswith("your_") and _srv("is_provider_healthy")("openai"):
            try:
                payload = json.dumps({
                    "model": "gpt-4o-mini",
                    "messages": [
                        {"role": "system", "content": "You are a concise fact extractor that outputs raw JSON only."},
                        {"role": "user", "content": extract_prompt}
                    ],
                    "temperature": 0.1,
                    "max_tokens": 200
                }).encode("utf-8")
                req = urllib.request.Request(
                    "https://api.openai.com/v1/chat/completions",
                    data=payload,
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {openai_key}",
                        "User-Agent": "KALKI/2.0"
                    },
                    method="POST"
                )
                with urllib.request.urlopen(req, timeout=4.0) as resp:
                    if resp.status == 200:
                        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                        extracted.extend(_parse_extracted_facts(data["choices"][0]["message"]["content"]))
            except Exception as e:
                _srv("log")(f"memory extraction returned unreadable data: {e}")

        # 1b. Gemini extraction fallback if only Gemini key is available
        if not extracted and gemini_key and not gemini_key.startswith("PASTE_") and not gemini_key.startswith("your_"):
            try:
                g_prompt = (
                    "Extract lasting facts, preferences, projects, work, music tastes, or tech stack from this turn. "
                    "Allowed topics strictly: Preferences, Projects, Personal, Work, Music, Tech. "
                    "Return ONLY a JSON array [{\"topic\": \"...\", \"fact\": \"...\"}] or [].\n"
                    f"User: {user_text}\nAssistant: {reply_text[:300] if reply_text else ''}"
                )
                g_url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={urllib.parse.quote(gemini_key)}"
                g_payload = json.dumps({
                    "contents": [{"parts": [{"text": g_prompt}]}],
                    "generationConfig": {"temperature": 0.1, "maxOutputTokens": 200},
                    "safetySettings": _gemini_native_safety_settings(),
                }).encode("utf-8")
                g_req = urllib.request.Request(g_url, data=g_payload, headers={"Content-Type": "application/json"}, method="POST")
                with urllib.request.urlopen(g_req, timeout=4.0) as g_resp:
                    if g_resp.status == 200:
                        g_data = json.loads(g_resp.read().decode("utf-8", errors="ignore"))
                        cands = g_data.get("candidates") or []
                        txt = "".join(p.get("text", "") for p in ((cands[0].get("content") or {}).get("parts") or [])) if cands else ""
                        extracted.extend(_parse_extracted_facts(txt))
            except Exception as exc:
                _ = exc

        # 1c. KALKI Cloud extraction fallback when no own API key succeeded
        if not extracted and _srv("cloud_ai").configured():
            try:
                cloud_raw = _srv("cloud_ai").ask_chat(
                    [
                        {"role": "system", "content": "You are a concise fact extractor that outputs raw JSON only."},
                        {"role": "user", "content": extract_prompt},
                    ],
                    fast=True,
                    max_tokens=200,
                )
                extracted.extend(_parse_extracted_facts(cloud_raw))
            except Exception as exc:
                _srv("log")(f"cloud memory extraction skipped: {exc}")

        # 2. Heuristic extraction fallback / enhancement (English + Hinglish)
        if not extracted:
            # Identity / name / study / goals
            m = re.search(r"(?:my name is|call me|i am called|you can call me)\s+([a-zA-Z][a-zA-Z0-9 .'-]{1,40})", user_text, re.I)
            if m:
                extracted.append(("Personal", f"User prefers to be called: {m.group(1).strip()}"))
            m = re.search(
                r"(?:mera\s+naam|mera\s+name)\s+([a-zA-Z\u0900-\u097F][a-zA-Z0-9\u0900-\u097F .'-]{1,35}?)(?:\s+(?:hai|h)\b|[.,;?!]|$)"
                r"|(?:mujhe|mere\s+ko)\s+([a-zA-Z\u0900-\u097F][a-zA-Z0-9\u0900-\u097F .'-]{1,35}?)\s+(?:bulao|bol|kaho|kehna)\b",
                user_text, re.I,
            )
            if m:
                nm = (m.group(1) or m.group(2) or "").strip()
                if nm:
                    extracted.append(("Personal", f"User prefers to be called: {nm}"))

            m = re.search(r"(?:i(?:'m| am)\s+(?:studying|learning|preparing for)|my goal is)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Projects", f"Goal/Study focus: {m.group(1).strip()}"))

            # Music (English + Hinglish)
            m = re.search(r"(?:my favorite (?:song|music|band|artist|singer|track) is|i (?:love|like|enjoy) listening to|my jam is)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Music", f"Favorite music/artist: {m.group(1).strip()}"))
            m = re.search(
                r"(?:mera\s+fav(?:ourite|orite)?\s+(?:song|gaana|singer|artist|music|band)\s+(?:is\s+)?([^.,;?!]+?)(?:\s+hai\b|[.,;?!]|$)"
                r"|mujhe\s+([^.,;?!]+?)\s+(?:ke\s+gaane|gaana|gaane|songs?|music)\s+(?:bahut\s+)?(?:pasand|achh?a)\b"
                r"|main\s+(?:mostly\s+|roz\s+)?([^.,;?!]+?)\s+(?:sunta|sunti)\s+(?:hoon|hu|hun)\b)",
                user_text, re.I,
            )
            if m:
                fav_m = (m.group(1) or m.group(2) or m.group(3) or "").strip()
                if fav_m:
                    extracted.append(("Music", f"Favorite music/artist: {fav_m}"))

            # General likes / hobbies
            m = re.search(r"(?:my favorite (?:food|game|movie|anime|color|language|editor|ide|hobby) is|i really love|my hobby is)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Preferences", f"Preference: {m.group(0).strip()}"))

            # Preferences (English + Hinglish)
            m = re.search(r"(?:i prefer|my preference is|i (?:always|really) prefer|i hate|i dislike|don't use|never use)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                matched = m.group(0).strip()
                extracted.append(("Preferences", f"Preference: {matched}"))
            m = re.search(
                r"(?:mujhe|mere\s+ko)\s+([^.,;?!]+?)\s+(?:bahut\s+)?(?:pasand\s+nahi|nahi\s+pasand|pasand\s+hai|achh?a\s+lagta\s+hai)\b",
                user_text, re.I,
            )
            if m and not any(t == "Music" for t, _ in extracted):
                extracted.append(("Preferences", f"Preference: {m.group(0).strip()}"))

            # Tech
            m = re.search(r"(?:i use|my tech stack is|i code in|i program in|my stack is|i develop with)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Tech", f"Tech stack: {m.group(1).strip()}"))
            m = re.search(r"main\s+([^.,;?!]+?)\s+(?:pe|par|mein)\s+(?:code|coding|develop|kaam)\s+(?:karta|karti)\s+(?:hoon|hu|hun)\b", user_text, re.I)
            if m:
                extracted.append(("Tech", f"Tech stack: {m.group(1).strip()}"))

            # Work (English + Hinglish)
            m = re.search(r"(?:i work (?:at|for|as)|my job is|my company is|i am an? [a-z0-9_\- ]+ at)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Work", f"Work context: {m.group(0).strip()}"))
            m = re.search(
                r"(?:main\s+([^.,;?!]+?)\s+(?:mein|me|ke\s+saath)\s+(?:job|kaam)\s+(?:karta|karti)\s+(?:hoon|hu|hun)"
                r"|meri\s+company\s+(?:ka\s+naam\s+)?([^.,;?!]+?)(?:\s+hai\b|[.,;?!]|$)"
                r"|main\s+(?:ek\s+)?([a-zA-Z][a-zA-Z0-9_\- ]{1,35}?)\s+(?:engineer|developer|designer|manager|freelancer|student)\s+(?:hoon|hu|hun)\b)",
                user_text, re.I,
            )
            if m:
                wk = (m.group(1) or m.group(2) or m.group(3) or "").strip()
                if wk:
                    extracted.append(("Work", f"Work context: {m.group(0).strip()}"))

            # Personal
            m = re.search(r"(?:my birthday is|my wife|my husband|my dog|my cat|i live in|my hometown is)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Personal", f"Personal info: {m.group(0).strip()}"))
            m = re.search(r"main\s+([^.,;?!]+?)\s+(?:mein|me)\s+(?:rehta|rehti)\s+(?:hoon|hu|hun)\b", user_text, re.I)
            if m:
                extracted.append(("Personal", f"Personal info: {m.group(0).strip()}"))

            # Projects
            m = re.search(r"(?:i'm building|i am building|i'm working on|i am working on|my project is|the repo for)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Projects", f"Project: {m.group(0).strip()}"))
            m = re.search(r"(?:mera\s+project|main\s+(?:ek\s+)?project\s+bana\s+raha)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Projects", f"Project: {m.group(0).strip()}"))

            # Explicit remember triggers
            for trig in ("remember that", "remember", "don't forget that", "note that", "keep in mind that", "yaad rakhna"):
                if low_user.startswith(trig):
                    fact_body = user_text[len(trig):].strip(" :,-")
                    if fact_body:
                        cat = "Preferences" if any(w in fact_body.lower() for w in ["like", "prefer", "want", "hate", "pasand"]) else \
                              "Music" if any(w in fact_body.lower() for w in ["music", "song", "band", "album", "artist", "gaana"]) else \
                              "Tech" if any(w in fact_body.lower() for w in ["code", "python", "javascript", "react", "docker", "fastapi", "linux"]) else \
                              "Projects" if any(w in fact_body.lower() for w in ["build", "project", "repo", "git", "kalki"]) else \
                              "Work" if any(w in fact_body.lower() for w in ["work", "office", "job", "client", "boss", "kaam"]) else \
                              "Personal"
                        extracted.append((cat, fact_body))
                    break

        if not extracted:
            return

        valid_topics = {"Preferences", "Projects", "Personal", "Work", "Music", "Tech"}

        existing = set()
        for d in getattr(_srv("semantic_memory").memory, "documents", []):
            if isinstance(d, dict) and "text" in d:
                existing.add(d["text"].strip().lower())

        for topic, fact in extracted:
            clean_fact = fact.strip()
            if not clean_fact or len(clean_fact) < 3 or clean_fact.lower() in existing:
                continue

            clean_topic = topic.strip().capitalize()
            if clean_topic not in valid_topics:
                low_t = topic.lower()
                if "pref" in low_t or "like" in low_t: clean_topic = "Preferences"
                elif "proj" in low_t or "build" in low_t: clean_topic = "Projects"
                elif "work" in low_t or "job" in low_t: clean_topic = "Work"
                elif "music" in low_t or "song" in low_t: clean_topic = "Music"
                elif "tech" in low_t or "code" in low_t: clean_topic = "Tech"
                else: clean_topic = "Personal"

            meta = {
                "topic": clean_topic,
                "auto_extracted": True,
                "source": "conversation",
                "extracted_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "context_user": user_text[:200]
            }
            _srv("semantic_memory").memory.add_memory(
                text=clean_fact,
                tags=[clean_topic],
                importance=6,
                memory_type="fact",
                topic=clean_topic,
                metadata=meta
            )
            existing.add(clean_fact.lower())
            _srv("log")(f"[TopicMemory] Auto-extracted [{clean_topic}]: {clean_fact}")
    except Exception as ex:
        _srv("log")(f"[TopicMemory] Extraction error: {ex}")
