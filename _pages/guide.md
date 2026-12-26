---
layout: page
title: "Brewing guide"
seo_title: "How to Brew Coffee with or without Bluetooth Scales"
description: "Scan the QR code in Beanzen for V60, French press and drip bag recipes. Follow the steps with a kitchen scale or Bluetooth scale and save your brew in the journal."
intro: "Follow a recipe with or without Bluetooth scales and save your brew in the journal."
lang: en
key: guide
permalink: /guide/
---

## 1. Scan a coffee bag {#scan}

Tap the QR icon on the brewing screen. A QR code can open a coffee card, recipes or both if the roaster has published them for Beanzen. You can also scan the label directly. Try that if the bag has no QR code or the linked page has no Beanzen profile. Check the suggested coffee details before saving.

Tap **Library** to select a photo of the code. If there are several codes, tap the one you want. Tap **Link** to open a copied address. Beanzen only reads the clipboard when you tap this button. You can switch between available rear cameras in the scanner.

You can also [choose from 38 templates or create your own recipe]({{ '/recipes/#library' | relative_url }}).

### Open a recipe in Beanzen {#recipes}

On a phone with the app installed, tap “Open in Beanzen”. On a second screen, use the QR code below. Tap the QR icon in Beanzen and point the camera at the code.

{% include guide-recipes.html open_label="Open in Beanzen" alt="QR code for this page with V60, French press and drip bag recipes" %}

Choose **Demo V60**, **Demo French press** or **Demo Drip Bag** and tap **Brew**. Enter your coffee dose. Beanzen adjusts the water amounts and tells you when to pour. You can [use a regular kitchen scale](#without-bluetooth-scales).

**For a 12 g drip bag**, open the bag, hang it over a tall cup and zero the scale. Heat the water to 93 °C. Start the timer and pour 60 g of water. At 30 seconds, pour until the scale reads 120 g. At one minute, pour to 180 g. Let the water drain and remove the bag.

The same steps work with a QR code on a coffee bag when the roaster [adds a recipe to the coffee page]({{ '/roasters/' | relative_url }}).

[Create your own recipe]({{ '/recipe-builder/' | relative_url }}) and share it on your website.

## 2. Connect your scale {#connect}

If you’re using a regular kitchen scale or just want to try a recipe, skip to [brewing without Bluetooth scales](#without-bluetooth-scales).

Check your model in the [Bluetooth scale catalog]({{ '/scales/' | relative_url }}). If you have a [Futula Kitchen Scale 3]({{ '/scales/#lfsmart-scale' | relative_url }}), look for it under LFSmart Scale.

1. Turn on the scale and Bluetooth.
2. Close other apps connected to the scale.
3. Open Beanzen and allow Bluetooth or Nearby Devices access.
4. Tap **FIND**. Select your scale if prompted.

If the scale is not found, restart it and check permissions in your phone settings.

**HOTO:** use the Xiaomi account and region where your scale is registered. See [Hoto setup]({{ '/support/#hoto' | relative_url }}).

## 3. Set up your brew {#prepare}

Place your brewing vessel on the scale and press the tare button on the scale.

To enter the coffee weight by hand, tap the dose at the top of the screen. To weigh it, tap **DOSE**. Beanzen uses the dose to calculate the brew ratio.

Select your coffee, grinder, brewer and water. [Match your grind setting]({{ '/grind-calculator/' | relative_url }}) and [check your water composition]({{ '/water-calculator/' | relative_url }}). You can add these details later in History.

For espresso, weigh the cup and beverage. For filter coffee, the measured weight depends on where you place the brewer.

## 4. Record the brew {#record}

Tap **START**. Follow weight, flow, ratio and time.

- **PAUSE** pauses the app timer.
- **GO ON** resumes it.
- **FINISH** ends the brew.
- **HOLD** freezes readings in the app.
- **LIVE** returns to current readings.

The scale timer has its own capabilities. Check your model before relying on synchronization.

Auto-stop pauses the timer when you remove the cup. It requires at least 20 g and negative weight for five seconds. It does not stop the machine.

HOLD is unavailable after cup removal and in GaggiMate mode. Auto-stop is disabled during HOLD. See [automatic controls]({{ '/features/#automatic' | relative_url }}).

### Follow a recipe {#recipe}

Open a recipe, tap **Brew** and enter your dose. Complete any preparation steps before starting the timer. Connect your Bluetooth scale and tap **START**.

While you pour, the circle on the chart shows the grams remaining. As you approach the target, the countdown to the next step appears. Two short tones give you advance notice. A longer tone marks the change. [How to read the prompts]({{ '/recipes/#guidance' | relative_url }})

Pause to see the whole plan. Tap a step between the charts to check its details. When you’re done, tap **PAUSE**, then **FINISH**.

### Brew without Bluetooth scales {#without-bluetooth-scales}

1. Open a recipe and tap **Brew**.
2. With Bluetooth scales disconnected, turn on **NO BT SCALE**. You can also do this before selecting a recipe. Tap **START**.
3. Follow the timer and pour prompts. When you’re done, tap **PAUSE**, then **FINISH**.

The weight and flow on screen come from the recipe. If you’re using a regular kitchen scale, check its reading against the recipe target. The journal entry keeps a link to the recipe.

## 5. Open your journal {#journal}

Tap the list control or swipe from the brewing screen to History. Open a brew to view its charts or add notes, ratings and photos. Very short or empty sessions may not be saved.

History has **Brews**, **Coffee**, **Recipes** and **Gear** tabs. The heading shows how many records are in the open tab. If you search, it shows the number of matches. A brew, coffee, equipment or water record can hold up to 10 photos.

To brew again using the same measurements as targets, open the previous brew and tap **Repeat Brew**. Tap [**Save as Recipe**]({{ '/recipes/#save' | relative_url }}) to create a separate plan with editable steps.

To calculate extraction yield, enter the dose, beverage weight and measured TDS. Measure TDS with a refractometer.

## 6. Connect GaggiMate {#machine}

Add a GaggiMate part to your brewer. Enter its local address. Enable **Use for brewing**.

Connect the phone and machine to the same local network. Allow local-network access when asked. A VPN or guest-network isolation can block the connection.

Beanzen records the channels your machine provides. The machine starts and ends the shot. Beanzen does not control the pump or edit recipes.

Use a trusted network for the local HTTP and WebSocket connections.

## 7. Import from Beanconqueror {#files}

Open **History → + → Import from Beanconqueror**. Select the export folder or ZIP with its related files.

Review the import preview. Repeated imports can add records. **Override** replaces matching records.

## 8. Create a brew image {#share-image}

1. Open a saved brew with a cover photo.
2. Tap **Share image** at the bottom of the brew card.
3. Choose the sections: **Coffee**, **Brewer**, **Grinder**, **Water**, **Tasting** or **Brew**.
4. Tap **Share** to save the picture or send it through another app. On Android, choose **Save to gallery** in the share menu.

The preview updates as you pick sections. If a section is empty, fill it in on the brew record before adding it to the image.

Beanzen adds the selected details to your photo. The picture does not include measurement charts.

## 9. Keep your data {#data}

The journal stays on your device. Device backups depend on your OS settings. Beanzen has no complete journal file export.

Before deleting the app, save the images or notes you need. Check any device backup you plan to use. See [data deletion]({{ '/delete-data/' | relative_url }}).

For help, email [hello@beanzen.ru](mailto:hello@beanzen.ru). Include the app version, OS version, scale model, firmware and steps that led to the problem.
