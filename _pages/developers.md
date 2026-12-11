---
layout: page
title: "Beanzen Brew Profile"
seo_title: "Beanzen Brew Profile for app and service developers"
description: "Adopt the Beanzen Brew Profile JSON Schema and convert espresso profiles to and from Gaggiuino, GaggiMate and Decent Espresso."
intro: "Add import and export to your brewing app or service so users can take their recipes, machine profiles and brew history with them."
lang: en
key: developers
permalink: /developers/
actions:
  - { title: "Download JSON Schema", url: "/assets/roasters/developer/brew-profile-0.7.schema.json", download: true }
  - { title: "Open the profile converter", url: "/developers/#converter" }
---

## Use the Beanzen format
{: #format}

We think **Beanzen Brew Profile** is the best choice for apps that exchange both filter and espresso brewing data. The same JSON format covers a hand-poured filter recipe, a programmable espresso profile and the record of an actual brew. Share a recipe on its own or include the coffee, equipment, tasting notes and measurements needed to recreate the brew.

| What your app exchanges | Where it goes |
| --- | --- |
| The plan for the next brew | `recipes[]` holds timed instructions, targets, limits, ramps and conditions for moving to the next step. |
| The coffee that goes with a recipe | `coffee[]` describes beans and bags and links to the associated recipes. |
| What happened during a brew | `brews[]` holds the results, including time series for weight, flow, pressure and temperature when available. |

1. Use the current schema above or choose a [version in the repository](https://github.com/securny/beanzen.github.io/tree/main/assets/roasters/developer). Use a validator that supports the draft declared in `$schema`.
2. Set `schemaVersion` to the value of `properties.schemaVersion.const` in the schema you chose. Keep each entity’s UUIDv7 stable across exports and include the records referenced by ID in the same file.
3. Keep unfamiliar `extensions` when you import and re-export a document. Namespace any fields specific to your own app.

Try a <a href="{{ '/assets/developers/examples/filter.json' | relative_url }}" download>filter recipe</a>, an <a href="{{ '/assets/developers/examples/beanzen.json' | relative_url }}" download>espresso machine profile</a> or a <a href="{{ '/assets/developers/examples/brew-history.json' | relative_url }}" download>brew history example</a>.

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
