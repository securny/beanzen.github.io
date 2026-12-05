# Roaster developer kit

The localized developer pages, downloadable examples and browser checker run on Jekyll and GitHub Pages. The QR demo supplies both example downloads through `_data/roaster_inline_example.json`.

The published schema mirrors `Sources/BeanZen/Resources/brew-profile.schema.json` in the app repository. For a schema update, copy the source JSON, then regenerate the browser module with Node and `@exodus/schemasafe@1.3.0`. The pinned development dependency can live outside the site checkout.

~~~sh
npm install --prefix /tmp/beanzen-schema-build --ignore-scripts @exodus/schemasafe@1.3.0
NODE_PATH=/tmp/beanzen-schema-build/node_modules node scripts/build_profile_validator.cjs
JEKYLL_ENV=production bundle exec jekyll build
python3 scripts/check_site.py _site
~~~

The validator reads public responses in the browser. It can access cross-origin response bodies and HTTP Link headers only when the shop exposes them. Browsers handle redirects and content encoding themselves. The Beanzen scan remains the final verification of the QR URL and imported recipe.

Covered acceptance scenarios: both page languages; downloaded data matching the demo; inline HTML, external HTML link, visible HTTP Link, direct JSON; unreadable URL and paste fallback; recipe catalog without coffee; missing properties, duplicate declarations, mismatched recipe IDs and partial HTTP responses. The checker does not attach pasted HTML nodes to the site.
