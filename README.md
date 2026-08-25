# Connoisseurd 🎨

Rate famous paintings blind, one at a time, then get told what you were looking
at and what your ratings say about your taste.

No names, no titles, no dates until after you commit to a score. Then the app
shows you the painting's reception and the critical consensus, and after ten of
them it works out something about you: how far you sit from the crowd, whether
your ordering tracks critics or the public, which movements and centuries you
reward, and which of five dimensions you are actually responding to.

## Running it

There is no build step and no runtime dependency. Open `index.html` directly, or:

```bash
npm run serve
```

That serves the folder at <http://localhost:3000>. The app also works from
`file://`, because every font and image is local and nothing is ever fetched
from a third party.

## Commands

```bash
npm test       # 96 checks: data integrity, markup, statistics, keyboard, full flow
npm run serve  # http://localhost:3000
npm run data   # regenerate data/paintings.js after editing the source file
npm run images # refetch images from Wikimedia Commons (needs ImageMagick 7)
npm run fonts  # refetch the self-hosted webfonts
```

`npm run images` shells out to ImageMagick 7's `magick` binary to re-encode
downloads at 1600px. It is the only tool outside Node that any script needs, and
only that one script needs it.

## What is authored and what is computed

Worth knowing before reading the numbers, and stated in the app itself:

**Authored by hand, per painting**, in `data/paintings.source.json`: the critic
rating, the community average, the five axis averages, a polarization score, and
six paragraphs of text. There is no server, so there are no collected votes.
The community figures are a researched estimate of a work's reception, not data.

**Generated**, by `scripts/generate_data.js`: the 1-to-10 vote distribution
behind each painting, built from the authored average and polarization, with the
displayed average recomputed from the histogram actually drawn so the number can
never contradict the graph beside it. Also the per-image licence credits, folded
in at build time from `data/credits.json`.

**Computed in your browser**, per person: everything in the taste profile.

## Confidence is part of the claim

The taste profile is the whole point of the app, so it is held to a rule: every
card either earns its sentence or says what it is still waiting for. A card that
cannot yet support a claim renders as "2 more Romantics and this says
something", never as silence and never as a confident sentence off two
paintings. The thresholds all live in one block at the top of `app.js`, and
`npm test` pins both sides of every one of them.

## Deploying

Static files. Deployed at <https://behdadmansouri.github.io/connoisseurd/> via
GitHub Pages, building from `master`. Nothing to build locally; Pages serves the
repo as-is.

The `og:` tags in `index.html` are pinned to that URL. Forking this to a
different domain means rewriting `og:url` and `og:image` to match, or a shared
link unfurls blank. For an app whose headline feature is a shareable taste
card, that is worth not forgetting.

Before any public deploy, run the image pipeline once. Commons files get renamed
upstream and a rename used to be a silent failure. See `SCHEDULE.md`.

## Licence

Code and written content MIT. The 40 images keep their own licences: 39 public
domain, one CC BY 2.5 where attribution is a condition rather than a courtesy.
See [LICENSE](LICENSE) for the details and the obligations.

## Project docs

- [`docs/requirements.md`](docs/requirements.md) is the philosophy and the feature spec
- [`docs/roadmap.md`](docs/roadmap.md) is the version history and what is next
- [`AGENTS.md`](AGENTS.md) is the file index and the rules that are easy to break by accident
- [`TODO.md`](TODO.md) is the open work
