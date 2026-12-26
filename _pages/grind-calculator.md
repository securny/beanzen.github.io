---
layout: page
lang: en
key: grind-calculator
permalink: /grind-calculator/
nav_title: Grind calculator
title: Coffee grind size converter
seo_title: How to convert grind settings between coffee grinders
description: Find a setting for your grinder inside a Beanzen recipe. For recipes from books and videos, use the grind size converter in your grinder card.
intro: Does the recipe use a different grinder? Beanzen finds the closest setting on your dial. Look it up in the recipe or enter the setting yourself in your grinder card.
---

## Where do I find my setting in a recipe? {#recipe}

{% include tool-screen.html id="recipe-grind" %}

1. Go to **History → + → Grinder** and add your model from the catalog.
2. Open [Demo V60 in Beanzen]({{ '/guide/#recipes' | relative_url }}). This recipe specifies a 569 µm burr gap for a Mahlkönig EK43.
3. Expand **Grind calculation** below the grinder details. Find your model. The number in parentheses next to the setting is the estimated gap between the burrs.

Each burr set has its own row. Models already in the recipe are left out of the results.

## Why do I see a range of settings? {#range}

A recipe can list settings for several grinders. With **All grinders** selected, Beanzen uses the smallest and largest gaps it can determine. To match just one model, choose it under **Source**. Your choice leaves the recipe unchanged.

## How do I convert clicks from a book or video? {#settings}

{% include tool-screen.html id="grind-converter" %}

Say the author uses a Comandante C40 MK4 and you have a Timemore C5 ESP. Open your Timemore in **Gear**. Under **Grind Size Converter**, select the Comandante and enter the click count. Beanzen shows calculated values in blue.

For 20 clicks on the Comandante, try **1.3.0** on the Timemore.

If you know the burr gap, enter it in **Microns**. If you’ve changed burrs, select the set you use.

## Why is there no result? {#burrs}

Check that you’ve added a different grinder and the recipe has both grinder and grind details. Beanzen uses the gap in microns when available. Otherwise, it looks up the dial for the specified model and burrs. It skips settings written only in notes.

The calculation needs a dial and calibrated burrs. If you’ve calibrated your grinder in Beanzen, the app uses your values.

## How do I fine-tune the grind? {#taste}

Different burrs can produce different particle sizes at the same gap. Start with the suggested setting and adjust it by taste and brew time. [Save your setting in the journal]({{ '/features/#grinders' | relative_url }}) so you can use it again.
