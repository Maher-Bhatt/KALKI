"""Link checks catch real phishing tricks, stay quiet on real sites, and never need the network in tests."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import datetime as dt  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import link_intel as li  # noqa: E402

NOW = dt.datetime(2026, 12, 6, tzinfo=dt.timezone.utc)


def page(body="", status=200, headers=None):
    return lambda url: (status, headers or {}, body)


def old(_url):
    return {"events": [{"eventAction": "registration", "eventDate": "2004-01-01T00:00:00Z"}]}


def new(_url):
    return {"events": [{"eventAction": "registration", "eventDate": "2026-12-01T00:00:00Z"}]}


def test_registrable_domain():
    assert li.registrable("mail.paypal.com.evil.xyz") == "evil.xyz"
    assert li.registrable("onlinesbi.sbi.co.in") == "sbi.co.in"
    assert li.registrable("www.google.com") == "google.com"


def test_lookalikes_are_caught():
    for host in ("paypa1.com", "g00gle.com", "rnicrosoft.com", "paypal-secure-login.com", "amaz0n.in",
                 "netfllx.com", "paypal.com.account-verify.xyz", "instagram-support.help"):
        assert li.lookalike(host), host


def test_real_and_unrelated_sites_are_not_lookalikes():
    for host in ("www.paypal.com", "accounts.google.com", "login.microsoftonline.com", "github.com", "getkalki.xyz",
                 "example.com", "wikipedia.org", "stackoverflow.com", "applebees.com", "steamboat.org"):
        assert li.lookalike(host) is None, host


def test_phishing_link_is_unsafe():
    html = '<title>PayPal: Log in</title><form action="https://collect.evil.ru/p.php"><input type="password"></form>'
    r = li.inspect("https://paypal-verify-account.top/login", fetch=page(html), fetch_json=new, now=NOW)
    assert r["risk"] == "unsafe"
    titles = " ".join(s["title"] for s in r["signals"])
    assert "Pretends to be a known brand" in titles and "Password sent to another site" in titles and "Brand-new" in titles


def test_real_site_is_safe():
    r = li.inspect("https://www.google.com", fetch=page("<title>Google</title>"), fetch_json=old, now=NOW)
    assert r["risk"] == "safe" and r["official"] == "google"


def test_shortener_followed_to_final_site():
    hops = {"https://bit.ly/x": (301, {"location": "https://g00gle-login.xyz/"}, ""),
            "https://g00gle-login.xyz/": (200, {}, "<title>Google</title><input type=password>")}
    r = li.inspect("https://bit.ly/x", fetch=lambda u: hops[u], fetch_json=new, now=NOW)
    assert r["finalUrl"] == "https://g00gle-login.xyz/" and r["risk"] == "unsafe"


def test_network_failure_is_not_an_alarm():
    def boom(_u):
        raise OSError("offline")
    r = li.inspect("https://example.com", fetch=boom, fetch_json=lambda u: (_ for _ in ()).throw(OSError()), now=NOW)
    assert r["risk"] == "safe"
