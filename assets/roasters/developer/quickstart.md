# Add Beanzen recipes to your store

Use the existing product URL behind the bag QR code. Export the coffee and its recipes from the store’s records when rendering that page or serving a JSON endpoint.

Set `"schemaVersion": "0.7"` in the profile. Use the same schema for coffee, recipes with preparation steps and machine profiles.

- [Beanzen Brew Profile 0.7 schema](https://beanzen.ru/assets/roasters/developer/brew-profile-0.7.schema.json)
- [Coffee with two recipes](https://beanzen.ru/assets/roasters/developer/coffee-with-recipes.json)
- [Recipe with preparation steps](https://beanzen.ru/assets/roasters/developer/recipe-with-preparation.json)
- Browser checker: https://beanzen.ru/roasters/developers/#check
- Task for a coding agent — https://beanzen.ru/roasters/developers/#agent

Return the complete profile as UTF-8 JSON over HTTPS. Associate the schema with the JSON file in your editor. For a product page, include exactly one coffee, its `beans` and its linked recipes. Store stable UUIDv7 identifiers in your data. The set of `coffee[0].recipeIds` must equal the set of recipe IDs in the document. If the product has no recipes, leave out both `recipes` and `recipeIds`. For a recipes-only catalog, leave out `coffee`.

List preparation steps first in `steps`, in the order they happen. Give each an `action` and an optional `comment`. Start the first brewing step at `"time": 0`.

Leave `brews` and `gear` out of the QR profile. Equipment and water details can go inside a recipe as `brewer`, `grinder` and `water`. Use grams, seconds and °C. Step `target.weight` is the cumulative scale reading at the end of the step.

Place this in the server-rendered product page’s `<head>`. Replace the path with your own:

~~~html
<link rel="https://beanzen.ru/rel/brew-profile"
      href="/beanzen/profiles/ethiopia.json"
      type="application/json">
~~~

Serve the JSON as one public response with `Content-Type: application/json`, up to 2 MiB. Put all needed parameters into the profile URL. The app uses that URL as supplied. The discovery order is HTTP `Link`, HTML `<link>`, then one inline JSON block. Inline JSON needs the complete HTML response within 256 KiB.

Check the exact published URL in the browser checker. If CORS blocks the request, paste the original HTML or JSON. Finally scan the QR in Beanzen and confirm the coffee, recipe list and selected **Brew**.
