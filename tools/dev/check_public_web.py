"""Check deployed public pages and indexing files without an account."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

LOCALES = {"en": "/", "hi": "/hi", "es": "/es", "de": "/de", "fr": "/fr", "ja": "/ja", "nl": "/nl"}
LANDING_PAGES = (*LOCALES.values(), "/ai-voice-assistant", "/hindi-voice-assistant")
HTML_PAGES = (*LANDING_PAGES, "/pricing", "/download", "/upgrade")
ADMIN_PAGES = ("/admin/founders", "/admin/bugs")
INDEX_FILES = ("/sitemap.xml", "/robots.txt", "/llms.txt")
SITEMAP_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
XHTML_LINK = "{http://www.w3.org/1999/xhtml}link"


def fetch(base, path):
    request = Request(base + path, headers={"User-Agent": "KalkiPublicCheck/1.0"})
    try:
        with urlopen(request, timeout=12) as response:
            body = response.read(512_000).decode("utf-8", errors="replace") if path in (*INDEX_FILES, *ADMIN_PAGES) else ""
            return response.status, body, response.headers
    except HTTPError as error:
        return error.code, "", error.headers
    except (URLError, TimeoutError) as error:
        return None, str(error), {}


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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="https://www.getkalki.xyz", help="Public site or staging origin.")
    parser.add_argument("--canonical-url", default="https://www.getkalki.xyz", help="Canonical origin in the sitemap.")
    args = parser.parse_args()
    return check(args.base_url.rstrip("/"), args.canonical_url.rstrip("/"))


if __name__ == "__main__":
    raise SystemExit(main())
