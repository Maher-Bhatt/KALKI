"""Check deployed public pages and indexing files without an account."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

LOCALES = {"en": "/", "hi": "/hi", "es": "/es", "de": "/de", "fr": "/fr", "ja": "/ja", "nl": "/nl"}
LANDING_PAGES = (*LOCALES.values(), "/ai-voice-assistant", "/hindi-voice-assistant")
HTML_PAGES = (*LANDING_PAGES, "/pricing", "/download", "/faq", "/upgrade")
COPY_PAGES = ("/download", "/faq")
ADMIN_PAGES = ("/admin/founders", "/admin/bugs")
INDEX_FILES = ("/sitemap.xml", "/robots.txt", "/llms.txt")
SITEMAP_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
XHTML_LINK = "{http://www.w3.org/1999/xhtml}link"


def fetch(base, path):
    request = Request(base + path, headers={"User-Agent": "KalkiPublicCheck/1.0"})
    try:
        with urlopen(request, timeout=12) as response:
            body = response.read(512_000).decode("utf-8", errors="replace") if path in (*INDEX_FILES, *ADMIN_PAGES, *COPY_PAGES) else ""
            return response.status, body, response.headers
    except HTTPError as error:
        return error.code, "", error.headers
    except (URLError, TimeoutError) as error:
        return None, str(error), {}


class MainContent(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.in_main = False
        self.skip_text = False
        self.links = []
        self.parts = []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        if tag == "main":
            self.in_main = True
        elif tag in ("script", "style"):
            self.skip_text = True
        elif tag == "a" and self.in_main:
            self.links.append(urlsplit(dict(attrs).get("href") or ""))

    def handle_endtag(self, tag):
        if tag == "main":
            self.in_main = False
        elif tag in ("script", "style"):
            self.skip_text = False

    def handle_data(self, data):
        if self.in_main and not self.skip_text:
            self.parts.append(data)


def check_download_copy(download, faq):
    problems = []
    if download is not None:
        content = MainContent(download)
        destinations = []
        for url in content.links:
            path = url.path.rstrip("/").lower()
            if url.scheme == "https" and url.hostname == "apps.microsoft.com" and path.endswith("/9p6hjpqzbgfq"):
                destinations.append("store")
            elif url.scheme == "https" and url.hostname == "github.com" and path.startswith("/maher-bhatt/kalki/releases/"):
                destinations.append("installer")
            elif path == "/download/windows" and (
                (not url.netloc and not url.scheme)
                or (url.scheme == "https" and url.hostname in {"www.getkalki.xyz", "getkalki.xyz"})
            ):
                destinations.append("installer")
        if "store" not in destinations:
            problems.append("/download: missing the KALKI Microsoft Store listing")
        if "installer" not in destinations:
            problems.append("/download: missing a direct Windows installer option")
        elif destinations[0] != "store" and "store" in destinations:
            problems.append("/download: expected the Microsoft Store action before direct Windows installers")
        if "smartscreen" not in "".join(content.parts).lower():
            problems.append("/download: expected a SmartScreen note")
    if faq is not None:
        copy = " ".join("".join(MainContent(faq).parts).lower().split())
        if "source-available" not in copy or "proprietary eula" not in copy:
            problems.append("/faq: expected source-available and proprietary EULA wording")
    return problems


def check(base, canonical):
    paths = (*HTML_PAGES, *INDEX_FILES, *ADMIN_PAGES)
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = dict(zip(paths, pool.map(lambda path: fetch(base, path), paths), strict=True))
    problems = []
    for path, (status, body, headers) in results.items():
        print(f"{path} {status if status is not None else body}")
        if path in ADMIN_PAGES:
            if status != 404 and not (status == 200 and "Sign in to open the admin console" in body):
                problems.append(f"{path}: expected a signed-out notice or HTTP 404")
            if status == 200:
                cache = {item.strip().lower() for item in headers.get("Cache-Control", "").split(",")}
                robots = {item.strip().lower() for item in headers.get("X-Robots-Tag", "").split(",")}
                if not {"private", "no-store"} <= cache or not {"noindex", "nofollow"} <= robots:
                    problems.append(f"{path}: expected private, non-cacheable and non-indexable responses")
        elif status != 200:
            problems.append(f"{path}: expected HTTP 200")

    problems.extend(check_download_copy(*(results[path][1] if results[path][0] == 200 else None for path in COPY_PAGES)))

    if results["/sitemap.xml"][0] == 200:
        try:
            root = ElementTree.fromstring(results["/sitemap.xml"][1])
            entries = {entry.findtext(f"{SITEMAP_NS}loc"): entry for entry in root.findall(f"{SITEMAP_NS}url")}
            locations = {urlsplit(url).path for url in entries if url}
            missing = [canonical + path for path in LANDING_PAGES if canonical + path not in entries]
            if missing:
                problems.append("Missing sitemap URLs: " + ", ".join(missing))
            if any(path == "/admin" or path.startswith("/admin/") for path in locations):
                problems.append("The sitemap contains an admin URL.")
            expected = {(language, canonical + path) for language, path in LOCALES.items()}
            for path in LOCALES.values():
                entry = entries.get(canonical + path)
                if entry is not None:
                    alternates = {(link.get("hreflang"), link.get("href")) for link in entry.findall(XHTML_LINK)
                                  if link.get("rel") == "alternate"}
                    if expected - alternates:
                        problems.append(f"{path}: incomplete canonical hreflang links in sitemap")
        except ElementTree.ParseError as error:
            problems.append(f"Invalid sitemap XML: {error}")

    if results["/robots.txt"][0] == 200 and f"Sitemap: {canonical}/sitemap.xml" not in results["/robots.txt"][1].splitlines():
        problems.append("robots.txt does not advertise the canonical sitemap.")
    if results["/llms.txt"][0] == 200 and not results["/llms.txt"][1].lstrip().startswith("# KALKI"):
        problems.append("llms.txt does not start with the KALKI heading.")
    for problem in problems:
        print(problem)
    return int(bool(problems))


def check_build(web: Path) -> int:
    """Check the actual prerendered pages before a deployment, without Clerk or live traffic."""
    pages = web / ".next" / "server" / "app"
    download = (pages / "download.html").read_text(encoding="utf-8")
    faq = (pages / "faq.html").read_text(encoding="utf-8")
    problems = check_download_copy(download, faq)

    # Public copy stays on the site's stable version during desktop prereleases.
    site = (web / "lib" / "site.ts").read_text(encoding="utf-8")
    match = re.search(r'^\s*version:\s*"([^"]+)"', site, re.MULTILINE)
    if not match:
        raise ValueError("Missing web/lib/site.ts version")
    expected = match.group(1)
    text = " ".join(MainContent(download).parts)
    for label, pattern in [
        ("version heading", r"Download\s*·\s*version\s+([^\s]+)"),
        ("release card", r"Latest release\s+KALKI\s+([^\s]+)"),
        ("installer filename", r"KALKI-\s*([^\s]+?)\s*-win-x64\.exe"),
    ]:
        versions = re.findall(pattern, text)
        if not versions or any(version != expected for version in versions):
            problems.append(f"/download: expected {expected} in the {label}, found {versions}")
    for problem in problems:
        print(problem)
    if not problems:
        print(f"Built download and FAQ passed Store order, SmartScreen, licensing and version {expected}.")
    return int(bool(problems))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--build", type=Path, metavar="WEB_DIR", help="Check a Next.js production build offline.")
    source.add_argument("--base-url", default="https://www.getkalki.xyz", help="Public site or staging origin.")
    parser.add_argument("--canonical-url", default="https://www.getkalki.xyz", help="Canonical origin in the sitemap.")
    args = parser.parse_args()
    if args.build is not None:
        try:
            return check_build(args.build)
        except (OSError, ValueError) as exc:
            parser.exit(1, f"Built website verification failed: {exc}\n")
    return check(args.base_url.rstrip("/"), args.canonical_url.rstrip("/"))


if __name__ == "__main__":
    raise SystemExit(main())
