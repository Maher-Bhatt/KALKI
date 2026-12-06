"""Deep scan and the attack-surface brief: graded, readable, and they catch real problems."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import tempfile  # noqa: E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import cybertools  # noqa: E402
import deepscan  # noqa: E402


def test_library_banners_flag_old_versions_only():
    res = [("https://x.com/a.js", "application/javascript", 200, "/*! jQuery v1.12.4 | (c) jQuery Foundation */"),
           ("https://x.com/b.js", "application/javascript", 200, "/*! jQuery v3.7.1 | (c) OpenJS */"),
           ("https://x.com/c.js", "application/javascript", 200, "/*!\n * Bootstrap v3.3.7 (http://getbootstrap.com)")]
    titles = [f["title"] for f in deepscan.library_banners(res)]
    assert titles == ["Outdated jQuery 1.12.4", "Outdated Bootstrap 3.3.7"]


def test_downloadable_source_map_is_reported():
    js = "console.log(1)\n//# sourceMappingURL=app.js.map\n"
    with mock.patch.object(deepscan.webscan, "_request", return_value=(200, {}, '{"version":3,"sources":["a.ts"]}', "")):
        out = deepscan.source_map_findings([("https://x.com/app.js", "application/javascript", 200, js)])
    assert out and out[0]["title"] == "Source maps are public"


def test_deep_report_is_graded():
    findings = [{"severity": "MEDIUM", "title": "Missing Content-Security-Policy", "detail": "d", "fix": "f"}]
    with mock.patch.object(deepscan, "SCANS_DIR", tempfile.mkdtemp()):
        path = deepscan._write_report("x.com", "https://x.com", findings, {"MEDIUM": 1}, None, 12, 94, "A")
    text = open(path, encoding="utf-8").read()
    assert "KALKI DEEP SCAN REPORT" in text and "Grade   : A" in text and "12 loaded files" in text


def test_surface_brief_reads_like_a_report():
    r = {"host": "x.com", "ip": "1.2.3.4", "score": 72, "grade": "C", "generated_at": "now",
         "open_ports": [22, 6379], "port_findings": [{"port": 6379, "risk": "Redis exposed; never leave it public."}],
         "tls": {"issuer": ((("organizationName", "Let's Encrypt"),),), "expires_in_days": 40, "tls_version": "TLSv1.3"},
         "header_findings": {"missing": [{"header": "content-security-policy"}], "exposed": []},
         "dns_records": {"findings": ["DMARC is monitor-only (p=none)."]}, "technology": [{"name": "Next.js"}],
         "remediation": ["Review port 6379: Redis exposed; never leave it public."]}
    text = cybertools.render_attack_surface(r)
    assert "Grade   : C" in text and "RISK: Redis" in text and "Let's Encrypt" in text and "DMARC" in text
    assert "{" not in text  # no raw JSON
    assert cybertools.grade_for(100) == "A+" and cybertools.grade_for(40) == "F"
