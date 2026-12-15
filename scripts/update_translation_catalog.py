#!/usr/bin/env python3
"""Export the app's interface strings for the website's translation page."""

import argparse
from datetime import date
from fnmatch import fnmatchcase
from hashlib import sha256
import json
from pathlib import Path
import plistlib
import re


SITE = Path(__file__).resolve().parents[1]
STRING = re.compile(r'"((?:\\.|[^"\\\n])*)"')
INVARIANT = {"", "+", "−", "-:-.-", "Ag", "\u200b", "ℹ️"}
DIAGNOSTICS = ("History/MavoDiagnosticsPage.swift", "History/MavoGuidedTest.swift")

CARD_CONTROLS = ("History/CardComponents.swift", "History/FormRows.swift")

# Ordered by the screens where users are most likely to encounter a shared string.
SCREENS = {
    "brew": ("ContentView.swift", "Brew*.swift", "StopWatch.swift", "Views/Brew*.swift",
             "Views/Metrics*.swift", "Views/*Timer*.swift", "Views/*Chart*.swift",
             "Views/ChannelChips.swift", "Views/GuideMessageView.swift"),
    "recipes": ("Recipe/*", "Integration/Recipe*.swift"),
    "history": ("History/Brew*.swift", "History/History*.swift", "History/AddRecordSheet.swift",
                "History/Rating*.swift", "History/ScoresList.swift", *CARD_CONTROLS),
    "coffee": ("History/*Coffee*.swift", "History/BagSheet.swift", "History/*Score*.swift",
               *CARD_CONTROLS),
    "scanner": ("Integration/RoasterScan*.swift", "Integration/RoasterCapture*.swift",
                "Integration/RoasterText.swift", "Integration/CoffeeLabelRecognition.swift"),
    "gear": ("History/*Brewer*.swift", "History/*Grinder*.swift", "History/*Water*.swift",
             "History/PartSheet.swift", "History/ScaleCatalog.swift", "History/LookupDomain.swift",
             *CARD_CONTROLS),
    "connections": ("BluetoothManager.swift", "Scales/*", "GaggiMate/*", "Views/*Bluetooth*.swift",
                    "Views/*Scale*.swift", "Views/*Xiaomi*.swift", "Helpers/Xiaomi*.swift"),
    "sharing": ("Share/*",),
    "import": ("Import/*", "History/BeanconquerorImportView.swift"),
    "accessibility": ("Helpers/AccessibilityText.swift", "Helpers/VoiceOverBrewCues.swift"),
}


def matching_keys(path, known):
    for match in STRING.finditer(path.read_text(encoding="utf-8")):
        try:
            literal = json.loads(match[0])
        except ValueError:
            continue
        if literal in known:
            yield literal


def screen_context(app, known):
    groups = {key: set() for key in known}
    seen = set()
    debug = set()
    source = app / "Sources/BeanZen"
    for swift in source.rglob("*.swift"):
        relative = swift.relative_to(source).as_posix()
        keys = set(matching_keys(swift, known))
        if relative in DIAGNOSTICS:
            debug.update(keys)
            continue
        seen.update(keys)
        screens = {screen for screen, patterns in SCREENS.items()
                   if any(fnmatchcase(relative, pattern) for pattern in patterns)}
        for key in keys:
            groups[key].update(screens)
    return groups, debug - seen


def texts(entry, source, english):
    result = {}
    for locale, translation in entry.get("localizations", {}).items():
        if "stringUnit" in translation:
            unit = translation["stringUnit"]
            if unit.get("state") in {"translated", "new", "needs_review"} and unit.get("value", "").strip():
                result[locale] = unit["value"]
        elif "variations" in translation and set(translation["variations"]) == {"plural"}:
            variants = {category: data["stringUnit"]["value"]
                        for category, data in translation["variations"]["plural"].items()
                        if data.get("stringUnit", {}).get("value", "").strip()}
            if variants:
                result[locale] = variants
        else:
            raise ValueError(f"Unknown string format for {english!r} ({locale})")
    result.setdefault(source, english)
    return result


def export(app, snapshot_date):
    ui_path = app / "Sources/BeanZen/Resources/Localizable.xcstrings"
    permissions_path = app / "Darwin/InfoPlist.xcstrings"
    ui = json.loads(ui_path.read_bytes())
    permissions = json.loads(permissions_path.read_bytes())
    plist = plistlib.loads((app / "Darwin/Info.plist").read_bytes())
    groups, debug_only = screen_context(app, ui["strings"].keys())
    rows = []
    languages = {ui["sourceLanguage"]}
    screen_order = [*SCREENS, "permissions", "other"]
    for catalog, data in (("app", ui), ("permissions", permissions)):
        for key, entry in data["strings"].items():
            if key in INVARIANT or entry.get("shouldTranslate") is False or entry.get("extractionState") == "stale":
                continue
            if catalog == "app" and key in debug_only:
                continue
            # Xcode also extracts bundle names. Only prompts belong on the permissions screen.
            if catalog == "permissions" and not key.endswith("UsageDescription"):
                continue
            english = plist[key] if catalog == "permissions" else key
            localized = texts(entry, data["sourceLanguage"], english)
            languages.update(localized)
            context = ["permissions"] if catalog == "permissions" else [s for s in SCREENS if s in groups[key]]
            rows.append({"key": key, "catalog": catalog, "screens": context or ["other"], "texts": localized})
    # The part picker reads its labels from a lookup catalog. Export no aliases or internal notes.
    parts = json.loads((ui_path.parent / "brewer-parts.json").read_bytes())
    for part in parts["entries"]:
        languages.update(part["labels"])
        rows.append({"key": part["id"], "catalog": "brewer-parts.json", "screens": ["gear", "recipes"],
                     "texts": part["labels"]})
    rows.sort(key=lambda row: (screen_order.index(row["screens"][0]),
                               not row["key"][0].isalpha(), row["key"].casefold()))
    revision = sha256(json.dumps(rows, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:12]
    used_screens = {screen for row in rows for screen in row["screens"]}
    return {"date": snapshot_date.isoformat(), "revision": revision, "sourceLanguage": ui["sourceLanguage"],
            "languages": sorted(languages), "screens": [s for s in screen_order if s in used_screens], "entries": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("app", type=Path, help="BeanZen app repository")
    parser.add_argument("--date", type=date.fromisoformat, required=True, help="Snapshot date (YYYY-MM-DD)")
    args = parser.parse_args()
    catalog = export(args.app, args.date)
    output = SITE / "assets/translations/catalog.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(catalog['entries'])} strings · {catalog['date']} · {catalog['revision']}")
