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

1. <a href="{{ '/assets/roasters/developer/quickstart.md' | relative_url }}" download>Download the IDE quick start</a> and open it in your project. It links to the <a href="{{ '/assets/roasters/developer/brew-profile-0.8.schema.json' | relative_url }}" download>full JSON Schema 0.8</a> and a <a href="{{ '/assets/roasters/developer/coffee-with-recipes.json' | relative_url }}" download>working coffee profile with two recipes</a>.
2. Map your product and recipe records to that JSON. Store one stable UUIDv7 per entity. Reuse the same IDs and profile URL when you update an existing coffee or recipe.
3. **Choose one integration method.** Embed the JSON in the original HTML of the page the QR code opens using `<script type="application/json" id="beanzen-brew-profile">`. This requires no separate URL. If you prefer to serve a JSON file or use an API, put its public HTTPS URL in a `<link>` tag in `<head>` or in the HTTP `Link` header. Serve the JSON with `Content-Type: application/json`.

~~~html
<link rel="https://beanzen.ru/rel/brew-profile"
      href="/beanzen/profiles/ethiopia.json"
      type="application/json">
~~~

The [roaster guide]({{ '/roasters/' | relative_url }}) includes examples of both methods.

## Integrate using a coding agent
{: #agent}

Open your store project in your IDE. Copy the task, fill in the three bracketed fields and send it to your coding agent. The task includes links to the schema and example.

~~~text
Integrate Beanzen with this store. The app scans the QR code
on the coffee bag and fetches the linked page. It reads the
original HTML to find the profile without running JavaScript.

QR code URL: [exact URL]
Product or catalog: [name or ID]
Approved recipes: [where to find them in the CMS or repository]

Beanzen Brew Profile 0.8 schema:
https://beanzen.ru/assets/roasters/developer/brew-profile-0.8.schema.json
Example of a coffee with two recipes:
https://beanzen.ru/assets/roasters/developer/coffee-with-recipes.json

Find the page template and build JSON from existing store records.
Set "schemaVersion": "0.8". For a product, include one entry
in coffee and its recipes in recipes. List their IDs in
coffee[0].recipeIds. For a recipes-only catalog, omit coffee.
Assign each coffee and recipe a stable UUIDv7. Store it with
the record and reuse it on updates. Ask me if any recipe values
are unclear or if you are unsure which recipes belong to a product.

Choose one method that fits the site architecture.
Keep the existing QR code, page URL and appearance unchanged.

1. Separate JSON file or API. Add this tag to <head>:
<link rel="https://beanzen.ru/rel/brew-profile"
      href="URL" type="application/json">
Replace URL with the public HTTPS URL of the profile.
Serve the full JSON in one response of up to 2 MiB
with Content-Type: application/json.

2. Inline JSON. If the entire HTML response including the profile
fits within 256 KiB, add one block to the original HTML:
<script type="application/json" id="beanzen-brew-profile">
  JSON
</script>
Replace JSON with the serialized profile, escaping every
< character in it as \u003c.

Check the original HTML, validate the JSON against the schema
and verify the recipe list. Show the page URL, the final JSON
and the files you changed. Wait for my approval before publishing.
~~~

Before publishing, [check the HTML or JSON](#check). After publishing, scan the QR code in Beanzen and select **Brew** on the intended recipe.

## What to send
{: #fields}

| Field | Use |
| --- | --- |
| `schemaVersion` | Use the string `"0.8"`. |
| `coffee` | List each coffee with its `id` and `beans`. Use `beans: []` for unknown origins. |
| `recipes` | Recipes can also stand alone. |
| `coffee[].bags` | Optional. Include a single bag only when the QR identifies that bag and you know its details. |
| `brewer`, `grinder`, `water` | Optional fields inside a recipe. Skip any equipment details you do not have. |
| `brews`, `gear` | Leave both out. `brews` is for sharing recorded brews. The format has no top-level `gear` field. |

To help Beanzen match the grind to another grinder, fill in `grinder.brand`, `grinder.model` and `grinder.grindSetting`. If you know the burr gap, enter it as a number in `grinder.grindSizeMicrons`. It takes precedence over the dial setting. [See the calculation in a recipe]({{ '/grind-calculator/#recipe' | relative_url }})

Use 0.8 for mixed profiles, references from recipes to coffees, or multiple filters. For simple profiles, the builder chooses the earliest compatible version to support older apps.

One profile can contain multiple coffees and independent recipes. Use `coffee[].recipeIds` to list recipes under a coffee. Use `recipes[].recommendedFor.coffeeIds` to list coffees under a recipe. Match any explicit coffee or any of the alternative `recommendedFor.filters`. Within a filter, match every specified field on the same coffee and bean. Any value within a field suffices. Omit `recommendedFor` for a universal recipe. Give each item a stable UUIDv7 and resolve all links within this document.

[Download a mixed profile]({{ '/assets/roasters/developer/mixed-profile-0.8.json' | relative_url }})

For a **recipes-only catalog**, send `schemaVersion` and `recipes` and omit `coffee`. Use `recommendedFor` inside a recipe to describe suitable beans. The full schema is a reference for the IDE and the validator. Choose the fields your integration needs. <a href="{{ '/assets/roasters/developer/recipes-only.json' | relative_url }}" download>Download a catalog example</a>.

Each recipe needs an `id` and `steps`. For guided brewing, include `name`, `method`, `dose`, `finalWeight` and `brewTime`. In steps with `target.weight`, `time` is the start in seconds. `target.weight` is the total weight the scale should show at the end of that step, in grams. For two pours of 50 g and 100 g, use targets of 50 and 150 g. Add `duration` when the recipe specifies how long a pour should take.

For each preparation step before the timer starts, include `action` and an optional `comment`. Omit `time` and put these steps at the beginning of `steps` in the order they should appear. Include at least one timed step. <a href="{{ '/assets/roasters/developer/recipe-with-preparation.json' | relative_url }}" download>Download a recipe with preparation steps</a>.

In this [pour-over example]({{ '/assets/developers/examples/filter.json' | relative_url }}), a 15 g dose means pouring to 45 g, pausing for 30 seconds, then pouring to 240 g. `target.brewRatio` gives the cumulative water weight as a multiple of the dose. To try the example, make a QR code for this page’s URL and scan it in Beanzen.

After the first timed step, a step without `time` starts when the previous one ends. For `pause`, specify `duration` in seconds. Beanzen can display and save these sequential recipes. To use the timer, give every brewing step a start time.

## Check an integration
{: #check}

Enter the URL that the QR opens, or enter the URL of the JSON itself. If the browser cannot read the response, paste the page source or the JSON below. A browser can check a different domain when that server allows CORS. To read an HTTP `Link` header across domains, the server must also expose `Link`. To allow this site alone, use `Access-Control-Allow-Origin: https://beanzen.ru` and `Access-Control-Expose-Headers: Link`.

{% include roaster-profile-check.html %}

After publishing, scan the QR code on the bag in Beanzen. Check the coffee details, open a recipe and tap **Brew**. Make sure the recipe appears in your library.

To test without a website, try either of these examples. [The first QR code]({{ '/roasters/examples/inline-profile/' | relative_url }}) opens a coffee with one bag and two recipes. [The second]({{ '/guide/#recipes' | relative_url }}) opens just the V60, French press and drip bag recipes.
