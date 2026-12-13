"""Fingerprint the built sitemap, then notify IndexNow only after Pages deploys."""
import hashlib
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.request import Request, urlopen

HOST = "beanzen.ru"
KEY = "bf748c67b2f4ab8cb4d8b034e8da3a91"  # Public proof of ownership served at /<key>.txt
ROOT = f"https://{HOST}/"


def page_path(url):
    path = url.removeprefix(ROOT)
    if not url.startswith(ROOT) or not re.fullmatch(r"(?:[a-z0-9-]+/)*", path):
        raise ValueError(f"Unexpected sitemap URL: {url}")
    return path + "index.html"


def fingerprint(site):
    if (site / f"{KEY}.txt").read_text().strip() != KEY:
        raise ValueError("Invalid IndexNow verification file")
    pages = {}
    for entry in ET.parse(site / "sitemap.xml").findall("{*}url/{*}loc"):
        html = (site / page_path(entry.text)).read_bytes()
        pages[entry.text] = hashlib.sha256(html).hexdigest()
    if not pages:
        raise ValueError("Empty sitemap")
    return pages


def notify(current, cache):
    previous = json.loads(cache.read_text()) if cache.exists() else {}
    urls = sorted(url for url in previous.keys() | current.keys()
                  if previous.get(url) != current.get(url))
    if not urls:
        print("No changes to index.")
        return
    for url in urls:
        page_path(url)
    payload = {"host": HOST, "key": KEY, "urlList": urls}
    request = Request("https://api.indexnow.org/indexnow", data=json.dumps(payload).encode(),
                      headers={"Content-Type": "application/json; charset=utf-8"})
    with urlopen(request, timeout=30) as response:
        if response.status not in (200, 202):
            raise RuntimeError(f"Unexpected IndexNow response: {response.status}")
        print(f"IndexNow HTTP {response.status} for {len(urls)} URL(s)")
    cache.write_text(json.dumps(current))


if __name__ == "__main__":
    if len(sys.argv) == 2:
        print("pages=" + json.dumps(fingerprint(Path(sys.argv[1]))))
    else:
        notify(json.loads(os.environ["PAGE_HASHES"]), Path(".indexnow.json"))
