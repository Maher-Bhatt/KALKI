"""Shield link check (v2.1): visitor risk only, no allowlist, scan errors are not threats."""
import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401  Before anything from the app: a throwaway profile.

import unittest  # noqa: E402
from unittest import mock  # noqa: E402

_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "app"))
import webscan  # noqa: E402

F = webscan._finding
OWNER_NOTES = [
    F("HIGH", "Missing HSTS header", "", ""),
    F("MEDIUM", "Missing Content-Security-Policy", "", ""),
    F("MEDIUM", "Missing X-Frame-Options", "", ""),
    F("MEDIUM", "Cookie without Secure flag", "", ""),
]


def run(url, tls, headers):
    with mock.patch.object(webscan, "check_tls", return_value=tls), \
            mock.patch.object(webscan, "check_headers", return_value=(headers, None, None)):
        return webscan.check_link_safety(url)


class LinkSafety(unittest.TestCase):
    def test_big_site_with_missing_headers_is_safe(self):
        # microsoft.com in v2.0: "unsafe" because of missing HSTS/CSP on the first response.
        r = run("microsoft.com", [], OWNER_NOTES)
        self.assertEqual(r["risk"], "safe")
        self.assertTrue(all(f["severity"] == "INFO" for f in r["findings"]))

    def test_certificate_renewing_soon_is_safe(self):
        # instagram.com in v2.0: Meta's short-lived certificate was "expiring soon" -> caution.
        r = run("https://www.instagram.com/", [F("MEDIUM", "TLS certificate expiring soon", "", "")], [])
        self.assertEqual(r["risk"], "safe")

    def test_expired_or_untrusted_certificate_is_unsafe(self):
        for title in ("TLS certificate expired", "TLS certificate not trusted", "Weak TLS protocol"):
            r = run("https://bad.example", [F("HIGH", title, "", "")], [])
            self.assertEqual(r["risk"], "unsafe", title)

    def test_unreachable_is_unknown_not_threat(self):
        r = run("https://offline.example", [F("INFO", "TLS check inconclusive", "", "")],
                [F("INFO", "Site unreachable over HTTPS", "", "")])
        self.assertEqual(r["risk"], "unknown")
        self.assertTrue(r["scanError"])

    def test_url_shape_signals_still_flag(self):
        self.assertEqual(run("http://plain.example", [], [])["risk"], "unsafe")
        self.assertEqual(run("https://xn--80ak6aa92e.com", [], [])["risk"], "unsafe")
        self.assertEqual(run("https://10.0.0.5/login", [], [])["risk"], "caution")

    def test_hostname_parsing(self):
        for raw, host in [("instagram.com", "instagram.com"), ("  HTTPS://WWW.Microsoft.com/en-in  ", "www.microsoft.com"),
                          ("https://user:pw@example.com:8443/x", "example.com")]:
            self.assertEqual(run(raw, [], [])["host"], host)


if __name__ == "__main__":
    unittest.main()
