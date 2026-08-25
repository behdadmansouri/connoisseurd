# Completed work

## Deployed (2026-08-25)

Live at <https://behdadmansouri.github.io/connoisseurd/>, public repo
`behdadmansouri/connoisseurd`, GitHub Pages building from `master` root, CI
running `npm test` on every push via `.github/workflows/test.yml`.

Before pushing, an independent code-reviewer subagent read the full v0.7 diff
and found two real, low-severity gaps, both fixed with regression tests before
merge: a `__proto__` key in a hand-edited localStorage profile could rewrite
`profile.ratings`' prototype during migration instead of being dropped, and the
"Where your taste sits" card could vanish outright (instead of reporting
pending) for a rater whose ratings so far sat in exactly one already-qualifying
movement with no other movement to compare against.

After the first deploy, `og:image` 404'd: it was pointed at
`the-starry-night.jpg`, but the painting's id and file are `starry-night`. Found
by curling the live URL rather than assuming the HTML being 200 meant the whole
page was correct, fixed, redeployed, and reconfirmed by curl that every core
asset (`style.css`, `data/paintings.js`, `assets/fonts.css`, the og:image)
returns 200 on the live origin. **Lesson for next deploy: curl every asset URL
referenced in `<head>`, not just the page itself.**

A full click-through of the live site by an independent e2e subagent (headless
Chromium, not just curl) confirmed the whole path end to end: Discover loads a
real decoded JPEG from the deployed origin, rating and lock-in reach the reveal
with real title/artist/scorecard, a full 10-painting round completed by
keyboard alone reaches the summary with real content, and the summary
correctly showed "Where your taste sits" as pending ("2 more Northern
Renaissance paintings") rather than a stat below its threshold, which is the
sample-gating behaviour v0.7 exists for, working under a first-time cold
profile on the live site. Escape from the summary returned to the landing
screen with persisted progress ("10 of 40 rated"), confirming localStorage
survives the full flow on the real origin, not just under jsdom. Theme toggle
re-themed visibly. Zero console errors and zero failed network requests across
the whole session.

## v0.7 (2026-08-08)

The "confidence is part of the claim" release. Came out of a full critique that
found the taste profile, which is the entire promised payoff, manufacturing
self-knowledge from noise. See [[taste_profile_statistics]] for the model.

- **Philosophy.** Added the principle to `docs/requirements.md` and derived
  everything else from it. Also stopped the about panel calling the authored
  community numbers "what everyone else gave it", which was the app's one
  actively misleading sentence.
- **Statistics.** Midrank percentiles (a perfect 10 on Starry Night used to read
  "kinder than 46% of voters" because ties counted against you); signed year
  parsing (the Egyptian tomb painting was entering the era correlation as +1350
  AD); real sample gates on every card with a "still waiting" state instead of
  silence; the Contrarian test moved from `meanAbsGap` to spread around the
  rater's own level.
- **The recognition axis.** One optional post-reveal question, "had you seen
  this before?", giving a recognition premium. The only measure in the app that
  does not depend on the authored crowd. Needed a storage migration, since
  `loadProfile` previously discarded any profile whose version it did not know.
- **Structure.** `state.screen` is the single routing source, replacing four
  guards that read `classList.contains('active')`. One memoized profile view
  model replaced three separate recomputations that each worded the hottest take
  differently. An escaping `` html`` `` tag replaced escaping split across call
  sites. A `paintingById` index replaced three linear scans, one of them inside
  a slider input handler.
- **Accessibility.** `inert` on inactive screens: the whole app had been a
  tab-order trap where the landing screen's Tab order walked through "Erase my
  profile". Focus now moves on every screen change, the reveal is announced, and
  the summary has keyboard support. Digits no longer hijack the primary slider
  while an advanced axis has focus.
- **Bugs.** Double lock-in (see [[double_lock_in]]); `transitionend` firing on
  the wrong property and snapping the deep dive open; the share card drawing
  before the fonts loaded, which defeated the wait added for exactly that; a
  broken image poisoning the `alt` text for the rest of the round; the deep dive
  having no way to close once open.
- **Shipping.** README, LICENSE, favicon, theme-color, og tags, `<noscript>`, CI.
- Test suite from 64 checks to 97, including the keyboard paths, which had been
  entirely uncovered.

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
