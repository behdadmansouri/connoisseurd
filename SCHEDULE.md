# Schedule

## Every 6 months, or before any public deploy

**Re-run the image pipeline and the test suite.**

```bash
npm run images -- --force && npm run data && npm test
```

**Why this is a recurring task and not a one-off:** Wikimedia Commons files get
renamed and occasionally deleted upstream. Three of the twenty original files
had already been renamed between v0.2 and v0.5, and because the old fetcher
built `upload.wikimedia.org` URLs by hand it received HTML error pages and saved
them as `.jpg`. Fifteen of twenty-three paintings shipped broken and nothing
noticed for two versions.

`scripts/fetch_images.js` now resolves through the Commons API, so a rename is a
loud failure rather than a silent one, and `npm test` verifies JPEG magic bytes.
But that only helps if someone runs it. If a fetch fails, find the new file
title on Commons and update `data/sources.json`.

Nothing else here runs on a cadence.
