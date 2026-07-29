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

check('percentileBelow counts strictly below the rating', () => {
  const dist = { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 10, 7: 10, 8: 10, 9: 10, 10: 10 };
  near(C.percentileBelow(dist, 1), 0, 1e-9, 'lowest possible');
  near(C.percentileBelow(dist, 6), 50, 1e-9, 'midpoint');
  near(C.percentileBelow(dist, 10), 90, 1e-9, 'top');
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

check('share text is plain, non-empty, and mentions the archetype', () => {
  C.state.profile.ratings = {};
  PAINTINGS.slice(0, 6).forEach((p) => {
    C.state.profile.ratings[p.id] = { primary: 9, advanced: {} };
  });
  const text = C.buildShareText();
  const t = C.computeTasteProfile(
    Object.entries(C.state.profile.ratings).map(([paintingId, r]) => ({ paintingId, ...r }))
  );
  assert(text.includes(C.archetypeFor(t).name), 'archetype missing from share text');
  assert(!/<[a-z]/i.test(text), 'share text contains markup');
  C.state.profile.ratings = {};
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

  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failed) {
    console.error('\nFailures:');
    failures.forEach((f) => console.error(`  ${f}`));
    process.exit(1);
  }
}

runFlow().catch((err) => {
  console.error('Test harness crashed:', err);
  process.exit(1);
});
