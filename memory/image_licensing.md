---
name: image-licensing
description: Connoisseurd ships its images, so image sources must be free-licensed, not merely attributable
metadata:
  type: project
  updated: 2026-07-29
---

The app bundles its images rather than hotlinking them, so every image is
redistributed. A non-free source is a redistribution problem, not just a missing
credit.

`scripts/fetch_images.js` refuses to save anything whose Commons
`LicenseShortName` is not public domain, CC0, CC BY, or "no restrictions", and
`npm test` asserts every shipped painting has a free-licensed credit entry in
`data/credits.json`.

**Two paintings were dropped in v0.5 for this reason:** Maurizio Cattelan's
*Comedian* (2019, the duct-taped banana) and the Cecilia Giménez *Ecce Homo*
restoration (2012). Both are in copyright and neither has a free image on
Commons. They were replaced with Malevich's *Black Square* and Duchamp's
*Fountain*, which provoke the same "wait, is this art?" reaction the two entries
existed to provoke, and are genuinely public domain.

**How to apply:** if a future session wants those two back, or wants any modern
or contemporary work, the blocker is the image, not the data. Check the Commons
license first. Three Commons files had also been renamed upstream since v0.4
(Wanderer, Saturno, Arnolfini), which is why the fetcher resolves through the
API instead of constructing upload.wikimedia.org URLs: a rename becomes a loud
failure rather than a 200 response containing an HTML error page.
