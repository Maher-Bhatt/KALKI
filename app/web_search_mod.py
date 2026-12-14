"""SSRF-safe public web fetch and DuckDuckGo search context helpers."""
from __future__ import annotations

import json
import re as _re
import sys
import urllib.parse
import urllib.request


def _srv(name: str, fallback=None):
    mod = sys.modules.get("server")
    if mod is not None and hasattr(mod, name):
        return getattr(mod, name)
    return fallback


class _PublicRedirectsOnly(urllib.request.HTTPRedirectHandler):
    """Check every redirect. Otherwise a public page could point the fetch at a private
    address, such as a router or this PC, after the first check had passed."""

    def __init__(self, allow_redirects=True):
        super().__init__()
        self.allow_redirects = allow_redirects

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not self.allow_redirects:
            raise ValueError("This read cannot follow a redirect after reading untrusted content.")
        safe_fn = _srv("_safe_public_url")
        if callable(safe_fn) and not safe_fn(newurl):
            raise ValueError("redirected to a non-public address")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _open_public_url(request, timeout, *, allow_redirects=True):
    return urllib.request.build_opener(_PublicRedirectsOnly(allow_redirects)).open(request, timeout=timeout)


def _http_get(url, timeout=8):
    safe_fn = _srv("_safe_public_url")
    if callable(safe_fn) and not safe_fn(url):
        raise ValueError("blocked non-public URL")
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    })
    return _srv("_open_public_url", _open_public_url)(req, timeout).read().decode("utf-8", "ignore")


def needs_web(text):
    if not text:
        return False
    low = text.lower().strip()
    if any(k in low for k in ("you", "your", "kalki", "yourself", "hi", "hello", "hey", "joke", "python", "code", "help")):
        if not any(k in low for k in ("search", "google", "look up", "find info", "browse")):
            return False
    triggers = (
        "search", "who was", "what is the latest", "latest news", "today weather", "weather in",
        "current price of", "stock price", "patent", "patents", "find info", "look up", "google",
        "research on", "tell me about the history of", "what happened in", "when was", "when did", "explore the web",
    )
    return any(k in low for k in triggers)


def clean_search_query(text):
    clean = _re.sub(
        r"(?i)^(?:hey\s+kalki\s*,?\s*|kalki\s*,?\s*|please\s+|can\s+you\s+)?"
        r"(?:search\s+(?:the\s+web\s+|internet\s+|everything\s+|all\s+)?(?:for|about)?|"
        r"look\s+up|find\s+(?:all\s+)?info\s+(?:about|on)?|tell\s+me\s+about|google)\s+",
        "", text,
    ).strip()
    return clean or text


def ddg_instant_answer(query):
    try:
        url = "https://api.duckduckgo.com/?q=" + urllib.parse.quote(query) + "&format=json&no_html=1&skip_disambig=1"
        raw = _srv("_http_get", _http_get)(url, timeout=2.5)
        data = json.loads(raw)
    except Exception:
        return None
    abstract = (data.get("AbstractText") or "").strip()
    if abstract:
        return {"abstract": abstract, "source": data.get("AbstractURL") or data.get("AbstractSource") or "DuckDuckGo", "topics": []}
    related = data.get("RelatedTopics") or []
    topics = []
    for t in related[:6]:
        if isinstance(t, dict) and t.get("Text"):
            topics.append({"text": t["Text"], "url": t.get("FirstURL", "")})
    if topics:
        return {"abstract": "", "source": "DuckDuckGo", "topics": topics}
    return None


def ddg_html_search(query, n=5):
    """Scrape DuckDuckGo HTML lite for results when instant answer is empty."""
    try:
        url = "https://html.duckduckgo.com/html/?q=" + urllib.parse.quote(query)
        html = _srv("_http_get", _http_get)(url, timeout=3.0)
    except Exception:
        return []

    a_pat = _re.compile(r'<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>(.*?)</a>', _re.DOTALL)
    s_pat = _re.compile(r'<a[^>]+class="result__snippet"[^>]*>(.*?)</a>', _re.DOTALL)
    a_iter = list(a_pat.finditer(html))
    s_iter = list(s_pat.finditer(html))

    def _clean(s):
        s = _re.sub(r"<[^>]+>", "", s)
        return s.replace("&amp;", "&").replace("&quot;", '"').replace("&#x27;", "'").strip()

    results = []
    for i, m in enumerate(a_iter):
        if len(results) >= n:
            break
        href = m.group(1)
        try:
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(href).query)
            if "uddg" in qs:
                href = urllib.parse.unquote(qs["uddg"][0])
        except (ValueError, KeyError, IndexError):
            pass
        title = _clean(m.group(2))
        snippet = _clean(s_iter[i].group(1)) if i < len(s_iter) else ""
        if title:
            results.append({"title": title, "url": href, "snippet": snippet})
    return results


def web_search(query, n=5):
    """Returns dict with 'abstract' (str) and 'results' (list)."""
    out = {"abstract": "", "source": "", "results": []}
    ia = _srv("ddg_instant_answer", ddg_instant_answer)(query)
    if ia:
        out["abstract"] = ia.get("abstract", "")
        out["source"] = ia.get("source", "")
        if ia.get("topics"):
            for t in ia["topics"][:n]:
                out["results"].append({"title": t["text"][:80], "url": t.get("url", ""), "snippet": t["text"]})
    if not out["results"]:
        out["results"] = _srv("ddg_html_search", ddg_html_search)(query, n=n)
    return out


def web_context_block(query, n=5):
    """Returns a system-prompt-ready string with search context, or ''."""
    try:
        data = _srv("web_search", web_search)(query, n=n)
    except Exception as e:
        print(f"[web_search err] {e}")
        return ""

    pieces = []
    if data.get("abstract"):
        pieces.append(f"Summary ({data.get('source', '')}): {data['abstract']}")
    for r in data.get("results", [])[:n]:
        line = f"- {r['title']}"
        if r.get("snippet"):
            line += f" — {r['snippet']}"
        if r.get("url"):
            line += f" [{r['url']}]"
        pieces.append(line)
    if not pieces:
        return ""
    return ("\n\nRECENT WEB SEARCH RESULTS for the user's last message "
            "(use these as ground truth; do not mention searching unless asked):\n"
            + "\n".join(pieces))
