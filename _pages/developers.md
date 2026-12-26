---
layout: page
title: "Beanzen Brew Profile"
seo_title: "Beanzen Brew Profile — a JSON format for coffee apps"
description: "Exchange recipes, espresso machine profiles and brew history between apps. Download JSON Schema 0.8 and sample files or try the profile converter."
intro: "An open JSON format for sharing recipes, espresso machine profiles and brew history. Apps can exchange files directly. Your users don’t need to install Beanzen."
lang: en
key: developers
permalink: /developers/
actions:
  - { title: "Download JSON Schema", url: "/assets/roasters/developer/brew-profile-0.8.schema.json", download: true }
  - { title: "Open the profile converter", url: "/developers/#converter" }
---

## One format for the recipe and the result
{: #format}

A roaster publishes a recipe in a catalog. A customer opens it in a timer app, brews the coffee and saves the measurements in a journal. If you’re building the journal, one file gives you both the recipe and the readings. You can show exactly where a pour went over or under its target.

You can reuse the same importer for every service that supports the format. Start with one recipe. It has just two required fields, `id` and `steps`. Add beans, water, equipment, measurements and tasting scores as needed.

## How to read a recipe step
{: #step}

Here’s a single pour from a filter coffee recipe.

~~~json
{
  "action": "pour",
  "time": 30,
  "duration": 15,
  "target": { "weight": 150 }
}
~~~

Start pouring 30 seconds into the brew. Take 15 seconds to reach 150 g on the scale. If the scale already reads 45 g, add 105 g of water.

Espresso profiles use the same steps. Set the desired pressure or flow in `target`, apply a cap with `limit`, describe how to reach the target with `ramp` and specify when to move on with `until`. [View an espresso profile]({{ '/assets/developers/examples/beanzen.json' | relative_url }}).

## How to add your own fields
{: #extensions}

Suppose a café links a recipe to an item on its menu. Store the menu item ID in the recipe’s `extensions` under a key specific to your service.

~~~json
{
  "extensions": {
    "com.example.cafe": {
      "menuItemId": "V60-42"
    }
  }
}
~~~

Another app can read the steps and pass through unfamiliar extensions unchanged. When the café gets the file back, the recipe still links to its menu item.

## Machine compatibility
{: #compatibility}

The [converter](#converter) imports and exports espresso profiles for **Gaggiuino Gen 3**, **GaggiMate** and **Decent Espresso JSON v2**. On import, it keeps the original machine profile in `extensions`. Export the unchanged recipe back to its source format to recover the original.

Some settings change when you move between machines. For example, a Beanzen step can end when either pressure or flow crosses a threshold. Decent JSON v2 can keep only one of those two conditions. The converter shows which one would be lost.

**Fellow Aiden and ES1.** The schema can describe Aiden brew ratios and pauses between pours, as well as ES1 steps with pressure targets. The converter doesn’t yet import or export Fellow files.

## How to integrate
{: #integration}

1. Download [JSON Schema 0.8]({{ '/assets/roasters/developer/brew-profile-0.8.schema.json' | relative_url }}). Set `"schemaVersion": "0.8"` in your document and include at least one of the three arrays below.
2. Assign each record a stable UUIDv7. Keep the same IDs and preserve unfamiliar fields in `extensions` when you export again.
3. Validate the document with a JSON Schema Draft 2020-12 validator. Separately check that IDs are unique within each array and that every ID reference resolves to a record in the same file.

| Array | What to include |
| --- | --- |
| `recipes` | Steps, targets, dose, water and equipment settings. |
| `coffee` | Beans and bags. Use `recipeIds` to link a coffee to recommended recipes. |
| `brews` | Results, tasting scores and measurements of weight, flow, pressure and temperature. Use `recipeId` and `coffeeId` to link a brew to its recipe and coffee. |
{: .profileArrays}

### Test your importer

- <a href="{{ '/assets/developers/examples/filter.json' | relative_url }}" download>Pour-over recipe</a>. The water targets use `target.brewRatio`. For a 15 g dose, pour to 45 g, pause for 30 seconds, then pour to 240 g. Change the dose to 18 g and check that the targets are now 54 g and 288 g.
- <a href="{{ '/assets/developers/examples/brew-history.json' | relative_url }}" download>Brew history</a>. Match the brew to its recipe by ID. At 30 seconds the recipe calls for 45 g. The scale read 44.8 g at that point.
- <a href="{{ '/assets/developers/examples/beanzen.json' | relative_url }}" download>Espresso profile</a>. The first step targets a flow of 2.5 ml/s with a pressure limit of 5 bar. The second step targets 9 bar of pressure.

To add recipes to a store, see [how to connect the QR code on a coffee bag]({{ '/roasters/developers/' | relative_url }}).

## Convert a machine profile
{: #converter}

Choose the source and destination formats. Upload a file with one [espresso profile](#sources) or paste the JSON.

To try it without a file, choose Beanzen → Decent Espresso (JSON v2). Select **Load an example**, then **Convert profile**. Look for `steps[0].until.flow.gt` in the list of changes. The first step keeps its pressure threshold and loses its flow threshold.

If the converter proposes changes, review and accept them before downloading. Check the steps in the machine’s profile editor before brewing.

{% include profile-converter.html %}

## Where to find profiles
{: #sources}

- **Gaggiuino** — [SproFiler catalog](https://sprofiler.io/community-profiles).
- **GaggiMate** — [examples in the profile guide](https://docs.gaggimate.eu/docs/profiles/#profile-recommendations).
- **Decent Espresso** — open a shot in Visualizer and download its profile as JSON v2 if available. For API access, pass `format=json` to `/shots/{id}/profile`. [Visualizer API](https://apidocs.visualizer.coffee/) · [Source code](https://github.com/miharekar/visualizer).

One profile can contain multiple coffees and independent recipes. Use `coffee[].recipeIds` to list recipes under a coffee. Use `recipes[].recommendedFor.coffeeIds` to list coffees under a recipe. Match any explicit coffee or any of the alternative `recommendedFor.filters`. Within a filter, match every specified field on the same coffee and bean. Any value within a field suffices. Omit `recommendedFor` for a universal recipe. Give each item a stable UUIDv7 and resolve all links within this document.

[Download a mixed profile]({{ '/assets/roasters/developer/mixed-profile-0.8.json' | relative_url }})
