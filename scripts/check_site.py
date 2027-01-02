#!/usr/bin/env python3
"""Check generated public pages, search metadata and internal navigation."""
import argparse
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit


class Document(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.ids, self.links, self.images = set(), [], []
        self.lang, self.h1 = "", 0
        self.title, self.in_title = "", False
        self.description, self.noindex = "", False
        self.canonicals, self.alternates = [], []
        self.nav_links, self.nav = {}, None
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        if tag == "html":
            self.lang = attrs.get("lang", "")
        if tag == "h1":
            self.h1 += 1
        if tag == "nav":
            if attrs.get("id") == "audience-nav" or attrs.get("class") in ("appResources", "footerLinks", "brewTools"):
                self.nav = attrs.get("id") or attrs["class"]
                self.nav_links[self.nav] = []
        if tag == "a" and self.nav and "href" in attrs:
            self.nav_links[self.nav].append((attrs["href"], attrs.get("aria-current")))
        if tag == "title":
            self.in_title = True
        if tag == "meta":
            name = attrs.get("name", "").lower()
            content = attrs.get("content", "")
            if name == "description":
                self.description = content.strip()
            if name in ("robots", "googlebot", "yandex") and "noindex" in re.findall(r"[\w-]+", content.lower()):
                self.noindex = True
        if tag in ("a", "link") and "href" in attrs:
            self.links.append(attrs["href"])
        if tag in ("img", "script") and "src" in attrs:
            self.links.append(attrs["src"])
        if tag == "img":
            self.images.append(attrs)
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonicals.append(attrs.get("href", ""))
        if tag == "link" and attrs.get("rel") == "alternate" and "hreflang" in attrs:
            self.alternates.append((attrs["hreflang"], attrs.get("href", "")))

    def handle_endtag(self, tag):
        if tag == "nav":
            self.nav = None
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", nargs="?", default="_site")
    parser.add_argument("--baseurl", default="")
    args = parser.parse_args()
    root = Path(args.directory).resolve()
    base = args.baseurl.rstrip("/")
    site_url = "https://beanzen.ru" + base
    errors = []
    source = Path(__file__).resolve().parents[1]
    locales = json.loads((source / "_data/languages.json").read_text())
    locale_codes = {locale["code"] for locale in locales}
    documents = {}
    screens = json.loads((source / "_data/screens.json").read_text())
    screens_by_id = {screen["id"]: screen for screen in screens}
    workflow_steps = ("scan-result", "recipe-guidance", "brew")

    app_store = "https://apps.apple.com/app/id6843057649"

    def check(condition, message):
        if not condition:
            errors.append(message)

    def screen_path(screen, lang):
        return screen[lang].get("path", screen["path"])

    for path in sorted(root.rglob("*.html")):
        text = path.read_text()
        relative = path.relative_to(root).as_posix()
        document = Document(text)
        documents[relative] = document
        check(document.lang in locale_codes or relative == "404.html", f"{relative}: missing supported html language")
        check(document.h1 == 1 and document.title.strip(), f"{relative}: expected one h1 and a title")
        expected_canonical = site_url + "/" + relative.removesuffix("index.html")
        check(document.canonicals == [expected_canonical], f"{relative}: expected canonical {expected_canonical}")
        check(not re.search(r"example\.org|1234793120|emil\.baehr@gmail|yourscreenshot|\{\{|\{%", text),
              f"{relative}: unresolved template or starter content")
        for image in document.images:
            check("alt" in image, f"{relative}: missing image alternative")
        check("mailto:hello@beanzen.ru" in text, f"{relative}: no public contact")
        check("analytics-consent" in document.ids
              and document.links.count(f"{base}/assets/js/analytics-consent.js") == 1,
              f"{relative}: expected one analytics consent module")
        check("mc.yandex.ru/" not in text, f"{relative}: Metrica must load through consent only")

    comparison = "compare/beanconqueror/"
    tools = ("recipes/", "water-calculator/", "grind-calculator/")
    required = (*tools, "", "features/", "scales/", "guide/", "support/", "recipe-builder/", comparison, "translations/", "privacy/", "delete-data/", "terms/", "cafes/", "roasters/", "roasters/profile-builder/", "roasters/developers/", "developers/")
    translation_asset = "assets/translations/catalog.json"
    translation_path = root / translation_asset
    check(translation_path.is_file(), "Missing application translation snapshot")
    if translation_path.is_file():
        translation_catalog = json.loads(translation_path.read_text(encoding="utf-8"))
        groups = set(translation_catalog["screens"])
        rows = translation_catalog["entries"]
        keys = {(row["catalog"], row["key"]) for row in rows}
        check(len(rows) == len(keys) and bool(rows), "Translation snapshot has missing or duplicate keys")
        for row in rows:
            check(bool(row["screens"]) and set(row["screens"]) <= groups
                  and translation_catalog["sourceLanguage"] in row["texts"],
                  f"Translation snapshot is missing context or source text for {row['key']}")
    demo = json.loads((source / "_data/roaster_inline_example.json").read_text())
    guide_recipes = [*demo["recipes"], json.loads((source / "_data/drip_bag.json").read_text())]
    expected_sitemap = {}
    seen_titles, seen_descriptions = set(), set()
    for locale in locales:
        lang = locale["code"]
        prefix = locale["prefix"].strip("/")
        prefix = prefix + "/" if prefix else ""
        for route in required:
            relative = prefix + route + "index.html"
            check(relative in documents, f"Missing public page: {relative}")
            if relative not in documents:
                continue
            document = documents[relative]
            check(document.lang == lang, f"{relative}: wrong language")
            check(not document.noindex, f"{relative}: unexpected noindex")
            title = (lang, " ".join(document.title.casefold().split()))
            description = (lang, " ".join(document.description.casefold().split()))
            check(title not in seen_titles, f"{relative}: duplicate title in {lang}")
            check(bool(description[1]), f"{relative}: missing description")
            check(description not in seen_descriptions, f"{relative}: duplicate description in {lang}")
            seen_titles.add(title)
            seen_descriptions.add(description)
            alternates = {other["code"]: site_url + other["prefix"] + "/" + route for other in locales}
            expected_sitemap[site_url + "/" + prefix + route] = alternates
            expected_html = {**alternates, "x-default": alternates["en"]}
            check(Counter(document.alternates) == Counter(expected_html.items()), f"{relative}: invalid hreflang links")
            text = (root / relative).read_text()
            audience_routes = ("", "cafes/", "roasters/", "developers/")
            active_audience = route if route in audience_routes else None
            app_resources = ("features/", "scales/", "guide/", "support/")
            if route in app_resources or route in ("translations/", "recipe-builder/", comparison, *tools):
                active_audience = ""
            elif route.startswith("roasters/"):
                active_audience = "roasters/"
            expected_audience_links = [
                (f"{base}/{prefix}{target}", ("page" if route == target else "location") if active_audience == target else None)
                for target in audience_routes
            ]
            check(document.nav_links.get("audience-nav") == expected_audience_links,
                  f"{relative}: expected four localized audience links and the matching active section")
            expected_resources = [
                (f"{base}/{prefix}{target}", "page" if route == target else None)
                for target in app_resources
            ] if route in ("", "recipe-builder/", comparison, *tools) or route in app_resources else None
            check(document.nav_links.get("appResources") == expected_resources,
                  f"{relative}: incorrect app resources navigation")
            check((f"{base}/{prefix}support/", None) in document.nav_links.get("footerLinks", []),
                  f"{relative}: missing direct support link")
            check((f"{base}/{prefix}translations/", None) in document.nav_links.get("footerLinks", []),
                  f"{relative}: missing localized translation link")
            if route == "":
                check("brewTools" not in document.nav_links, f"{relative}: unexpected tool navigation on home")
            if route in ("features/", *tools):
                for tool in tools:
                    check(f"{base}/{prefix}{tool}" in document.links, f"{relative}: missing localized link to {tool}")
            if route in tools:
                main_content = text.partition('<main ')[2].partition('</main>')[0]
                check(not re.search(r"<(?:input|select|button|form|output|script)\b", main_content, re.I),
                      f"{relative}: keep app feature descriptions readable without interactive controls")
            if route in ("recipes/", "grind-calculator/"):
                examples = ("recipe-wait",) if route == "recipes/" else ("recipe-grind", "grind-converter")
                for key in examples:
                    screen = screens_by_id[key]
                    localized = screen[lang]
                    src = f"{base}/" + screen_path(screen, lang)
                    check(src in document.links and any(img.get("src") == src and img.get("alt") == localized["alt"]
                                                        for img in document.images),
                          f"{relative}: missing linked, localized screenshot {key}")
                check(f"{base}/{prefix}guide/#recipes" in document.links, f"{relative}: missing sample recipes")
            if route == "translations/":
                check({"translation-copy", "translation-language", "translation-screen", "translation-search",
                       "translation-results", "translation-draft-title", "translation-proposal"} <= document.ids,
                      f"{relative}: missing translation controls")
                check(f"{base}/assets/js/translations.mjs" in document.links
                      and f'data-src="{base}/{translation_asset}"' in text,
                      f"{relative}: missing translation script or snapshot")
            if route in ("developers/", "roasters/", "roasters/developers/"):
                schema_suffix = ".ru" if lang == "ru" else ""
                check(not re.search(r"\b0\.[56]\b", unescape(re.sub(r"<[^>]+>", "", text))),
                      f"{relative}: instructions must use the current schema")
            if route == "developers/":
                check({"format", "converter", "sources", "profile-converter-form", "profile-converter-copy"}
                      <= document.ids, f"{relative}: missing developer guide or profile converter")
                for target in (f"assets/roasters/developer/brew-profile-0.8{schema_suffix}.schema.json",
                               "assets/developers/examples/beanzen.json",
                               "assets/developers/examples/filter.json",
                               "assets/developers/examples/brew-history.json",
                               "assets/js/profile-converter-ui.mjs"):
                    check(f"{base}/{target}" in document.links, f"{relative}: missing {target}")
                check(f"{base}/{prefix}developers/#converter" in document.links,
                      f"{relative}: missing shortcut to the profile converter")
            if route == "roasters/":
                # Verify rendered code, not just source fences: raw HTML tags are invisible.
                blocks = re.findall(r"<pre\b[^>]*>(.*?)</pre>", text, re.S)
                code = [unescape(re.sub(r"<[^>]+>", "", block)) for block in blocks]
                check(len(code) == 3, f"{relative}: expected three visible integration examples")
                for snippet in ('<script id="beanzen-brew-profile" type="application/json">',
                                '<link rel="https://beanzen.ru/rel/brew-profile"',
                                'href="https://your-roastery.example/profiles/coffee.json"',
                                'Link: <https://your-roastery.example/profiles/coffee.json>; '
                                'rel="https://beanzen.ru/rel/brew-profile"; type="application/json"'):
                    check(any(snippet in block for block in code),
                          f"{relative}: missing visible code example: {snippet}")
                check(f"{base}/{prefix}roasters/profile-builder/" in document.links,
                      f"{relative}: missing localized profile builder link")
                check(f"{base}/{prefix}roasters/developers/" in document.links,
                      f"{relative}: missing store integration guide link")
                check(f"{base}/{prefix}roasters/developers/#check" in document.links,
                      f"{relative}: missing shortcut to the QR destination checker")
                check('id="beanzen-brew-profile"' not in text
                      and '<link rel="https://beanzen.ru/rel/brew-profile"' not in text,
                      f"{relative}: instructional HTML must not become active markup")
            if route == "roasters/developers/":
                declaration = f'<link rel="https://beanzen.ru/rel/brew-profile" type="application/json" href="{base}/assets/developers/examples/filter.json">'
                check(text.partition("</head>")[0].count(declaration) == 1,
                      f"{relative}: missing the 0.7 filter example declaration")
                check({"start", "agent", "fields", "check", "profile-check-form", "profile-check-copy"} <= document.ids,
                      f"{relative}: missing developer guide or checker elements")
                check(f'data-example="{base}/assets/roasters/developer/coffee-with-recipes.json"' in text,
                      f"{relative}: the browser checker must load the version 0.7 JSON example")
                schema_name = f"brew-profile-0.8{schema_suffix}.schema.json"
                quickstart = f"quickstart{schema_suffix}.md"
                instructions = (root / "assets/roasters/developer" / quickstart).read_text()
                check(schema_name in instructions and '"schemaVersion": "0.8"' in instructions
                      and not re.search(r"\b0\.[56]\b", instructions),
                      f"{quickstart}: use the localized 0.8 schema")
                for target in (schema_name, "mixed-profile-0.8.json", "coffee-with-recipes.json", "recipes-only.json",
                               "recipe-with-preparation.json", quickstart):
                    check(f"{base}/assets/roasters/developer/{target}" in document.links,
                          f"{relative}: missing developer download {target}")
                check(f'{base}/assets/js/profile-check.mjs' in document.links,
                      f"{relative}: browser checker is missing")
            if route in ("roasters/profile-builder/", "recipe-builder/"):
                mode = "recipes" if route == "recipe-builder/" else "coffee"
                check(f'name="profileMode" value="{mode}" checked' in text,
                      f"{relative}: wrong default builder mode")
                check({"profile-form", "profile-snippet", "profile-builder-copy", "profile-builder-catalogs"} <= document.ids,
                      f"{relative}: missing profile builder elements")
                check(any(urlsplit(link).path == f"{base}/assets/js/profile-builder.mjs" for link in document.links),
                      f"{relative}: missing profile builder script")
            if route in ("recipes/", "features/", "privacy/", "support/", "delete-data/"):
                check("fellow-aiden" in document.ids and "Fellow Aiden" in text,
                      f"{relative}: missing Fellow Aiden section")
            if route == "privacy/":
                check("https://fellowproducts.com/policies/privacy-policy" in document.links
                      and f"{base}/{prefix}delete-data/#fellow-aiden" in document.links,
                      f"{relative}: missing Fellow policy or sign-out instructions")
                check("Dmitry Berezkin" in text and "Xiaomi" in text and "GitHub" in text,
                      f"{relative}: missing operator or integration disclosure")
                policy_sections = {"about", "local-data", "integrations", "permissions", "website",
                                   "legal-bases", "retention", "international", "rights", "children", "changes",
                                   "website-analytics", "analytics-settings-controls"}
                check(policy_sections <= document.ids, f"{relative}: missing privacy sections")
                check("Gmail" in text and ("Russia" in text if lang == "en" else "России" in text),
                      f"{relative}: missing support provider or operator country")
            if route == "delete-data/":
                check("RESET" in text and "Android" in text and "iOS" in text,
                      f"{relative}: missing local deletion instructions")
            if route == "cafes/":
                for target in ("guide/#recipes", "roasters/"):
                    check(f"{base}/{prefix}{target}" in document.links,
                          f"{relative}: missing localized café link to {target}")
            if route == comparison:
                check({"compare", "v60", "import", "sources"} <= document.ids,
                      f"{relative}: missing comparison sections")
                for target in ("guide/#recipes", "scales/", "features/#beanconqueror-import"):
                    check(f"{base}/{prefix}{target}" in document.links,
                          f"{relative}: missing localized comparison link to {target}")
            if route == "":
                check(f"{base}/{prefix}{comparison}" in document.links
                      and f"{base}/{prefix}features/#beanconqueror-import" in document.links,
                      f"{relative}: retain the import details and link to the comparison")
                check(document.links.count(app_store) == 1 and "testflight" not in text.lower(),
                      f"{relative}: expected one direct Beanzen installation link to the App Store")
                play = "https://play.google.com/store/apps/details?id=ru.beanzen.app"
                check(document.links.count(play) == 1
                      and "https://github.com/securny/beanzen/releases" not in document.links,
                      f"{relative}: expected one direct Beanzen installation link to Google Play")
                check("android-alpha" not in document.ids and not any(
                    url.startswith(("https://groups.google.com/g/beanzen-alpha", "https://play.google.com/apps/testing/"))
                    for url in document.links), f"{relative}: remove Android testing links")
                install = text.partition('class="installActions">')[2].partition("</div>")[0]
                badges = Document(install)
                expected_links = []
                for store, link in (("app-store", app_store), ("google-play", play)):
                    src = f"{base}/assets/badges/{store}-{lang}.svg"
                    expected_links.extend([link, src])
                    check(any(img.get("src") == src and img.get("alt") for img in badges.images)
                          and (root / f"assets/badges/{store}-{lang}.svg").is_file()
                          and document.links.count(src) == 1,
                          f"{relative}: expected one labelled {store} badge for {lang}")
                check(badges.links == expected_links,
                      f"{relative}: check store badge order and destinations")
                check("brew-image" in document.ids and "assets/share/beanzen-share-espresso.jpg" in text,
                      f"{relative}: missing brew image section or native output")
                workflow_ids = ("brew-workflow", *(f"workflow-{step}" for step in workflow_steps), "brew-image")
                positions = [text.find(f'id="{section}"') for section in workflow_ids]
                check("#brew-workflow" in document.links and -1 not in positions and positions == sorted(positions),
                      f"{relative}: expected linked Scan, Brew and Save & Share stages before the brew image")
                image_paths = {img.get("src") for img in document.images if img.get("alt")}
                for step in workflow_steps:
                    check(f"{base}/{screen_path(screens_by_id[step], lang)}" in image_paths,
                          f"{relative}: missing illustrated workflow step: {step}")
                guidance = json.loads((source / f"_data/locales/{lang}.json").read_text())["recipe_guidance"]
                check(guidance and guidance in text and "roaster-recipes-note" not in document.ids,
                      f"{relative}: expected inline recipe guidance without a footnote")
                check(f"{base}/{prefix}guide/#recipes" in document.links,
                      f"{relative}: missing link to the recipe QR")
                gallery = text.partition('id="app-screens"')[2].partition("</section>")[0]
                expected_gallery = [f"{base}/{screen_path(screen, lang)}" for screen in screens if screen.get("home")]
                check([img.get("src") for img in Document(gallery).images if img.get("alt")] == expected_gallery,
                      f"{relative}: gallery should show the selected native screens in order")
            if route == "features/":
                for feature in json.loads((source / "_data/features.json").read_text())["items"]:
                    check(feature["id"] in document.ids, f"{relative}: feature missing: {feature['id']}")
                check("assets/share/beanzen-share-filter.jpg" in text,
                      f"{relative}: missing filter brew image")
            if route == "guide/":
                check(f"{base}/{prefix}recipe-builder/" in document.links,
                      f"{relative}: missing localized recipe builder link")
                check({"scan", "recipe", "share-image"} <= document.ids,
                      f"{relative}: missing scanning, recipe or image creation guide")
                expected_link = "beanzen://open?url=" + quote(site_url + "/" + prefix + route, safe="")
                check([url for url in document.links if url.startswith("beanzen:")] == [expected_link],
                      f"{relative}: the app link must open this guide in its own language")
                check("recipes" in document.ids and any(
                    img.get("src") == f"{base}/assets/roasters/guide-{lang}.png" and img.get("alt")
                    for img in document.images), f"{relative}: missing localized recipe QR")
                blocks = re.findall(r'<script id="beanzen-brew-profile" type="application/json">(.*?)</script>', text, re.S)
                check(len(blocks) == 1 and json.loads(blocks[0]) == {
                    "schemaVersion": demo["schemaVersion"], "recipes": guide_recipes},
                    f"{relative}: expected exactly one embedded recipes-only catalog")
                metadata = re.findall(r'<script type="application/ld\+json">(.*?)</script>', text, re.S)
                check(len(metadata) == 1 and [item["name"] for item in json.loads(metadata[0]).get("hasPart", [])]
                      == [recipe["name"] for recipe in guide_recipes],
                      f"{relative}: recipe metadata must match the guide catalog")
            if route == "scales/":
                for scale in json.loads((source / "_data/scales.json").read_text())["rows"]:
                    check(scale["id"] in document.ids, f"{relative}: scale missing: {scale['id']}")
            check('BeanZen' not in text, f"{relative}: incorrect public product spelling")

    for relative, document in documents.items():
        page_url = "/" + relative.removesuffix("index.html")
        for href in document.links:
            url = urlsplit(href)
            if url.scheme in ("mailto", "tel", "data") or (url.netloc and url.netloc != "beanzen.ru"):
                continue
            check(bool(href), f"{relative}: empty link")
            target_url = urlsplit(urljoin("https://beanzen.ru" + base + page_url, href))
            target_path = unquote(target_url.path)
            if base:
                check(target_path.startswith(base + "/"), f"{relative}: link escapes baseurl: {href}")
                target_path = target_path.removeprefix(base)
            target = root / target_path.lstrip("/")
            if target.is_dir():
                target /= "index.html"
            check(target.is_file(), f"{relative}: missing target {href}")
            if target_url.fragment and target.is_file() and target.suffix == ".html":
                target_relative = target.relative_to(root).as_posix()
                check(unquote(target_url.fragment) in documents[target_relative].ids,
                      f"{relative}: missing anchor {href}")

    for stylesheet in root.rglob("*.css"):
        css_url = base + "/" + stylesheet.relative_to(root).as_posix()
        for resource in re.findall(r"""url\(["']?([^)"']+)""", stylesheet.read_text()):
            if resource.startswith(("data:", "#")):
                continue
            resource_url = urlsplit(urljoin("https://beanzen.ru" + css_url, resource))
            if resource_url.netloc != "beanzen.ru":
                continue
            resource_path = unquote(resource_url.path).removeprefix(base)
            check((root / resource_path.lstrip("/")).is_file(),
                  f"{stylesheet.name}: missing CSS resource {resource}")

    developer = root / "assets/roasters/developer"
    published_profile = developer / "coffee-with-recipes.json"
    published_catalog = developer / "recipes-only.json"
    published_preparation = developer / "recipe-with-preparation.json"
    check(all(path.is_file() for path in (published_profile, published_catalog, published_preparation)),
          "Missing roaster profile examples")
    check(demo["schemaVersion"] == "0.5" and [item["name"] for item in demo["recipes"]] == ["Demo V60", "Demo French press"],
          "Demo V60 and Demo French press must stay compatible with version 0.5")
    if published_preparation.is_file():
        check(json.loads(published_preparation.read_text())["schemaVersion"] == "0.7",
              "The preparation example must use schema 0.7")
    if published_profile.is_file() and published_catalog.is_file():
        check(json.loads(published_profile.read_text()) == {**demo, "schemaVersion": "0.7"},
              "The developer profile must use the demo data with schema 0.7")
        check(json.loads(published_catalog.read_text()) == {"schemaVersion": "0.7", "recipes": demo["recipes"]},
              "The catalog download must contain only the demo recipes")
    for locale in locales:
        relative = f"{locale['prefix']}/roasters/examples/inline-profile/index.html".lstrip("/")
        check(relative in documents, f"Missing scanner example: {relative}")
        if relative in documents:
            blocks = re.findall(r'<script id="beanzen-brew-profile" type="application/json">(.*?)</script>',
                                (root / relative).read_text(), re.S)
            check(len(blocks) == 1 and json.loads(blocks[0]) == demo,
                  f"{relative}: expected one brew-profile 0.5 block with the demo data")
    for version in ("0.5", "0.6", "0.7", "0.8"):
        schema = developer / f"brew-profile-{version}.schema.json"
        validator = root / f"assets/js/brew-profile-{version}.validator.mjs"
        check(schema.is_file() and validator.is_file(), f"Missing browser schema or validator for {version}")
        if schema.is_file() and validator.is_file():
            digest = hashlib.sha256(schema.read_bytes()).hexdigest()
            check(f"Schema SHA-256: {digest}" in validator.read_text(),
                  f"Regenerate the browser validator for JSON Schema {version}")
    check((root / "CNAME").read_text().strip() == "beanzen.ru", "CNAME must contain beanzen.ru")
    for private in ("README.md", "PRODUCT.md", "AGENTS.md", "Gemfile", "docs", "scripts", "LICENSE"):
        check(not (root / private).exists(), f"Internal source published: {private}")
    for relative, document in documents.items():
        if document.canonicals and document.canonicals[0] not in expected_sitemap:
            check(document.noindex, f"{relative}: indexable page missing from sitemap")
    llms = (root / "llms.txt").read_text()
    check(llms.count(app_store) == 2 and "testflight" not in llms.lower(),
          "llms.txt must link both languages to Beanzen on the App Store")
    robots = (root / "robots.txt").read_text().splitlines()
    check(f"Sitemap: {site_url}/sitemap.xml" in robots, "robots.txt must reference the public sitemap")
    entries = ET.parse(root / "sitemap.xml").findall("{*}url")
    locations = [entry.findtext("{*}loc") for entry in entries]
    check(Counter(locations) == Counter(expected_sitemap.keys()), "Sitemap must list each localized public page once")
    for location, entry in zip(locations, entries):
        links = [(link.get("hreflang"), link.get("href")) for link in entry.findall("{http://www.w3.org/1999/xhtml}link")
                 if link.get("rel") == "alternate"]
        check(Counter(links) == Counter(expected_sitemap.get(location, {}).items()), f"{location}: invalid sitemap hreflang links")
    provenance = json.loads((source / "docs/screenshot-provenance.json").read_text())
    for screenshot in provenance["selected_screenshots"]:
        path = root / "assets/screenshot" / screenshot["filename"]
        check(path.is_file(), f"Missing native screenshot: {path.name}")
        if path.is_file():
            check(hashlib.sha256(path.read_bytes()).hexdigest() == screenshot["sha256"],
                  f"Native screenshot differs from reviewed bytes: {path.name}")
    share_provenance = json.loads((source / "docs/share-image-provenance.json").read_text())
    for output in share_provenance["outputs"]:
        path = root / "assets/share" / output["filename"]
        check(path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == output["sha256"],
              f"Native brew image missing or differs from reviewed bytes: {path.name}")
    # Check the primary screenshot's documented mode and the image selected by the pages.
    main_screen = next((screen for screen in screens if screen["id"] == "main"), {})
    captures = {capture["filename"]: capture for capture in provenance["selected_screenshots"]}
    selected_paths = {"assets/screenshot/" + filename for filename in captures}
    referenced = {img["src"][len(base) + 1:] for doc in documents.values() for img in doc.images
                  if img.get("src", "").startswith(base + "/assets/screenshot/")}
    check(referenced == selected_paths, f"Screenshot inventory differs from pages: {referenced ^ selected_paths}")
    for doc in documents.values():
        for img in doc.images:
            src = img.get("src", "")
            if src.startswith(base + "/assets/screenshot/"):
                capture = captures.get(Path(src).name, {})
                check(capture.get("language") == doc.lang, f"Wrong screenshot language for {doc.lang}: {src}")
    for path in (root / "assets/screenshot").glob("*"):
        if not path.is_file():
            continue
        relative = path.relative_to(root).as_posix()
        check(relative in selected_paths, f"Unreviewed screenshot published: {relative}")
    for locale in locales:
        prefix = locale["prefix"].strip("/")
        prefix = prefix + "/" if prefix else ""
        home = documents.get(prefix + "index.html")
        primary_path = screen_path(main_screen, locale["code"])
        capture = captures.get(Path(primary_path).name, {})
        check(bool(capture), "Primary screen lacks capture provenance")
        check(capture.get("ui_mode") == "scale", "Primary screen must show ordinary scale mode")
        required_visuals = {"weight_chart", "flow_chart", "brew_controls", "time", "weight", "flow", "dose", "ratio"}
        review = capture.get("visual_review", {})
        check(required_visuals <= set(review.get("visible_features", [])),
              "Primary screen review must confirm both nonempty charts, metrics and scale controls")
        check(review.get("weight_chart_has_data") is True and review.get("flow_chart_has_data") is True,
              "Primary screen needs nonempty weight and flow charts")
        expected_src = base + "/" + primary_path
        if home:
            hero_images = [img for img in home.images if "iphoneScreen" in img.get("class", "").split()]
            check(len(hero_images) == 1 and hero_images[0].get("src") == expected_src,
                  f"{prefix}index.html: hero must use the reviewed primary scale screen")
            if hero_images:
                check(hero_images[0].get("width") == str(main_screen.get("width"))
                      and hero_images[0].get("height") == str(main_screen.get("height")),
                      f"{prefix}index.html: primary image dimensions differ from source")
        features = documents.get(prefix + "features/index.html")
        if features:
            check(any(img.get("src") == expected_src for img in features.images),
                  f"{prefix}features/index.html: missing reviewed primary scale screen")
    check(not (root / "assets/screenshot/beanzen-ios.png").exists(), "Superseded screenshot is still published")
    dictionaries = source / "_data/locales"
    english = json.loads((dictionaries / "en.json").read_text())
    for locale in locales:
        translated = json.loads((dictionaries / (locale["code"] + ".json")).read_text())
        check(english.keys() == translated.keys(), "Locale dictionaries have different keys")
        check(len(english["features"]) == len(translated["features"]), "Feature translations are incomplete")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print(f"OK: {len(documents)} HTML pages; public resources, locale pairs, contact, links and sitemap.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
