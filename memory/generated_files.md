---
name: generated-files
description: Which Connoisseurd files are build output, and what breaks if they are hand-edited
metadata:
  type: project
  updated: 2026-07-29
---

Four files in this repo are generated. They are committed (the app has no build
step and must work straight from a clone), which makes them look editable. They
are not.

| Generated | Built from | Command |
|---|---|---|
| `data/paintings.js` | `data/paintings.source.json` | `npm run data` |
| `data/credits.json` | Commons API | `npm run images` |
| `data/images/*.jpg` | `data/sources.json` | `npm run images` |
| `assets/fonts.css` + `assets/fonts/` | Google Fonts API | `npm run fonts` |

**What breaks:** `npm test` runs `scripts/generate_data.js --check`, which
fails if `data/paintings.js` differs by even a byte from what the source file
produces. So a hand-edit to the generated file fails the suite, and a later
regeneration silently discards it.

Generation is deterministic on purpose. The v0.4 generator called
`Math.random()` for `criticRating` and the axis averages, so every rebuild
produced a different file and the numbers meant nothing. See
[[community-numbers-are-authored]] if that file exists, otherwise the reasoning
is in `AGENTS.md`.
