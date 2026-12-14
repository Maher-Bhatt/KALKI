"""
KALKI Web Scanner — authorized, non-destructive web vulnerability assessment.

Findings-only. Does NOT exploit, brute-force, fuzz, or DoS. It performs the
same passive + light-active checks a defender runs on their own site:
  - TLS / certificate health
  - Security response headers (HSTS, CSP, X-Frame-Options, ...)
  - Cookie flags (Secure / HttpOnly / SameSite)
  - Server / framework version disclosure
  - CORS misconfiguration
  - Exposed sensitive files (.env, .git, backups, server-status, ...)
  - Directory listing
  - Dangerous HTTP methods (TRACE/PUT/DELETE)
  - Mixed content + info leakage in HTML

For use on sites you own or are authorized to test.
"""

import os
import re
import ssl
import json
import socket
import urllib.request
import urllib.parse
import urllib.error
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor, as_completed

SCANS_DIR = "data/scans"
UA = "KALKI-Scanner/1.0 (authorized security testing)"
TIMEOUT = 6

SEV_ORDER = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3, "INFO": 4}

# Sensitive paths to probe (one GET each, non-destructive).
# (title, path, signatures, severity, mode). mode "all" needs every signature in the body,
# "any" needs one. Signatures are specific to the real file, so a site that answers 200 to
# every path (a soft 404) doesn't light up the whole list.
SENSITIVE_PATHS = [
    ("Exposed .env file",             "/.env",                  (r"(?m)^[A-Z][A-Z0-9_]{2,}=\S",), "CRITICAL", "re"),
    ("Exposed .env.local file",       "/.env.local",            (r"(?m)^[A-Z][A-Z0-9_]{2,}=\S",), "CRITICAL", "re"),
    ("Exposed .env.production file",  "/.env.production",       (r"(?m)^[A-Z][A-Z0-9_]{2,}=\S",), "CRITICAL", "re"),
    ("Exposed .git repository",       "/.git/HEAD",             ("ref: refs/",), "HIGH", "any"),
    ("Exposed .git config",           "/.git/config",           ("[core]", "repositoryformatversion"), "HIGH", "all"),
    ("Exposed .svn metadata",         "/.svn/wc.db",            ("SQLite format 3",), "HIGH", "any"),
    ("Exposed AWS credentials",       "/.aws/credentials",      ("aws_access_key_id",), "CRITICAL", "any"),
    ("Exposed SSH private key",       "/.ssh/id_rsa",           ("PRIVATE KEY-----",), "CRITICAL", "any"),
    ("Exposed backup archive",        "/backup.zip",            ("PK\x03\x04",), "HIGH", "any"),
    ("Exposed site archive",          "/site.zip",              ("PK\x03\x04",), "HIGH", "any"),
    ("Exposed database dump",         "/backup.sql",            ("CREATE TABLE", "INSERT INTO"), "CRITICAL", "any"),
    ("Exposed database dump",         "/dump.sql",              ("CREATE TABLE", "INSERT INTO"), "CRITICAL", "any"),
    ("Exposed database dump",         "/db.sql",                ("CREATE TABLE", "INSERT INTO"), "CRITICAL", "any"),
    ("Exposed SQLite database",       "/database.sqlite",       ("SQLite format 3",), "CRITICAL", "any"),
    ("Exposed WordPress config backup", "/wp-config.php.bak",   ("DB_PASSWORD",), "CRITICAL", "any"),
    ("Exposed WordPress config backup", "/wp-config.php~",      ("DB_PASSWORD",), "CRITICAL", "any"),
    ("Exposed WordPress debug log",   "/wp-content/debug.log",  ("PHP ", "Stack trace"), "MEDIUM", "any"),
    ("Exposed Laravel log",           "/storage/logs/laravel.log", ("local.ERROR", "Stack trace"), "HIGH", "any"),
    ("Exposed phpinfo() page",        "/phpinfo.php",           ("PHP Version", "phpinfo()"), "MEDIUM", "any"),
    ("Exposed phpinfo() page",        "/info.php",              ("PHP Version", "PHP License"), "MEDIUM", "all"),
    ("Exposed .htaccess",             "/.htaccess",             (r"(?m)^\s*(RewriteRule|RewriteEngine|AuthType|Deny from|Require )",), "LOW", "re"),
    ("Exposed .htpasswd",             "/.htpasswd",             (r"(?m)^[\w.-]+:\$(apr1|2[aby]|1)\$",), "CRITICAL", "re"),
    ("Exposed web.config",            "/web.config",            ("<configuration", "<system.web"), "HIGH", "any"),
    ("Exposed Apache server-status",  "/server-status",         ("Apache Server Status",), "MEDIUM", "any"),
    ("Exposed Apache server-info",    "/server-info",           ("Apache Server Information",), "MEDIUM", "any"),
    ("Exposed Spring actuator env",   "/actuator/env",          ('"propertySources"',), "HIGH", "any"),
    ("Exposed Spring heap dump",      "/actuator/heapdump",     ("JAVA PROFILE",), "CRITICAL", "any"),
    ("Exposed Go pprof debug",        "/debug/pprof/",          ("Types of profiles available",), "MEDIUM", "any"),
    ("Exposed ASP.NET error log",     "/elmah.axd",             ("Error Log for",), "HIGH", "any"),
    ("Exposed .DS_Store",             "/.DS_Store",             ("Bud1",), "LOW", "any"),
    ("Exposed Docker compose file",   "/docker-compose.yml",    ("services:", "image:"), "MEDIUM", "all"),
    ("Exposed Dockerfile",            "/Dockerfile",            (r"(?m)^FROM\s+\S+",), "LOW", "re"),
    ("Exposed .npmrc",                "/.npmrc",                ("_authToken",), "CRITICAL", "any"),
    ("Exposed SFTP config",           "/.vscode/sftp.json",     ('"password"', '"host"'), "CRITICAL", "all"),
    ("Exposed npm debug log",         "/npm-debug.log",         ("npm ERR!",), "LOW", "any"),
    ("Exposed source map",            "/main.js.map",           ('"sources"', '"mappings"'), "LOW", "all"),
    ("Open API docs",                 "/swagger.json",          ('"swagger"', '"openapi"'), "INFO", "any"),
    ("Open API docs",                 "/openapi.json",          ('"openapi"',), "INFO", "any"),
    ("phpMyAdmin login reachable",    "/phpmyadmin/",           ("phpMyAdmin",), "MEDIUM", "any"),
    ("Admin login reachable",         "/wp-login.php",          ("user_login", "wp-submit"), "INFO", "all"),
    ("Admin area reachable",          "/admin/",                (r'type=["\']password["\']',), "INFO", "re"),
]

# Where each finding belongs in the report, by title.
CATEGORIES = (
    ("Exposed files", ("Exposed", "Open API docs", "reachable", "Directory listing")),
    ("Encryption", ("TLS", "HTTPS", "HSTS", "Mixed content", "plain HTTP", "non-HTTPS")),
    ("Injection", ("SQL", "XSS", "Open redirect", "reflected", "Input surface", "CSRF")),
    ("Cookies", ("Cookie",)),
    ("Secrets in code", ("Possible ", "HTML comment")),
    ("Browser protections", ("Content-Security-Policy", "CSP", "X-Frame", "X-Content-Type", "Referrer",
                             "Permissions-Policy", "CORS", "Subresource", "clickjacking")),
    ("Information leaks", ("disclosed", "version", "Outdated", "HTTP method", "security.txt", "Crawled")),
)
SEV_PENALTY = {"CRITICAL": 30, "HIGH": 15, "MEDIUM": 6, "LOW": 2, "INFO": 0}

INFO_PATHS = ["/robots.txt", "/sitemap.xml", "/.well-known/security.txt"]


from typing import Optional, Dict, Any, List, Tuple

def _norm_url(url: str) -> str:
    """Normalize a target URL string, ensuring an https:// prefix."""
    url = url.strip().rstrip("/")
    m = re.match(r"(?i)^(https?)://", url)
    if m:
        # Lower-case the scheme ("HTTPS://" from a pasted or spoken link) so urlparse finds the host.
        return m.group(1).lower() + url[m.end() - 3:]
    if "://" in url:
        return url  # another scheme (ftp:, file:); callers reject it on the hostname check
    return "https://" + url


def _ctx_secure() -> ssl.SSLContext:
    """Use normal certificate validation for scan requests."""
    return ssl.create_default_context()


def _headers_of(msg: Any) -> Dict[str, str]:
    """Response headers as a dict. Every Set-Cookie is kept (joined by newlines): a plain
    dict() keeps only the last one, which hid insecure cookies behind a good one."""
    out = dict(msg.items())
    try:
        cookies = msg.get_all("Set-Cookie") or []
    except Exception:
        cookies = []
    if cookies:
        for k in [k for k in out if k.lower() == "set-cookie"]:
            del out[k]
        out["Set-Cookie"] = "\n".join(cookies)
    return out


def _request(url: str, method: str = "GET", timeout: int = TIMEOUT,
             headers: Optional[Dict[str, str]] = None) -> Tuple[int, Dict[str, str], str, str]:
    """One HTTP request against the target: (status, headers, body text, final URL after redirects)."""
    if os.environ.get("KALKI_TEST"):
        raise OSError("offline in tests")
    h = {"User-Agent": UA, "Accept": "*/*"}
    h.update(headers or {})
    req = urllib.request.Request(url, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_ctx_secure()) as r:
            body = b""
            try:
                body = r.read(200_000)  # cap body read
            except (OSError, ValueError, urllib.error.URLError) as exc:
                import logging
                logging.getLogger(__name__).debug("webscan body read skipped: %s", exc)
            return (r.status, _headers_of(r.headers), body.decode("utf-8", "ignore"), r.geturl())
    except urllib.error.HTTPError as e:
        body = b""
        try:
            body = e.read(200_000)
        except (OSError, ValueError, urllib.error.URLError) as exc:
            import logging
            logging.getLogger(__name__).debug("webscan error body read skipped: %s", exc)
        return (e.code, _headers_of(e.headers), body.decode("utf-8", "ignore"), url)


def _finding(sev: str, title: str, detail: str, fix: str = "") -> Dict[str, str]:
    """Helper to construct a standardized vulnerability finding dictionary."""
    return {"severity": sev, "title": title, "detail": detail, "fix": fix}


# ── individual checks ────────────────────────────────────────
def check_tls(host, port=443):
    out = []
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((host, port), timeout=TIMEOUT) as sock:
            with ctx.wrap_socket(sock, server_hostname=host) as ssock:
                cert = ssock.getpeercert()
                proto = ssock.version()
        if proto in ("TLSv1", "TLSv1.1", "SSLv3"):
            out.append(_finding("HIGH", "Weak TLS protocol",
                                f"Server negotiated {proto}.",
                                "Disable TLS 1.0/1.1; require TLS 1.2+."))
        not_after = cert.get("notAfter")
        if not_after:
            exp = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
            days = (exp - datetime.now(timezone.utc)).days
            if days < 0:
                out.append(_finding("CRITICAL", "TLS certificate expired",
                                    f"Expired {-days} days ago ({not_after}).",
                                    "Renew the certificate immediately."))
            elif days < 15:
                out.append(_finding("MEDIUM", "TLS certificate expiring soon",
                                    f"Expires in {days} days ({not_after}).",
                                    "Renew before expiry."))
    except ssl.SSLCertVerificationError as e:
        out.append(_finding("HIGH", "TLS certificate not trusted",
                            f"Verification failed: {e}",
                            "Install a valid cert chain matching the hostname."))
    except Exception as e:
        out.append(_finding("INFO", "TLS check inconclusive", str(e)))
    return out


def check_headers(url):
    out = []
    try:
        status, headers, body, final = _request(url)
    except Exception as e:
        return [_finding("INFO", "Site unreachable over HTTPS", str(e))], None, None

    h = {k.lower(): v for k, v in headers.items()}
    scheme = urllib.parse.urlparse(final).scheme

    sec_headers = {
        "strict-transport-security": ("MEDIUM", "Missing HSTS header",
            "No Strict-Transport-Security — connection can be downgraded to HTTP.",
            "Add: Strict-Transport-Security: max-age=31536000; includeSubDomains"),
        "content-security-policy": ("MEDIUM", "Missing Content-Security-Policy",
            "No CSP — increases XSS and injection blast radius.",
            "Define a restrictive CSP, e.g. default-src 'self'."),
        "x-frame-options": ("MEDIUM", "Missing X-Frame-Options",
            "Page can be framed — clickjacking risk.",
            "Add: X-Frame-Options: DENY (or CSP frame-ancestors 'none')."),
        "x-content-type-options": ("LOW", "Missing X-Content-Type-Options",
            "MIME-sniffing not disabled.",
            "Add: X-Content-Type-Options: nosniff"),
        "referrer-policy": ("LOW", "Missing Referrer-Policy",
            "Referrer may leak to third parties.",
            "Add: Referrer-Policy: strict-origin-when-cross-origin"),
        "permissions-policy": ("LOW", "Missing Permissions-Policy",
            "Browser features not restricted.",
            "Add a Permissions-Policy limiting camera/mic/geolocation."),
    }
    if scheme == "https" and "strict-transport-security" not in h:
        f = sec_headers["strict-transport-security"]
        out.append(_finding(*f))
    for key, f in sec_headers.items():
        if key == "strict-transport-security":
            continue
        if key not in h:
            out.append(_finding(*f))

    # frame-ancestors in CSP counts as clickjacking protection
    if "x-frame-options" not in h and "frame-ancestors" in h.get("content-security-policy", "").lower():
        out = [o for o in out if o["title"] != "Missing X-Frame-Options"]

    # Version / tech disclosure
    server = headers.get("Server", "") or h.get("server", "")
    if server and re.search(r"\d", server):
        out.append(_finding("LOW", "Server version disclosed",
                            f"Server: {server}",
                            "Suppress version banners (e.g. ServerTokens Prod)."))
    xpb = headers.get("X-Powered-By") or h.get("x-powered-by")
    if xpb:
        out.append(_finding("LOW", "Technology disclosed via X-Powered-By",
                            f"X-Powered-By: {xpb}",
                            "Remove the X-Powered-By header."))

    # CORS
    acao = h.get("access-control-allow-origin")
    acac = h.get("access-control-allow-credentials", "").lower()
    if acao == "*" and acac == "true":
        out.append(_finding("HIGH", "Insecure CORS configuration",
                            "Access-Control-Allow-Origin: * with credentials allowed.",
                            "Never combine wildcard origin with credentials; echo a vetted origin."))
    elif acao == "*":
        out.append(_finding("INFO", "Permissive CORS",
                            "Access-Control-Allow-Origin: * (no credentials).",
                            "Scope CORS to trusted origins if APIs return private data."))

    out += check_hsts_quality(h.get("strict-transport-security", ""))
    out += check_csp_quality(h.get("content-security-policy", ""))
    out += check_cookies(headers.get("Set-Cookie", "") or h.get("set-cookie", ""), scheme)
    return out, headers, body


_SESSIONISH = re.compile(r"(?i)(sess|sid|auth|token|login|jwt|remember|user|csrf|xsrf|account)")


def check_cookies(set_cookie: str, scheme: str = "https") -> List[Dict[str, str]]:
    """Each Set-Cookie on its own. HttpOnly only matters for cookies that look like a session,
    so analytics and preference cookies don't raise a false alarm."""
    out: List[Dict[str, str]] = []
    no_secure, no_httponly, no_samesite = [], [], []
    for line in [c for c in (set_cookie or "").split("\n") if c.strip()]:
        name = line.split("=", 1)[0].strip()
        attrs = [a.strip().lower() for a in line.split(";")[1:]]
        flags = {a.split("=", 1)[0] for a in attrs}
        samesite = next((a.split("=", 1)[1] for a in attrs if a.startswith("samesite=")), "")
        if "secure" not in flags and scheme == "https":
            no_secure.append(name)
        if "httponly" not in flags and _SESSIONISH.search(name) and not re.search(r"(?i)csrf|xsrf", name):
            no_httponly.append(name)
        if not samesite or (samesite == "none" and "secure" not in flags):
            no_samesite.append(name)
    if no_secure:
        out.append(_finding("MEDIUM", "Cookie without Secure flag",
                            f"Sent without Secure, so it can leak over plain HTTP: {', '.join(no_secure[:6])}.",
                            "Add the Secure attribute to every cookie."))
    if no_httponly:
        out.append(_finding("MEDIUM", "Session cookie readable by scripts",
                            f"No HttpOnly on {', '.join(no_httponly[:6])}, so an XSS bug could steal the login.",
                            "Add HttpOnly to session and auth cookies."))
    if no_samesite:
        out.append(_finding("LOW", "Cookie without SameSite",
                            f"No usable SameSite on {', '.join(no_samesite[:6])}, so other sites can send it (CSRF).",
                            "Add SameSite=Lax (or Strict for auth cookies)."))
    return out


def check_hsts_quality(value: str) -> List[Dict[str, str]]:
    if not value:
        return []
    m = re.search(r"max-age\s*=\s*\"?(\d+)", value, re.I)
    age = int(m.group(1)) if m else 0
    out = []
    if age < 15_552_000:  # 180 days
        out.append(_finding("LOW", "Weak HSTS max-age",
                            f"Strict-Transport-Security max-age is {age} seconds ({age // 86400} days).",
                            "Use max-age=31536000 (one year) or more."))
    if "includesubdomains" not in value.lower():
        out.append(_finding("INFO", "HSTS doesn't cover subdomains",
                            "includeSubDomains is missing, so subdomains can still be reached over HTTP.",
                            "Add includeSubDomains once every subdomain serves HTTPS."))
    return out


def check_csp_quality(csp: str) -> List[Dict[str, str]]:
    """A CSP that's there but allows inline scripts or any host stops very little XSS."""
    if not csp:
        return []
    dirs: Dict[str, str] = {}
    for part in csp.split(";"):
        bits = part.strip().split(None, 1)
        if bits:
            dirs[bits[0].lower()] = (bits[1] if len(bits) > 1 else "").lower()
    script = dirs.get("script-src", dirs.get("default-src"))
    out = []
    if script is None:
        out.append(_finding("MEDIUM", "CSP doesn't restrict scripts",
                            "The Content-Security-Policy has no script-src or default-src, so any script can run.",
                            "Add script-src 'self' (plus the hosts you really load scripts from)."))
        return out
    has_nonce = "'nonce-" in script or "'strict-dynamic'" in script or "'sha256-" in script
    if "'unsafe-inline'" in script and not has_nonce:
        out.append(_finding("MEDIUM", "CSP allows inline scripts",
                            "script-src has 'unsafe-inline', which lets injected <script> tags run.",
                            "Use nonces or hashes instead of 'unsafe-inline'."))
    if "'unsafe-eval'" in script:
        out.append(_finding("LOW", "CSP allows eval()",
                            "script-src has 'unsafe-eval'.",
                            "Remove 'unsafe-eval' if the site works without it."))
    if re.search(r"(^|\s)(\*|https?:|data:)(\s|$)", script):
        out.append(_finding("MEDIUM", "CSP allows scripts from anywhere",
                            f"script-src allows a wildcard or a whole scheme: {script[:120]}",
                            "List the exact hosts scripts come from."))
    if "object-src" not in dirs and "'none'" not in dirs.get("default-src", ""):
        out.append(_finding("LOW", "CSP has no object-src",
                            "Plugins (<object>, <embed>) aren't blocked.",
                            "Add object-src 'none'."))
    if "base-uri" not in dirs:
        out.append(_finding("LOW", "CSP has no base-uri",
                            "An injected <base> tag could redirect every relative script.",
                            "Add base-uri 'self'."))
    return out


def check_methods(url):
    out = []
    try:
        status, headers, _, _ = _request(url, method="OPTIONS")
        allow = (headers.get("Allow") or headers.get("allow") or "").upper()
        for danger in ("TRACE", "PUT", "DELETE", "CONNECT"):
            if danger in allow:
                sev = "MEDIUM" if danger == "TRACE" else "HIGH"
                out.append(_finding(sev, f"Dangerous HTTP method enabled: {danger}",
                                    f"Allow: {allow}",
                                    f"Disable {danger} unless required."))
    except (OSError, urllib.error.URLError, ValueError) as exc:
        import logging
        logging.getLogger(__name__).debug("OPTIONS check skipped for %s: %s", url, exc)
    return out


def _sig_match(body: str, sigs, mode: str) -> bool:
    if mode == "re":
        return any(re.search(s, body) for s in sigs)
    if mode == "all":
        return all(s in body for s in sigs)
    return any(s in body for s in sigs)


def _soft404_body(base: str) -> str:
    """What the site returns for a path that can't exist ('' when it returns a real 404)."""
    try:
        status, _, body, _ = _request(base + "/kalki-no-such-page-7f3a9c.txt", timeout=5)
    except Exception:
        return ""
    return body if status == 200 else ""


def check_paths(base):
    out = []
    soft = _soft404_body(base)

    def probe(item):
        title, path, sigs, sev, mode = item
        try:
            status, headers, body, final = _request(base + path, timeout=5)
        except Exception:
            return None
        if status != 200 or not body:
            return None
        if soft and body[:2000] == soft[:2000]:
            return None  # the site's catch-all page, not the file
        if final and urllib.parse.urlparse(final).path.rstrip("/") != path.rstrip("/"):
            return None  # redirected somewhere else (a login page, the home page)
        if not _sig_match(body, sigs, mode):
            return None
        if sev == "INFO":
            return _finding("INFO", title, f"{base + path} is reachable.",
                            "Fine if it's meant to be public; otherwise put it behind a login or an IP allow-list.")
        return _finding(sev, title, f"{base + path} is publicly readable and has the real file's contents.",
                        "Delete it from the web root or block the path in the server config, then rotate any "
                        "password or key it held.")
    with ThreadPoolExecutor(max_workers=8) as ex:
        for fut in as_completed([ex.submit(probe, it) for it in SENSITIVE_PATHS]):
            r = fut.result()
            if r and r["title"] not in {f["title"] for f in out}:
                out.append(r)
    return out


def check_dir_listing(base):
    out = []
    for path in ("/", "/uploads/", "/images/", "/files/", "/backup/"):
        try:
            status, headers, body, _ = _request(base + path, timeout=5)
            if status == 200 and ("Index of /" in body or "<title>Directory listing" in body):
                out.append(_finding("MEDIUM", "Directory listing enabled",
                                    f"{base + path} exposes a file index.",
                                    "Disable autoindex / directory browsing."))
                break
        except (OSError, urllib.error.URLError, ValueError) as exc:
            import logging
            logging.getLogger(__name__).debug("Directory listing check skipped: %s", exc)
    return out


def check_html_leaks(body, scheme):
    out = []
    if not body:
        return out
    if scheme == "https" and re.search(r'src=["\']http://', body, re.I):
        out.append(_finding("LOW", "Mixed content",
                            "HTTPS page loads resources over plain HTTP.",
                            "Serve all assets over HTTPS."))
    if re.search(r"<!--.*?(todo|fixme|password|api[_-]?key|secret).*?-->", body, re.I | re.S):
        out.append(_finding("LOW", "Sensitive hint in HTML comment",
                            "An HTML comment mentions todo/password/key/secret.",
                            "Strip developer comments from production HTML."))
    return out


# ── secrets in source (HTML + JS) ────────────────────────────
_SECRET_PATTERNS = [
    ("AWS access key id",      re.compile(r"AKIA[0-9A-Z]{16}")),
    ("Google API key",         re.compile(r"AIza[0-9A-Za-z\-_]{35}")),
    ("Slack token",            re.compile(r"xox[baprs]-[0-9A-Za-z-]{10,}")),
    ("Stripe live secret key", re.compile(r"sk_live_[0-9a-zA-Z]{24,}")),
    ("GitHub token",           re.compile(r"gh[pousr]_[0-9A-Za-z]{36,}")),
    ("Private key block",      re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA |)PRIVATE KEY-----")),
    ("JWT",                    re.compile(r"eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}")),
    ("Hardcoded credential",   re.compile(r"(?i)(?:api[_-]?key|secret|token|passwd|password|access[_-]?key)\s*[:=]\s*['\"][^'\"]{8,}['\"]")),
]


def scan_secrets(text, where):
    out, seen = [], set()
    if not text:
        return out
    for label, pat in _SECRET_PATTERNS:
        for m in pat.finditer(text):
            snippet = m.group(0)[:60]
            key = (label, snippet)
            if key in seen:
                continue
            seen.add(key)
            out.append(_finding("HIGH", f"Possible {label} in {where}",
                                f"Match: {snippet}",
                                "Move secrets server-side; rotate any real key found."))
            if len(out) >= 8:
                return out
    return out


def analyze_source(base, body):
    """Fetch same-origin JS, scan everything for secrets, map form/injection
    surface. Returns (findings, full_source_text)."""
    findings = []
    full = body or ""
    host = urllib.parse.urlparse(base).netloc

    # secrets in the HTML itself
    findings += scan_secrets(body, "page HTML")

    # linked same-origin scripts
    srcs = re.findall(r'<script[^>]+src=["\']([^"\']+)["\']', body or "", re.I)
    fetched = 0
    for src in srcs:
        if fetched >= 8:
            break
        url = urllib.parse.urljoin(base + "/", src)
        if urllib.parse.urlparse(url).netloc != host:
            continue   # only our own scripts
        try:
            _, _, js, _ = _request(url, timeout=6)
        except Exception:
            continue
        fetched += 1
        full += f"\n\n/* ==== {url} ==== */\n" + js
        findings += scan_secrets(js, f"script {src.split('/')[-1]}")

    # forms / injection surface
    forms = re.findall(r"<form\b[^>]*>(.*?)</form>", body or "", re.I | re.S)
    inputs = re.findall(r'<input\b[^>]*name=["\']([^"\']+)["\']', body or "", re.I)
    if forms:
        joined = " ".join(forms)
        actions = re.findall(r'action=["\']([^"\']*)["\']', " ".join(
            re.findall(r"<form\b[^>]*>", body or "", re.I)), re.I)
        if any(a.startswith("http://") for a in actions):
            findings.append(_finding("MEDIUM", "Form submits over plain HTTP",
                                     "A <form action> targets an http:// URL.",
                                     "Point form actions at https:// endpoints."))
        if re.search(r'type=["\']password["\']', joined, re.I) and base.startswith("http://"):
            findings.append(_finding("HIGH", "Password field on non-HTTPS page",
                                     "A password input is served over HTTP.",
                                     "Serve all auth pages over HTTPS."))
        if not re.search(r'name=["\'][^"\']*(csrf|token|authenticity|nonce)[^"\']*["\']', joined, re.I):
            findings.append(_finding("LOW", "Form has no obvious CSRF token",
                                     f"{len(forms)} form(s), no csrf/token hidden field seen.",
                                     "Add an anti-CSRF token to state-changing forms."))
        findings.append(_finding("INFO", "Input surface mapped",
                                 f"{len(forms)} form(s), {len(inputs)} input field(s): "
                                 f"{', '.join(inputs[:12])}",
                                 "Validate and sanitize each input server-side."))
    return findings, full


def check_cors_reflection(url: str) -> List[Dict[str, str]]:
    """Send a foreign Origin; a server that echoes it back (with credentials) lets any site
    read logged-in users' data."""
    probe = "https://kalki-probe.example.org"
    try:
        _, headers, _, _ = _request(url, headers={"Origin": probe}, timeout=5)
    except Exception:
        return []
    h = {k.lower(): v for k, v in headers.items()}
    acao = h.get("access-control-allow-origin", "")
    creds = h.get("access-control-allow-credentials", "").lower() == "true"
    if acao == probe and creds:
        return [_finding("HIGH", "CORS trusts any website (with logins)",
                         "The server echoed a made-up Origin and allows credentials, so any site a user visits "
                         "can read their logged-in data from this one.",
                         "Check Origin against an allow-list; never reflect it blindly.")]
    if acao == probe:
        return [_finding("LOW", "CORS reflects any origin",
                         "The server echoed a made-up Origin (no credentials).",
                         "Only allow the origins that need access.")]
    if acao == "null" and creds:
        return [_finding("HIGH", "CORS trusts the 'null' origin",
                         "Access-Control-Allow-Origin: null with credentials can be abused from sandboxed iframes.",
                         "Never allow the null origin.")]
    return []


def check_http_redirect(host: str) -> List[Dict[str, str]]:
    """Plain http:// should send visitors straight to https://."""
    try:
        status, _, _, final = _request(f"http://{host}/", timeout=5)
    except Exception:
        return []
    if final.startswith("http://") and status < 400:
        return [_finding("MEDIUM", "HTTP doesn't redirect to HTTPS",
                         f"http://{host}/ is served without moving to https://.",
                         "Redirect every http:// request to https:// with a 301.")]
    return []


_OUTDATED_LIBS = (
    # (name, regex on the script URL or source, version below which it's known-vulnerable, advisory)
    ("jQuery", r"jquery[.-]?(\d+)\.(\d+)\.(\d+)", (3, 5, 0), "XSS in htmlPrefilter (CVE-2020-11022)"),
    ("jQuery", r"jquery/(\d+)\.(\d+)\.(\d+)/", (3, 5, 0), "XSS in htmlPrefilter (CVE-2020-11022)"),
    ("AngularJS", r"angular(?:\.min)?\.js\?v?=?(1)\.(\d+)\.(\d+)|angularjs/(1)\.(\d+)\.(\d+)", (1, 8, 3), "end-of-life, sandbox escapes"),
    ("Bootstrap", r"bootstrap/(\d+)\.(\d+)\.(\d+)/|bootstrap[.-](\d+)\.(\d+)\.(\d+)", (3, 4, 1), "XSS in data attributes (CVE-2019-8331)"),
    ("Lodash", r"lodash[./@-](\d+)\.(\d+)\.(\d+)", (4, 17, 21), "prototype pollution (CVE-2021-23337)"),
    ("Moment.js", r"moment[./@-](\d+)\.(\d+)\.(\d+)", (2, 29, 4), "ReDoS (CVE-2022-31129)"),
)


def check_frontend(base: str, body: str) -> List[Dict[str, str]]:
    """Third-party scripts without integrity hashes, and libraries with known holes."""
    out: List[Dict[str, str]] = []
    host = urllib.parse.urlparse(base).hostname or ""
    scripts = re.findall(r"<script\b[^>]*\bsrc=[\"']([^\"']+)[\"'][^>]*>", body or "", re.I)
    tags = re.findall(r"<script\b[^>]*\bsrc=[\"'][^\"']+[\"'][^>]*>", body or "", re.I)
    no_sri = []
    for src, tag in zip(scripts, tags):
        h = urllib.parse.urlparse(urllib.parse.urljoin(base + "/", src)).hostname or ""
        if h and h != host and not h.endswith("." + host) and "integrity=" not in tag.lower():
            no_sri.append(h)
    if no_sri:
        out.append(_finding("LOW", "Third-party scripts without Subresource Integrity",
                            f"{len(no_sri)} script(s) from other hosts load without an integrity hash "
                            f"({', '.join(sorted(set(no_sri))[:4])}). If that host is hacked, so is this site.",
                            "Add integrity=\"sha384-…\" crossorigin=\"anonymous\" to pinned CDN scripts."))
    seen = set()
    for name, pat, fixed, why in _OUTDATED_LIBS:
        for src in scripts:
            m = re.search(pat, src, re.I)
            if not m:
                continue
            nums = [int(g) for g in m.groups() if g is not None][:3]
            if len(nums) == 3 and tuple(nums) < fixed and name not in seen:
                seen.add(name)
                out.append(_finding("MEDIUM", f"Outdated {name} {'.'.join(map(str, nums))}",
                                    f"Known issue: {why}.",
                                    f"Upgrade {name} to {'.'.join(map(str, fixed))} or later."))
    return out


def score_findings(findings: List[Dict[str, str]]) -> Tuple[int, str]:
    """0–100 and a letter. Each severity costs points, with repeats of the same severity
    costing less so one noisy category can't sink the grade alone."""
    score = 100.0
    seen: Dict[str, int] = {}
    for f in findings:
        sev = f.get("severity", "INFO")
        n = seen.get(sev, 0)
        score -= SEV_PENALTY.get(sev, 0) * (0.6 ** n)
        seen[sev] = n + 1
    score = max(0, round(score))
    worst = min((SEV_ORDER.get(f.get("severity", "INFO"), 9) for f in findings), default=9)
    if worst == 0:
        score = min(score, 39)  # anything critical is an F, whatever else is fine
    elif worst == 1:
        score = min(score, 64)
    grade = ("A+" if score >= 97 else "A" if score >= 90 else "B" if score >= 80 else
             "C" if score >= 65 else "D" if score >= 50 else "F")
    return score, grade


def categorize(title: str) -> str:
    for name, keys in CATEGORIES:
        if any(k.lower() in title.lower() for k in keys):
            return name
    return "Other"


def firewall_challenge(status: int, headers: Dict[str, str], body: str) -> str:
    """The name of the bot wall that answered instead of the site, or ''. Grading a challenge
    page would report the firewall's headers as the site's."""
    h = {k.lower(): str(v).lower() for k, v in (headers or {}).items()}
    text = (body or "")[:6000]
    if h.get("x-vercel-mitigated") in ("challenge", "deny") or "Vercel Security Checkpoint" in text:
        return "Vercel's firewall"
    if h.get("cf-mitigated") == "challenge" or (status in (403, 429, 503) and (
            "Just a moment..." in text or "Attention Required! | Cloudflare" in text or "cf-chl-" in text)):
        return "Cloudflare"
    if status in (403, 429, 503):
        if "Incapsula incident" in text or "_Incapsula_Resource" in text:
            return "Imperva"
        if "Sucuri WebSite Firewall" in text:
            return "Sucuri"
        if "Access Denied" in text and "akamai" in (text.lower() + h.get("server", "")):
            return "Akamai"
        if "DDoS-Guard" in text:
            return "DDoS-Guard"
    return ""


# ── orchestration ────────────────────────────────────────────
def scan(url, active=True):
    import cybertools
    allowed, reason = cybertools.authorize_scan_target(url)
    if not allowed:
        return {
            "target": url,
            "host": cybertools._extract_scan_host(url),
            "error": reason,
            "blocked": "unverified_target",
            "findings": [],
        }
    target = _norm_url(url)
    host = urllib.parse.urlparse(target).hostname or url
    findings = []

    # reachability
    try:
        status, headers, body, final = _request(target)
        scheme = urllib.parse.urlparse(final).scheme
    except Exception as e:
        # try http fallback
        try:
            target = "http://" + host
            status, headers, body, final = _request(target)
            scheme = "http"
            findings.append(_finding("HIGH", "No HTTPS",
                                     "Site served over plain HTTP only.",
                                     "Enable HTTPS and redirect HTTP to HTTPS."))
        except Exception as e2:
            return {"target": url, "error": f"unreachable: {e2}", "findings": []}

    # Follow a redirect to the real host (example.com -> www.example.com) so every check hits it.
    host = urllib.parse.urlparse(final).hostname or host
    base = f"{scheme}://{host}"

    wall = firewall_challenge(status, headers, body)
    if wall:
        return {"target": base, "host": host, "findings": [], "counts": {}, "blocked": wall,
                "error": (f"{host} is behind {wall}, which stopped the scan with a bot check. "
                          f"That protects the site, but I can't see past it from outside. To scan it, "
                          f"allow-list this PC's IP in the firewall for a few minutes, or scan the "
                          f"origin server directly.")}

    if scheme == "https":
        findings += check_tls(host)
        findings += check_http_redirect(host)
    h_out, _, body = check_headers(target)
    findings += h_out
    findings += check_cors_reflection(target)
    findings += check_methods(target)
    findings += check_paths(base)
    findings += check_dir_listing(base)
    findings += check_html_leaks(body or "", scheme)
    findings += check_frontend(base, body or "")

    # source code + JS secrets + injection surface
    src_findings, full_source = analyze_source(base, body or "")
    findings += src_findings
    source_path = _save_source(host, base, full_source)

    # active checks (still non-destructive: benign markers, observe-only)
    if active:
        try:
            findings += check_sqli(target, base)
            findings += check_reflected_xss(target, base)
            findings += check_open_redirect(base)
            findings += crawl_links(base, body or "", limit=4)
        except Exception as exc:
            import logging
            logging.getLogger(__name__).debug("Active webscan probe failed: %s", exc)

    # info paths (not vulns, context)
    info = []
    for p in INFO_PATHS:
        try:
            s, _, _, _ = _request(base + p, timeout=4)
            if s == 200:
                info.append(p)
        except (OSError, urllib.error.URLError, ValueError) as exc:
            import logging
            logging.getLogger(__name__).debug("Info path probe failed for %s: %s", p, exc)

    if "/.well-known/security.txt" not in info:
        findings.append(_finding("INFO", "No security.txt",
                                 "There's no /.well-known/security.txt telling researchers how to report a bug.",
                                 "Publish one with a Contact: line (see securitytxt.org)."))

    # one finding per title, worst first
    uniq: Dict[str, Dict[str, str]] = {}
    for f in findings:
        cur = uniq.get(f["title"])
        if cur is None or SEV_ORDER.get(f["severity"], 9) < SEV_ORDER.get(cur["severity"], 9):
            uniq[f["title"]] = f
    findings = sorted(uniq.values(), key=lambda f: SEV_ORDER.get(f["severity"], 9))
    for f in findings:
        f["category"] = categorize(f["title"])
    counts = {}
    for f in findings:
        counts[f["severity"]] = counts.get(f["severity"], 0) + 1
    score, grade = score_findings(findings)

    report_path = _write_report(host, base, findings, counts, info, source_path, score=score, grade=grade,
                                active=active)
    return {"target": base, "host": host, "findings": findings,
            "counts": counts, "info": info, "report_path": report_path,
            "source_path": source_path, "score": score, "grade": grade}


def _no_redirect_location(url):
    """GET without following redirects; return the Location header (or '')."""
    class _NR(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k):
            return None
    opener = urllib.request.build_opener(_NR)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        r = opener.open(req, timeout=6)
        return r.headers.get("Location", "") or ""
    except urllib.error.HTTPError as e:
        return e.headers.get("Location", "") or ""
    except Exception:
        return ""

def check_sqli(target, base):
    """Inject a single quote into query params; flag SQL errors in response."""
    out = []
    parsed = urllib.parse.urlparse(target if "?" in target else base)
    qs = urllib.parse.parse_qs(parsed.query)
    if not qs:
        # Check standard common params if none provided
        qs = {"id": ["1"], "page": ["1"], "user": ["1"]}
        parsed = parsed._replace(query=urllib.parse.urlencode(qs, doseq=True))
    
    payloads = ["'", "\"", "' OR '1'='1", "1' ORDER BY 1--"]
    errors = ["sql syntax", "mysql_fetch_array", "ora-01756", "mariadb", "you have an error in your sql syntax"]
    params = list(qs.keys())
    
    for p in params[:6]:
        for payload in payloads:
            flat = {k: v[0] for k, v in qs.items()}
            flat[p] = flat[p] + payload
            url = parsed._replace(query=urllib.parse.urlencode(flat)).geturl()
            try:
                _, _, body, _ = _request(url, timeout=6)
            except Exception:
                continue
            
            body_lower = (body or "").lower()
            for err in errors:
                if err in body_lower:
                    out.append(_finding("HIGH", f"Possible SQL Injection on '{p}'",
                                        f"SQL error '{err}' leaked at {url}",
                                        "Use parameterized queries/prepared statements."))
                    break
    return out


def check_reflected_xss(target, base):
    """Inject a harmless marker into query params; flag UNESCAPED reflection.
    Non-destructive — a single benign GET per param."""
    out = []
    parsed = urllib.parse.urlparse(target if "?" in target else base)
    qs = urllib.parse.parse_qs(parsed.query)
    marker = "kqz9x7"
    payload = marker + "<svg/onload=alert(1)>"
    params = list(qs.keys()) or ["q", "s", "search", "id", "page", "redirect"]
    for p in params[:6]:
        flat = {k: v[0] for k, v in qs.items()}
        flat[p] = payload
        url = parsed._replace(query=urllib.parse.urlencode(flat)).geturl()
        try:
            _, _, body, _ = _request(url, timeout=6)
        except Exception:
            continue
        if marker + "<svg" in (body or ""):
            out.append(_finding("HIGH", f"Reflected XSS surface on '{p}'",
                                f"Marker reflected UNESCAPED at {url}",
                                "HTML-encode user input on output; add CSP."))
        elif marker in (body or "") and "&lt;svg" in body:
            out.append(_finding("INFO", f"Param '{p}' reflected (escaped)",
                                "Input is echoed but correctly HTML-escaped.",
                                "Keep encoding; no action needed."))
    return out


def check_open_redirect(base):
    """Probe common redirect params for off-site redirection. Observes only."""
    out = []
    bait = "https://kalki-probe.example.org/x"
    for p in ("url", "next", "redirect", "return", "returnUrl", "dest",
              "destination", "continue", "redir", "u"):
        url = base + "/?" + p + "=" + urllib.parse.quote(bait)
        loc = _no_redirect_location(url)
        if loc and ("kalki-probe.example.org" in loc or loc.startswith(bait)):
            out.append(_finding("HIGH", f"Open redirect via '{p}'",
                                f"{url}  ->  Location: {loc}",
                                "Allow-list redirect targets; reject absolute URLs."))
            break
    return out


def crawl_links(base, body, limit=4):
    """Lightly crawl a few same-origin pages and scan them for secrets."""
    out = []
    host = urllib.parse.urlparse(base).netloc
    hrefs = re.findall(r'<a[^>]+href=["\']([^"\']+)["\']', body or "", re.I)
    seen, pages = set(), []
    for h in hrefs:
        u = urllib.parse.urljoin(base + "/", h.split("#")[0])
        if urllib.parse.urlparse(u).netloc != host or u in seen:
            continue
        seen.add(u)
        pages.append(u)
        if len(pages) >= limit:
            break
    for u in pages:
        try:
            _, _, b, _ = _request(u, timeout=5)
        except Exception:
            continue
        out += scan_secrets(b, f"page {u.split('/')[-1] or 'root'}")
    if pages:
        out.append(_finding("INFO", "Crawled internal pages",
                            f"Checked {len(pages)}: {', '.join(p.split('/')[-1] or '/' for p in pages)}",
                            "Review linked pages for the same issues."))
    return out


def _save_source(host, base, source_text):
    """Dump the gathered HTML + JS to a file so Sir can read the source."""
    if not source_text:
        return None
    os.makedirs(SCANS_DIR, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    path = os.path.join(SCANS_DIR, f"{host}_{ts}_source.txt")
    try:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(f"/* Source captured from {base} at {datetime.now().isoformat(timespec='seconds')} */\n\n")
            fh.write(source_text)
        return path
    except Exception:
        return None


def render_report(base, findings, counts, info, source_path=None, score=None, grade=None, active=True,
                  when: Optional[datetime] = None) -> str:
    """The plain-text report: grade, what to fix first, then every finding grouped by area."""
    when = when or datetime.now()
    if score is None or grade is None:
        score, grade = score_findings(findings)
    lines = ["=" * 64, "KALKI WEBSITE SECURITY REPORT",
             f"Site    : {base}",
             f"Checked : {when.isoformat(timespec='seconds')}",
             f"Grade   : {grade}   ({score}/100)",
             f"Checks  : encryption, browser protections, cookies, {len(SENSITIVE_PATHS)} sensitive files, "
             f"directory listing, CORS, secrets in code, outdated libraries"
             + (", SQL injection, XSS, open redirects" if active else "")]
    if source_path:
        lines.append(f"Source  : saved to {source_path}")
    lines.append("=" * 64)
    real = [f for f in findings if f["severity"] != "INFO"]
    summary = ", ".join(f"{counts[s]} {s.lower()}" for s in sorted(counts, key=lambda k: SEV_ORDER.get(k, 9))
                        if s != "INFO") or "nothing serious"
    lines.append(f"Found   : {summary}")
    if info:
        lines.append(f"Public  : {', '.join(info)}")
    lines.append("")
    if not real:
        lines.append("No problems found by these checks. That's a good sign, not a guarantee: a scan from")
        lines.append("outside can't see the server's code, its admin panel or its database.")
        lines.append("")
    else:
        lines.append("FIX THESE FIRST")
        for i, f in enumerate(real[:5], 1):
            lines.append(f"  {i}. [{f['severity']}] {f['title']}")
            if f.get("fix"):
                lines.append(f"     -> {f['fix']}")
        lines.append("")
    groups: Dict[str, List[Dict[str, str]]] = {}
    for f in findings:
        groups.setdefault(f.get("category") or categorize(f["title"]), []).append(f)
    order = [c for c, _ in CATEGORIES] + ["Other"]
    for cat in sorted(groups, key=lambda c: order.index(c) if c in order else 99):
        lines.append(f"── {cat.upper()} " + "─" * max(4, 60 - len(cat)))
        for f in groups[cat]:
            lines.append(f"  [{f['severity']}] {f['title']}")
            lines.append(f"     What: {f['detail']}")
            if f.get("fix") and f["severity"] != "INFO":
                lines.append(f"     Fix : {f['fix']}")
        lines.append("")
    lines.append("Only scan sites you own or have permission to test.")
    return "\n".join(lines)


def _write_report(host, base, findings, counts, info, source_path=None, score=None, grade=None, active=True):
    os.makedirs(SCANS_DIR, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    path = os.path.join(SCANS_DIR, f"{host}_{ts}.txt")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(render_report(base, findings, counts, info, source_path, score, grade, active))
    return path


def summarize_for_speech(result, title="Sir"):
    """Short spoken summary; the full detail lives in the report file."""
    if result.get("blocked"):
        return f"{result['error']}"
    if result.get("error"):
        return f"I couldn't reach {result['target']}, {title}. {result['error']}"
    counts = result.get("counts", {})
    findings = [f for f in result.get("findings", []) if f.get("severity") != "INFO"]
    grade = result.get("grade")
    graded = f"{result['host']} gets a {grade}, {result.get('score')} out of 100" if grade else result["host"]
    if not findings:
        return (f"Scan done, {title}. {graded}. Nothing serious turned up. "
                f"The full report is saved.")
    parts = [f"{counts[s]} {s.lower()}" for s in sorted(counts, key=lambda k: SEV_ORDER.get(k, 9)) if s != "INFO"]
    top = findings[0]
    return (f"Scan done, {title}. {graded}. I found {', '.join(parts)}. "
            f"Fix this first: {top['title']}. Every finding and its fix is in the report.")


def check_link_safety(url: str) -> Dict[str, Any]:
    """Passive, non-destructive URL safety check (HTTPS, TLS cert, headers, phishing heuristics)."""
    raw = str(url or "").strip()
    if not raw:
        return {"ok": False, "error": "Enter a URL to check."}
    normalized = _norm_url(raw)
    parsed = urllib.parse.urlparse(normalized)
    host = (parsed.hostname or "").lower()
    if not host:
        return {"ok": False, "error": "Invalid URL hostname."}

    findings: List[Dict[str, str]] = []
    if raw.lower().startswith("http://"):
        findings.append(_finding("HIGH", "Unencrypted HTTP link", "This URL explicitly uses plain http:// instead of https://.", "Prefer https:// before signing in."))
    if host.startswith("xn--") or ".xn--" in host:
        findings.append(_finding("HIGH", "Punycode lookalike domain", f"Hostname '{host}' contains internationalized punycode ('xn--'), commonly used in lookalike phishing links.", "Verify the official domain spelling carefully."))
    if re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}", host):
        findings.append(_finding("MEDIUM", "Raw IP URL", "Link points directly to an IP address rather than a verified domain.", "Avoid entering credentials on raw IP links."))
    if host.count(".") >= 4:
        # Weak signal on its own (CDNs and clouds use long hostnames), so a note, not a warning.
        findings.append(_finding("LOW", "Deep subdomain chain", f"Hostname has {host.count('.') + 1} labels — often used to disguise the real root domain.", "Check the rightmost domain before trusting."))

    tls_findings = check_tls(host, port=parsed.port or 443)
    hdr_res = check_headers(normalized) if parsed.scheme == "https" else ([], None, None)
    hdr_findings = hdr_res[0] if isinstance(hdr_res, tuple) else hdr_res

    # A link check answers "is it safe for me to open this?", not "is this site perfectly
    # hardened?". Missing security headers, a certificate that renews soon (big sites rotate
    # short-lived certificates all the time) and cookie flags are notes for the site's owner:
    # they stay in the report as INFO but never make a link "unsafe" or "caution".
    scan_errors: List[str] = []
    for f in list(tls_findings) + list(hdr_findings):
        title = str(f.get("title") or "")
        if title in _LINK_SCAN_ERRORS:
            scan_errors.append(title)
            findings.append({**f, "severity": "INFO", "kind": "scan_error"})
        elif title in _VISITOR_RISK_TITLES:
            findings.append({**f, "kind": "visitor_risk"})
        else:
            findings.append({**f, "severity": "INFO", "kind": "site_owner_note"})

    # Phishing signals: lookalike brands, where the link really lands, domain age, the page's
    # login form (link_intel.py). Each one says what it found in plain words.
    intel: Dict[str, Any] = {}
    try:
        import config as _cfg
        import link_intel
        intel = link_intel.inspect(normalized, sb_key=str(getattr(_cfg, "GOOGLE_SAFE_BROWSING_KEY", "") or ""))
    except Exception:
        intel = {}
    have = {f.get("title") for f in findings}
    for sig in intel.get("signals", []):
        if sig.get("title") in have or sig.get("title") in ("Not encrypted (http)",) and any("HTTP" in str(t) for t in have):
            continue
        findings.append({"severity": sig.get("severity", "INFO"), "title": sig.get("title", ""),
                         "detail": sig.get("detail", ""), "fix": "", "kind": "phishing_signal"})

    severities = [f.get("severity", "INFO") for f in findings]
    if any(s in ("CRITICAL", "HIGH") for s in severities) or intel.get("risk") == "unsafe":
        risk = "unsafe"
    elif any(s == "MEDIUM" for s in severities) or intel.get("risk") == "caution":
        risk = "caution"
    elif len(scan_errors) >= 2 and not intel.get("signals"):
        # Couldn't reach it at all: that's "unknown", never a threat.
        risk = "unknown"
    else:
        risk = "safe"

    findings.sort(key=lambda f: SEV_ORDER.get(f.get("severity", "INFO"), 9))
    if risk == "unknown":
        summary = f"{host}: couldn't check this site right now (it may block automated checks)."
    elif risk == "safe":
        summary = f"{host}: no warning signs found." if not intel.get("official") else f"{host}: the real {str(intel['official']).title()} site."
    else:
        summary = f"{host}: {risk.upper()} ({sum(1 for s in severities if s != 'INFO')} issues)"
    return {
        "ok": True,
        "url": normalized,
        "host": host,
        "risk": risk,
        "scanError": bool(scan_errors),
        "findings": findings[:12],
        "summary": summary,
        "score": intel.get("score"),
        "finalUrl": intel.get("finalUrl") or normalized,
        "redirects": intel.get("redirects") or [],
        "domainAgeDays": intel.get("domainAgeDays"),
        "official": intel.get("official"),
    }


# Findings that mean the visitor is at risk right now (kept at their severity in a link check).
_VISITOR_RISK_TITLES = {
    "Weak TLS protocol",
    "TLS certificate expired",
    "TLS certificate not trusted",
}
# Findings that only mean the check itself didn't get an answer.
_LINK_SCAN_ERRORS = {"TLS check inconclusive", "Site unreachable over HTTPS"}
