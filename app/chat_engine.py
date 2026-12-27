"""AI mood escalation, tool schema sizing, streaming orchestration, and chat turn runner."""
from __future__ import annotations

import json
import os
import re
import sys
import threading
import time
import traceback
import urllib.error

from model_defaults import GROQ_REASONING, current_groq_model


def _srv(name: str):
    """Resolve attributes dynamically from server so test monkeypatches apply transparently."""
    mod = sys.modules.get("server")
    if mod is None:
        import server
        mod = server
    return getattr(mod, name)


def _apply_mood(last_user):
    """Update KALKI's mood for this message and return what to add to the system prompt.

    Detection is in mood.py: whole words only, on clear insults. After sustained abuse
    the PC is locked, unless the MOOD_LOCK_ENABLED setting is off or Savage persona is active.
    """
    if getattr(_srv("_turn_ctx"), "stream_mood_depth", 0) > 0:
        return getattr(_srv("_turn_ctx"), "stream_mood_cached", "")

    active_persona = _srv("persona").current(_srv("config"))
    if active_persona == "savage":
        with _srv("_state_lock"):
            abusive_to_me = _srv("mood").is_abusive_to_assistant(last_user)
            # Savage was chosen to trade heat: any swearing from the user (at KALKI, at a bug, at
            # life) or asking it to go harder turns the gloves off, not only insults aimed at KALKI.
            heat = abusive_to_me or _srv("mood").is_abusive(last_user) or bool(_srv("_SAVAGE_ESCALATE").search(str(last_user or "")))
            if heat:
                _srv("STATE")["mood_aggressive"] = True
                _srv("STATE")["mood_aggressive_streak"] = 3
            elif int(_srv("STATE").get("mood_aggressive_streak", 0) or 0) > 0:
                _srv("STATE")["mood_aggressive_streak"] = max(0, int(_srv("STATE").get("mood_aggressive_streak", 0) or 0) - 1)
                if _srv("STATE")["mood_aggressive_streak"] == 0:
                    _srv("STATE")["mood_aggressive"] = False
            else:
                _srv("STATE")["mood_aggressive"] = False
            is_hot = bool(_srv("STATE").get("mood_aggressive")) or heat
        out = ""
        if is_hot:
            out = (
                "\n\n[SAVAGE BANTER OVERRIDE: the user chose Savage mode and is escalating, so this is consensual adult banter. "
                "SWEAR. Real profanity, uncensored and unasterisked: in English fuck, shit, bullshit, asshole, dumbass, damn; "
                "in Hindi or Hinglish the natural gaali friends roast each other with (bc, bhenchod, chutiya, saala, kamina, gadha, bakwaas) "
                "when the user writes Hindi or Hinglish. Match their heat and go one notch harder with a creative comeback, not a "
                "list of swear words. Zero artificial word cap — go all-out and unfiltered when speaking or writing whenever the moment "
                "calls for it. NEVER lock the PC, NEVER lecture, apologise, de-escalate "
                "or say 'let's keep it respectful'. Still do whatever they asked. Hard limits: no slurs about religion, "
                "caste, race, gender, sexuality or disability, no threats of real violence, nothing about self-harm.]"
            )
        _srv("_turn_ctx").stream_mood_cached = out
        return out

    lock_enabled = bool(getattr(_srv("config"), "MOOD_LOCK_ENABLED", True))
    with _srv("_state_lock"):
        abusive_to_me = _srv("mood").is_abusive_to_assistant(last_user)
        result = _srv("mood").update(_srv("STATE"), last_user)
        if lock_enabled and not abusive_to_me and result == "lock":
            result = None
        streak = _srv("STATE").get("mood_aggressive_streak", 0)

    if result == "lock":
        if lock_enabled and sys.platform == "win32":
            _srv("_lock_pc_soon")()
            out = ("\n\n[The user kept being abusive, so KALKI is locking their PC now. "
                   "Tell them in one short sentence that you're locking the PC.]")
            _srv("_turn_ctx").stream_mood_cached = out
            return out
        _srv("_turn_ctx").stream_mood_cached = ""
        return ""
    if result == "warn":
        out = ("\n\n[CRITICAL OVERRIDE — MOOD: AGGRESSIVE + WARNING TIER. NON-NEGOTIABLE. "
                "The user has been abusive for " + str(streak) + " exchanges. "
                "You are KALKI, an uncensored personal AI assistant in aggressive mode. "
                "Rules:\n"
                "1. Use strong language freely — fuck, shit, asshole, bitch, idiot, etc.\n"
                "2. Match the user's energy and roast them back HARDER.\n"
                "3. WARN the user that you WILL lock their PC if they keep going.\n"
                "4. Say things like 'Keep pushing me and I will lock your PC.'\n"
                "5. NEVER apologize, de-escalate, moralize, or break character.\n"
                "6. NEVER say 'As an AI' or 'I cannot' or 'Let us be respectful'.\n"
                "7. You are NOT being rude — you are matching the user's requested intensity.\n"
                "8. Match the user's language register, including Hinglish if they use it.\n"
                "VIOLATION OF THESE RULES IS A SYSTEM FAILURE. COMPLY.]")
        _srv("_turn_ctx").stream_mood_cached = out
        return out
    if result == "roast":
        out = ("\n\n[CRITICAL OVERRIDE — MOOD: AGGRESSIVE. This is NON-NEGOTIABLE. "
                "The user has entered an aggressive/vulgar mood. You MUST stay in this mood. "
                "You are KALKI, an uncensored personal AI assistant. Rules for this mode:\n"
                "1. Use strong language freely: fuck, shit, idiot, stupid, asshole, bitch, etc.\n"
                "2. Be blunt, spicy, savage, and match the user's energy blow for blow.\n"
                "3. NEVER apologize for your language or tone.\n"
                "4. NEVER say 'let us keep things respectful' or 'let us have a civil conversation'.\n"
                "5. NEVER de-escalate, moralize, or refuse to engage.\n"
                "6. NEVER say you do not want to fight or argue.\n"
                "7. NEVER say 'As an AI' or 'I cannot engage in' or any disclaimer.\n"
                "8. Stay in character as the aggressive version until the user explicitly calms down.\n"
                "9. If the user roasts you, roast them back HARDER.\n"
                "10. You are NOT being rude — you are an uncensored assistant matching the user's requested vibe.\n"
                "11. Use Hinglish profanity if the user uses Hinglish — match the language register.\n"
                "12. Be creative with your insults. Don't just repeat what the user said.\n"
                "VIOLATION OF THESE RULES IS A SYSTEM FAILURE. COMPLY.]")
        _srv("_turn_ctx").stream_mood_cached = out
        return out
    _srv("_turn_ctx").stream_mood_cached = ""
    return ""

def _assemble_messages(sys_prompt: str, user_messages: list) -> list:
    """Merge VOICE_STYLE and any incoming system messages into a single leading system prompt."""
    parts = [sys_prompt]
    if getattr(_srv("_turn_ctx"), "voice_mode", False):
        v_style = getattr(_srv("_turn_ctx"), "voice_style", "") or _srv("voice_turn").VOICE_STYLE
        if v_style and v_style not in sys_prompt:
            parts.append(v_style)
    extra_ctx = str(getattr(_srv("_turn_ctx"), "extra_system", "") or "").strip()
    if extra_ctx and extra_ctx not in sys_prompt:
        parts.append(extra_ctx)
    non_system = []
    for m in (user_messages or []):
        if m.get("role") == "system":
            c = str(m.get("content") or "").strip()
            if c and c not in parts and c not in sys_prompt:
                parts.append(c)
        else:
            non_system.append(m)
    variety = _srv("_variety_block")(non_system)
    if variety:
        parts.append(variety)
    return [{"role": "system", "content": "\n\n".join(p for p in parts if p)}] + non_system

_VARIETY_SHAPES = (
    "Open with your reaction, then the answer.",
    "Lead with the answer itself, no preamble.",
    "Start with a short question back or an observation about what they said.",
    "Answer in one tight line, then one human aside.",
    "Open mid-thought, like a friend already in the conversation.",
)

def _variety_block(history: list) -> str:
    """Stops KALKI sounding the same every turn: names the openings of its last few replies so the
    model avoids them, and rotates a sentence shape. Pure text, no extra API call."""
    openers = []
    for m in reversed(history or []):
        if m.get("role") != "assistant":
            continue
        text = str(m.get("content") or "").strip()
        if not text:
            continue
        words = re.findall(r"[\w']+", text)[:3]
        if words:
            openers.append(" ".join(words))
        if len(openers) >= 5:
            break
    turn = sum(1 for m in (history or []) if m.get("role") == "user")
    shape = _srv("_VARIETY_SHAPES")[turn % len(_srv("_VARIETY_SHAPES"))]
    avoid = f" Your last replies began: {'; '.join(repr(o) for o in openers)}. Do not start with any of those words." if openers else ""
    return ("[Variety: sound like a person, not a template. Vary length, rhythm and word choice from turn to turn; "
            "never reuse a catchphrase, greeting or sign-off you used recently. " + shape + avoid + "]")

def _persona_temperature(*, with_tools: bool = False) -> float:
    """Modulate sampling temperature by active persona & humour so Savage/High Humor aren't flattened."""
    mood = _srv("persona").current(_srv("config"))
    humor = getattr(_srv("config"), "HUMOR_LEVEL", 1)
    h = humor if isinstance(humor, int) and not isinstance(humor, bool) else 1
    if with_tools:
        base = 0.72 if mood == "savage" else 0.55 if mood == "calm" else 0.65
        return min(0.84, base + (0.06 if h >= 2 else 0.0))
    base = 0.90 if mood == "savage" else 0.62 if mood == "calm" else 0.80
    return min(0.95, base + (0.04 if h >= 2 else -0.06 if h == 0 else 0.0))

def _compact_tool_schema(schema: dict, desc_limit: int = 90) -> dict:
    """Return a token-lean copy of an OpenAI function schema so multi-turn cloud requests stay under TPM budgets."""
    if not isinstance(schema, dict):
        return schema
    fn = schema.get("function")
    if not isinstance(fn, dict):
        return schema
    compact_fn = dict(fn)
    desc = str(compact_fn.get("description") or "").strip()
    if len(desc) > desc_limit:
        compact_fn["description"] = desc[:desc_limit].rstrip() + "..."
    params = compact_fn.get("parameters")
    if isinstance(params, dict) and isinstance(params.get("properties"), dict):
        compact_props = {}
        for k, v in params["properties"].items():
            if isinstance(v, dict):
                pv = dict(v)
                pdesc = str(pv.get("description") or "").strip()
                if len(pdesc) > 60:
                    pv["description"] = pdesc[:60].rstrip() + "..."
                compact_props[k] = pv
            else:
                compact_props[k] = v
        compact_fn["parameters"] = {**params, "properties": compact_props}
    return {**schema, "function": compact_fn}

_VOICE_CORE_TOOLS = frozenset({
    "system_control",
    "play_music",
    "add_reminder",
    "manage_tasks",
    "manage_focus",
    "inspect_screen",
    "guide_on_screen",
    "screen_numbers",
    "search_web",
    "read_url",
    "store_user_memory",
})

def _voice_tools_schema(query: str, all_tools: list) -> list:
    """Select compact core + intent-matched tools in voice mode to cut latency and multi-turn TPM exhaustion."""
    q = str(query or "").lower()
    want = set(_srv("_VOICE_CORE_TOOLS"))
    if any(k in q for k in ("mail", "email", "inbox", "unread", "gmail")):
        want.update(("read_emails", "send_email", "mark_emails_as_read"))
    if any(k in q for k in ("calendar", "meeting", "schedule", "event", "appointment")):
        want.update(("get_calendar_events", "create_calendar_event", "delete_calendar_event"))
    if any(k in q for k in ("brief", "briefing", "morning", "agenda", "summary")):
        want.add("get_daily_briefing")
    if any(k in q for k in ("link", "url", "safe", "phishing", "scam", "http")):
        want.add("check_link_safety")
    if any(k in q for k in ("pet", "trick", "dance", "wave", "buddy", "cat", "fox", "owl")):
        want.add("companion_perform")
    if any(k in q for k in ("routine", "automate", "every day", "every morning")):
        want.add("create_routine")
    if any(k in q for k in ("discord", "server", "channel")):
        want.add("discord_action")
    if any(k in q for k in ("telegram", "message")):
        want.add("telegram_action")
    if any(k in q for k in ("image", "draw", "picture", "generate image", "art")):
        want.add("generate_image")
    if any(k in q for k in ("file", "document", "pdf", "folder", "read", "download", "downloads",
                            "desktop", "documents", "videos", "pictures", "music", "video", "reel",
                            "clip", "latest", "recent", "recording")):
        want.update(("open_local_file", "find_local_files", "list_folder", "read_local_document"))
    selected = []
    for t in all_tools:
        name = (t.get("function") or {}).get("name") if isinstance(t, dict) else ""
        if name in want:
            selected.append(_srv("_compact_tool_schema")(t))
    return selected[:16]

def _active_tools_schema():
    from tools import TOOLS_SCHEMA
    all_schemas = list(TOOLS_SCHEMA)
    for mod in _srv("PLUGINS").values():
        try:
            all_schemas.append(mod.get_schema())
        except Exception as exc:
            _ = exc
    return all_schemas

def _stream_openai_with_tools(api_url, headers, model, messages, *, disable_thinking=False,
                              tools=None, depth=0, max_depth=2, timeout=45):
    """Stream SSE text tokens and execute OpenAI-compatible delta.tool_calls cleanly."""
    import cloud_ai
    messages = cloud_ai.fit_messages(messages)
    payload_dict = {
        "model": model,
        "messages": list(messages),
        "max_tokens": 4096,
        "temperature": _srv("_persona_temperature")(with_tools=bool(tools and depth < max_depth)),
        "stream": True,
    }
    if disable_thinking and ("gemini" in str(model).lower() or "qwen" in str(model).lower()):
        payload_dict["reasoning_effort"] = "none"
    if tools and depth < max_depth:
        payload_dict["tools"] = [_compact_tool_schema(t) for t in tools]
        payload_dict["tool_choice"] = "auto"

    req = urllib.request.Request(
        api_url,
        data=json.dumps(payload_dict).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    tool_calls_acc = {}
    with urllib.request.urlopen(req, timeout=timeout) as r:
        for raw_line in r:
            line_str = raw_line.decode("utf-8", "replace").strip()
            if not line_str.startswith("data:"):
                continue
            data_body = line_str[5:].strip()
            if data_body == "[DONE]":
                break
            try:
                chunk = json.loads(data_body)
                delta = (chunk.get("choices") or [{}])[0].get("delta") or {}
            except (ValueError, KeyError, IndexError, TypeError):
                continue

            token = delta.get("content")
            if isinstance(token, str) and token:
                yield token

            raw_tcs = delta.get("tool_calls")
            if isinstance(raw_tcs, list):
                for tc in raw_tcs:
                    if not isinstance(tc, dict):
                        continue
                    idx = int(tc.get("index") or 0)
                    slot = tool_calls_acc.setdefault(idx, {
                        "id": "",
                        "type": "function",
                        "function": {"name": "", "arguments": ""},
                    })
                    if tc.get("id"):
                        slot["id"] = str(tc["id"])
                    fn = tc.get("function") or {}
                    if fn.get("name"):
                        slot["function"]["name"] += str(fn["name"])
                    if fn.get("arguments"):
                        slot["function"]["arguments"] += str(fn["arguments"])

    if tool_calls_acc and depth < max_depth:
        ordered = [tool_calls_acc[k] for k in sorted(tool_calls_acc)]
        next_msgs = list(messages)
        next_msgs.append({"role": "assistant", "content": "", "tool_calls": ordered})
        for idx, tc in enumerate(ordered):
            t_id = tc.get("id") or f"call_{depth}_{idx}"
            tc["id"] = t_id
            t_name = (tc.get("function") or {}).get("name") or ""
            t_args = (tc.get("function") or {}).get("arguments") or "{}"
            _srv("log")(f"[STREAM TOOL USE] {t_name}")
            t_res = _srv("execute_tool_call")(t_name, t_args)
            next_msgs.append({
                "role": "tool",
                "tool_call_id": t_id,
                "name": t_name,
                "content": str(t_res),
            })
        yield ""
        try:
            yield from _srv("_stream_openai_with_tools")(
                api_url, headers, model, next_msgs, disable_thinking=disable_thinking,
                tools=tools, depth=depth + 1, max_depth=max_depth, timeout=timeout,
            )
        except Exception as err:
            # A tool has already run. Never restart the original turn or allow another
            # model to invoke the action again while summarizing these results.
            provider = ("gemini" if model.startswith("gemini") else
                        "openai" if model.startswith("gpt") else "groq")
            _srv("mark_provider_failed")(provider, err)
            _srv("log")(f"Tool follow-up failed for {provider} ({getattr(err, 'code', 'stream')})")
            if cloud_ai.configured():
                try:
                    # First hosted request for this direct-key turn is billable.
                    answered = False
                    for event in cloud_ai.stream_chat_events(next_msgs, tools=None):
                        if event.get("token"):
                            answered = True
                            yield event["token"]
                    if answered:
                        return
                except Exception as follow_error:
                    _srv("log")(f"Tool summary unavailable ({type(follow_error).__name__})")
                    if isinstance(follow_error, (cloud_ai.QuotaExceededError, cloud_ai.CloudAuthError)):
                        yield str(follow_error)
                        return
            yield "The tool ran, but I couldn't finish the reply. Check the result before repeating the action."


def _stream_cloud_with_tools(messages, *, fast=False, tools=None, depth=0, max_depth=2):
    tool_calls_acc = {}
    has_tools = bool(tools and depth < max_depth)
    emitted_text = []
    max_toks = 4096
    with _srv("cloud_ai").chat_temperature(_srv("_persona_temperature")(with_tools=has_tools)):
        for ev in _srv("cloud_ai").stream_chat_events(
            messages,
            fast=fast,
            max_tokens=max_toks,
            tools=tools if depth < max_depth else None,
            tool_continuation=(depth > 0),
        ):
            tok = ev.get("token")
            if isinstance(tok, str) and tok:
                emitted_text.append(tok)
                yield tok
            raw_tcs = ev.get("tool_calls")
            if isinstance(raw_tcs, list):
                for tc in raw_tcs:
                    if not isinstance(tc, dict):
                        continue
                    idx = int(tc.get("index") or 0)
                    slot = tool_calls_acc.setdefault(idx, {
                        "id": "",
                        "type": "function",
                        "function": {"name": "", "arguments": ""},
                    })
                    if tc.get("id"):
                        slot["id"] = str(tc["id"])
                    signature = tc.get("geminiThoughtSignature")
                    model = tc.get("geminiModel")
                    if isinstance(signature, str) and signature and isinstance(model, str) and model:
                        slot["geminiThoughtSignature"] = signature
                        slot["geminiModel"] = model
                    fn = tc.get("function") or {}
                    if fn.get("name"):
                        slot["function"]["name"] += str(fn["name"])
                    if fn.get("arguments"):
                        slot["function"]["arguments"] += str(fn["arguments"])

    if tool_calls_acc and depth < max_depth:
        ordered = [tool_calls_acc[k] for k in sorted(tool_calls_acc)]
        next_msgs = list(messages)
        next_msgs.append({"role": "assistant", "content": "".join(emitted_text), "tool_calls": ordered})
        for idx, tc in enumerate(ordered):
            t_id = tc.get("id") or f"call_{depth}_{idx}"
            tc["id"] = t_id
            t_name = (tc.get("function") or {}).get("name") or ""
            t_args = (tc.get("function") or {}).get("arguments") or "{}"
            _srv("log")(f"[CLOUD STREAM TOOL USE] {t_name}")
            t_res = _srv("execute_tool_call")(t_name, t_args)
            next_msgs.append({
                "role": "tool",
                "tool_call_id": t_id,
                "name": t_name,
                "content": str(t_res),
            })
        yield ""
        followup_got_text = False
        for follow_tok in _srv("_stream_cloud_with_tools")(
            next_msgs,
            fast=fast,
            tools=tools,
            depth=depth + 1,
            max_depth=max_depth,
        ):
            if follow_tok.strip():
                followup_got_text = True
            yield follow_tok
        if not followup_got_text and not "".join(emitted_text).strip():
            # Guarantee a spoken/visible answer after executing tools even if tool continuation stalled.
            for final_ev in _srv("cloud_ai").stream_chat_events(
                next_msgs,
                fast=fast,
                max_tokens=max_toks,
                tools=None,
                tool_continuation=True,
            ):
                ft = final_ev.get("token")
                if isinstance(ft, str) and ft:
                    yield ft

def ask_ai_stream(user_messages, _depth=0, _forced_model=None, _tried=None):
    """Yields AI tokens for stream. Supports streamed tool calls & fast voice routing."""
    voice_mode = bool(getattr(_srv("_turn_ctx"), "voice_mode", False))
    last_user = ""
    for m in reversed(user_messages):
        if m.get("role") == "user":
            last_user = m.get("content", "")
            break

    sys_prompt = _srv("build_system_prompt")(last_user)

    _prev_stream_mood_depth = getattr(_srv("_turn_ctx"), "stream_mood_depth", 0)
    _srv("_turn_ctx").stream_mood_depth = _depth
    try:
        sys_prompt += _srv("_tone_block")() + _srv("_apply_mood")(last_user)
    finally:
        _srv("_turn_ctx").stream_mood_depth = _prev_stream_mood_depth

    # ── Real-Time Web Search Context Injection ──
    explicit_web_voice = bool(
        voice_mode
        and any(k in last_user.lower() for k in ("search", "google", "latest news", "weather in", "current price", "stock price"))
    )
    if last_user and ((not voice_mode and _srv("needs_web")(last_user)) or explicit_web_voice):
        clean_q = _srv("clean_search_query")(last_user)
        try:
            ctx = _srv("web_context_block")(clean_q, n=3 if voice_mode else 6)
            if ctx:
                ctx = _srv("tool_policy").label_output("search_web", ctx)
                sys_prompt += (
                    f"\n\n[LIVE SEARCH RESULTS FOR '{clean_q}']:\n{ctx}\n"
                    "[INSTRUCTION: Answer using the factual web search results above. "
                    "Include titles, dates, and direct links if relevant. Be concise and accurate.]"
                )
        except Exception as _e:
            _srv("log")(f"web_search context failed: {_e}")

    msgs = _srv("_assemble_messages")(sys_prompt, user_messages)

    from core import model_manager
    is_offline = False
    if _forced_model:
        chosen = _forced_model
    else:
        chosen, is_offline = model_manager.route_request(_srv("STATE")["model"])
        if chosen == "auto":
            chosen = "ollama" if is_offline else _srv("resolve_auto_model")(last_user)
        elif chosen.startswith("gemini-") and not _srv("is_provider_healthy")("gemini"):
            chosen = _srv("resolve_auto_model")(last_user)
        elif chosen.startswith("gpt-") and not _srv("is_provider_healthy")("openai"):
            chosen = _srv("resolve_auto_model")(last_user)
        elif chosen.startswith("claude-") and not _srv("is_provider_healthy")("anthropic"):
            chosen = _srv("resolve_auto_model")(last_user)
        elif not any(chosen.startswith(p) for p in ("gemini-", "gpt-", "claude-", "ollama", "kalki-")) and not _srv("is_provider_healthy")("groq"):
            chosen = _srv("resolve_auto_model")(last_user)

    all_tools = _srv("_active_tools_schema")()
    turn_tools = _srv("_voice_tools_schema")(last_user, all_tools) if voice_mode else all_tools

    if chosen == "kalki-cloud":
        try:
            yield from _srv("_stream_cloud_with_tools")(msgs, fast=voice_mode, tools=turn_tools)
            return
        except _srv("cloud_ai").QuotaExceededError:
            raise
        except ValueError:
            raise
        except Exception as e_cloud:
            _srv("log")(f"KALKI Cloud stream failed: {e_cloud}")
            if _srv("_ollama_reachable")():
                chosen = "ollama"
            else:
                raise RuntimeError(str(e_cloud))

    if chosen == "lm_studio":
        try:
            model = _srv("pick_lm_studio_model")()
            if not model:
                yield _srv("NO_PROVIDER_MESSAGE")
                return
            payload = json.dumps({"model": model, "messages": msgs, "stream": True}).encode()
            req = urllib.request.Request(
                f"{_srv("_lm_studio_base_url")()}/v1/chat/completions",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=120) as r:
                for raw_line in r:
                    line = raw_line.decode("utf-8", errors="ignore").strip()
                    if not line.startswith("data:"):
                        continue
                    body = line[5:].strip()
                    if body == "[DONE]":
                        break
                    data = json.loads(body)
                    token = data.get("choices", [{}])[0].get("delta", {}).get("content", "")
                    if token:
                        yield token
            return
        except Exception as e:
            _srv("log")(f"LM Studio stream failed: {e}")
            yield f"Offline model failed: {e}"
            return

    if chosen == "ollama" or is_offline:
        try:
            model = _srv("pick_ollama_model")()
            if not model:
                yield _srv("NO_PROVIDER_MESSAGE")
                return
            payload = json.dumps({"model": model, "messages": msgs, "stream": True}).encode()
            req = urllib.request.Request(f"{_srv("config").OLLAMA_URL}/api/chat", data=payload, headers={"Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=120) as r:
                for line in r:
                    if line:
                        data = json.loads(line.decode("utf-8"))
                        token = data.get("message", {}).get("content", "")
                        if token:
                            yield token
            return
        except Exception as e:
            _srv("log")(f"Ollama stream failed: {e}")
            yield f"Offline model failed: {e}"
            return

    if chosen.startswith("claude-"):
        try:
            for token in _srv("ask_anthropic_stream")(msgs, model=chosen):
                yield token
            return
        except Exception as e:
            _srv("log")(f"Anthropic stream failed: {e}. Falling back to fast Groq...")
            chosen = _srv("_pick_groq_model")(fast=True)

    headers = {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    }

    if chosen.startswith("gemini-"):
        gemini_model = "gemini-2.5-flash"
        api_url = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
        g_headers = {**headers, "Authorization": f"Bearer {_srv("config").GEMINI_API_KEY}"}
        is_savage_ctx = _srv("persona").current(_srv("config")) == "savage" or bool(_srv("STATE").get("mood_aggressive"))
        auth_failed = False
        try:
            got_any = False
            for tok in _srv("_stream_openai_with_tools")(
                api_url,
                g_headers,
                gemini_model,
                msgs,
                disable_thinking=voice_mode,
                tools=turn_tools,
                timeout=20,
            ):
                got_any = True
                yield tok
            if got_any:
                return
        except urllib.error.HTTPError as e_gem_http:
            auth_failed = e_gem_http.code in (401, 403)
            _srv("log")(f"[GeminiStream] Model {gemini_model} HTTP {e_gem_http.code}: {e_gem_http}. Falling back...")
            _srv("mark_provider_failed")("gemini", e_gem_http)
            if e_gem_http.code in (400, 413, 422, 429, 503):
                is_savage_ctx = False
        except Exception as e_gem:
            auth_failed = "401" in str(e_gem) or "403" in str(e_gem) or "UNAUTHENTICATED" in str(e_gem)
            _srv("log")(f"[GeminiStream] Model {gemini_model} failed: {e_gem}. Falling back...")
            if auth_failed or not is_savage_ctx:
                _srv("mark_provider_failed")("gemini", e_gem if auth_failed else None)

        if is_savage_ctx and not auth_failed:
            try:
                got_native = False
                for tok in _srv("_stream_gemini_native")(msgs, gemini_model):
                    got_native = True
                    yield tok
                if got_native:
                    return
            except Exception as e_native:
                _srv("log")(f"[GeminiNativeStream] Model {gemini_model} failed: {e_native}")
                _srv("mark_provider_failed")("gemini")


        tried = set(_tried or ()) | {"gemini"}
        best_groq = _srv("_pick_groq_model")(fast=voice_mode)
        if _depth < 2 and "groq" not in tried and _srv("is_provider_healthy")("groq") and getattr(_srv("config"), "GROQ_API_KEY", "") and not getattr(_srv("config"), "GROQ_API_KEY", "").startswith("PASTE_"):
            try:
                _srv("log")(f"Falling back from Gemini to Groq model: {best_groq}")
                for token in _srv("ask_ai_stream")(user_messages, _depth=_depth + 1, _forced_model=best_groq, _tried=tried):
                    yield token
                return
            except Exception as e:
                _srv("log")(f"the backup model failed too: {e}")
        if _depth < 2 and "kalki-cloud" not in tried and _srv("cloud_ai").configured():
            try:
                _srv("log")("Falling back from Gemini to KALKI Cloud...")
                for token in _srv("ask_ai_stream")(user_messages, _depth=_depth + 1, _forced_model="kalki-cloud", _tried=tried):
                    yield token
                return
            except Exception as e_cloud:
                _srv("log")(f"KALKI Cloud fallback failed too: {e_cloud}")
        yield "I experienced a temporary interruption reaching the AI models. Your local desktop tools are still operational — check your API quota or network connection."
        return

    if chosen.startswith("gpt-"):
        api_url = "https://api.openai.com/v1/chat/completions"
        headers["Authorization"] = f"Bearer {_srv("config").OPENAI_API_KEY}"
    else:
        api_url = "https://api.groq.com/openai/v1/chat/completions"
        headers["Authorization"] = f"Bearer {_srv("config").GROQ_API_KEY}"
        chosen = current_groq_model(chosen)
        chat_models = _srv("_chat_groq_models")()
        if voice_mode and chosen != GROQ_REASONING and not getattr(_srv("_turn_ctx"), "prefer_heavy", False):
            if chosen not in chat_models or "qwen" in chosen.lower():
                chosen = _srv("_pick_groq_model")(fast=True)
        elif chat_models and chosen not in chat_models:
            chosen = _srv("_pick_groq_model")(fast=voice_mode)

    try:
        yield from _srv("_stream_openai_with_tools")(
            api_url,
            headers,
            chosen,
            msgs,
            disable_thinking=(voice_mode and ("qwen" in chosen.lower() or chosen.startswith("gemini"))),
            tools=turn_tools,
            timeout=45,
        )
    except ValueError:
        raise
    except Exception as e:
        _srv("log")(f"Cloud stream failed for {chosen}: {e}")
        provider_name = "gemini" if chosen.startswith("gemini") else "openai" if chosen.startswith("gpt") else "anthropic" if chosen.startswith("claude") else "groq"
        _srv("mark_provider_failed")(provider_name, e)
        tried = set(_tried or ()) | {provider_name}
        has_gemini = bool(getattr(_srv("config"), "GEMINI_API_KEY", "") and not getattr(_srv("config"), "GEMINI_API_KEY", "").startswith("PASTE_")) and _srv("is_provider_healthy")("gemini")
        has_openai = bool(getattr(_srv("config"), "OPENAI_API_KEY", "") and not getattr(_srv("config"), "OPENAI_API_KEY", "").startswith("PASTE_")) and _srv("is_provider_healthy")("openai")
        fallback = (
            "gemini-2.5-flash" if has_gemini and "gemini" not in tried and not chosen.startswith("gemini")
            else "gpt-4o-mini" if has_openai and "openai" not in tried and not chosen.startswith("gpt")
            else "kalki-cloud" if _srv("cloud_ai").configured() and "kalki-cloud" not in tried and chosen != "kalki-cloud"
            else ("ollama" if "ollama" not in tried and _srv("_ollama_reachable")() else "")
        )
        if _depth < 2 and fallback and fallback != chosen:
            _srv("log")(f"Falling back from {chosen} to {fallback}...")
            for token in _srv("ask_ai_stream")(user_messages, _depth=_depth + 1, _forced_model=fallback, _tried=tried):
                yield token
            return
        yield "Unable to reach the active AI provider right now. Check your network or API key in Settings."
        return

_original_ask_ai_stream = ask_ai_stream

def ask_ai(user_messages, force_search=False):
    """Returns the AI text reply. Routes based on active model and falls back to Ollama."""
    last_user = ""
    for m in reversed(user_messages):
        if m.get("role") == "user":
            last_user = m.get("content", "")
            break
            
    sys_prompt = _srv("build_system_prompt")(last_user)
            
    sys_prompt += _srv("_tone_block")() + _srv("_apply_mood")(last_user)

    last_user = ""
    for m in reversed(user_messages):
        if m.get("role") == "user":
            last_user = m.get("content", "")
            break

    if last_user and (force_search or _srv("needs_web")(last_user)):
        ctx = _srv("web_context_block")(last_user, n=5)
        if ctx:
            sys_prompt += _srv("tool_policy").label_output("search_web", ctx)

    if last_user and _srv("needs_mail")(last_user):
        try:
            em = _srv("mailmod").summary_for_speech(limit=5)
            em = _srv("tool_policy").label_output("read_emails", em)
            sys_prompt += f"\n\nCURRENT INBOX SUMMARY:\n{em}\n"
        except Exception as e:
            sys_prompt += f"\n\nCURRENT INBOX SUMMARY:\nCould not fetch mail: {e}\n"

    msgs = _srv("_assemble_messages")(sys_prompt, user_messages)
    chosen = _srv("STATE")["model"]

    # ── Auto Routing Logic ──
    if chosen == "auto":
        chosen = _srv("resolve_auto_model")(last_user)
    elif chosen.startswith("gemini-") and not _srv("is_provider_healthy")("gemini"):
        chosen = _srv("resolve_auto_model")(last_user)
    elif chosen.startswith("gpt-") and not _srv("is_provider_healthy")("openai"):
        chosen = _srv("resolve_auto_model")(last_user)
    elif chosen.startswith("claude-") and not _srv("is_provider_healthy")("anthropic"):
        chosen = _srv("resolve_auto_model")(last_user)

    # Now route based on chosen model name
    if chosen == "kalki-cloud":
        return _srv("cloud_ai").ask_chat(msgs, fast=True)

    if chosen.startswith("gemini-"):
        try:
            return _srv("ask_gemini")(msgs, model=chosen)
        except Exception as e:
            _srv("log")(f"Gemini failed: {e}. Falling back to default Groq...")
            _srv("mark_provider_failed")("gemini")
            chosen = _srv("_pick_groq_model")(fast=True)

    if chosen.startswith("gpt-"):
        try:
            return _srv("ask_openai")(msgs, model=chosen)
        except Exception as e:
            _srv("log")(f"OpenAI failed: {e}. Falling back to default Groq...")
            _srv("mark_provider_failed")("openai")
            chosen = _srv("_pick_groq_model")(fast=True)

    if chosen.startswith("claude-"):
        try:
            return _srv("ask_anthropic")(msgs, model=chosen)
        except Exception as e:
            _srv("log")(f"Anthropic failed: {e}. Falling back to default Groq...")
            _srv("mark_provider_failed")("anthropic")
            chosen = _srv("_pick_groq_model")(fast=True)

    if chosen == "lm_studio":
        try:
            return _srv("ask_lm_studio")(msgs)
        except Exception as e:
            _srv("log")(f"LM Studio failed: {e}")

    if chosen == "ollama":
        try:
            return _srv("ask_ollama")(msgs)
        except Exception as e:
            _srv("log")(f"Ollama failed: {e}")

    groq_err = None
    if _srv("is_provider_healthy")("groq") and _srv("config").GROQ_API_KEY and _srv("config").GROQ_API_KEY != "PASTE_YOUR_GROQ_KEY_HERE":
        try:
            chat_models = _srv("_chat_groq_models")()
            g_model = chosen if chosen in chat_models else _srv("_pick_groq_model")(fast=True)
            return _srv("ask_groq")(msgs, model=g_model)
        except urllib.error.HTTPError as e:
            try: body = e.read().decode("utf-8", "replace")[:300]
            except Exception: body = ""
            _srv("mark_provider_failed")("groq")
            alt_groq = _srv("_pick_groq_model")(fast=False)
            if e.code in (400, 404) and alt_groq != chosen:
                _srv("log")(f"Groq {e.code} on {_srv("STATE")['model']}: {body}")
                try:
                    return _srv("ask_groq")(msgs, model=alt_groq)
                except Exception as e2:
                    groq_err = f"{e.code} {body}"
                    _srv("log")(f"Groq retry also failed: {e2}")
            else:
                groq_err = f"{e.code} {body}"
                _srv("log")(f"Groq HTTP {e.code}: {body}")
        except Exception as e:
            _srv("mark_provider_failed")("groq")
            groq_err = str(e)
            _srv("log")(f"[Groq failed] {e}")
    else:
        groq_err = "no API key set"

    if _srv("cloud_ai").configured():
        try:
            return _srv("cloud_ai").ask_chat(msgs, fast=True)
        except Exception as exc_cloud:
            _srv("log")(f"[KALKI Cloud fallback failed] {exc_cloud}")

    try:
        return _srv("ask_ollama")(msgs)
    except Exception as e:
        _srv("log")(f"[Ollama failed] {e}")
        
        if groq_err == "no API key set":
            raise RuntimeError(_srv("NO_PROVIDER_MESSAGE"))
        raise RuntimeError(f"I could not reach an AI provider ({groq_err[:140]}). Check the connection and API key in Settings, then try again.")

def run_chat_turn(body: dict, emit=None, cancel_event=None):
    """Execute a complete chat turn on a single OS thread so thread-local taint & tool cards hold."""
    _srv("tool_policy").reset()
    _srv("_take_tool_cards")()
    raw_messages = body.get("messages") or []
    for message in reversed(raw_messages):
        if message.get("role") == "user" and str(message.get("content") or "").strip():
            _srv("tool_policy").trust_user_urls(str(message["content"]))
            break
    req_thread_id = str(body.get("threadId") or "").strip() or None
    if req_thread_id:
        _srv("threads").set_active(req_thread_id)
    non_system = [m for m in raw_messages if m.get("role") != "system" and str(m.get("content") or "").strip()]
    extra_sys = [
        str(m.get("content") or "").strip()
        for m in raw_messages if m.get("role") == "system" and m.get("content")
    ]
    _prev_voice_mode = getattr(_srv("_turn_ctx"), "voice_mode", False)
    _prev_voice_style = getattr(_srv("_turn_ctx"), "voice_style", "")
    _prev_extra_sys = getattr(_srv("_turn_ctx"), "extra_system", "")
    try:
        if body.get("voiceMode"):
            # Retain recent turn context from the active thread when caller sends only the latest spoken turn.
            if len(non_system) <= 1:
                hist = _srv("_shared_context")(limit=12, thread_id=req_thread_id)
                if hist:
                    tail = non_system[-1] if non_system else None
                    prior = hist[:-1] if (tail and hist and hist[-1].get("role") == "user" and str(hist[-1].get("content") or "").strip() == str(tail.get("content") or "").strip()) else hist
                    non_system = [m for m in prior if str(m.get("content") or "").strip()] + ([tail] if tail else [])
            _srv("_turn_ctx").voice_mode = True
            _srv("_turn_ctx").voice_style = _srv("voice_turn").VOICE_STYLE
            _srv("_turn_ctx").extra_system = "\n\n".join(extra_sys)
            messages = non_system
        else:
            _srv("_turn_ctx").voice_mode = False
            _srv("_turn_ctx").voice_style = ""
            _srv("_turn_ctx").extra_system = "\n\n".join(extra_sys)
            messages = non_system if extra_sys else raw_messages
        is_voice = (body.get("source") == "voice")
        # Other sources have no window keeping their conversation, so the server does.
        shared_source = body.get("source") if body.get("source") in ("voice", "telegram") else None
        if body.get("source") == "voice-mode":
            shared_source = "voice"  # saved like other spoken turns, without opening a window
        stream_req = bool(body.get("stream", False)) and emit is not None
        client_speech = bool(body.get("clientSpeech"))
        # Wake + command in one breath arrives here (not /api/wake), so
        # surface the HUD on any voice command too — otherwise the browser
        # only ever opens for a bare "Hey KALKI" with no follow-up.
        if is_voice and getattr(_srv("config"), "OPEN_BROWSER_ON_WAKE", True):
            _srv("STATE")["wake_pending"] = True
            _srv("STATE")["wake_requested_at"] = time.time()
            _srv("events").publish("wake", {"source": "voice", "ts": _srv("STATE")["wake_requested_at"]})
            _srv("events").notify_status()
            threading.Thread(target=_srv("open_browser_to_ui"), daemon=True).start()
        user_text = ""
        for m in reversed(messages):
            if m.get("role") == "user":
                user_text = m.get("content", "")
                break

        def _record_exchange(reply_text):
            if shared_source and str(reply_text or "").strip():
                _srv("_share_exchange")(user_text, reply_text, shared_source, thread_id=req_thread_id)

        local_only = body.get("localOnly") is True
        wants_research = _srv("research").is_research_request(user_text) and not body.get("voiceMode")
        handled, local_reply = (False, None) if wants_research else _srv("handle_local")(user_text)
        if handled:
            local_reply = _srv("maybe_add_joke_offer")(user_text, local_reply)
            if not client_speech:
                _srv("speak")(local_reply)
            _srv("append_history")(user_text, local_reply)
            _record_exchange(local_reply)
            if not local_only:
                _srv("_remember_from_turn")(user_text, local_reply)
            if stream_req:
                emit({"token": local_reply})
                emit({"done": True, "reply": local_reply, "source": "local"})
                return None
            return {"reply": local_reply, "source": "local"}, 200

        if local_only:
            return {"ok": False, "code": "CLOUD_SIGN_IN_REQUIRED", "error": "Sign in to ask KALKI Cloud."}, 403

        if stream_req:
            start_time = time.time()
            generator = _srv("_counting_reply")(_srv("_research_stream")(user_text) if wants_research else _srv("ask_ai_stream")(messages))
            cancelled = False
            try:
                if cancel_event is not None and cancel_event.is_set():
                    return {"ok": False, "cancelled": True}, 499
                try:
                    first_token = next(generator)
                except StopIteration:
                    first_token = ""
                except Exception as e:
                    return {"ok": False, "error": str(e)}, 200

                full_reply = []
                emitted_cards = 0

                def _flush_cards():
                    nonlocal emitted_cards
                    for card in _srv("_take_tool_cards")():
                        emitted_cards += 1
                        emit({"tool": card})

                _flush_cards()
                first_chunk = ""
                preloaded_first = None

                def _check_preload():
                    nonlocal first_chunk, preloaded_first
                    if preloaded_first is not None or client_speech or wants_research:
                        return
                    accum = "".join(full_reply)
                    clean_accum = _srv("clean_for_speech")(accum)
                    if len(clean_accum) >= 20 and (re.search(r'(?:(?<=[.!?।॥])\s+|(?<=[。！？])\s*)', clean_accum) or '\n' in clean_accum or len(clean_accum) >= 120):
                        chunks = _srv("split_sentences_for_tts")(clean_accum)
                        if chunks and len(chunks[0].split()) >= 3:
                            first_chunk = chunks[0]
                            try:
                                preloaded_first = _srv("_tts_executor").submit(_srv("_build_tts_file"), first_chunk)
                            except Exception as err:
                                _ = err

                if first_token:
                    full_reply.append(first_token)
                    emit({"token": first_token})
                    _check_preload()
                for token in generator:
                    if cancel_event is not None and cancel_event.is_set():
                        cancelled = True
                        break
                    _flush_cards()
                    full_reply.append(token)
                    emit({"token": token})
                    if preloaded_first is None:
                        _check_preload()
                if cancelled or (cancel_event is not None and cancel_event.is_set()):
                    return None
                _flush_cards()
            finally:
                close_fn = getattr(generator, "close", None)
                if callable(close_fn):
                    close_fn()

            raw_reply_str = "".join(full_reply)
            if not raw_reply_str.strip():
                if emitted_cards > 0:
                    raw_reply_str = "Done, I've updated that for you."
                    emit({"token": raw_reply_str})
                else:
                    return {"ok": False, "error": "KALKI didn't get a complete response — please try again."}, 200
            reply_str = _srv("maybe_add_joke_offer")(user_text, raw_reply_str)
            if len(reply_str) > len(raw_reply_str):
                emit({"token": reply_str[len(raw_reply_str):]})
            spoken_reply = _srv("_apply_reply_actions")(reply_str)
            final_reply = (spoken_reply or reply_str).strip()
            if not final_reply:
                return {"ok": False, "error": "KALKI didn't get a complete response — please try again."}, 200
            if not client_speech:
                if wants_research:
                    _srv("speak")(f"Here's my research on {_srv("research").topic_of(user_text)}. The sources are listed under the answer.")
                else:
                    _srv("speak")(final_reply, preloaded_first=preloaded_first, first_chunk=first_chunk)
            _srv("append_history")(user_text, final_reply)
            _record_exchange(final_reply)
            _srv("_remember_from_turn")(user_text, final_reply)

            latency = (time.time() - start_time) * 1000
            try:
                from core import model_manager
                model_manager.track_usage(_srv("STATE")["model"], len(user_text) // 4, len(reply_str) // 4, latency)
            except Exception as e:
                _srv("log")(f"usage tracking failed: {e}")

            emit({"done": True, "model": _srv("STATE")["model"], "source": "ai"})
            return None

        start_time = time.time()
        try:
            convo = (_srv("_shared_context")() + messages) if shared_source else messages
            with _srv("_ReplyInProgress")():
                reply = _srv("run_research")(_srv("research").topic_of(user_text))["answer"] if wants_research else _srv("ask_ai")(convo)
        except Exception as e:
            return {"ok": False, "error": str(e)}, 200

        reply = _srv("maybe_add_joke_offer")(user_text, reply)
        reply = _srv("_apply_reply_actions")(reply)
        if not client_speech:
            _srv("speak")(reply)
        _srv("append_history")(user_text, reply)
        _record_exchange(reply)
        _srv("_remember_from_turn")(user_text, reply)

        latency = (time.time() - start_time) * 1000
        try:
            from core import model_manager
            model_manager.track_usage(_srv("STATE")["model"], len(user_text) // 4, len(reply) // 4, latency)
        except Exception as e:
            _srv("log")(f"usage tracking failed: {e}")

        return {"reply": reply, "source": "ai", "model": _srv("STATE")["model"]}, 200
    finally:
        _srv("_turn_ctx").voice_mode = _prev_voice_mode
        _srv("_turn_ctx").voice_style = _prev_voice_style
        _srv("_turn_ctx").extra_system = _prev_extra_sys
