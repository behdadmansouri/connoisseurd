# Completed work

## v0.6 (2026-07-29)

- Grew the set from 23 to 40 paintings. Chosen to widen what the taste profile
  can actually measure, not just to add volume: Nebamun and Fan Kuan give it a
  pre-1400 and a non-Western anchor, Rococo/Neoclassicism/Realism/Symbolism/
  Tonalism fill movement gaps, and several were picked for a wide public/critic
  gap so that axis has signal.
- Image attribution renders on every reveal, folded into paintings.js at build
  time because a runtime fetch of credits.json would break `file://`. One image
  is CC BY, where crediting is a condition rather than a courtesy.
- Landing screen gained a collapsed "how this works" panel.
- Taste profile can be saved as a 1200x630 PNG drawn on canvas, keeping the
  zero-runtime-dependency rule.
- Extracted `lifetimeEntries()`; the same profile-to-entries mapping had been
  written inline in three places.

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
