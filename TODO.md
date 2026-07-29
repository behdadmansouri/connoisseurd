# Open Tasks

- [x] Fix painting loading by downloading all images to `data/images/` and updating URLs, circumventing Wikimedia's hotlinking blocks.
- [x] Add an automated test suite (`tests/`) to verify UI logic (calibration UI triggers correctly, "oil on canvas" is hidden, Discover/Letterboxd data is sliced correctly).
- [x] Review all axes logic to ensure Beauty, Intrigue, and Impact expand correctly on the frontend without UI glitches.

## Done
- [x] Converted `paintings.json` to `paintings.js` to allow offline loading (v0.4).
- [x] Added "Art Critic" ratings to the scorecard (v0.4).
- [x] Centered landing page text (v0.4).
- [x] Replaced fetch logic with `window.PAINTINGS_DATA` to bypass local CORS restrictions (v0.4).
