# Completed work

## v0.5 (2026-07-29)

- Rebuilt the image pipeline. `setup_images.js` had hotlinked
  upload.wikimedia.org without a User-Agent and saved the HTML error pages as
  `.jpg`, so 15 of 23 paintings shipped broken while the TODO recorded the task
  as done. The 8 that worked were uncapped originals totalling 646MB, including
  a 311MB 20000x13313 scan. Replaced with `scripts/fetch_images.js`: Commons API
  resolution, width-capped thumbnails, magic-byte verification, license refusal,
  id-based filenames. 23/23 loading, 9.3MB total.
- Replaced `Math.random()` critic and axis scores with authored values, and
  added a per-painting polarization score driving a bimodal mixture model for
  the vote distribution.
- Built the taste profile: archetype, hottest take, critic-vs-crowd alignment,
  movement and era affinity, ACX axis lean.
- Added localStorage persistence, unseen-first rounds, working share, a
  persisted theme toggle, and self-hosted fonts.
- Fixed the duplicate `reveal-axis-craft` block, the blank-screen window in
  `switchScreen`, animation-dependent visibility, the clipped deep dive, the
  advanced-axis colour reset, the unescaped regex in `highlightArtist`, the
  progress bar, and `user-scalable=no`.
- Reworked the painting screen layout: the artwork had been rendering at
  173x221 on a 1280x720 viewport.
- Test suite from 3 assertions to 58.

## v0.4

- Converted `paintings.json` to `paintings.js` so the page loads from `file://`
  without hitting fetch/CORS.
- Added critic ratings to the reveal scorecard.
- Added the Discover / Letterboxd mode split.
- Centered the landing page text.
