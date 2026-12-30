---
layout: page
title: "For coffee roasters"
seo_title: "Brewing Recipes via QR Codes for Coffee Roasters"
description: "Make your recipes available in Beanzen from the QR code on your coffee bag. Embed them on your site or link to a JSON profile or API."
intro: "Share your recipe through the QR code on the bag. Home brewers and café teams can scan the code and enter their dose. Beanzen shows them when and how much to pour."
lang: en
key: roasters
permalink: /roasters/
contact:
  title: Need help connecting your website to Beanzen?
  offer: Beanzen can help you update your site so customers can open your recipes by scanning the QR code on the bag.
  hint: Add a link to your coffee’s product page and send the message from your email app.
  subject: Adding Beanzen to our website
  body: |-
    Hello!

    We’d like customers to open our recipes in Beanzen by scanning the QR code on the bag. We need help updating our website.

    Coffee product page — [insert link]
actions:
  - { title: "Open the profile builder", url: "/roasters/profile-builder/" }
  - { title: "Check a QR destination", url: "/roasters/developers/#check" }
---

## How **Beanzen** helps you {#benefits}

- **Saves you the work of building your own app**, publishing it on the App Store and Google Play, and providing ongoing technical support.
- **Handles integration with [more than 25 Bluetooth scale models]({{ '/scales/' | relative_url }})** and adds support for new models as they come out.
- **Spares you the work of building and maintaining a [grind calculator]({{ '/grind-calculator/#recipe' | relative_url }})** for 292 grinder models from 89 brands.
- **Helps small roasteries compete with larger ones** by giving their customers the same tools — a mobile app, interactive recipes and a grind calculator.
- **Lets you keep the QR codes you’ve already printed.** If they point to pages on your website, you can add recipes even for bags you’ve already sold.
- **Helps the cafés you supply standardize their brewing**, [use fewer beans to dial in new lots]({{ '/cafes/#cost' | relative_url }}) and keep the flavor consistent across shifts.
- **Lets you guide customers long after they buy a bag.** Beanzen walks them through every step of your recipe, even if they’ve never brewed a pour-over before.

## Brewing picks up where roasting leaves off

“Ripe cherry” on the bag tells people what to look for in the cup. How would you brew this coffee to bring out both the sweetness of the fruit and that hint of tartness?

When you chose a roast profile for this lot, you already had a particular cup in mind. Share the recipe you used as a reference. For a pour-over, include your dose, water temperature and the timing and size of each pour.

Your customers may use different water and grinders. Your recipe gives them a starting point for the first cup. From there, they can adjust the grind to taste.

## Getting your coffee onto retail shelves {#retail}

In a café, a barista can explain how to brew your coffee at home. In a supermarket, shoppers are on their own with the bag.

Imagine giving your customers a personal brewing guide with every bag of coffee.

They put a cup on the scale, set their phone beside it and start your recipe. Beanzen tells them when to pour, how much water to add and when to pause. With a Bluetooth scale connected, the app tracks each pour as they brew.

Your customers don’t have to memorize the steps, work out the ratios or keep an eye on a stopwatch.

**You can guide your customers through every cup they brew, even if you sell your coffee in thousands of stores.**

## Add a recipe to your website

If the QR code points to a page you control, **you can keep the packaging you already printed**. Add one or more recipes to that page. For example, let customers choose between V60 and French press. Beanzen adjusts the water to the dose they use.

[Try the recipes in Beanzen]({{ '/guide/#recipes' | relative_url }}) or [see how a café can dial in a new coffee]({{ '/cafes/' | relative_url }}).

{% include roaster-contact.html %}

To set it up yourself, choose one of the two options below. If the recipes are already in your store catalog, share the [store integration guide]({{ '/roasters/developers/' | relative_url }}) with your developer. It includes a quick start for your IDE, the JSON Schema and a complete example.

## 1. Embed the data in your page

1. [Open the coffee profile builder]({{ '/roasters/profile-builder/' | relative_url }}), enter your coffee details and add brewing recipes. To add instructions before the timer starts, select **+ Add preparation step**. Enter an action and an optional comment.
2. Select **Generate HTML**, then **Copy HTML**.
3. Paste the HTML block into the source of the page linked from the bag’s QR code. If a developer manages your site, send them the block.

The builder puts the data in a `<script>` tag with the type `application/json`. See below if you want to write the block by hand.

## 2. Use a separate API or JSON file

Return the complete coffee profile in a single response with `Content-Type: application/json`. Use either of these methods to declare the profile URL.

### An HTML `<link>` tag

Add the tag to the `<head>` of the page linked from the QR code.

~~~html
<link rel="https://beanzen.ru/rel/brew-profile"
      href="https://your-roastery.example/profiles/coffee.json"
      type="application/json">
~~~

### An HTTP `Link` header

Add the header to the page response or a redirect in the QR code’s redirect chain.

~~~http
Link: <https://your-roastery.example/profiles/coffee.json>; rel="https://beanzen.ru/rel/brew-profile"; type="application/json"
~~~

Include all parameters your API needs in the profile URL. Serve the page and profile over HTTPS. Beanzen looks for the HTTP `Link` header first, then the HTML `<link>` tag, then the embedded `<script>`.

## Check the result

[Check the URL on your bag]({{ '/roasters/developers/#check' | relative_url }}), then scan the QR code in Beanzen. Verify the coffee name, the number of recipes and the steps for each brewing method.

To try it without a website, open the [QR code in the guide]({{ '/guide/#recipes' | relative_url }}) on another screen and scan it. Beanzen opens the V60, French press and drip bag recipes without adding a sample coffee.

The [coffee bag example]({{ '/roasters/examples/inline-profile/' | relative_url }}) also includes **Beanzen Demo Coffee** and a 250 g bag.

## Write the embedded block by hand

[See a recipe with a pause and water targets based on the coffee dose]({{ '/roasters/developers/#fields' | relative_url }}).

The builder picks the earliest compatible version of Beanzen Brew Profile. A mix of coffee-specific and standalone recipes requires version 0.8. If you prepare the profile by hand, put it in one block in the source HTML of the coffee page.

~~~html
<script id="beanzen-brew-profile" type="application/json">
{
  "schemaVersion": "0.8",
  "coffee": [{
    "id": "019a55b0-0000-7000-8000-000000000001",
    "roaster": "Example Roaster",
    "name": "Example lot",
    "beans": [{"country": "KE", "processing": "washed"}]
  }]
}
</script>
~~~

For a product page, include the coffee and its linked recipes. For a collection, you can include several lots. Include bag details only when they describe that individual bag. A product's standard package size does not identify a particular bag. Use stable UUIDv7 identifiers for the coffee and recipes.

Serialize the JSON and escape every `<` as `\u003c` before embedding it. Do not include customer details, private keys or raw Data Matrix marking data. Keep the profile in the initial HTML, without an iframe or a JavaScript fetch.

For integration questions, email [hello@beanzen.ru](mailto:hello@beanzen.ru).
