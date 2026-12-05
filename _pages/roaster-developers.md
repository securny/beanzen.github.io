---
layout: page
title: "Beanzen integration for developers"
description: "Connect your coffee product pages to Beanzen. Download a brew-profile example and JSON Schema, then check a published URL, HTML or JSON."
intro: "Use the coffee and recipe records already in your store to publish a profile at the URL behind the bag’s QR code."
lang: en
key: roaster-developers
permalink: /roasters/developers/
sections:
  - {id: start, title: "Quick start"}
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

## What to send
{: #fields}

| Field | Use |
| --- | --- |
| `schemaVersion` | Always `"0.5"`. |
| `coffee` | One coffee with `id` and `beans`. Add `name` and `roaster` so the user can identify it. Use `beans: []` if the origin is unknown. |
| `recipes` and `coffee[0].recipeIds` | Every linked recipe in full. The list of IDs must match the recipe IDs exactly. If you have no recipes, omit both fields. |
| `coffee[0].bags` | Optional. Include a single bag only when the QR identifies that bag and you know its details. |
| `brewer`, `grinder`, `water` | Optional fields inside a recipe. Skip any equipment details you do not have. |
| `brews`, `gear` | Leave both out. `brews` is for sharing recorded brews. The format has no top-level `gear` field. |

For a **recipes-only catalog**, send `schemaVersion` and `recipes` and omit `coffee`. Use `recommendedFor` inside a recipe to describe suitable beans. The full schema is a reference for the IDE and the validator. Choose the fields your integration needs. <a href="{{ '/assets/roasters/developer/recipes-only.json' | relative_url }}" download>Download a catalog example</a>.

Each recipe needs an `id` and `steps`. For guided brewing, include `name`, `method`, `dose`, `finalWeight` and `brewTime`. In steps with `target.weight`, `time` is the start in seconds. `target.weight` is the total weight the scale should show at the end of that step, in grams. For two pours of 50 g and 100 g, use targets of 50 and 150 g. Add `duration` when the recipe specifies how long a pour should take.

## Check an integration
{: #check}

Enter the URL that the QR opens, or enter the URL of the JSON itself. If the browser cannot read the response, paste the page source or the JSON below. A browser can check a different domain when that server allows CORS. To read an HTTP `Link` header across domains, the server must also expose `Link`. To allow this site alone, use `Access-Control-Allow-Origin: https://beanzen.ru` and `Access-Control-Expose-Headers: Link`.

{% include roaster-profile-check.html %}

After publishing, scan the actual QR in Beanzen. Check the coffee, open a recipe and select **Brew**. For a catalog, check that the selected recipe appears in the library afterwards. [Try the example QR]({{ '/roasters/examples/inline-profile/' | relative_url }}).
