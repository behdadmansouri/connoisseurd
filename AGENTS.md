# Connoisseurd 🎨

An art-rating web app. "Letterboxd for paintings" meets neal.fun.

Rate famous paintings blind, one at a time, then get told what you were looking
at and what your ratings say about your taste.

## Architecture (v0.7)

Static site. No backend, no framework, no build step, no runtime dependencies.
Open `index.html` directly or run `npm run serve`.

| File | Purpose | Created |
|---|---|---|
| README.md | What this is and how to run it | 2026-08-08 |
| LICENSE | MIT for the code, per-image licences for `data/images/` | 2026-08-08 |
| .github/workflows/test.yml | CI: runs `npm test` on push and PR | 2026-08-08 |
| index.html | Page structure and entry point | 2026-07-13 |
| style.css | Design system, dark and light palettes | 2026-07-13 |
| app.js | Rating flow, reveal, taste profile, persistence | 2026-07-13 |
| data/paintings.source.json | Hand-authored painting content. **Edit this one.** | 2026-07-28 |
| data/paintings.js | Generated. Loaded by the page. Do not hand-edit. | 2026-07-20 |
| data/sources.json | Painting id to Wikimedia Commons file title | 2026-07-28 |
| data/credits.json | Generated. License and attribution per image. | 2026-07-28 |
| data/images/ | 40 width-capped JPEGs, named by painting id | 2026-07-28 |
| assets/fonts.css | Generated. Self-hosted Inter and Outfit. | 2026-07-28 |
| scripts/generate_data.js | Builds paintings.js from the source file | 2026-07-28 |
| scripts/fetch_images.js | Downloads and verifies images from Commons | 2026-07-28 |
| scripts/fetch_fonts.js | Downloads the webfonts | 2026-07-28 |
| scripts/serve.js | Local static server | 2026-07-28 |
| tests/test.js | Full suite, run with `npm test` | 2026-07-20 |
| docs/requirements.md | Product requirements | 2026-07-13 |
| docs/roadmap.md | Version plan | 2026-07-13 |
| package.json | Scripts and the single dev dependency (jsdom) | 2026-07-14 |
| .gitignore | Keeps node_modules out of history | 2026-07-28 |
| .claude/launch.json | Dev server config for the agent preview pane | 2026-07-29 |
| TODO.md | Open work and decisions not to reverse by accident | 2026-07-20 |
| SCHEDULE.md | The one recurring maintenance task | 2026-07-29 |
| memory/ | Project memory. Start at `memory/MEMORY.md`. | 2026-07-14 |

## Commands

```bash
npm test      # 97 checks: data, markup, statistics, sample gates, keyboard, full flow
npm run serve # http://localhost:3000
npm run data  # regenerate data/paintings.js after editing the source file
npm run images # refetch images (--force to overwrite, --only <id> for one)
```

## Design Principles

- Blind-first: paintings shown without context, rated before reveal
- Confidence is part of the claim: a card either earns its sentence or says what
  it is still waiting for. See `docs/requirements.md`.
- The painting owns the screen. On landscape viewports the controls sit in a
  side column so the artwork keeps the full height.
- Progressive depth: one killer sentence, then six axis sections on demand
- Dark by default, with a persisted three-state theme toggle
- Offline-first: no third-party requests at any point, works from `file://`
- Instant reversible actions over confirmation dialogs
- No em dashes anywhere

## Rules that are easy to break by accident

**Never hand-edit `data/paintings.js`.** It is generated. Edit
`data/paintings.source.json` and run `npm run data`. The test suite fails if the
two are out of sync.

**Never point `data/sources.json` at a non-free image.** The app ships its
images, so a non-free source is a redistribution problem, not just an
attribution one. `scripts/fetch_images.js` refuses anything that is not public
domain or CC, and a test asserts every shipped image has a free license.

**Attribution is baked in at build time, not fetched.** `scripts/generate_data.js`
folds `data/credits.json` into each painting so the reveal can name the source
without a network request, which would break the `file://` case. At least one
image is CC BY, where crediting is a licence condition rather than courtesy, so
the credit line renders for every painting uniformly.

**Community numbers are authored, not simulated.** `criticRating`, the five
axis averages and `polarization` are hand-set per painting in the source file.
An earlier version generated them with `Math.random()`, which made the
"Art Critics" score on the reveal scorecard meaningless and different on every
build. Generation is deterministic; rebuilding without editing the source
produces a byte-identical file.

**Every sample threshold has a recorded reason.** They all live in one block at
the top of `app.js` and are explained in `memory/taste_profile_statistics.md`.
A card below its threshold renders as what it is waiting for, never as silence
and never as a confident sentence. Lowering a number to make the summary screen
look fuller is the exact failure v0.7 existed to fix, and `npm test` pins both
sides of every gate.

**The painting screen stays live for 500ms after a rating is committed**, while
the lock-in animation plays. Guard new interactions there on
`state.awaitingReveal`, not on `state.screen`. Full history in
`memory/double_lock_in.md`.

**Entrance animations must not own the resting state.** Animate *from* hidden
with the stagger in the keyframes. Setting `opacity: 0` as the base style and
relying on the animation to turn it on means one skipped animation blanks the
screen.

**The A/B developer toggle for checkmark-slider submission, proposed in the
old v0.3 plan, is deliberately not being built.** Do not re-propose it without
a reason the earlier decision didn't already weigh.

## Data Sources

- Images: Wikimedia Commons, public domain only, attribution in `data/credits.json`
- Metadata: Wikidata and Wikipedia
- Explanations: written by hand, one per axis per painting

## Deployment

Static files. GitHub Pages or Netlify. Nothing to build.
