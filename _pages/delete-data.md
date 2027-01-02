---
layout: page
title: "Delete Beanzen data"
intro: "Beanzen has no accounts. Your coffee journal is stored on your device, so you control its removal."
description: "Beanzen has no accounts. Your coffee journal is stored on your device, so you control its removal."
lang: en
key: delete-data
permalink: /delete-data/
sections:
  - id: records
    title: "Journal records"
  - id: tokens
    title: "Saved Hoto tokens"
  - id: fellow-aiden
    title: "Fellow Aiden"
  - id: all-data
    title: "All local data"
  - id: copies
    title: "Saved copies and backups"
  - id: contact
    title: "Support requests"
---
{% assign locale = site.data.languages | where: 'code', page.lang | first %}{% assign prefix = locale.prefix | default: '' %}

## Delete journal records and photos {#records}

Open the relevant brew, coffee or equipment record in Beanzen, choose its delete action, and confirm the deletion. Remove individual photos from the record's photo controls where available.

Deleting an item removes it from Beanzen's local journal. It does not delete copies you previously saved to Photos, exported, shared, or backed up.

## Clear saved Hoto scale tokens {#tokens}

On the brewing screen, **press and hold RESET** to clear the saved Hoto tokens. A regular tap resets the brew; the long press clears saved tokens. Do this **before uninstalling**, because iOS Keychain items can survive app removal.

Clearing a token means you may need to repeat Xiaomi setup before connecting to that scale. It does not delete your Xiaomi account or remove data held by Xiaomi. To manage that account, use Xiaomi's account controls.

## Sign out of Fellow or delete an Aiden profile {#fellow-aiden}

**To remove a profile from the brewer**, open **History → Gear → Fellow Aiden → My recipes** in Beanzen. Choose the recipe and tap **Delete**. Check the profile and brewer names before confirming. Beanzen sends the deletion request to Fellow. Your original Beanzen recipe and brew records stay in your journal.

**To sign out of Fellow**, tap **Sign out** on the brewer page. Beanzen removes both Fellow tokens from your device. Your Fellow account and Aiden profiles remain. If you connected Fellow, sign out before uninstalling Beanzen. On iOS, a token in Keychain can survive app removal.

Fellow manages other account data. See the [Fellow Privacy Policy](https://fellowproducts.com/policies/privacy-policy).

## Remove all local app data {#all-data}

Before starting, save any images or notes you need and verify any device backup you intend to rely on. Shared images are not a full journal backup, and the current interface has no complete file export command. This action can permanently remove your local history.

- **Android:** open your device's Settings, find **Apps → Beanzen → Storage** (wording varies), and choose **Clear storage / Clear data**. You can also uninstall the app. If applicable, sign out of Fellow and clear saved Hoto tokens first.
- **iOS:** if applicable, sign out of Fellow and clear saved Hoto tokens in Beanzen first. Then open **Settings → General → iPhone Storage → Beanzen → Delete App**. Choose **Delete App**, not **Offload App**, because offloading preserves app data.

Menu names depend on your operating-system version. These actions remove application data on that device. They do not remove separate exports, saved images, backups, or information held by a third-party service.

## Remove saved files, photos and backups {#copies}

Delete copies separately from the Files or Photos app, your chosen sharing destination, and any device backup service. Check recently deleted folders if you want to remove those copies permanently. A backup restore can bring back previously saved app data.

Beanzen has no developer-operated server holding a copy of your journal, so there is no remote Beanzen account deletion request to submit.

## Request deletion of support correspondence {#contact}

Email **[{{ site.email_address }}](mailto:{{ site.email_address }}?subject=Beanzen%20data%20deletion%20request)** with the subject **Beanzen data deletion request**. Identify the support conversation you want removed, preferably from the address you used to contact us. We may ask for the minimum information needed to verify the request.

We delete the support information we hold when it is no longer needed to handle your request and related follow-up, unless we must keep it by law. We will explain any applicable retention requirement in our reply. The developer cannot remotely erase records stored only on your device.

For help with local deletion, use the same email address. No Beanzen login or app reinstallation is required to contact us. See the [Privacy Policy]({{ prefix | append: '/privacy/' | relative_url }}) for more detail.
