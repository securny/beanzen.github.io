---
layout: page
title: "Beanzen Brew Profile"
seo_title: "Beanzen Brew Profile for app and service developers"
description: "Exchange recipes and brew history between apps. Download a JSON Schema and examples or convert espresso profiles for Gaggiuino, GaggiMate and Decent Espresso."
intro: "Let people open a recipe from another service with the steps and timing already filled in. Add support for importing and exporting recipes in the Beanzen Brew Profile format."
lang: en
key: developers
permalink: /developers/
actions:
  - { title: "Download JSON Schema", url: "/assets/roasters/developer/brew-profile-0.7.schema.json", download: true }
  - { title: "Open the profile converter", url: "/developers/#converter" }
---

## Test a recipe import
{: #format}

A roaster publishes a recipe in your catalog. Someone downloads it and opens it in a compatible brewing app. The timing and water targets for each pour are already there.

Test your importer with the <a href="{{ '/assets/developers/examples/filter.json' | relative_url }}" download>sample pour-over recipe</a>. For a 15 g dose, the first target is 45 g of water. After a 30-second pause, pour to 240 g total. The file expresses each target as a ratio of water to coffee.

## What a single file can carry

The same format can carry an espresso machine profile or a brew record with measurements.

| What your app exchanges | Where it goes |
| --- | --- |
| The plan for the next brew | `recipes[]` holds timed instructions, targets, limits, ramps and conditions for moving to the next step. |
| The coffee that goes with a recipe | `coffee[]` describes beans and bags and links to the associated recipes. |
| What happened during a brew | `brews[]` holds the results, including time series for weight, flow, pressure and temperature when available. |

1. Use the current schema above or choose a [version in the repository](https://github.com/securny/beanzen.github.io/tree/main/assets/roasters/developer). Use a validator that supports the draft declared in `$schema`.
2. Set `schemaVersion` to the value of `properties.schemaVersion.const` in the schema you chose. Keep each entity’s UUIDv7 stable across exports and include the records referenced by ID in the same file.
3. Keep unfamiliar `extensions` when you import and re-export a document. Namespace any fields specific to your own app.

Try an <a href="{{ '/assets/developers/examples/beanzen.json' | relative_url }}" download>espresso machine profile</a> or a <a href="{{ '/assets/developers/examples/brew-history.json' | relative_url }}" download>brew history example</a>.

## Convert a machine profile
{: #converter}

Convert a single espresso profile between Beanzen and **Gaggiuino Gen 3**, **GaggiMate** or **Decent Espresso JSON v2**. Upload a JSON file or paste its contents. [Find a profile to try](#sources). An import to Beanzen keeps the original machine data in `extensions` so you can recover it when you export the unchanged recipe back to its source format.

Machines run profiles differently. For example, Decent JSON v2 can carry one pressure or flow exit per step, plus separate volume and weight limits. If the destination needs an approximation, review and accept the changes before downloading. Check the resulting steps in the machine’s profile editor before brewing.

{% include profile-converter.html %}

## Find profiles
{: #sources}

- **SproFiler** offers downloadable Gaggiuino profiles, also available in the Gaggiuino community repository. [Browse the SproFiler catalog](https://sprofiler.io/community-profiles).
- **GaggiMate** publishes example files in its profile guide. [Find GaggiMate profiles](https://docs.gaggimate.eu/docs/profiles/#profile-recommendations).
- **Visualizer** lets you download the profile behind a shot as JSON when one is available. For Decent, choose JSON v2. The API accepts `format=json` on `/shots/{id}/profile`. [Visualizer API](https://apidocs.visualizer.coffee/) · [Source code](https://github.com/miharekar/visualizer).

For coffee product pages and packaging QR codes, see the [roaster integration guide]({{ '/roasters/developers/' | relative_url }}).
