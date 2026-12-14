"""Phishing and scam signals for a link, on top of webscan's HTTPS/TLS checks.

The question is "is it safe for ME to open this and type into it?". Signals:

- Lookalike domains: a famous brand spelled with swapped letters or homoglyphs (paypa1.com,
  g00gle.com, rnicrosoft.com, punycode), or the brand dressed up with extra words
  (paypal-secure-login.com) or hidden in a subdomain (paypal.com.account-verify.xyz).
- Where the link really goes: shorteners and redirects are followed (at most 5 hops) and the
  final address is judged too.
- How new the domain is (RDAP, free and keyless): most phishing domains are days old.
- What the page does: a password field on a page whose form posts to another site, or a page
  that names a brand that doesn't own the domain.
- High-abuse top-level domains, raw IP addresses, '@' tricks, very long or encoded URLs.
- Google Safe Browsing, only when GOOGLE_SAFE_BROWSING_KEY is set.

Pure helpers are separated from the network so tests can feed fake answers (fetch=...).
"""

from __future__ import annotations

import datetime as _dt
import json
import re
import ssl
import urllib.parse
import urllib.request
from typing import Any, Callable, Dict, List, Optional, Tuple

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KALKI-LinkCheck/2.4"

# Brand -> its real registrable domains. Kept to brands people get phished with, India included.
BRANDS: Dict[str, Tuple[str, ...]] = {
    "google": ("google.com", "google.co.in", "youtube.com", "gmail.com", "goo.gl", "g.co"),
    "youtube": ("youtube.com", "youtu.be"),
    "gmail": ("gmail.com", "google.com"),
    "microsoft": ("microsoft.com", "live.com", "office.com", "microsoftonline.com", "outlook.com", "xbox.com", "bing.com", "msn.com", "azure.com"),
    "outlook": ("outlook.com", "live.com", "microsoft.com", "office.com"),
    "office": ("office.com", "microsoft.com", "office365.com"),
    "apple": ("apple.com", "icloud.com", "apple.co"),
    "icloud": ("icloud.com", "apple.com"),
    "amazon": ("amazon.com", "amazon.in", "amazon.co.uk", "amazonaws.com", "amzn.to", "primevideo.com"),
    "paypal": ("paypal.com", "paypal.me"),
    "facebook": ("facebook.com", "fb.com", "fb.me", "meta.com", "messenger.com"),
    "instagram": ("instagram.com", "ig.me", "facebook.com"),
    "whatsapp": ("whatsapp.com", "wa.me", "whatsapp.net"),
    "netflix": ("netflix.com",),
    "spotify": ("spotify.com", "spoti.fi"),
    "linkedin": ("linkedin.com", "lnkd.in"),
    "twitter": ("twitter.com", "x.com", "t.co"),
    "discord": ("discord.com", "discord.gg", "discordapp.com"),
    "steam": ("steampowered.com", "steamcommunity.com"),
    "github": ("github.com", "github.io", "githubusercontent.com"),
    "dropbox": ("dropbox.com",),
    "adobe": ("adobe.com",),
    "binance": ("binance.com",),
    "coinbase": ("coinbase.com",),
    "flipkart": ("flipkart.com",),
    "paytm": ("paytm.com", "paytm.in"),
    "phonepe": ("phonepe.com",),
    "sbi": ("sbi.co.in", "onlinesbi.sbi", "sbi.bank.in", "onlinesbi.com"),
    "hdfc": ("hdfcbank.com", "hdfc.com", "hdfcbank.bank.in"),
    "icici": ("icicibank.com", "icici.bank.in"),
    "axis": ("axisbank.com", "axis.bank.in"),
    "kotak": ("kotak.com", "kotak.bank.in"),
    "irctc": ("irctc.co.in",),
    "aadhaar": ("uidai.gov.in",),
    "incometax": ("incometax.gov.in",),
    "kalki": ("getkalki.xyz",),
}
# Brand words short or common enough to cause false alarms when merely contained in a name.
_NO_CONTAINS = {"axis", "office", "apple", "steam", "kalki", "sbi"}

SHORTENERS = {
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "buff.ly", "ow.ly", "rebrand.ly", "cutt.ly",
    "shorturl.at", "rb.gy", "tiny.cc", "s.id", "v.gd", "t.ly", "lnkd.in", "bitly.com", "short.io", "linktr.ee",
}
RISKY_TLDS = {
    "zip", "mov", "tk", "ml", "ga", "cf", "gq", "top", "xyz", "click", "country", "kim", "work", "loan", "men",
    "date", "racing", "download", "stream", "gdn", "review", "rest", "cam", "monster", "cyou", "buzz", "sbs", "icu",
}
# Our own site lives on .xyz; never flag it for its TLD.
_TLD_EXEMPT = {"getkalki.xyz"}
_MULTI_SUFFIX = {
    "co.in", "net.in", "org.in", "gov.in", "ac.in", "edu.in", "res.in", "bank.in", "co.uk", "org.uk", "ac.uk",
    "gov.uk", "com.au", "net.au", "co.jp", "com.br", "co.za", "com.sg", "com.mx", "co.nz", "com.tr",
}
_HOMOGLYPHS = (("0", "o"), ("1", "l"), ("3", "e"), ("4", "a"), ("5", "s"), ("7", "t"), ("8", "b"), ("$", "s"),
               ("rn", "m"), ("vv", "w"), ("cl", "d"), ("ii", "u"))
_PHISH_WORDS = ("login", "signin", "sign-in", "verify", "verification", "secure", "account", "update", "support",
                "wallet", "unlock", "suspend", "confirm", "billing", "kyc", "reward", "gift", "prize", "refund", "bonus")


def registrable(host: str) -> str:
    """'mail.paypal.com.evil.xyz' -> 'evil.xyz'; 'onlinesbi.sbi.co.in' -> 'sbi.co.in'."""
    labels = [p for p in (host or "").lower().strip(".").split(".") if p]
    if len(labels) <= 2:
        return ".".join(labels)
    if ".".join(labels[-2:]) in _MULTI_SUFFIX:
        return ".".join(labels[-3:])
    return ".".join(labels[-2:])


def _label(domain: str) -> str:
    """The name part of a registrable domain: 'paypal' for 'paypal.com', 'sbi' for 'sbi.co.in'."""
    return domain.split(".", 1)[0]


def _deglyph(s: str) -> str:
    out = s.lower()
    for a, b in _HOMOGLYPHS:
        out = out.replace(a, b)
    return out


def _distance(a: str, b: str) -> int:
    if a == b:
        return 0
    if abs(len(a) - len(b)) > 2:
        return 3
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def official_for(domain: str) -> Optional[str]:
    """The brand this registrable domain really belongs to, if any."""
    for brand, owned in BRANDS.items():
        if domain in owned:
            return brand
    return None


def lookalike(host: str) -> Optional[Dict[str, str]]:
    """A brand this host pretends to be, with how: {'brand', 'how'}; None when it doesn't."""
    host = (host or "").lower()
    domain = registrable(host)
    if official_for(domain):
        return None
    try:
        unicode_host = host.encode("ascii").decode("idna") if "xn--" in host else host
    except UnicodeError:
        unicode_host = host
    name = _label(domain)
    plain = _deglyph(name)
    for brand, owned in BRANDS.items():
        if len(brand) >= 4 and plain == brand and name != brand:
            return {"brand": brand, "how": f"'{name}' is '{brand}' spelled with lookalike characters", "real": owned[0]}
        if len(brand) >= 5 and name != brand and _distance(plain, brand) == 1:
            return {"brand": brand, "how": f"'{name}' is one letter away from '{brand}'", "real": owned[0]}
        parts = re.split(r"[-_.]", name)
        if brand in parts and len(parts) > 1:
            return {"brand": brand, "how": f"'{domain}' adds words to '{brand}' but isn't {brand}'s site", "real": owned[0]}
        if brand not in _NO_CONTAINS and len(brand) >= 6 and brand in name and name != brand:
            return {"brand": brand, "how": f"'{domain}' contains '{brand}' but isn't {brand}'s site", "real": owned[0]}
        sub = host[: -len(domain)].strip(".") if host.endswith(domain) else ""
        if sub and any(f"{brand}." in sub + "." and o.split(".")[0] in sub for o in owned):
            return {"brand": brand, "how": f"'{brand}' appears before the real domain '{domain}'", "real": owned[0]}
    if unicode_host != host:
        return {"brand": "", "how": f"the name uses non-Latin lookalike letters ({unicode_host})", "real": ""}
    return None


def url_signals(url: str) -> List[Dict[str, Any]]:
    """Signals from the address alone. Each: {points, severity, title, detail}."""
    out: List[Dict[str, Any]] = []
    p = urllib.parse.urlparse(url)
    host = (p.hostname or "").lower()
    domain = registrable(host)
    tld = host.rsplit(".", 1)[-1] if "." in host else ""

    def add(points: int, sev: str, title: str, detail: str) -> None:
        out.append({"points": points, "severity": sev, "title": title, "detail": detail})

    look = lookalike(host)
    if look:
        real = f" The real one is {look['real']}." if look.get("real") else ""
        add(60, "HIGH", "Pretends to be a known brand", f"{look['how']}.{real}")
    if p.username or "@" in (p.netloc or ""):
        add(45, "HIGH", "Hidden destination", "The address has an '@': everything before it is ignored, so the real site is what comes after.")
    if re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}", host):
        add(30, "MEDIUM", "Raw IP address", "Real services use names, not bare IP addresses.")
    if tld in RISKY_TLDS and domain not in _TLD_EXEMPT:
        add(15, "LOW", f"High-abuse ending (.{tld})", f"Domains ending in .{tld} are cheap and used a lot for scams. Not proof on its own.")
    if domain in SHORTENERS:
        add(5, "INFO", "Shortened link", "The real destination is hidden behind a link shortener; KALKI followed it.")
    words = [w for w in _PHISH_WORDS if w in host]
    if words and not official_for(domain):
        add(10 * min(2, len(words)), "LOW", "Bait words in the name", f"The address uses {', '.join(repr(w) for w in words[:3])}, common in fake login pages.")
    if host.count("-") >= 3:
        add(8, "LOW", "Many hyphens", "Long hyphenated names are often throwaway scam domains.")
    if len(url) > 180 or url.count("%") > 12:
        add(5, "INFO", "Very long or encoded address", "Long encoded addresses can hide where a link goes.")
    if p.scheme == "http":
        add(20, "MEDIUM", "Not encrypted (http)", "Anything you type here can be read on the way. Don't sign in.")
    return out


def page_signals(final_url: str, html: str) -> List[Dict[str, Any]]:
    """Signals from the page itself: password forms that post elsewhere, brand names that don't fit."""
    out: List[Dict[str, Any]] = []
    host = (urllib.parse.urlparse(final_url).hostname or "").lower()
    domain = registrable(host)
    low = (html or "")[:400_000].lower()
    has_password = bool(re.search(r"<input[^>]+type=[\"']?password", low))
    actions = re.findall(r"<form[^>]+action=[\"']([^\"'>\s]+)", low)
    foreign = []
    for a in actions:
        target = urllib.parse.urljoin(final_url, a)
        th = (urllib.parse.urlparse(target).hostname or "").lower()
        if th and registrable(th) != domain:
            foreign.append(registrable(th))
    if has_password and foreign:
        out.append({"points": 45, "severity": "HIGH", "title": "Password sent to another site",
                    "detail": f"The login form on this page sends what you type to {foreign[0]}, not {domain}."})
    title = re.search(r"<title[^>]*>(.*?)</title>", low, re.S)
    title_text = re.sub(r"\s+", " ", title.group(1)).strip() if title else ""
    if has_password and not official_for(domain):
        named = [b for b in BRANDS if len(b) >= 4 and re.search(rf"\b{re.escape(b)}\b", title_text)]
        if named:
            out.append({"points": 40, "severity": "HIGH", "title": f"Asks for a {named[0].title()} password",
                        "detail": f"The page is titled like {named[0].title()} and asks for a password, but {domain} isn't {named[0].title()}."})
        else:
            out.append({"points": 5, "severity": "INFO", "title": "Asks for a password",
                        "detail": "Only sign in if you meant to visit this exact site."})
    if re.search(r"(?:seed phrase|recovery phrase|private key|12[- ]word|otp|cvv|atm pin)", low) and not official_for(domain):
        out.append({"points": 20, "severity": "MEDIUM", "title": "Asks for secrets",
                    "detail": "The page mentions OTPs, PINs, CVV or wallet recovery phrases. Real services never ask for these on a web page."})
    return out


def age_signal(created: Optional[_dt.datetime], now: Optional[_dt.datetime] = None) -> Optional[Dict[str, Any]]:
    if not created:
        return None
    now = now or _dt.datetime.now(_dt.timezone.utc)
    days = max(0, (now - created).days)
    if days < 14:
        return {"points": 35, "severity": "HIGH", "title": f"Brand-new domain ({days} days old)",
                "detail": "Most phishing sites are only days old. Be very careful.", "days": days}
    if days < 90:
        return {"points": 15, "severity": "MEDIUM", "title": f"New domain ({days} days old)",
                "detail": "Registered recently. Legit sites can be new, but scams usually are.", "days": days}
    return {"points": -5, "severity": "INFO", "title": f"Domain registered {days // 365 or 'under 1'} year{'s' if days >= 730 else ''} ago",
            "detail": "An older domain is a mildly good sign.", "days": days}


def verdict(points: int) -> str:
    if points >= 50:
        return "unsafe"
    if points >= 20:
        return "caution"
    return "safe"


# ---------------------------------------------------------------- network (replaceable in tests)

def _ctx() -> ssl.SSLContext:
    return ssl.create_default_context()


def _offline() -> bool:
    """The test suite never touches the network (tests pass fake fetchers instead)."""
    import os
    return bool(os.environ.get("KALKI_TEST"))


def _http_get(url: str, timeout: float = 6.0, limit: int = 400_000) -> Tuple[int, Dict[str, str], str]:
    """One GET without following redirects: (status, headers, body text)."""
    if _offline():
        raise OSError("offline in tests")
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k):  # noqa: ANN001
            return None
    opener = urllib.request.build_opener(NoRedirect, urllib.request.HTTPSHandler(context=_ctx()))
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,*/*;q=0.5"})
    try:
        with opener.open(req, timeout=timeout) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(limit).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in (e.headers or {}).items()}, ""


def follow(url: str, fetch: Callable[[str], Tuple[int, Dict[str, str], str]] = _http_get, hops: int = 5) -> Tuple[str, List[str], str]:
    """Follow redirects: (final url, chain of urls visited, final body)."""
    chain = [url]
    body = ""
    for _ in range(hops):
        status, headers, body = fetch(chain[-1])
        loc = headers.get("location")
        if status in (301, 302, 303, 307, 308) and loc:
            chain.append(urllib.parse.urljoin(chain[-1], loc))
            continue
        break
    return chain[-1], chain, body


def domain_created(domain: str, fetch_json: Optional[Callable[[str], Any]] = None) -> Optional[_dt.datetime]:
    """Registration date from RDAP (rdap.org redirects to the right registry). None if unknown."""
    def default(url: str) -> Any:
        if _offline():
            raise OSError("offline in tests")
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/rdap+json"})
        with urllib.request.urlopen(req, timeout=5, context=_ctx()) as r:
            return json.loads(r.read(300_000).decode("utf-8", "replace"))
    try:
        data = (fetch_json or default)(f"https://rdap.org/domain/{urllib.parse.quote(domain)}")
    except Exception:
        return None
    for ev in (data or {}).get("events", []) if isinstance(data, dict) else []:
        if str(ev.get("eventAction", "")).lower() == "registration" and ev.get("eventDate"):
            try:
                return _dt.datetime.fromisoformat(str(ev["eventDate"]).replace("Z", "+00:00"))
            except ValueError:
                return None
    return None


def safe_browsing(url: str, key: str) -> Optional[str]:
    """Google Safe Browsing threat type for url, or None. Only called when a key is configured."""
    if _offline():
        return None
    body = json.dumps({
        "client": {"clientId": "kalki", "clientVersion": "2.4"},
        "threatInfo": {"threatTypes": ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"],
                       "platformTypes": ["ANY_PLATFORM"], "threatEntryTypes": ["URL"], "threatEntries": [{"url": url}]},
    }).encode()
    req = urllib.request.Request(f"https://safebrowsing.googleapis.com/v4/threatMatches:find?key={urllib.parse.quote(key)}",
                                 data=body, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=5, context=_ctx()) as r:
            matches = json.loads(r.read().decode()).get("matches") or []
        return str(matches[0].get("threatType")) if matches else None
    except Exception:
        return None


def inspect(url: str, *, fetch=_http_get, fetch_json=None, sb_key: str = "", now: Optional[_dt.datetime] = None) -> Dict[str, Any]:
    """Every signal for url. Network failures just mean fewer signals, never a false alarm."""
    signals = list(url_signals(url))
    final, chain, body = url, [url], ""
    try:
        final, chain, body = follow(url, fetch)
    except (OSError, urllib.error.URLError, ValueError) as exc:
        import logging
        logging.getLogger(__name__).debug("link_intel follow skipped for %s: %s", url, exc)
    if final != url:
        moved = registrable((urllib.parse.urlparse(final).hostname or "")) != registrable((urllib.parse.urlparse(url).hostname or ""))
        if moved:
            signals.append({"points": 0, "severity": "INFO", "title": "Goes somewhere else",
                            "detail": f"The link lands on {urllib.parse.urlparse(final).hostname} after {len(chain) - 1} redirect(s)."})
            seen = {s["title"] for s in signals}
            signals += [dict(s, title=f"{s['title']} (final site)") for s in url_signals(final) if s["title"] not in seen and s["points"] > 0]
    if body:
        signals += page_signals(final, body)
    final_host = (urllib.parse.urlparse(final).hostname or "").lower()
    final_domain = registrable(final_host)
    age = None
    if final_domain and not official_for(final_domain) and not re.fullmatch(r"[\d.]+", final_domain):
        age = age_signal(domain_created(final_domain, fetch_json), now)
        if age:
            signals.append(age)
    if sb_key:
        threat = safe_browsing(final, sb_key)
        if threat:
            signals.append({"points": 100, "severity": "CRITICAL", "title": "Listed by Google Safe Browsing",
                            "detail": f"Google lists this address as {threat.replace('_', ' ').lower()}."})
    points = max(0, min(100, sum(int(s.get("points", 0)) for s in signals)))
    if official_for(final_domain) and not any(s["severity"] in ("HIGH", "CRITICAL") for s in signals):
        points = min(points, 10)
    return {
        "score": points,
        "risk": verdict(points),
        "finalUrl": final,
        "redirects": chain[1:],
        "domain": final_domain,
        "domainAgeDays": age.get("days") if age else None,
        "official": official_for(final_domain),
        "signals": sorted(signals, key=lambda s: -int(s.get("points", 0))),
    }
