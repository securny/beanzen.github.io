---
layout: page
title: "Store integration for coffee roasters"
description: "Connect your coffee product pages to Beanzen. Download a brew-profile example and JSON Schema, then check a published URL, HTML or JSON."
intro: "Use the coffee and recipe records already in your store to publish a profile at the URL behind the bag’s QR code."
lang: en
key: roaster-developers
permalink: /roasters/developers/
sections:
  - {id: start, title: "Quick start"}
  - {id: agent, title: "Integrate using a coding agent"}
  - {id: fields, title: "What to send"}
  - {id: check, title: "Check an integration"}
---

## Quick start
{: #start}

1. <a href="{{ '/assets/roasters/developer/quickstart.md' | relative_url }}" download>Download the IDE quick start</a> and open it in your project. It links to the <a href="{{ '/assets/roasters/developer/brew-profile-0.5.schema.json' | relative_url }}" download>full JSON Schema</a> and a <a href="{{ '/assets/roasters/developer/coffee-with-recipes.json' | relative_url }}" download>working coffee profile with two recipes</a>.
2. Map your product and recipe records to that JSON. Store one stable UUIDv7 per entity. Reuse the same IDs and profile URL when you update an existing coffee or recipe.
3. On the page the QR already opens, add a discovery tag to the server-rendered HTML. Serve the JSON over public HTTPS with `Content-Type: application/json`.

~~~html
<link rel="https://beanzen.ru/rel/brew-profile"
      href="/beanzen/profiles/ethiopia.json"
      type="application/json">
~~~

You can also publish the profile through an HTTP `Link` header or embed the JSON in a `<script type="application/json">` block. The [roaster guide]({{ '/roasters/' | relative_url }}) shows all three variants.

## Integrate using a coding agent
{: #agent}

Open your store’s repository in an IDE with a coding agent. Give it the <a href="{{ '/assets/roasters/developer/quickstart.md' | relative_url }}" download>IDE quick start</a>, the actual URL from the QR code, and one product with its approved recipes. If the QR opens a shared catalog, provide the recipes for that catalog.

Copy the task and fill in the bracketed details.

~~~text
Add Beanzen support to this repository.
QR URL: [URL]. Product or catalog: [name or ID].
Approved recipes: [where to find them in the CMS or repository].

Find the page template and data sources. Build a brew-profile
0.5 document using the attached quick start, schema and example.
For a product page, include one coffee and its linked recipes.
For a recipes-only catalog, omit coffee.

Use existing store records. Store coffee and recipe UUIDv7 IDs
with the records and reuse them on updates. Ask me if a recipe
belongs to an unclear product or if values are missing.

Add the profile declaration in the server response for the QR
page. Show the page URL, generated JSON and changed files.
Check that the profile validates and has the expected recipes.
Wait for my review before publishing.
~~~

Before publishing, [check the URL or JSON](#check), then scan the QR in Beanzen and select **Brew** on the intended recipe.

## What to send
{: #fields}

| Field | Use |
| --- | --- |
| `schemaVersion` | The checker accepts `"0.5"`, `"0.6"` and `"0.7"`. Existing QR codes can stay as they are. |
| `coffee` | One coffee with `id` and `beans`. Add `name` and `roaster` so the user can identify it. Use `beans: []` if the origin is unknown. |
| `recipes` and `coffee[0].recipeIds` | Every linked recipe in full. The list of IDs must match the recipe IDs exactly. If you have no recipes, omit both fields. |
| `coffee[0].bags` | Optional. Include a single bag only when the QR identifies that bag and you know its details. |
| `brewer`, `grinder`, `water` | Optional fields inside a recipe. Skip any equipment details you do not have. |
| `brews`, `gear` | Leave both out. `brews` is for sharing recorded brews. The format has no top-level `gear` field. |

For a **recipes-only catalog**, send `schemaVersion` and `recipes` and omit `coffee`. Use `recommendedFor` inside a recipe to describe suitable beans. The full schema is a reference for the IDE and the validator. Choose the fields your integration needs. <a href="{{ '/assets/roasters/developer/recipes-only.json' | relative_url }}" download>Download a catalog example</a>.

Each recipe needs an `id` and `steps`. For guided brewing, include `name`, `method`, `dose`, `finalWeight` and `brewTime`. In steps with `target.weight`, `time` is the start in seconds. `target.weight` is the total weight the scale should show at the end of that step, in grams. For two pours of 50 g and 100 g, use targets of 50 and 150 g. Add `duration` when the recipe specifies how long a pour should take.

To show an instruction before the timer starts, use [schema 0.6]({{ '/assets/roasters/developer/brew-profile-0.6.schema.json' | relative_url }}) or later. Add a step with `action` and an optional `comment`. Omit `time` and put these steps at the beginning of `steps` in the order they should appear. Include at least one timed step. <a href="{{ '/assets/roasters/developer/recipe-with-preparation.json' | relative_url }}" download>Download a recipe with preparation steps</a>.

Use [schema 0.7]({{ '/assets/roasters/developer/brew-profile-0.7.schema.json' | relative_url }}) to convert machine profiles. In this [pour-over example]({{ '/assets/developers/examples/filter.json' | relative_url }}), a 15 g dose means pouring to 45 g, pausing for 30 seconds, then pouring to 240 g. `target.brewRatio` gives the cumulative water weight as a multiple of the dose. To try the example, make a QR code for this page’s URL and scan it in Beanzen.

After the first timed step, a step without `time` starts when the previous one ends. For `pause`, specify `duration` in seconds. Versions of Beanzen that support 0.7 can display and save these sequential recipes. To use the timer, give every brewing step a start time. Some older builds can read only profiles marked 0.6.

## Check an integration
{: #check}

Enter the URL that the QR opens, or enter the URL of the JSON itself. If the browser cannot read the response, paste the page source or the JSON below. A browser can check a different domain when that server allows CORS. To read an HTTP `Link` header across domains, the server must also expose `Link`. To allow this site alone, use `Access-Control-Allow-Origin: https://beanzen.ru` and `Access-Control-Expose-Headers: Link`.

{% include roaster-profile-check.html %}

After publishing, scan the QR code on the bag in Beanzen. Check the coffee details, open a recipe and tap **Brew**. Make sure the recipe appears in your library.

To test without a website, try either of these version 0.5 examples. [The first QR code]({{ '/roasters/examples/inline-profile/' | relative_url }}) opens a coffee with one bag and two recipes. [The second]({{ '/guide/#recipes' | relative_url }}) opens just the V60 and French press recipes.
