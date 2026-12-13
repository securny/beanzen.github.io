---
layout: page
title: "Beanzen and Beanconqueror"
seo_title: "Beanzen vs Beanconqueror — coffee recipes, scales and logs"
description: "Compare Beanzen and Beanconqueror for recipes, graphs and bean inventory. Try a V60 recipe by QR and bring your Beanconqueror history into Beanzen at any time."
intro: "Try a roaster’s recipe in Beanzen. It adjusts the pours to your dose and guides you through each step. If you already track your beans in Beanconqueror, keep using it for inventory."
lang: en
key: compare-beanconqueror
permalink: /compare/beanconqueror/
actions:
  - { title: "Get the recipe QR code", url: "/guide/#recipes" }
  - { title: "Compare features", url: "/compare/beanconqueror/#compare" }
comparisons:
  - task: "Open a new bag"
    beanzen: "If the roaster publishes a Beanzen recipe, the QR code on the bag opens a timed guide. If there’s no recipe, scan the label to fill in the coffee details."
    beanconqueror: "Scan a compatible QR code to fill in bean details. Record the price and opening date, track how much coffee is left and keep an inventory of frozen portions."
  - task: "Track a pour"
    beanzen: "Check a kitchen scale against the prompts. Connect a compatible Bluetooth scale to see live weight, flow and how much water you have left to pour."
    beanconqueror: "Connect a compatible scale to plot weight and flow. For espresso, you can also connect a pressure sensor and compare the readings."
  - task: "Repeat a favorite brew"
    beanzen: "Open the recipe again or tap Repeat Brew on a brew with recorded measurements. With a connected scale, you can see how your pour compares with the previous one."
    beanconqueror: "Copy settings from a previous brew or choose a reference graph. You can also use someone else’s graph from a JSON file or a compatible Beanconqueror shot on Visualizer."
  - task: "Find a coffee you liked"
    beanzen: "Only remember the farm or region? Search for a brew using those words. Keep multiple bags under one coffee and record which bag you used for each cup."
    beanconqueror: "Combine filters for grinder, brew method and rating to find the cups you rated highest on a particular grinder."
  - task: "Share a brew"
    beanzen: "Choose your own photo and the details to show. For example, share the grind setting, dose and time while keeping your rating private."
    beanconqueror: "Share the brew card as an image with your brewing parameters."
---
## Try the sample V60 recipe {#v60}

Open the guide’s QR code on a second screen and scan it in Beanzen. Choose **Demo V60** and tap **Brew**.

The recipe calls for 15 g of coffee. Enter **18 g**. Beanzen adjusts the first pour from 50 to **60 g** and the total water from 250 to **300 g**. After the pause, add 120 g to reach 180 g on the scale. A [regular kitchen scale]({{ '/guide/#without-bluetooth-scales' | relative_url }}) works too.

When you finish, Beanzen saves the brew in its journal with a link to the recipe. That entry stays in Beanzen and won’t appear in Beanconqueror.

## Which app fits the task? {#compare}

{% include beanconqueror-comparison.html %}

Check your scale in the [Beanzen catalog]({{ '/scales/' | relative_url }}) or the [Beanconqueror device list](https://beanconqueror.com/).

## How to import your Beanconqueror history {#import}

You can import your history into Beanzen at any time. Beanzen reads a copy of the exported data. Your records in Beanconqueror stay unchanged.

1. In Beanconqueror, open **Settings → Export**. To bring over photos and graphs, include the full export folder or a ZIP containing those files.
2. In Beanzen, go to **History → + → Import from Beanconqueror**. Select the folder or ZIP and check the preview.
3. If you log more brews in Beanconqueror, make a fresh export and import it again. Leave **Override** off to add the new records and keep your edits in Beanzen.

**What happens to my bags?** Beanzen groups entries by roaster and coffee name. One coffee can have several bags. Prices, purchase and opening dates, and personal bean ratings stay in Beanconqueror.

[More about importing]({{ '/features/#beanconqueror-import' | relative_url }}).

## Sources {#sources}

Compared on December 13, 2026. [Beanzen features]({{ '/features/' | relative_url }}), [Beanconqueror 8.8.2](https://github.com/graphefruit/Beanconqueror/releases/tag/v8.8.2), [QR code generator for beans](https://beanconqueror.com/create/) and [Beanconqueror changelog](https://beanconqueror.com/changelog/).
