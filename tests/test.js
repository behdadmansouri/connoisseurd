/**
 * Connoisseurd test suite.
 *
 * Run: npm test
 *
 * The v0.4 suite made three assertions and passed while 15 of 23 paintings
 * were shipping as saved HTML error pages renamed to .jpg, because nothing
 * checked that an image file was actually an image. Data integrity is
 * therefore checked first and hardest here.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');

let passed = 0;
let failed = 0;
const failures = [];

function check(name, fn) {
  try {
    const result = fn();
    if (result === false) throw new Error('returned false');
    // A promise here means the body awaited something and this function walked
    // away from it, so the assertions inside would land after the run finished
    // and the check would pass no matter what. Fail loudly instead: do the
    // awaiting outside check(), then assert synchronously.
    if (result && typeof result.then === 'function') {
      throw new Error('check() body is async; await outside the check and assert synchronously');
    }
    passed++;
    console.log(`  ok   ${name}`);
  } catch (err) {
    failed++;
    failures.push(`${name}: ${err.message}`);
    console.error(`  FAIL ${name}\n       ${err.message}`);
  }
}

function group(title) {
  console.log(`\n${title}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function near(a, b, tol, msg) {
  assert(Math.abs(a - b) <= tol, `${msg} (${a} vs ${b}, tolerance ${tol})`);
}

// --- Load the app in a DOM ---

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dataScript = fs.readFileSync(path.join(ROOT, 'data', 'paintings.js'), 'utf8');
const appScript = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://example.test/' });
const window = dom.window;
const document = window.document;

// jsdom has no layout engine: scrollTo is unimplemented and warns on every
// screen change, and images never load on their own.
window.scrollTo = () => {};
window.Image = class {
  constructor() {
    this._src = '';
    this.onload = null;
    this.onerror = null;
  }
  set src(v) {
    this._src = v;
    setTimeout(() => this.onload && this.onload(), 0);
  }
  get src() {
    return this._src;
  }
};

window.eval(dataScript);
window.eval(appScript);
document.dispatchEvent(new window.Event('DOMContentLoaded'));

const PAINTINGS = window.PAINTINGS_DATA;
const C = window.Connoisseurd;

const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = (ms = 700) => new Promise((r) => setTimeout(r, ms));

// --- Data integrity ---

group('Data');

check('paintings.js exposes a non-empty array', () => {
  assert(Array.isArray(PAINTINGS) && PAINTINGS.length > 0, 'PAINTINGS_DATA missing or empty');
});

check('every painting has the fields the UI reads', () => {
  const required = ['id', 'image', 'title', 'artist', 'year', 'movement', 'medium', 'criticRating', 'community', 'story'];
  PAINTINGS.forEach((p) => {
    required.forEach((f) => assert(p[f] !== undefined && p[f] !== '', `${p.id || '?'} is missing ${f}`));
    assert(p.community.distribution, `${p.id} has no distribution`);
    assert(p.community.axes, `${p.id} has no axis averages`);
    assert(p.story.killer, `${p.id} has no killer sentence`);
  });
});

check('every axis the reveal renders has real text', () => {
  const axes = ['context', ...C.ADVANCED_AXES.map((a) => a.id)];
  PAINTINGS.forEach((p) => {
    axes.forEach((a) => {
      const text = p.story.axesText[a];
      assert(typeof text === 'string' && text.length > 40, `${p.id} has no usable ${a} text`);
    });
  });
});

check('painting ids are unique', () => {
  const ids = PAINTINGS.map((p) => p.id);
  assert(new Set(ids).size === ids.length, 'duplicate painting id');
});

// This is the assertion the old suite lacked. A saved Wikimedia error page is
// a perfectly good file; it just is not a JPEG.
check('every image file exists and starts with JPEG magic bytes', () => {
  PAINTINGS.forEach((p) => {
    const file = path.join(ROOT, p.image);
    assert(fs.existsSync(file), `${p.id}: ${p.image} does not exist`);
    const fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(3);
    fs.readSync(fd, head, 0, 3, 0);
    fs.closeSync(fd);
    assert(
      head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff,
      `${p.id}: ${p.image} is not a JPEG (starts with ${head.toString('hex')})`
    );
  });
});

check('no image is large enough to stall a browser', () => {
  PAINTINGS.forEach((p) => {
    const bytes = fs.statSync(path.join(ROOT, p.image)).size;
    assert(bytes < 2 * 1024 * 1024, `${p.id} is ${(bytes / 1024 / 1024).toFixed(1)}MB`);
  });
});

check('distributions sum to the stated rating count', () => {
  PAINTINGS.forEach((p) => {
    const sum = Object.values(p.community.distribution).reduce((a, b) => a + b, 0);
    assert(sum === p.community.totalRatings, `${p.id}: ${sum} != ${p.community.totalRatings}`);
  });
});

check('the displayed average matches the histogram it sits next to', () => {
  PAINTINGS.forEach((p) => {
    const d = p.community.distribution;
    let n = 0;
    let total = 0;
    for (let i = 1; i <= 10; i++) {
      n += d[i];
      total += i * d[i];
    }
    near(total / n, p.community.average, 0.05, `${p.id} average disagrees with its distribution`);
  });
});

check('scores are all inside 1-10', () => {
  PAINTINGS.forEach((p) => {
    const vals = [p.community.average, p.criticRating, ...Object.values(p.community.axes)];
    vals.forEach((v) => {
      assert(typeof v === 'number', `${p.id} has a non-numeric score: ${v}`);
      assert(v >= 1 && v <= 10, `${p.id} has an out-of-range score: ${v}`);
    });
    assert(p.community.polarization >= 0 && p.community.polarization <= 1, `${p.id} polarization out of range`);
  });
});

check('critic scores are not random noise around the crowd', () => {
  // The v0.4 generator drew criticRating from Math.random(), which produced no
  // relationship to the painting at all. Authored values should correlate.
  const r = C.pearson(
    PAINTINGS.map((p) => p.criticRating),
    PAINTINGS.map((p) => p.community.average)
  );
  assert(r !== null && r > 0.3, `critic/crowd correlation is ${r}, which looks like noise`);
});

check('polarized paintings really do have wider spreads', () => {
  const spread = (p) => {
    const d = p.community.distribution;
    const n = p.community.totalRatings;
    const mu = p.community.average;
    let v = 0;
    for (let i = 1; i <= 10; i++) v += d[i] * (i - mu) ** 2;
    return Math.sqrt(v / n);
  };
  const r = C.pearson(PAINTINGS.map((p) => p.community.polarization), PAINTINGS.map(spread));
  assert(r !== null && r > 0.7, `polarization/spread correlation is only ${r}`);
});

check('data/paintings.js is regenerated from its source', () => {
  execFileSync('node', [path.join(ROOT, 'scripts', 'generate_data.js'), '--check'], { cwd: ROOT });
});

check('the set is big enough for more than one round of variety', () => {
  assert(PAINTINGS.length >= C.ROUND_SIZE * 3, `only ${PAINTINGS.length} paintings`);
});

check('every painting carries its attribution into the page', () => {
  // credits.json cannot be read at runtime without a fetch, which would break
  // the file:// case, so the credit is baked into paintings.js at build time.
  PAINTINGS.forEach((p) => {
    assert(p.credit, `${p.id} has no embedded credit`);
    assert(p.credit.license, `${p.id} credit has no license`);
    assert(/^https:\/\//.test(p.credit.source), `${p.id} credit source is not a URL`);
    assert(p.credit.author !== 'anonymous', `${p.id} shows the raw Commons "anonymous"`);
  });
});

check('every image is credited with a free license', () => {
  const credits = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'credits.json'), 'utf8'));
  PAINTINGS.forEach((p) => {
    const c = credits[p.id];
    assert(c, `${p.id} has no credit entry`);
    assert(/public domain|cc0|cc by|no restrictions/i.test(c.license), `${p.id} license is "${c.license}"`);
  });
});

// --- Markup ---

group('Markup');

check('no duplicate element ids', () => {
  // v0.4 shipped the Craft deep-dive block twice with identical ids, so the
  // second copy never populated and rendered as an empty section.
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  const dupes = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
  assert(dupes.length === 0, `duplicated: ${dupes.join(', ')}`);
});

check('pinch zoom is not disabled', () => {
  const viewport = document.querySelector('meta[name="viewport"]').content;
  assert(!/user-scalable\s*=\s*no/.test(viewport), 'viewport blocks zoom');
  assert(!/maximum-scale/.test(viewport), 'viewport caps zoom');
});

check('nothing is fetched from a third-party origin at load', () => {
  // The app is meant to run offline and from file://.
  const external = [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
  assert(external.length === 0, `external references: ${external.join(', ')}`);
});

check('no em dashes in anything authored here', () => {
  // House rule, and easy to reintroduce without noticing. data/credits.json is
  // exempt: it is upstream Commons attribution text, and rewriting it would
  // falsify the credit.
  const roots = ['app.js', 'index.html', 'style.css', 'AGENTS.md', 'TODO.md'];
  const dirs = ['docs', 'scripts', 'tests', 'memory'];
  const files = [
    ...roots.map((f) => path.join(ROOT, f)),
    path.join(ROOT, 'data', 'paintings.source.json'),
    path.join(ROOT, 'data', 'paintings.js'),
    ...dirs.flatMap((d) =>
      fs.existsSync(path.join(ROOT, d))
        ? fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.(js|md|json)$/.test(f)).map((f) => path.join(ROOT, d, f))
        : []
    )
  ];
  // Built from the codepoint so this file does not fail its own check.
  const EM_DASH = String.fromCharCode(0x2014);
  const offenders = files.filter((f) => fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes(EM_DASH));
  assert(offenders.length === 0, `em dash in: ${offenders.map((f) => path.relative(ROOT, f)).join(', ')}`);
});

check('the five rating sliders are built from ADVANCED_AXES', () => {
  const sliders = [...document.querySelectorAll('.rating__advanced-slider')].map((s) => s.dataset.axis);
  assert(sliders.length === C.ADVANCED_AXES.length, `${sliders.length} sliders`);
  assert(sliders.join(',') === C.ADVANCED_AXES.map((a) => a.id).join(','), 'slider order drifted from ADVANCED_AXES');
});

// --- Pure functions ---

group('Profile maths');

check('pearson matches a known value', () => {
  near(C.pearson([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]), 1, 1e-9, 'perfect positive');
  near(C.pearson([1, 2, 3, 4, 5], [10, 8, 6, 4, 2]), -1, 1e-9, 'perfect negative');
});

check('pearson refuses to invent a result', () => {
  assert(C.pearson([1, 2], [1, 2]) === null, 'should decline n < 3');
  assert(C.pearson([5, 5, 5, 5], [1, 2, 3, 4]) === null, 'should decline zero variance');
});

check('percentileRank splits the ties instead of ignoring them', () => {
  const flat = { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 10, 7: 10, 8: 10, 9: 10, 10: 10 };
  near(C.percentileRank(flat, 1), 5, 1e-9, 'lowest possible on a flat distribution');
  near(C.percentileRank(flat, 6), 55, 1e-9, 'midpoint');
  near(C.percentileRank(flat, 10), 95, 1e-9, 'top');
});

check('percentileRank puts unanimous agreement at the middle, not the bottom', () => {
  // The bug this replaces: counting only votes strictly below meant a rating
  // that everyone else also gave scored 0, so a perfect 10 on a beloved
  // painting reported "kinder than 46% of voters".
  const unanimous = { 10: 500 };
  near(C.percentileRank(unanimous, 10), 50, 1e-9, 'everyone agreed');

  const beloved = { 8: 1000, 9: 3000, 10: 6000 };
  assert(C.percentileRank(beloved, 10) > 65, 'a top score should not read as below average');
  assert(C.percentileRank(beloved, 8) < 10, 'the lowest score present should read low');
});

check('percentileRank survives an empty distribution', () => {
  near(C.percentileRank({}, 5), 0, 1e-9, 'no votes at all');
});

check('parseYear reads BC as negative and ranges from their start', () => {
  assert(C.parseYear('1889') === 1889, 'plain year');
  assert(C.parseYear('c. 1665') === 1665, 'circa');
  assert(C.parseYear('1884-1886') === 1884, 'range takes the start');
  // The whole point: this used to come back as +1350 and place a 3,400 year old
  // tomb painting in the 14th century AD, mid-range and invisible.
  assert(C.parseYear('c. 1350 BC') === -1350, `BC parsed as ${C.parseYear('c. 1350 BC')}`);
  assert(C.parseYear('300 BCE') === -300, 'BCE');
  assert(C.parseYear('no digits here') === null, 'unparseable');
});

check('every year in the shipped data parses to a plausible number', () => {
  PAINTINGS.forEach((p) => {
    const y = C.parseYear(p.year);
    assert(y !== null, `${p.id} has an unparseable year "${p.year}"`);
    assert(y >= -4000 && y <= 2100, `${p.id} parsed to an implausible year ${y}`);
  });
});

// Built from the lowest-scoring paintings so that adding two points does not
// simply clamp at 10 and quietly produce a milder rater than intended.
const lowest = [...PAINTINGS].sort((a, b) => a.community.average - b.community.average).slice(0, 8);
const highest = [...PAINTINGS].sort((a, b) => b.community.average - a.community.average).slice(0, 8);

check('a generous rater is described as generous', () => {
  const entries = lowest.map((p) => ({
    paintingId: p.id,
    primary: Math.min(10, Math.round(p.community.average + 2)),
    advanced: {}
  }));
  const t = C.computeTasteProfile(entries);
  assert(t.meanGap > 1, `meanGap was ${t.meanGap}`);
  const a = C.archetypeFor(t);
  assert(['The Enthusiast', 'The Contrarian'].includes(a.name), `got ${a.name}`);
});

check('a harsh rater is described as harsh', () => {
  const entries = highest.map((p) => ({
    paintingId: p.id,
    primary: Math.max(1, Math.round(p.community.average - 2)),
    advanced: {}
  }));
  const t = C.computeTasteProfile(entries);
  assert(t.meanGap < -1, `meanGap was ${t.meanGap}`);
  const a = C.archetypeFor(t);
  assert(['The Hard Marker', 'The Contrarian'].includes(a.name), `got ${a.name}`);
});

check('someone who copies the crowd is not called a contrarian', () => {
  const entries = PAINTINGS.map((p) => ({
    paintingId: p.id,
    primary: Math.round(p.community.average),
    advanced: {}
  }));
  const t = C.computeTasteProfile(entries);
  assert(t.meanAbsGap < 0.6, `meanAbsGap was ${t.meanAbsGap}`);
  assert(C.archetypeFor(t).name !== 'The Contrarian', 'mislabelled a conformist');
});

check('a flat rater is called generous, not contrarian', () => {
  // The reason the Contrarian test moved off meanAbsGap. Crowd averages here
  // skew high, so someone who gives literally everything a 6 disagrees with
  // nobody about the ordering while sitting about 2 points from consensus. The
  // old test called that person The Contrarian.
  const entries = PAINTINGS.map((p) => ({ paintingId: p.id, primary: 6, advanced: {} }));
  const t = C.computeTasteProfile(entries);
  assert(t.meanAbsGap > 1.5, `fixture is not far enough from the crowd (${t.meanAbsGap})`);
  assert(t.gapSpread < t.meanAbsGap, 'spread around own level should be smaller than raw distance');
  assert(C.archetypeFor(t).name !== 'The Contrarian', 'a flat rater is not a contrarian');
});

check('gapSpread measures scatter around your own level, not distance from the crowd', () => {
  const shifted = PAINTINGS.slice(0, 10).map((p) => ({
    paintingId: p.id,
    primary: Math.max(1, Math.min(10, Math.round(p.community.average) - 3)),
    advanced: {}
  }));
  const t = C.computeTasteProfile(shifted);
  assert(Math.abs(t.meanGap) > 1.5, 'fixture should be well below the crowd');
  assert(t.gapSpread < 1.2, `a uniform shift should barely scatter (${t.gapSpread})`);
});

check('the hottest take is the biggest gap, not the highest score', () => {
  const [a, b] = PAINTINGS;
  const t = C.computeTasteProfile([
    { paintingId: a.id, primary: 10, advanced: {} },
    { paintingId: b.id, primary: 1, advanced: {} },
    { paintingId: PAINTINGS[2].id, primary: Math.round(PAINTINGS[2].community.average), advanced: {} }
  ]);
  assert(t.hottest.entry.paintingId === b.id, `picked ${t.hottest.entry.paintingId}`);
});

check('axis lean is measured against the rater own primary score', () => {
  const entries = PAINTINGS.slice(0, 5).map((p) => ({
    paintingId: p.id,
    primary: 5,
    advanced: { craft: 9, beauty: 5, emotion: 2, intrigue: 5, impact: 5 }
  }));
  const t = C.computeTasteProfile(entries);
  assert(t.axisLean[0].id === 'craft', `top axis was ${t.axisLean[0].id}`);
  assert(t.axisLean[t.axisLean.length - 1].id === 'emotion', 'bottom axis wrong');
  near(t.axisLean[0].lean, 4, 1e-9, 'craft lean');
});

check('a rater who inverts the consensus is not credited with siding with critics', () => {
  const entries = PAINTINGS.map((p) => ({
    paintingId: p.id,
    primary: Math.max(1, Math.min(10, Math.round(11 - p.community.average))),
    advanced: {}
  }));
  const t = C.computeTasteProfile(entries);
  assert(t.rCritic < 0 && t.rCrowd < 0, 'fixture should anti-correlate with both');
  const card = C.buildProfileCards(t).find((c) => c.label === 'Critics or crowd');
  assert(card.value === 'Neither', `card claimed "${card.value}"`);
});

check('an empty profile produces nothing rather than NaN', () => {
  assert(C.computeTasteProfile([]) === null, 'should return null');
});

check('a profile of unknown ids is discarded, not crashed on', () => {
  assert(C.computeTasteProfile([{ paintingId: 'not-a-painting', primary: 7, advanced: {} }]) === null);
});

// --- Confidence is part of the claim ---
// Every card either clears its threshold or renders as a pending card that
// names what it is waiting for. These tests pin both sides of each gate: the
// whole point of the principle is that a card cannot quietly appear early.

group('Card sample gates');

const cardsFor = (entries) => C.buildProfileCards(C.computeTasteProfile(entries));
const cardNamed = (entries, label) => cardsFor(entries).find((c) => c.label === label);
const rateN = (n, fn) => PAINTINGS.slice(0, n).map((p, i) => ({
  paintingId: p.id,
  primary: fn ? fn(p, i) : Math.round(p.community.average),
  advanced: {}
}));

check('no card is silently withheld: every label appears either way', () => {
  const thin = cardsFor(rateN(2));
  const labels = thin.map((c) => c.label);
  ['Critics or crowd', 'What you reward', 'Recognition premium'].forEach((l) =>
    assert(labels.includes(l), `${l} vanished instead of reporting as pending`)
  );
  assert(thin.some((c) => c.pending), 'nothing was marked pending on a two-painting profile');
});

check('the ordering card refuses to call it below the correlation threshold', () => {
  const below = cardNamed(rateN(C.MIN_FOR_CORRELATION - 1), 'Critics or crowd');
  assert(below.pending === true, 'claimed a critics-or-crowd lean too early');
  assert(/more rating/.test(below.body), `pending card should say what it needs: "${below.body}"`);

  const at = cardNamed(rateN(C.MIN_FOR_CORRELATION, (p, i) => (i % 2 ? 3 : 9)), 'Critics or crowd');
  assert(!at.pending, 'still pending at the threshold');
});

check('the era card needs both a real sample and a real correlation', () => {
  const thin = cardNamed(rateN(C.MIN_FOR_CORRELATION - 1), 'Your century');
  assert(thin === undefined, 'era card appeared before the sample could support it');

  // Score strictly by year, so the correlation is as strong as it can get.
  const byYear = [...PAINTINGS].sort((a, b) => C.parseYear(a.year) - C.parseYear(b.year));
  const entries = byYear.slice(0, 12).map((p, i) => ({
    paintingId: p.id,
    primary: Math.max(1, Math.min(10, 1 + i)),
    advanced: {}
  }));
  const strong = cardNamed(entries, 'Your century');
  assert(strong && !strong.pending, 'a monotone-by-year rater should get the era card');
  assert(strong.value === 'The moderns', `got ${strong && strong.value}`);
});

check('the movement card needs MIN_PER_MOVEMENT works in a group', () => {
  const counts = {};
  PAINTINGS.forEach((p) => { counts[p.movement] = (counts[p.movement] || 0) + 1; });
  const big = Object.keys(counts).filter((m) => counts[m] >= C.MIN_PER_MOVEMENT);
  assert(big.length >= 2, 'fixture assumption: the set needs two well-populated movements');

  const twoOfEach = big.slice(0, 2).flatMap((m) =>
    PAINTINGS.filter((p) => p.movement === m).slice(0, C.MIN_PER_MOVEMENT - 1)
  );
  const short = cardNamed(twoOfEach.map((p) => ({ paintingId: p.id, primary: 7, advanced: {} })), 'Where your taste sits');
  assert(!short || short.pending, 'named a movement affinity one painting short of the threshold');

  const enough = big.slice(0, 2).flatMap((m, gi) =>
    PAINTINGS.filter((p) => p.movement === m)
      .slice(0, C.MIN_PER_MOVEMENT)
      .map((p) => ({ paintingId: p.id, primary: gi === 0 ? 9 : 3, advanced: {} }))
  );
  const full = cardNamed(enough, 'Where your taste sits');
  assert(full && !full.pending, 'movement card did not fire at the threshold');
  assert(full.value === big[0], `top movement should be the one scored 9, got ${full.value}`);
});

check('the movement card reports pending rather than vanishing when only one movement is rated', () => {
  // Found in code review: nextMovement is only populated from UNDER-populated
  // groups, so a rater whose every painting so far lands in one
  // already-qualifying movement produced neither branch, and the card
  // disappeared outright instead of saying what it was waiting for.
  const counts = {};
  PAINTINGS.forEach((p) => { counts[p.movement] = (counts[p.movement] || 0) + 1; });
  const solo = Object.keys(counts).find((m) => counts[m] >= C.MIN_PER_MOVEMENT);
  assert(solo, 'fixture assumption: at least one movement clears MIN_PER_MOVEMENT alone');

  const entries = PAINTINGS.filter((p) => p.movement === solo)
    .slice(0, C.MIN_PER_MOVEMENT)
    .map((p) => ({ paintingId: p.id, primary: 7, advanced: {} }));
  const card = cardNamed(entries, 'Where your taste sits');
  assert(card !== undefined, 'the card vanished instead of reporting pending');
  assert(card.pending === true, 'a single movement should not be enough for a comparison');
  assert(card.body.includes(solo), `pending card should name the one movement rated so far: "${card.body}"`);
});

check('a corrupted profile with a literal __proto__ rating key is dropped, not merged into the prototype', () => {
  const KEY = C.STORAGE_KEY;
  const original = window.localStorage.getItem(KEY);

  window.localStorage.setItem(KEY, JSON.stringify({
    v: 2,
    theme: 'system',
    ratings: JSON.parse(`{"__proto__": {"primary": 9, "advanced": {}}, "${PAINTINGS[0].id}": {"primary": 6, "advanced": {}}}`)
  }));

  const before = Object.prototype.polluted;
  const p = C.loadProfile();
  assert(Object.prototype.polluted === before, 'Object.prototype was reachable through the ratings loop');
  assert(!Object.getPrototypeOf(p.ratings).primary, 'ratings prototype was rewritten instead of the key being skipped');
  assert(Object.keys(p.ratings).length === 1, `expected only the real rating, got ${Object.keys(p.ratings)}`);
  assert(p.ratings[PAINTINGS[0].id].primary === 6, 'the legitimate rating was lost alongside the malicious key');

  if (original === null) window.localStorage.removeItem(KEY);
  else window.localStorage.setItem(KEY, original);
});

check('the axis card needs MIN_PER_AXIS ratings on at least two axes', () => {
  const short = rateN(C.MIN_PER_AXIS - 1).map((e) => ({ ...e, advanced: { craft: 9, beauty: 2 } }));
  assert(cardNamed(short, 'What you reward').pending === true, 'axis lean claimed off too few ratings');

  const enough = rateN(C.MIN_PER_AXIS).map((e) => ({ ...e, advanced: { craft: 9, beauty: 2 } }));
  const card = cardNamed(enough, 'What you reward');
  assert(!card.pending, 'axis card did not fire at the threshold');
  assert(card.value === 'Craft', `got ${card.value}`);
});

check('an axis nudged once does not count as a lean', () => {
  const entries = rateN(6).map((e, i) => ({ ...e, advanced: i === 0 ? { craft: 10, impact: 1 } : {} }));
  const t = C.computeTasteProfile(entries);
  assert(t.axisLean.length === 0, `single-sample axes leaked through: ${JSON.stringify(t.axisLean)}`);
});

check('the recognition premium needs answers in both directions', () => {
  const oneSided = rateN(8).map((e) => ({ ...e, seenBefore: true }));
  assert(cardNamed(oneSided, 'Recognition premium').pending === true, 'claimed a premium with no comparison group');

  const both = rateN(8).map((e, i) => ({ ...e, primary: i < 4 ? 9 : 5, seenBefore: i < 4 }));
  const card = cardNamed(both, 'Recognition premium');
  assert(!card.pending, 'premium did not fire with four answers each way');
  assert(card.value === '+4.0', `expected +4.0, got ${card.value}`);
});

check('the archetype waits before putting a label on anyone', () => {
  const thin = C.archetypeFor(C.computeTasteProfile(rateN(C.MIN_FOR_ARCHETYPE - 1)));
  assert(thin.name === 'Still looking', `labelled someone off ${C.MIN_FOR_ARCHETYPE - 1} paintings as ${thin.name}`);
  assert(/more painting/.test(thin.desc), 'the waiting archetype should say what it needs');
});

group('Profile maths, continued');

check('share text is plain, non-empty, and mentions the archetype', () => {
  C.state.profile.ratings = {};
  PAINTINGS.slice(0, 6).forEach((p) => {
    C.state.profile.ratings[p.id] = { primary: 9, advanced: {} };
  });
  C.invalidateProfileView();
  const text = C.buildShareText();
  const t = C.computeTasteProfile(
    Object.entries(C.state.profile.ratings).map(([paintingId, r]) => ({ paintingId, ...r }))
  );
  assert(text.includes(C.archetypeFor(t).name), 'archetype missing from share text');
  assert(!/<[a-z]/i.test(text), 'share text contains markup');
  C.state.profile.ratings = {};
  C.invalidateProfileView();
});

check('the screen, the clipboard and the PNG agree on the hottest take', () => {
  // These were three separately written sentences off three separate
  // recomputations, so they could disagree about the user's own biggest
  // disagreement.
  C.state.profile.ratings = {};
  const cold = [...PAINTINGS].sort((a, b) => b.community.average - a.community.average)[0];
  PAINTINGS.slice(0, 8).forEach((p) => {
    C.state.profile.ratings[p.id] = { primary: Math.round(p.community.average), advanced: {} };
  });
  C.state.profile.ratings[cold.id] = { primary: 1, advanced: {} };
  C.invalidateProfileView();

  const view = C.profileView();
  assert(view.hottest.includes(cold.title), `view picked ${view.hottest}`);
  assert(C.buildShareText().includes(view.hottest), 'share text disagrees with the view model');

  const card = C.buildProfileCards(view.t).find((c) => c.label === 'Your hottest take');
  assert(card.body.includes(String(view.t.hottest.entry.primary)), 'card disagrees with the view model');

  C.state.profile.ratings = {};
  C.invalidateProfileView();
});

check('escaping is on by default in the html tag, and raw is opt-in', () => {
  const evil = '<img src=x onerror=alert(1)>';
  assert(!C.html`<p>${evil}</p>`.includes('<img'), 'interpolation was not escaped');
  assert(C.html`<p>${C.raw('<b>ok</b>')}</p>`.includes('<b>ok</b>'), 'raw() should pass markup through');
  assert(C.escapeHtml(`it's`).includes('&#39;'), 'single quotes must be escaped for attribute safety');
});

check('safeUrl refuses a javascript: href but keeps relative paths', () => {
  assert(C.safeUrl('https://commons.wikimedia.org/x') === 'https://commons.wikimedia.org/x', 'https dropped');
  assert(C.safeUrl('data/images/x.jpg') === 'data/images/x.jpg', 'relative path dropped');
  assert(C.safeUrl('javascript:alert(1)') === '', 'javascript: survived');
  assert(C.safeUrl('  JaVaScRiPt:alert(1)') === '', 'case and padding bypassed the check');
});

check('a corrupted saved profile is repaired rather than trusted or discarded', () => {
  const KEY = C.STORAGE_KEY;
  const original = window.localStorage.getItem(KEY);

  window.localStorage.setItem(KEY, JSON.stringify({
    v: 1,
    theme: 'chartreuse',
    ratings: {
      [PAINTINGS[0].id]: { primary: 8, advanced: { craft: 7, beauty: 'nine' } },
      [PAINTINGS[1].id]: { primary: 'seven', advanced: {} },
      [PAINTINGS[2].id]: null,
      [PAINTINGS[3].id]: { primary: 42, advanced: {} }
    }
  }));

  const p = C.loadProfile();
  assert(p.theme === 'system', `bad theme survived as "${p.theme}"`);
  assert(Object.keys(p.ratings).length === 1, `expected one salvageable rating, got ${Object.keys(p.ratings).length}`);
  assert(p.ratings[PAINTINGS[0].id].primary === 8, 'the good rating was thrown away');
  assert(p.ratings[PAINTINGS[0].id].advanced.beauty === undefined, 'a non-numeric axis was kept');
  assert(p.ratings[PAINTINGS[0].id].advanced.craft === 7, 'the good axis was dropped');
  assert(p.ratings[PAINTINGS[0].id].seenBefore === null, 'v1 rows should read as unasked, not as "no"');

  // v1 data must migrate, not evaporate. The old loader returned an empty
  // profile for any version it did not recognise.
  assert(C.computeTasteProfile(Object.entries(p.ratings).map(([paintingId, r]) => ({ paintingId, ...r }))) !== null,
    'a v1 profile did not survive the upgrade');

  if (original === null) window.localStorage.removeItem(KEY);
  else window.localStorage.setItem(KEY, original);
});

check('artist highlighting escapes markup and survives regex metacharacters', () => {
  const out = C.highlightArtist('A work by Bosch.', 'Hieronymus Bosch');
  assert(out.includes('<strong class="highlight-artist">Bosch</strong>'), `got: ${out}`);
  assert(!C.highlightArtist('safe text', 'A. (B+C)*').includes('undefined'), 'metacharacters broke it');
  assert(C.highlightArtist('<img src=x onerror=1>', 'Nobody').includes('&lt;img'), 'html was not escaped');
});

check('every painting can be highlighted without throwing', () => {
  PAINTINGS.forEach((p) => {
    Object.values(p.story.axesText).forEach((text) => C.highlightArtist(text, p.artist));
  });
});

// --- Deck ---

group('Deck');

check('a round is capped at ROUND_SIZE', () => {
  C.state.profile.ratings = {};
  assert(C.buildDeck('discover').length === Math.min(C.ROUND_SIZE, PAINTINGS.length));
});

check('The Canon excludes the works critics dislike', () => {
  const deck = C.buildDeck('canon');
  deck.forEach((p) => assert(p.criticRating >= 8.5, `${p.id} has critic score ${p.criticRating}`));
  assert(!deck.some((p) => p.id === 'dogs-playing-poker'), 'kitsch leaked into the canon');
});

check('unrated paintings are dealt before repeats', () => {
  C.state.profile.ratings = {};
  PAINTINGS.slice(0, PAINTINGS.length - 3).forEach((p) => {
    C.state.profile.ratings[p.id] = { primary: 5, advanced: {} };
  });
  const deck = C.buildDeck('discover');
  const unseenIds = PAINTINGS.slice(PAINTINGS.length - 3).map((p) => p.id);
  unseenIds.forEach((id) => assert(deck.some((p) => p.id === id), `${id} was not dealt first`));
  C.state.profile.ratings = {};
});

check('a deck never repeats a painting', () => {
  for (let i = 0; i < 20; i++) {
    const ids = C.buildDeck('discover').map((p) => p.id);
    assert(new Set(ids).size === ids.length, 'deck contained a duplicate');
  }
});

// --- End-to-end through the UI ---

group('Flow');

async function runFlow() {
  window.localStorage.clear();
  C.state.profile = C.loadProfile();

  document.getElementById('btn-start-discover').dispatchEvent(new window.Event('click'));
  await settle(400);

  check('starting a round shows the painting screen', () => {
    assert(document.getElementById('screen-painting').classList.contains('active'), 'painting screen not active');
  });

  check('the blurred backdrop uses a local image path', () => {
    const bg = document.getElementById('painting-bg-blur').style.backgroundImage;
    assert(bg.includes('data/images/'), `got ${bg}`);
    assert(!/wikimedia|wikipedia|https?:/.test(bg), 'still pointing at a remote image');
  });

  check('the submit button stays hidden until the slider is touched', () => {
    assert(!document.getElementById('btn-lock-in').classList.contains('visible'), 'submit was visible too early');
  });

  const slider = document.getElementById('primary-rating-slider');
  slider.value = 8;
  slider.dispatchEvent(new window.Event('input'));

  check('touching the slider reveals the submit button and the score', () => {
    assert(document.getElementById('btn-lock-in').classList.contains('visible'), 'submit still hidden');
    assert(document.getElementById('primary-rating-display').textContent === '8', 'score display not updated');
  });

  check('calibration stays hidden with nothing to compare against', () => {
    assert(document.getElementById('calibration-container').classList.contains('hidden'), 'calibration shown too early');
  });

  const firstPainting = C.state.deck[0];
  document.getElementById('btn-lock-in').dispatchEvent(new window.Event('click'));
  await settle(900);

  check('locking in advances to the reveal', () => {
    assert(document.getElementById('screen-reveal').classList.contains('active'), 'reveal not active');
  });

  check('the reveal names the painting it just showed', () => {
    assert(document.getElementById('reveal-title').textContent === firstPainting.title, 'wrong title');
    assert(document.getElementById('reveal-artist').textContent === firstPainting.artist, 'wrong artist');
    assert(document.getElementById('reveal-user-rating').textContent === '8', 'wrong user score');
  });

  check('the reveal shows a real critic score, not a dash', () => {
    const v = document.getElementById('reveal-critic-rating').textContent;
    assert(/^\d+(\.\d)?$/.test(v), `critic score rendered as "${v}"`);
  });

  check('"oil on canvas" is suppressed as a meta tag', () => {
    const medium = document.getElementById('reveal-medium');
    if (String(firstPainting.medium).toLowerCase() === 'oil on canvas') {
      assert(medium.style.display === 'none', 'uninformative medium was shown');
    } else {
      assert(medium.style.display !== 'none', 'informative medium was hidden');
    }
  });

  check('the reveal names the image source', () => {
    const credit = document.getElementById('reveal-credit');
    assert(/Wikimedia Commons/.test(credit.textContent), `credit read "${credit.textContent}"`);
    assert(credit.querySelector('a[href^="https://"]'), 'credit has no source link');
    assert(new RegExp(firstPainting.credit.license, 'i').test(credit.textContent), 'license not shown');
  });

  check('the full story can be put away again once it is open', () => {
    const btn = document.getElementById('btn-dive-deeper');
    const panel = document.getElementById('reveal-deep-dive');
    btn.dispatchEvent(new window.Event('click'));
    assert(panel.classList.contains('active'), 'deep dive did not open');
    assert(btn.getAttribute('aria-expanded') === 'true', 'aria-expanded not set');
    assert(!btn.classList.contains('hidden'), 'the only control that could close it hid itself');
    assert(/Hide/.test(btn.textContent), `button still reads "${btn.textContent.trim()}"`);
    btn.dispatchEvent(new window.Event('click'));
    assert(!panel.classList.contains('active'), 'deep dive could not be closed');
    assert(btn.getAttribute('aria-expanded') === 'false', 'aria-expanded not cleared');
    btn.dispatchEvent(new window.Event('click'));
  });

  check('the deep dive renders one section per axis plus context', () => {
    const items = document.querySelectorAll('#reveal-axis-section .reveal__axis-item');
    assert(items.length === C.ADVANCED_AXES.length + 1, `rendered ${items.length} sections`);
    items.forEach((item) => {
      const text = item.querySelector('.reveal__axis-text').textContent.trim();
      assert(text.length > 40, 'an axis section rendered empty or with filler');
    });
  });

  check('the rating was written to localStorage', () => {
    const saved = JSON.parse(window.localStorage.getItem(C.STORAGE_KEY));
    assert(saved.ratings[firstPainting.id].primary === 8, 'rating not persisted');
  });

  document.getElementById('btn-next').dispatchEvent(new window.Event('click'));
  await settle(400);

  check('the next painting resets the score display', () => {
    assert(document.getElementById('primary-rating-display').textContent === '-', 'stale score carried over');
    assert(!document.getElementById('primary-rating-display').classList.contains('active'), 'stale active state');
  });

  check('the advanced axis readouts reset too', () => {
    // v0.4 set these gold with an inline style and only cleared a class, so the
    // dash stayed gold for the rest of the round.
    document.querySelectorAll('.rating__advanced-display').forEach((d) => {
      assert(d.textContent === '-', 'axis readout kept its value');
      assert(!d.classList.contains('active'), 'axis readout kept its highlight');
    });
  });

  check('calibration now offers the earlier painting at the same score', () => {
    const s = document.getElementById('primary-rating-slider');
    s.value = 8;
    s.dispatchEvent(new window.Event('input'));
    const container = document.getElementById('calibration-container');
    assert(!container.classList.contains('hidden'), 'calibration did not appear');
    const thumbs = document.querySelectorAll('.rating__calibration-thumb');
    assert(thumbs.length === 1, `showed ${thumbs.length} thumbnails`);
  });

  // Rate out the rest of the round.
  for (let i = 1; i < C.state.deck.length; i++) {
    const s = document.getElementById('primary-rating-slider');
    s.value = ((i * 3) % 10) + 1;
    s.dispatchEvent(new window.Event('input'));
    document.getElementById('btn-lock-in').dispatchEvent(new window.Event('click'));
    await settle(900);
    document.getElementById('btn-next').dispatchEvent(new window.Event('click'));
    await settle(400);
  }

  check('finishing the round lands on the summary', () => {
    assert(document.getElementById('screen-summary').classList.contains('active'), 'summary not active');
  });

  check('the summary reports an archetype and real numbers', () => {
    assert(document.getElementById('archetype-name').textContent.length > 2, 'no archetype');
    assert(/^\d+\.\d$/.test(document.getElementById('stat-avg').textContent), 'average not rendered');
    assert(document.getElementById('stat-rated').textContent === String(C.ROUND_SIZE), 'wrong lifetime count');
  });

  check('the round list shows every painting rated', () => {
    const rows = document.querySelectorAll('#summary-list .summary__painting-row');
    assert(rows.length === C.ROUND_SIZE, `${rows.length} rows`);
  });

  check('the round list is sorted best to worst', () => {
    const scores = [...document.querySelectorAll('#summary-list .summary__painting-rating')].map((e) =>
      parseInt(e.textContent, 10)
    );
    const sorted = [...scores].sort((a, b) => b - a);
    assert(JSON.stringify(scores) === JSON.stringify(sorted), `order was ${scores.join(',')}`);
  });

  check('at least one profile card was produced', () => {
    assert(document.querySelectorAll('#profile-cards .profile-card').length > 0, 'no cards');
  });

  const before = JSON.stringify(C.state.profile.ratings);
  document.getElementById('btn-reset').dispatchEvent(new window.Event('click'));

  check('erasing the profile clears it immediately, with no dialog', () => {
    assert(Object.keys(C.state.profile.ratings).length === 0, 'ratings survived the erase');
    assert(document.getElementById('btn-reset').textContent.includes('Undo'), 'no undo offered');
  });

  document.getElementById('btn-reset').dispatchEvent(new window.Event('click'));

  check('undo restores the exact profile, with no time limit', () => {
    assert(JSON.stringify(C.state.profile.ratings) === before, 'undo did not restore the ratings');
    assert(
      JSON.parse(window.localStorage.getItem(C.STORAGE_KEY)).ratings,
      'undo did not write back to storage'
    );
  });

  check('the saved profile survives a reload', () => {
    const reloaded = C.loadProfile();
    assert(Object.keys(reloaded.ratings).length === C.ROUND_SIZE, 'ratings did not persist');
  });

  group('About panel');

  check('the about panel starts collapsed and toggles', () => {
    const panel = document.getElementById('about-panel');
    const btn = document.getElementById('btn-about');
    assert(panel.hasAttribute('hidden'), 'about panel was open on load');
    btn.dispatchEvent(new window.Event('click'));
    assert(!panel.hasAttribute('hidden'), 'about panel did not open');
    assert(btn.getAttribute('aria-expanded') === 'true', 'aria-expanded not updated');
    btn.dispatchEvent(new window.Event('click'));
    assert(panel.hasAttribute('hidden'), 'about panel did not close again');
  });

  check('the about panel explains the loop without naming a painting', () => {
    // It sits on the landing screen, so anything concrete about a specific
    // work would spoil a blind rating before the user has made one.
    const text = document.getElementById('about-panel').textContent;
    assert(text.length > 300, 'about text is too thin to be useful');
    const spoilers = PAINTINGS.filter((p) => text.includes(p.title) || text.includes(p.artist));
    assert(spoilers.length === 0, `about panel names ${spoilers.map((p) => p.id).join(', ')}`);
  });

  group('Theme');

  check('the theme toggle cycles system, dark, light and persists', () => {
    const btn = document.getElementById('btn-theme');
    const seen = [];
    for (let i = 0; i < 3; i++) {
      btn.dispatchEvent(new window.Event('click'));
      seen.push(C.state.profile.theme);
    }
    assert(new Set(seen).size === 3, `cycled through ${seen.join(',')}`);
    assert(['dark', 'light'].includes(document.documentElement.getAttribute('data-theme')), 'root theme not stamped');
    assert(JSON.parse(window.localStorage.getItem(C.STORAGE_KEY)).theme === C.state.profile.theme, 'theme not saved');
  });

}

// --- Keyboard, focus and the recognition question ---
// None of this was covered before, which is how a double lock-in reachable only
// from the keyboard survived: the mouse path was blocked by CSS.

const key = (k) => document.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true }));

async function runKeyboardFlow() {
  group('Keyboard and focus');

  window.localStorage.clear();
  C.state.profile = C.loadProfile();
  C.invalidateProfileView();

  document.getElementById('btn-start-discover').dispatchEvent(new window.Event('click'));
  await settle(400);

  check('only the active screen is exposed to the keyboard and to screen readers', () => {
    ['screen-landing', 'screen-painting', 'screen-reveal', 'screen-summary'].forEach((id) => {
      const el = document.getElementById(id);
      const active = id === 'screen-painting';
      assert(el.hasAttribute('inert') === !active, `${id} inert state is wrong`);
      assert(el.getAttribute('aria-hidden') === String(!active), `${id} aria-hidden is wrong`);
    });
  });

  check('switching screens moves focus onto the new screen', () => {
    const painting = document.getElementById('screen-painting');
    assert(painting.contains(document.activeElement), 'focus was left on the screen the user just left');
  });

  check('a digit sets the primary rating', () => {
    key('7');
    assert(document.getElementById('primary-rating-display').textContent === '7', 'digit key did not register');
  });

  check('a digit does not hijack the primary slider while an advanced axis has focus', () => {
    const craft = document.getElementById('slider-craft');
    craft.focus();
    key('2');
    assert(
      document.getElementById('primary-rating-display').textContent === '7',
      'pressing a digit on an advanced slider overwrote the gut reaction'
    );
    craft.blur();
  });

  const target = C.state.deck[C.state.currentIndex];

  check('two fast Enters record one rating, not two', () => {
    const before = C.state.roundRatings.length;
    key('Enter');
    key('Enter'); // inside the 500ms lock-in window, before the screen swaps
    const added = C.state.roundRatings.length - before;
    assert(added === 1, `recorded ${added} ratings from a double press`);
    const forTarget = C.state.roundRatings.filter((r) => r.paintingId === target.id).length;
    assert(forTarget === 1, `${target.id} was recorded ${forTarget} times`);
  });

  check('re-arming the slider inside the lock-in window does not record again', () => {
    // Found by driving the real app, not by the check above: clearing
    // sliderInteracted was not enough, because any further slider input during
    // the same 500ms window set it straight back to true. Typing "8, Enter, 9,
    // Enter" quickly recorded the same painting twice.
    const before = C.state.roundRatings.length;
    key('9');
    key('Enter');
    const slider = document.getElementById('primary-rating-slider');
    slider.value = 4;
    slider.dispatchEvent(new window.Event('input'));
    key('Enter');
    assert(C.state.roundRatings.length === before, `recorded ${C.state.roundRatings.length - before} extra ratings`);
    const forTarget = C.state.roundRatings.filter((r) => r.paintingId === target.id).length;
    assert(forTarget === 1, `${target.id} was recorded ${forTarget} times`);
  });

  await settle(900);

  check('the double press still advanced to the reveal exactly once', () => {
    assert(C.state.screen === 'reveal', `ended on ${C.state.screen}`);
    assert(document.getElementById('reveal-title').textContent === target.title, 'wrong painting revealed');
  });

  check('the reveal is announced rather than silently swapped in', () => {
    const live = document.getElementById('sr-announce');
    assert(live.getAttribute('role') === 'status', 'no live region role');
    assert(live.getAttribute('aria-live') === 'polite', 'live region is not polite');
  });

  check('the recognition question records an answer and marks itself answered', () => {
    document.getElementById('btn-seen-yes').dispatchEvent(new window.Event('click'));
    assert(C.state.profile.ratings[target.id].seenBefore === true, 'answer not saved');
    assert(document.getElementById('recognition').classList.contains('is-answered'), 'no visible acknowledgement');
    assert(document.getElementById('btn-seen-yes').getAttribute('aria-pressed') === 'true', 'aria-pressed not set');
    assert(JSON.parse(window.localStorage.getItem(C.STORAGE_KEY)).ratings[target.id].seenBefore === true,
      'answer not persisted');
  });

  check('an unanswered recognition question stays null rather than defaulting to no', () => {
    const fresh = C.state.deck.find((p) => p.id !== target.id && C.state.profile.ratings[p.id]);
    if (!fresh) return; // only one painting rated so far in this pass
    assert(C.state.profile.ratings[fresh.id].seenBefore === null, 'skipping was recorded as "no"');
  });

  // Rate out the round so the summary is reachable.
  key('Enter');
  await settle(400);
  for (let i = C.state.currentIndex; i < C.state.deck.length; i++) {
    key('5');
    key('Enter');
    await settle(900);
    key('Enter');
    await settle(400);
  }

  check('the keyboard reaches the summary and does not stop dead there', () => {
    assert(C.state.screen === 'summary', `ended on ${C.state.screen}`);
    assert(document.getElementById('screen-summary').contains(document.activeElement), 'focus never arrived');
  });

  check('Escape on the summary goes back to the landing screen', () => {
    key('Escape');
    assert(C.state.screen === 'landing', `Escape left us on ${C.state.screen}`);
    assert(document.getElementById('screen-landing').getAttribute('aria-hidden') === 'false', 'landing still hidden');
  });

  check('Enter on the summary starts another round', () => {
    C.state.roundRatings = [];
    document.getElementById('btn-view-profile').dispatchEvent(new window.Event('click'));
    assert(C.state.screen === 'summary', 'could not get back to the summary');
    key('Enter');
    assert(C.state.screen === 'landing', 'Enter did nothing on the summary');
  });

  check('an unknown screen name is ignored rather than throwing', () => {
    const wasOn = C.state.screen;
    C.switchScreen('not-a-screen');
    assert(C.state.screen === wasOn, `state changed to ${C.state.screen} on an unknown screen name`);
    C.switchScreen('landing');
  });
}

async function main() {
  await runFlow();
  await runKeyboardFlow();

  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failed) {
    console.error('\nFailures:');
    failures.forEach((f) => console.error(`  ${f}`));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test harness crashed:', err);
  process.exit(1);
});
