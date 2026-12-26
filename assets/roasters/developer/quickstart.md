# Add Beanzen recipes to your store

Use the existing product URL behind the bag QR code. Export the coffee and its recipes from the store’s records when rendering that page or serving a JSON endpoint.

Use 0.8 for mixed profiles, references from recipes to coffees, or multiple filters. For simple profiles, the builder chooses the earliest compatible version to support older apps. For a 0.8 profile, set `"schemaVersion": "0.8"`.

- [Beanzen Brew Profile 0.8 schema](https://beanzen.ru/assets/roasters/developer/brew-profile-0.8.schema.json)
- [Download a mixed profile](https://beanzen.ru/assets/roasters/developer/mixed-profile-0.8.json)
- [Coffee with two recipes](https://beanzen.ru/assets/roasters/developer/coffee-with-recipes.json)
- [Recipe with preparation steps](https://beanzen.ru/assets/roasters/developer/recipe-with-preparation.json)
- Browser checker: https://beanzen.ru/roasters/developers/#check
- Task for a coding agent — https://beanzen.ru/roasters/developers/#agent

Serve the complete UTF-8 JSON over HTTPS. One profile can contain multiple coffees and independent recipes. Use `coffee[].recipeIds` to list recipes under a coffee. Use `recipes[].recommendedFor.coffeeIds` to list coffees under a recipe. Match any explicit coffee or any of the alternative `recommendedFor.filters`. Within a filter, match every specified field on the same coffee and bean. Any value within a field suffices. Omit `recommendedFor` for a universal recipe. Give each item a stable UUIDv7 and resolve all links within this document.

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
