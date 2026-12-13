# Add Beanzen recipes to your store

Use the existing product URL behind the bag QR code. Export the coffee and its recipes from the store’s records when rendering that page or serving a JSON endpoint.

- Schema: https://beanzen.ru/assets/roasters/developer/brew-profile-0.5.schema.json
- To convert machine profiles, set schemaVersion to "0.7" and use https://beanzen.ru/assets/roasters/developer/brew-profile-0.7.schema.json
- For preparation steps, use [schema 0.6](https://beanzen.ru/assets/roasters/developer/brew-profile-0.6.schema.json). See https://beanzen.ru/assets/roasters/developer/recipe-with-preparation.json
- Working payload: https://beanzen.ru/assets/roasters/developer/coffee-with-recipes.json
- Browser checker: https://beanzen.ru/roasters/developers/#check
- Task for a coding agent — https://beanzen.ru/roasters/developers/#agent

Return the complete profile as UTF-8 JSON over HTTPS. Associate the schema with the JSON file in your editor. The two-recipe example uses `schemaVersion: "0.5"`. Include exactly one coffee, its `beans` and its linked recipes. Store stable UUIDv7 identifiers in your data. The set of `coffee[0].recipeIds` must equal the set of recipe IDs in the document. If the product has no recipes, leave out both `recipes` and `recipeIds`. For a recipes-only catalog, leave out `coffee`.

Leave `brews` and `gear` out of the QR profile. Equipment and water details can go inside a recipe as `brewer`, `grinder` and `water`. Use grams, seconds and °C. Step `target.weight` is the cumulative scale reading at the end of the step.

Place this in the server-rendered product page’s `<head>`. Replace the path with your own:

~~~html
<link rel="https://beanzen.ru/rel/brew-profile"
      href="/beanzen/profiles/ethiopia.json"
      type="application/json">
~~~

Serve the JSON as one public response with `Content-Type: application/json`, up to 2 MiB. Put all needed parameters into the profile URL. The app uses that URL as supplied. The discovery order is HTTP `Link`, HTML `<link>`, then one inline JSON block. Inline JSON needs the complete HTML response within 256 KiB.

Check the exact published URL in the browser checker. If CORS blocks the request, paste the original HTML or JSON. Finally scan the QR in Beanzen and confirm the coffee, recipe list and selected **Brew**.
