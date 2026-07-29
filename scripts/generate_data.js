#!/usr/bin/env node
/**
 * Builds data/paintings.js from the hand-authored data/paintings.source.json.
 *
 * The v0.4 generator invented criticRating and all five axis averages with
 * Math.random() on every run, so the "Art Critics" score on the reveal
 * scorecard was noise uncorrelated with the painting, and it changed each time
 * the file was rebuilt. Those are now authored per painting in the source file
 * and this script only derives what can honestly be derived: the shape of the
 * community vote distribution.
 *
 * Everything here is deterministic. Rebuilding without editing the source
 * produces a byte-identical output file.
 *
 * Usage: node scripts/generate_data.js [--check]
 *   --check  exit non-zero if the committed data/paintings.js is stale
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SOURCE_PATH = path.join(ROOT, 'data', 'paintings.source.json');
const CREDITS_PATH = path.join(ROOT, 'data', 'credits.json');
const OUT_PATH = path.join(ROOT, 'data', 'paintings.js');

/**
 * Folds the image credit into each painting.
 *
 * Attribution has to reach the page, and the page cannot read credits.json at
 * runtime: a fetch would break the file:// case that the whole data-as-a-script
 * arrangement exists to support. So it is baked in here instead.
 *
 * Most of the set is public domain, where naming the source is courtesy. At
 * least one image is CC BY, where it is a licence condition, and the UI cannot
 * tell the difference at a glance. Carry both.
 */
function creditFor(credits, id) {
  const c = credits[id];
  if (!c) throw new Error(`no credit entry for ${id}. Run: npm run images`);

  const decode = (s) =>
    String(s || '')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();

  // The Artist field is free-form wiki markup, so stripping the tags leaves
  // the link text behind: a Flickr credit arrives as "Tulip Hysteria / Go to
  // albums". Drop the trailing navigation phrases and wiki user cruft.
  const author = decode(c.artist)
    .replace(/\s*\/\s*(go to|see|view)\b.*$/i, '')
    .replace(/\s*\((talk|user)\)\s*$/i, '')
    .replace(/^User:/i, '')
    .trim();

  return {
    license: c.license,
    // "anonymous" is the Commons convention for an unknown hand and reads
    // badly under a 3,400-year-old tomb painting.
    author: !author || author.toLowerCase() === 'anonymous' ? 'Unknown artist' : author,
    source: c.descriptionUrl
  };
}

/**
 * Turns an average and a polarization score into a plausible 1-10 histogram.
 *
 * Polarization near 0 gives a tight bell around the average: near-universal
 * agreement, the shape you want for The Starry Night. Polarization near 1
 * gives a bimodal split, a wall of 1s and a smaller wall of 10s with almost
 * nothing in between, which is what a room full of people actually does when
 * shown a urinal on a plinth. The old fixed stdDev of 1.5 drew the same bell
 * for both, which made the distribution graph decorative rather than
 * informative.
 *
 * The bimodal component is weighted so its mean is also `avg`, which keeps the
 * histogram's mean equal to the stated average regardless of polarization.
 */
function buildDistribution(avg, total, polarization) {
  const LOW = 1.8;
  const HIGH = 9.2;

  // Unimodal spread widens with polarization even before the split kicks in.
  const sigma = 0.9 + polarization * 1.6;
  // The bimodal component only starts contributing past the halfway mark.
  const splitWeight = polarization <= 0.5 ? 0 : (polarization - 0.5) / 0.5;

  const normal = (x, mean, sd) => Math.exp(-((x - mean) ** 2) / (2 * sd * sd));

  // `mu` drives both the unimodal centre and the share of the split sitting on
  // the HIGH lobe. Feeding it the target average directly does not work: the
  // scale is clipped at 1 and 10, so a target of 9.4 loses its right tail and
  // the histogram comes out at 9.0. Solve for the mu that makes the realized
  // mean hit the target instead. The mean is monotonic in mu, so bisection is
  // safe and converges in about 40 steps.
  const shapeFor = (mu) => {
    const highShare = Math.min(1, Math.max(0, (mu - LOW) / (HIGH - LOW)));
    const w = [];
    for (let i = 1; i <= 10; i++) {
      const unimodal = normal(i, mu, sigma);
      const bimodal =
        highShare * normal(i, HIGH, 1.1) + (1 - highShare) * normal(i, LOW, 1.1);
      w.push((1 - splitWeight) * unimodal + splitWeight * bimodal);
    }
    return w;
  };

  const meanFor = (w) => {
    const s = w.reduce((a, b) => a + b, 0);
    return w.reduce((acc, x, i) => acc + (i + 1) * (x / s), 0);
  };

  let lo = -4;
  let hi = 15;
  for (let step = 0; step < 60; step++) {
    const mid = (lo + hi) / 2;
    if (meanFor(shapeFor(mid)) < avg) lo = mid;
    else hi = mid;
  }
  const weights = shapeFor((lo + hi) / 2);

  const sum = weights.reduce((a, b) => a + b, 0);
  const dist = {};
  let assigned = 0;
  for (let i = 1; i <= 10; i++) {
    dist[i] = Math.round((weights[i - 1] / sum) * total);
    assigned += dist[i];
  }

  // Rounding leaves a remainder. Put it on the modal bucket so the total is
  // exact and the shape is undisturbed.
  const modal = weights.indexOf(Math.max(...weights)) + 1;
  dist[modal] += total - assigned;

  return dist;
}

function meanOf(dist) {
  let n = 0;
  let sum = 0;
  for (let i = 1; i <= 10; i++) {
    n += dist[i];
    sum += i * dist[i];
  }
  return sum / n;
}

function build() {
  const source = JSON.parse(fs.readFileSync(SOURCE_PATH, 'utf8'));
  const credits = JSON.parse(fs.readFileSync(CREDITS_PATH, 'utf8'));

  const paintings = source.map((p) => {
    const { average, totalRatings, polarization, axes } = p.community;
    const distribution = buildDistribution(average, totalRatings, polarization);

    return {
      id: p.id,
      image: p.image,
      title: p.title,
      artist: p.artist,
      country: p.country,
      year: p.year,
      movement: p.movement,
      medium: p.medium,
      location: p.location,
      criticRating: p.criticRating,
      community: {
        // Report the mean of the histogram we actually drew, not the authored
        // target. They agree to a rounding error, and this way the number on
        // the scorecard can never contradict the graph beside it.
        average: Number(meanOf(distribution).toFixed(1)),
        totalRatings,
        polarization,
        distribution,
        axes
      },
      story: p.story,
      credit: creditFor(credits, p.id)
    };
  });

  return 'window.PAINTINGS_DATA = ' + JSON.stringify(paintings, null, 2) + ';\n';
}

const output = build();

if (process.argv.includes('--check')) {
  const current = fs.existsSync(OUT_PATH) ? fs.readFileSync(OUT_PATH, 'utf8') : '';
  if (current !== output) {
    console.error('data/paintings.js is stale. Run: node scripts/generate_data.js');
    process.exit(1);
  }
  console.log('data/paintings.js is up to date.');
} else {
  fs.writeFileSync(OUT_PATH, output);
  const n = JSON.parse(fs.readFileSync(SOURCE_PATH, 'utf8')).length;
  console.log(`data/paintings.js written with ${n} paintings.`);
}
