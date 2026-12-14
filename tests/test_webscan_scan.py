"""The 'scan <domain>' scanner: real issues found, catch-all pages ignored, graded, never online in tests."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import tempfile  # noqa: E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import webscan  # noqa: E402

HOME = ('<html><head><script src="https://cdn.example.net/jquery-1.12.4.min.js"></script></head>'
        '<body><a href="/about">About</a></body></html>')


def fake_site(pages, catch_all=None, headers=None):
    """A fake _request: pages maps path -> (status, body, headers); everything else is a 404
    (or the catch-all page, like a single-page app)."""
    def req(url, method="GET", timeout=6, headers_in=None, **kw):
        import urllib.parse as up
        p = up.urlparse(url)
        path = p.path or "/"
        if p.scheme == "http":
            return (301, {}, "", "https://" + p.netloc + path)
        if path in pages:
            st, body, hd = pages[path]
            return (st, hd, body, url)
        if catch_all is not None:
            return (200, {}, catch_all, url)
        return (404, {}, "not found", url)
    return req


def run(pages, catch_all=None):
    import config
    with mock.patch.object(config, "SECURITY_LABS_ENABLED", True, create=True), \
            mock.patch.object(config, "VERIFIED_SCAN_DOMAINS", ["example.com"], create=True), \
            mock.patch.object(webscan, "_request", side_effect=fake_site(pages, catch_all)), \
            mock.patch.object(webscan, "check_tls", return_value=[]), \
            mock.patch.object(webscan, "_no_redirect_location", return_value=""), \
            mock.patch.object(webscan, "SCANS_DIR", tempfile.mkdtemp()):
        return webscan.scan("example.com")


GOOD_HEADERS = {
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
    "Content-Security-Policy": "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=()",
    "Set-Cookie": "session=abc; Secure; HttpOnly; SameSite=Lax",
}


def test_hardened_site_gets_a_good_grade():
    r = run({"/": (200, "<html><body>hi</body></html>", GOOD_HEADERS),
             "/.well-known/security.txt": (200, "Contact: mailto:x@example.com", {})})
    assert r["grade"] in ("A+", "A"), r["findings"]
    assert not [f for f in r["findings"] if f["severity"] in ("CRITICAL", "HIGH", "MEDIUM")]


def test_leaked_env_and_old_jquery_are_found_and_fail():
    r = run({"/": (200, HOME, {}),
             "/.env": (200, "APP_KEY=base64:abc\nDB_PASSWORD=hunter2\n", {})})
    titles = {f["title"]: f for f in r["findings"]}
    assert titles["Exposed .env file"]["severity"] == "CRITICAL"
    assert "Outdated jQuery 1.12.4" in titles
    assert "Third-party scripts without Subresource Integrity" in titles
    assert r["grade"] == "F"
    report = open(r["report_path"], encoding="utf-8").read()
    assert "FIX THESE FIRST" in report and "Grade   : F" in report


def test_catch_all_site_does_not_light_up_every_path():
    # A single-page app answers 200 with its shell for every path.
    shell = "<html><body><div id=root></div>APP_NAME=x</body></html>"
    r = run({"/": (200, shell, GOOD_HEADERS)}, catch_all=shell)
    assert not [f for f in r["findings"] if f["title"].startswith("Exposed")], r["findings"]


def test_cookie_checks_are_per_cookie_and_skip_analytics():
    out = webscan.check_cookies("_ga=1; Secure; SameSite=Lax\nsessionid=2; Secure; SameSite=Lax", "https")
    titles = [f["title"] for f in out]
    assert titles == ["Session cookie readable by scripts"]
    assert "sessionid" in out[0]["detail"] and "_ga" not in out[0]["detail"]


def test_weak_csp_is_called_out():
    titles = [f["title"] for f in webscan.check_csp_quality("script-src 'self' 'unsafe-inline' *")]
    assert "CSP allows inline scripts" in titles and "CSP allows scripts from anywhere" in titles
    assert webscan.check_csp_quality("default-src 'self'; object-src 'none'; base-uri 'self'") == []


def test_cors_reflection_with_credentials_is_high():
    def req(url, method="GET", timeout=6, headers=None):
        return (200, {"Access-Control-Allow-Origin": (headers or {}).get("Origin", ""),
                      "Access-Control-Allow-Credentials": "true"}, "", url)
    with mock.patch.object(webscan, "_request", side_effect=req):
        out = webscan.check_cors_reflection("https://example.com")
    assert out and out[0]["severity"] == "HIGH"


def test_grade_scale():
    assert webscan.score_findings([]) == (100, "A+")
    assert webscan.score_findings([{"severity": "CRITICAL"}])[1] == "F"
    assert webscan.score_findings([{"severity": "HIGH"}])[1] == "D"
    assert webscan.score_findings([{"severity": "LOW"}] * 3)[1] in ("A+", "A")


def test_speech_says_the_grade():
    s = webscan.summarize_for_speech({"host": "example.com", "grade": "C", "score": 70,
                                      "counts": {"MEDIUM": 2}, "findings": [
                                          {"severity": "MEDIUM", "title": "Missing Content-Security-Policy"}]}, "Sir")
    assert "gets a C" in s and "Missing Content-Security-Policy" in s


def test_firewall_challenge_is_reported_not_graded():
    import config
    def req(url, method="GET", timeout=6, headers=None):
        return (403, {"X-Vercel-Mitigated": "challenge"}, "<title>Vercel Security Checkpoint</title>", url)
    with mock.patch.object(config, "SECURITY_LABS_ENABLED", True, create=True), \
            mock.patch.object(config, "VERIFIED_SCAN_DOMAINS", ["example.com"], create=True), \
            mock.patch.object(webscan, "_request", side_effect=req):
        r = webscan.scan("example.com")
    assert r["blocked"] == "Vercel's firewall" and "grade" not in r
    assert "bot check" in webscan.summarize_for_speech(r, "Sir")
    assert webscan.firewall_challenge(200, {}, "<html>hello</html>") == ""


def test_external_scanning_blocked_by_default_and_allows_owned_hosts():
    import config
    import cybertools
    import deepscan
    import shodan_mod

    with mock.patch.object(config, "SECURITY_LABS_ENABLED", False, create=True), \
            mock.patch.object(config, "VERIFIED_SCAN_DOMAINS", ["example.com"], create=True):
        # Even if domain is listed, Security Labs off blocks external targets
        ws = webscan.scan("https://example.com")
        ds = deepscan.deep_scan("https://example.com")
        sf = cybertools.attack_surface_brief("example.com")
        sd = cybertools.subdomain_enum("example.com")
        ps = cybertools.port_scan("example.com", ports=[80])
        sh = shodan_mod.scan_ip("8.8.8.8")
        assert ws.get("blocked") == "unverified_target" and "disabled" in ws.get("error", "").lower()
        assert ds.get("blocked") == "unverified_target"
        assert sf.get("blocked") == "unverified_target"
        assert sd.get("blocked") == "unverified_target"
        assert ps == []
        assert "disabled" in sh.lower()

        # Loopback targets stay allowed for local diagnostics
        assert cybertools.authorize_scan_target("127.0.0.1")[0] is True
        assert cybertools.authorize_scan_target("http://localhost:8888")[0] is True

    # Even with Labs enabled, link-local / cloud metadata IPs stay blocked
    with mock.patch.object(config, "SECURITY_LABS_ENABLED", True, create=True), \
            mock.patch.object(config, "VERIFIED_SCAN_DOMAINS", ["169.254.169.254", "*.owned.test"], create=True), \
            mock.patch.object(config, "VERIFIED_SCAN_TXT_TOKEN", "", create=True):
        assert cybertools.authorize_scan_target("169.254.169.254")[0] is False
        assert cybertools.authorize_scan_target("stranger.org")[0] is False
        assert cybertools.authorize_scan_target("api.owned.test")[0] is True

    with mock.patch.object(config, "SECURITY_LABS_ENABLED", True, create=True), \
            mock.patch.object(config, "VERIFIED_SCAN_DOMAINS", [], create=True), \
            mock.patch.object(config, "VERIFIED_SCAN_TXT_TOKEN", "tok123", create=True), \
            mock.patch.object(cybertools, "verify_dns_txt_ownership", return_value=True) as mock_dns:
        assert cybertools.authorize_scan_target("https://dns-verified.example")[0] is True
        mock_dns.assert_called_once_with("dns-verified.example", "tok123")
