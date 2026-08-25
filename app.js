/**
 * Connoisseurd v0.6
 * Core application logic.
 */

// --- Constants ---

const ROUND_SIZE = 10;

// Order here drives both the rating sliders and the reveal sections, so the
// thing you rated appears in the same order as the thing you are told about.
const ADVANCED_AXES = [
  { id: 'craft', label: 'Craft', title: 'Craft & Technique',
    tooltip: 'How hard would this be to make? Pure technical skill.' },
  { id: 'beauty', label: 'Beauty', title: 'Beauty & Aesthetics',
    tooltip: 'How pleasing is it to look at, setting aside what it means?' },
  { id: 'emotion', label: 'Emotion', title: 'Emotion',
    tooltip: 'How strongly does it make you feel something?' },
  { id: 'intrigue', label: 'Intrigue', title: 'Intrigue & Originality',
    tooltip: 'How strange or original is it? Does it hold your attention?' },
  { id: 'impact', label: 'Impact', title: 'Impact & Meaning',
    tooltip: 'How much does it matter? Depth, symbolism, significance.' }
];

const STORAGE_KEY = 'connoisseurd:v1';
const SCHEMA_VERSION = 2;

const THEMES = ['system', 'dark', 'light'];
const THEME_ICON = { system: '◐', dark: '☾', light: '☀' };
const THEME_LABEL = {
  system: 'Theme: follows your system',
  dark: 'Theme: dark',
  light: 'Theme: light'
};

// --- Thresholds ---
// Every one of these is the line between "this card says something" and "this
// card is noise wearing a sentence". They live here rather than inline so the
// honesty of the taste profile is auditable in one place. See the "confidence
// is part of the claim" principle in docs/requirements.md.

const MIN_FOR_ARCHETYPE = 5;   // below this, no label at all
const MIN_FOR_CORRELATION = 8; // Pearson is defined at 3 and meaningless until far later
const MIN_PER_MOVEMENT = 3;    // a mean of two paintings is not an affinity
const MIN_MOVEMENTS = 2;       // need a top and a bottom to compare
const MIN_PER_AXIS = 3;        // an axis nudged once is not a lean
const MIN_AXES = 2;
const HOT_TAKE_GAP = 1.5;      // smallest gap worth calling a take
const CONTRARIAN_SPREAD = 2.0; // spread around your own level, not distance from the crowd
const LEVEL_GAP = 1.0;         // generous or harsh, before ordering is considered
const ERA_R = 0.35;
const DIVERGENT_AXIS = 2.5;    // reveal marks an axis as a disagreement
const HOT_VERDICT_GAP = 2.5;
const CONSENSUS_GAP = 0.5;
const SPLIT_ROOM = 0.75;       // polarization above which the room is genuinely split
const CANON_CUTOFF = 8.5;
const CALIBRATION_THUMBS = 8;
const LOCK_IN_MS = 500;
const TRANSITION_FALLBACK_MS = 800;

// --- Storage ---
// localStorage throws in some private-browsing modes and is absent under
// file:// in a few browsers. None of that should take the app down, so every
// access degrades to an in-memory profile.

const storage = {
  available: (() => {
    try {
      const k = '__c_test__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  })(),

  read() {
    if (!this.available) return null;
    try {
      return JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    } catch (e) {
      return null;
    }
  },

  write(profile) {
    if (!this.available) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch (e) {
      /* quota or disabled; the in-memory profile still works for this session */
    }
  }
};

function emptyProfile() {
  return { v: SCHEMA_VERSION, theme: 'system', ratings: {}, rounds: 0 };
}

const isRating = (n) => Number.isFinite(n) && n >= 1 && n <= 10;

/**
 * Reads the saved profile, migrating and validating rather than trusting it.
 *
 * The old version rejected any version it did not recognise and handed back an
 * empty profile, which meant the first schema change would have silently erased
 * everyone's history. It also spread the stored object over the defaults with
 * no field checks, so one corrupted entry, a string where a number belonged,
 * propagated NaN through every mean and correlation and rendered the whole
 * summary as "NaN". Both are cheap to prevent and expensive to discover.
 */
function loadProfile() {
  const stored = storage.read();
  if (!stored || typeof stored !== 'object' || typeof stored.ratings !== 'object' || !stored.ratings) {
    return emptyProfile();
  }

  const profile = emptyProfile();

  if (THEMES.indexOf(stored.theme) !== -1) profile.theme = stored.theme;
  if (Number.isFinite(stored.rounds) && stored.rounds >= 0) profile.rounds = stored.rounds;

  Object.entries(stored.ratings).forEach(([id, r]) => {
    // JSON.parse can produce an own "__proto__" key, and assigning through it
    // reaches the inherited accessor and rewrites profile.ratings' prototype
    // instead of adding an entry. Only reachable by hand-editing localStorage,
    // but this function's whole job is not trusting that input.
    if (id === '__proto__' || !r || typeof r !== 'object' || !isRating(r.primary)) return;

    const advanced = {};
    ADVANCED_AXES.forEach((axis) => {
      const v = r.advanced && r.advanced[axis.id];
      if (isRating(v)) advanced[axis.id] = v;
    });

    profile.ratings[id] = {
      primary: r.primary,
      advanced,
      at: Number.isFinite(r.at) ? r.at : null,
      // v1 had no recognition field. Absent stays absent rather than becoming
      // false, so "never asked" and "said no" do not collapse into each other.
      seenBefore: typeof r.seenBefore === 'boolean' ? r.seenBefore : null
    };
  });

  return profile;
}

// --- State ---

const state = {
  screen: 'landing',
  profile: loadProfile(),
  deck: [],
  currentIndex: 0,
  roundRatings: [], // [{ paintingId, primary, advanced }] for this round only
  currentAdvanced: {},
  sliderInteracted: false,
  // True between locking a rating in and the reveal actually appearing. The
  // screen does not change for 500ms after lock-in, so without this the
  // painting screen stays fully live and re-arms itself the moment the slider
  // moves again.
  awaitingReveal: false,
  undoSnapshot: null
};

// Exposed for the test suite.
if (typeof window !== 'undefined') window.appState = state;

// --- Small helpers ---

const byId = (id) => document.getElementById(id);

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Tagged template that escapes every interpolation by default.
 *
 * Before this existed, escaping was split across call sites: buildProfileCards
 * escaped some of its fields at construction time and renderSummaryScreen
 * injected the result raw, so whether a given value was safe depended on which
 * of two functions you happened to be reading. Escaping by default and marking
 * the deliberate exceptions with raw() puts the decision at the point of use.
 */
const RAW = '__raw__';
const raw = (s) => ({ [RAW]: String(s) });

function html(strings, ...values) {
  return strings.reduce((out, chunk, i) => {
    if (i >= values.length) return out + chunk;
    const v = values[i];
    if (v === null || v === undefined || v === false) return out + chunk;
    return out + chunk + (v && v[RAW] !== undefined ? v[RAW] : escapeHtml(v));
  }, '');
}

/**
 * escapeHtml is the wrong tool for an href: it would happily pass through
 * `javascript:`. Data is generated and trusted today, but the escaper should
 * not be the only thing standing between that and an injection.
 */
function safeUrl(u) {
  const s = String(u || '').trim();
  // Anything carrying a scheme has to be http(s). No scheme means a relative
  // path, which is how every image in the app is referenced.
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return /^https?:$/i.test(s.slice(0, s.indexOf(':') + 1)) ? s : '';
  return s;
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** "+1.4" / "-0.3". Written out four times before this existed. */
const fmtSigned = (x) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;

/**
 * Years are free text: "1889", "c. 1665", "1884-1886", "c. 1350 BC".
 *
 * The old version stripped non-digits and took the first four, which turned the
 * Ancient Egyptian tomb painting into the year 1350 AD. It did not even read as
 * an outlier: it landed mid-range and quietly corrupted the era correlation for
 * every user who saw that painting.
 */
function parseYear(rawYear) {
  const s = String(rawYear || '');
  const m = s.match(/\d{1,4}/);
  if (!m) return null;
  const n = parseInt(m[0], 10);
  return /\bB\.?\s?C\.?E?\.?\b/i.test(s) ? -n : n;
}

/** Pearson correlation. Returns null when it would be undefined or meaningless. */
function pearson(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  if (dx === 0 || dy === 0) return null; // no variance on one side
  return num / Math.sqrt(dx * dy);
}

/**
 * Midrank percentile: votes strictly below, plus half the votes that tied.
 *
 * The old version counted only votes strictly below, which understated the
 * result by the entire weight of the ties. Giving The Starry Night a perfect 10
 * reported "kinder than 46% of voters" for the highest score available, because
 * the 54% who also said 10 were counted against the user. Ties are the single
 * biggest bucket in a 1-10 distribution, so ignoring them is not a rounding
 * detail. Midrank is the standard fix and makes the all-agree case read 50,
 * which is the honest answer to "where do you sit" when everyone sits together.
 */
function percentileRank(distribution, rating) {
  let below = 0;
  let equal = 0;
  let total = 0;
  for (let i = 1; i <= 10; i++) {
    const c = distribution[i] || 0;
    total += c;
    if (i < rating) below += c;
    else if (i === rating) equal += c;
  }
  return total ? ((below + equal / 2) / total) * 100 : 0;
}

// --- Data access ---
// Three separate call sites used to do a linear find() over the whole set, one
// of them inside a slider input handler, which made calibration an O(rated x 40)
// scan per pixel of drag.

let paintingIndex = null;

function paintingById(id) {
  if (!paintingIndex) {
    paintingIndex = new Map();
    (window.PAINTINGS_DATA || []).forEach((p) => paintingIndex.set(p.id, p));
  }
  return paintingIndex.get(id) || null;
}

// --- DOM ---

const screens = {
  landing: byId('screen-landing'),
  painting: byId('screen-painting'),
  reveal: byId('screen-reveal'),
  summary: byId('screen-summary')
};

const els = {
  announcer: byId('sr-announce'),
  themeBtn: byId('btn-theme'),
  themeIcon: byId('theme-icon'),

  landingProgress: byId('landing-progress'),
  btnViewProfile: byId('btn-view-profile'),
  btnAbout: byId('btn-about'),
  aboutPanel: byId('about-panel'),

  bgBlur: byId('painting-bg-blur'),
  progressTrack: byId('progress-track'),
  progressBar: byId('progress-bar'),
  counter: byId('painting-counter'),
  image: byId('current-painting'),
  loading: byId('image-loading'),
  primarySlider: byId('primary-rating-slider'),
  primaryDisplay: byId('primary-rating-display'),
  advancedToggle: byId('btn-toggle-advanced'),
  advancedPanel: byId('advanced-panel'),
  advancedContainer: byId('advanced-axes-container'),
  btnSubmit: byId('btn-lock-in'),
  calibrationContainer: byId('calibration-container'),
  calibrationValue: byId('calibration-value'),
  calibrationThumbs: byId('calibration-thumbnails'),

  revPainting: byId('reveal-painting'),
  revUserRating: byId('reveal-user-rating'),
  revVerdict: byId('reveal-verdict'),
  revCommAvg: byId('reveal-community-avg'),
  revCommTotal: byId('reveal-community-total'),
  revCritic: byId('reveal-critic-rating'),
  revHistogram: byId('reveal-histogram'),
  revSplitNote: byId('reveal-split-note'),
  revTitle: byId('reveal-title'),
  revArtist: byId('reveal-artist'),
  revYear: byId('reveal-year'),
  revCountry: byId('reveal-country'),
  revMovement: byId('reveal-movement'),
  revMedium: byId('reveal-medium'),
  revLocation: byId('reveal-location'),
  revCredit: byId('reveal-credit'),
  recognition: byId('recognition'),
  btnSeenYes: byId('btn-seen-yes'),
  btnSeenNo: byId('btn-seen-no'),
  revKiller: byId('reveal-killer'),
  revAxisSection: byId('reveal-axis-section'),
  btnDiveDeeper: byId('btn-dive-deeper'),
  revealDeepDive: byId('reveal-deep-dive'),
  btnNext: byId('btn-next'),

  archetypeName: byId('archetype-name'),
  archetypeDesc: byId('archetype-desc'),
  sumAvg: byId('stat-avg'),
  sumGap: byId('stat-gap'),
  sumRated: byId('stat-rated'),
  profileCards: byId('profile-cards'),
  sumList: byId('summary-list'),
  btnShare: byId('btn-share'),
  btnShareImage: byId('btn-share-image'),
  btnRestart: byId('btn-restart'),
  btnReset: byId('btn-reset')
};

// --- Theme ---

const systemLight =
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: light)')
    : null;

/**
 * Resolves "system" to a concrete value in JS and always stamps data-theme, so
 * the stylesheet needs exactly one dark block and one light block rather than a
 * media query duplicating both. v0.2 had light mode on prefers-color-scheme
 * only, with no way for the user to override it.
 */
function applyTheme(pref) {
  const resolved = pref === 'system' ? (systemLight && systemLight.matches ? 'light' : 'dark') : pref;
  document.documentElement.setAttribute('data-theme', resolved);
  els.themeIcon.textContent = THEME_ICON[pref];
  els.themeBtn.title = THEME_LABEL[pref];
  els.themeBtn.setAttribute('aria-label', THEME_LABEL[pref]);
}

if (systemLight && systemLight.addEventListener) {
  systemLight.addEventListener('change', () => {
    if (state.profile.theme === 'system') applyTheme('system');
  });
}

function cycleTheme() {
  const next = THEMES[(THEMES.indexOf(state.profile.theme) + 1) % THEMES.length];
  state.profile.theme = next;
  storage.write(state.profile);
  applyTheme(next);
}

// --- Init ---

function init() {
  if (typeof window.PAINTINGS_DATA === 'undefined' || !window.PAINTINGS_DATA.length) {
    // Replacing landing.innerHTML would destroy nodes that `els` already holds
    // references to. It happens to be safe today only because this path returns
    // immediately, which is a trap for whoever adds a line below it next.
    const content = screens.landing.querySelector('.landing__content');
    if (content) {
      content.textContent = '';
      content.appendChild(Object.assign(document.createElement('h2'), {
        textContent: 'Could not load the paintings.'
      }));
      content.appendChild(Object.assign(document.createElement('p'), {
        className: 'landing__detail',
        textContent:
          'data/paintings.js did not load. If you are opening this from a file path, ' +
          'try serving the folder instead.'
      }));
    }
    return;
  }

  applyTheme(state.profile.theme);
  buildAdvancedUI();
  bindEvents();
  updateLandingProgress();
}

function updateLandingProgress() {
  const rated = Object.keys(state.profile.ratings).length;
  const total = window.PAINTINGS_DATA.length;

  if (!rated) {
    els.landingProgress.textContent = `${ROUND_SIZE} paintings per round`;
    els.btnViewProfile.classList.add('hidden');
    return;
  }

  els.landingProgress.textContent = `${rated} of ${total} rated`;
  els.btnViewProfile.classList.remove('hidden');
}

function bindEvents() {
  els.themeBtn.addEventListener('click', cycleTheme);

  byId('btn-start-discover').addEventListener('click', () => startRound('discover'));
  byId('btn-start-canon').addEventListener('click', () => startRound('canon'));

  els.btnViewProfile.addEventListener('click', () => {
    state.roundRatings = [];
    renderSummaryScreen();
    switchScreen('summary');
  });

  els.advancedToggle.addEventListener('click', toggleAdvanced);
  els.btnSubmit.addEventListener('click', handleLockIn);
  els.btnNext.addEventListener('click', handleNext);

  els.btnDiveDeeper.addEventListener('click', toggleDeepDive);
  els.btnSeenYes.addEventListener('click', () => recordRecognition(true));
  els.btnSeenNo.addEventListener('click', () => recordRecognition(false));

  els.btnRestart.addEventListener('click', () => {
    switchScreen('landing');
    updateLandingProgress();
  });

  els.btnAbout.addEventListener('click', toggleAbout);
  els.btnShare.addEventListener('click', handleShare);
  els.btnShareImage.addEventListener('click', handleShareImage);
  els.btnReset.addEventListener('click', handleReset);

  els.primarySlider.addEventListener('input', handlePrimaryInput);
  window.addEventListener('keydown', handleKeydown);
}

function toggleAbout() {
  const open = els.aboutPanel.hasAttribute('hidden');
  els.aboutPanel.toggleAttribute('hidden', !open);
  els.btnAbout.setAttribute('aria-expanded', String(open));
  els.btnAbout.textContent = open ? 'Hide' : 'How this works';
}

// --- Deck building ---

function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Draws a round. Unrated paintings come first so a returning player sees new
 * work rather than the same shuffle, which is the whole point of keeping a
 * profile. Once everything is rated it falls back to a plain shuffle.
 */
function buildDeck(mode) {
  const pool =
    mode === 'canon'
      ? window.PAINTINGS_DATA.filter((p) => p.criticRating >= 8.5)
      : window.PAINTINGS_DATA;

  const unseen = shuffled(pool.filter((p) => !state.profile.ratings[p.id]));
  const seen = shuffled(pool.filter((p) => state.profile.ratings[p.id]));
  return [...unseen, ...seen].slice(0, ROUND_SIZE);
}

function startRound(mode) {
  const deck = buildDeck(mode);
  if (!deck.length) return; // no pool matches; leave the user on the landing screen

  state.deck = deck;
  state.currentIndex = 0;
  state.roundRatings = [];

  switchScreen('painting');
  loadCurrentPainting();
}

// --- Navigation ---

/**
 * Cross-fades to a screen in a single frame.
 *
 * v0.4 removed `active` from the outgoing screen, then added it to the
 * incoming one 300ms later on a timer. For those 300ms no screen was active,
 * so the app rendered blank; if that timer was ever delayed or dropped (a
 * backgrounded tab throttles timers hard) it stayed blank with no way back.
 * Both screens are position:fixed and opacity-transitioned, so swapping the
 * class on both in the same frame gives the same fade with no dead window and
 * no timer to lose.
 *
 * This is also the only writer of state.screen. Every guard in the app used to
 * ask the DOM whether a screen was active, which made routing state something
 * you had to reconstruct from class names, and made the double lock-in bug
 * possible: the screen swap happens on a 500ms timer, so for half a second the
 * DOM still said "painting" while a rating had already been recorded.
 *
 * The inert attribute is what actually hides the other three screens. Opacity
 * and pointer-events hide them from sight and from the mouse only, so before
 * this the landing screen's tab order walked you through "Lock it in", "Next
 * painting" and "Erase my profile", all invisible and all still activatable,
 * and a screen reader read all four screens as one continuous page.
 */
function switchScreen(name) {
  const target = screens[name];
  if (!target) return;

  state.screen = name;

  Object.entries(screens).forEach(([key, el]) => {
    const active = key === name;
    el.classList.toggle('active', active);
    el.toggleAttribute('inert', !active);
    el.setAttribute('aria-hidden', String(!active));
  });

  target.scrollTop = 0;
  if (typeof window.scrollTo === 'function') window.scrollTo(0, 0);

  // Focus used to stay on the button that was just pressed, which now belongs
  // to an invisible screen, so the next Tab landed somewhere arbitrary and the
  // app read as keyboard-dead.
  const heading = target.querySelector('[data-screen-focus]') || target;
  if (typeof heading.focus === 'function') heading.focus({ preventScroll: true });
}

/** Polite announcement for changes that are purely visual otherwise. */
function announce(message) {
  if (!els.announcer) return;
  els.announcer.textContent = '';
  // Same text twice in a row is not re-read by most screen readers unless the
  // node is genuinely cleared first.
  window.setTimeout(() => {
    els.announcer.textContent = message;
  }, 50);
}

// --- Painting screen ---

function loadCurrentPainting() {
  const p = state.deck[state.currentIndex];

  state.sliderInteracted = false;
  state.awaitingReveal = false;
  state.currentAdvanced = {};

  els.primarySlider.value = 5;
  els.primaryDisplay.textContent = '-';
  els.primaryDisplay.classList.remove('active');
  els.primarySlider.classList.remove('active');
  els.btnSubmit.classList.remove('visible', 'locked');
  els.btnSubmit.textContent = 'Lock it in';
  els.calibrationContainer.classList.add('hidden');
  els.calibrationThumbs.innerHTML = '';

  if (els.advancedToggle.classList.contains('open')) toggleAdvanced();

  document.querySelectorAll('.rating__advanced-slider').forEach((slider) => {
    slider.value = 5;
    const display = byId(`display-${slider.dataset.axis}`);
    if (display) {
      display.textContent = '-';
      // v0.4 set this colour inline and only removed a class on reset, so the
      // dash stayed gold on every painting after the first.
      display.classList.remove('active');
    }
  });

  els.counter.textContent = `${state.currentIndex + 1} / ${state.deck.length}`;
  // Track the counter beside it. v0.4 divided by the raw index, so the bar sat
  // at 90% while the counter read 10 / 10.
  const pct = ((state.currentIndex + 1) / state.deck.length) * 100;
  els.progressBar.style.width = `${pct}%`;
  if (els.progressTrack) {
    els.progressTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
    els.progressTrack.setAttribute('aria-valuetext', `Painting ${state.currentIndex + 1} of ${state.deck.length}`);
  }

  // The error handler below rewrites this, and nothing used to put it back, so
  // one broken image made every later painting in the round announce itself as
  // having failed to load.
  els.image.alt = 'An unidentified painting, shown without its title or artist';

  els.image.classList.remove('loaded');
  els.bgBlur.classList.remove('loaded');
  els.loading.classList.remove('hidden');

  const img = new Image();
  img.onload = () => {
    els.bgBlur.style.backgroundImage = `url("${p.image}")`;
    els.image.src = p.image;
    els.image.classList.add('loaded');
    els.bgBlur.classList.add('loaded');
    els.loading.classList.add('hidden');
    preloadNext();
  };
  img.onerror = () => {
    els.loading.classList.add('hidden');
    els.bgBlur.style.backgroundImage = 'none';
    els.image.removeAttribute('src');
    els.image.alt = 'This image failed to load. Rate the next one instead.';
    els.image.classList.add('loaded');
    els.bgBlur.classList.add('loaded');
  };
  img.src = p.image;
}

/** Warms the next image so the spinner only ever shows once per round. */
function preloadNext() {
  const next = state.deck[state.currentIndex + 1];
  if (next) new Image().src = next.image;
}

function buildAdvancedUI() {
  els.advancedContainer.innerHTML = ADVANCED_AXES.map(
    (axis) => `
    <div class="rating__axis">
      <label class="rating__axis-label" for="slider-${axis.id}">
        ${escapeHtml(axis.label)}
        <span class="rating__axis-info" tabindex="0" role="note" aria-label="${escapeHtml(axis.tooltip)}" title="${escapeHtml(axis.tooltip)}">ⓘ</span>
      </label>
      <input type="range" min="1" max="10" step="1" value="5" id="slider-${axis.id}"
             class="rating__slider rating__advanced-slider" data-axis="${axis.id}"
             aria-label="${escapeHtml(axis.label)}: ${escapeHtml(axis.tooltip)}">
      <div class="rating__advanced-display" id="display-${axis.id}">-</div>
    </div>`
  ).join('');

  document.querySelectorAll('.rating__advanced-slider').forEach((slider) => {
    slider.addEventListener('input', (e) => {
      const axis = e.target.dataset.axis;
      const val = parseInt(e.target.value, 10);
      state.currentAdvanced[axis] = val;
      const display = byId(`display-${axis}`);
      if (display) {
        display.textContent = val;
        display.classList.add('active');
      }
    });
  });
}

function toggleAdvanced() {
  const open = els.advancedToggle.classList.toggle('open');
  els.advancedPanel.classList.toggle('open', open);
  els.advancedToggle.setAttribute('aria-expanded', String(open));
}

function handlePrimaryInput(e) {
  // The rating is already committed and the reveal is on its way in.
  if (state.awaitingReveal) return;
  state.sliderInteracted = true;
  const val = parseInt(e.target.value, 10);

  els.primaryDisplay.textContent = val;
  els.primaryDisplay.classList.add('active');
  els.primarySlider.classList.add('active');
  els.primarySlider.setAttribute('aria-valuenow', String(val));
  els.btnSubmit.classList.add('visible');

  renderCalibration(val);
}

/**
 * Shows other paintings you gave this same score to. Draws on the whole saved
 * profile, not just this round, so it keeps working as a calibration aid on
 * your second and third visit.
 */
function renderCalibration(val) {
  const currentId = state.deck[state.currentIndex].id;
  const matches = Object.entries(state.profile.ratings)
    .filter(([id, r]) => r.primary === val && id !== currentId)
    .map(([id]) => paintingById(id))
    .filter(Boolean)
    .slice(0, CALIBRATION_THUMBS);

  if (!matches.length) {
    els.calibrationContainer.classList.add('hidden');
    return;
  }

  els.calibrationValue.textContent = val;
  els.calibrationThumbs.innerHTML = matches
    .map(
      (p) =>
        html`<img src="${safeUrl(p.image)}" class="rating__calibration-thumb" alt="${p.title}" title="${p.title}, ${p.artist}">`
    )
    .join('');
  els.calibrationContainer.classList.remove('hidden');
}

function handleKeydown(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  const active = document.activeElement;
  const tag = active && active.tagName;
  const typing =
    (tag === 'INPUT' && active.type !== 'range') || tag === 'TEXTAREA' || (active && active.isContentEditable);
  if (typing) return;

  if (state.screen === 'painting') {
    if (/^[0-9]$/.test(e.key)) {
      // Digits used to be captured no matter what had focus, so pressing 8 while
      // adjusting the Craft slider silently overwrote the gut reaction the user
      // had already set on a completely different control.
      if (active && active.classList && active.classList.contains('rating__advanced-slider')) return;
      e.preventDefault();
      const val = e.key === '0' ? 10 : parseInt(e.key, 10);
      els.primarySlider.value = val;
      els.primarySlider.dispatchEvent(new Event('input'));
    }
    if (e.key === 'Enter' && state.sliderInteracted) {
      e.preventDefault();
      handleLockIn();
    }
    return;
  }

  if (state.screen === 'reveal') {
    if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
      handleNext();
    }
    return;
  }

  // The rating loop was fully keyboard-driven and then stopped dead here, with
  // focus still on the reveal's now-invisible Next button.
  if (state.screen === 'summary') {
    if (e.key === 'Enter') {
      e.preventDefault();
      els.btnRestart.click();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      switchScreen('landing');
      updateLandingProgress();
    }
  }
}

function handleLockIn() {
  if (!state.sliderInteracted || state.awaitingReveal || state.screen !== 'painting') return;

  // Setting this first is the actual guard, and it has to be a latch rather
  // than just clearing sliderInteracted.
  //
  // The original guard relied on the screen having already swapped, but the
  // swap is inside a 500ms timeout below, and the keyboard path calls this
  // function directly rather than clicking the button, so it bypassed the CSS
  // pointer-events lock that hid the problem from the mouse. Clearing
  // sliderInteracted stopped a repeated Enter, but any further slider input
  // inside that same 500ms window set it straight back to true, so "8, Enter,
  // 9, Enter" typed quickly still recorded the same painting twice and listed
  // it twice on the summary.
  state.awaitingReveal = true;
  state.sliderInteracted = false;

  const painting = state.deck[state.currentIndex];
  const primary = parseInt(els.primarySlider.value, 10);
  const advanced = { ...state.currentAdvanced };

  els.btnSubmit.classList.add('locked');
  els.btnSubmit.textContent = '✓ Locked';

  const entry = { paintingId: painting.id, primary, advanced };
  state.roundRatings.push(entry);
  state.profile.ratings[painting.id] = { primary, advanced, at: Date.now(), seenBefore: null };
  storage.write(state.profile);
  invalidateProfileView();

  setTimeout(() => {
    renderRevealScreen(painting, entry);
    switchScreen('reveal');
  }, LOCK_IN_MS);
}

/**
 * The recognition answer, recorded after the reveal so it cannot bias the
 * blind rating. Optional by design: skipping leaves it null, which is a
 * different thing from "no" and is counted as neither.
 */
function recordRecognition(seen) {
  const painting = state.deck[state.currentIndex];
  if (!painting) return;

  const saved = state.profile.ratings[painting.id];
  if (!saved) return;

  saved.seenBefore = seen;
  storage.write(state.profile);
  invalidateProfileView();

  els.recognition.classList.add('is-answered');
  els.btnSeenYes.setAttribute('aria-pressed', String(seen));
  els.btnSeenNo.setAttribute('aria-pressed', String(!seen));
}

// --- Reveal screen ---

function highlightArtist(text, artist) {
  if (!text || !artist) return escapeHtml(text || '');
  const safe = escapeHtml(text);

  // Prefer the full name; fall back to the surname the prose actually uses.
  let match = artist;
  if (!text.toLowerCase().includes(artist.toLowerCase())) {
    const parts = artist.split(' ');
    const particle = parts.length > 2 && ['van', 'de', 'da', 'del'].includes(parts[parts.length - 2].toLowerCase());
    match = particle ? parts.slice(-2).join(' ') : parts[parts.length - 1];
  }

  // v0.4 built this regex from the raw name, so any artist with a regex
  // metacharacter would have thrown or matched the wrong thing.
  const re = new RegExp(`(${escapeRegExp(escapeHtml(match))})`, 'gi');
  return safe.replace(re, '<strong class="highlight-artist">$1</strong>');
}

/**
 * Expands the deep dive to its measured height rather than a guessed cap.
 * v0.4 used a fixed max-height of 1500px, which silently clipped the longer
 * write-ups. The explicit height is cleared once the transition finishes so
 * the section can still grow if anything reflows underneath it.
 */
function toggleDeepDive() {
  if (els.revealDeepDive.classList.contains('active')) closeDeepDive();
  else openDeepDive();
}

function openDeepDive() {
  const el = els.revealDeepDive;
  // The button used to hide itself here, and closeDeepDive only ever ran on the
  // next render, so once the story was open there was no way to put it away.
  els.btnDiveDeeper.setAttribute('aria-expanded', 'true');
  els.btnDiveDeeper.classList.add('is-open');
  els.btnDiveDeeper.firstChild.textContent = 'Hide the full story ';
  el.classList.add('active');
  el.style.maxHeight = `${el.scrollHeight}px`;

  const done = (e) => {
    // The panel transitions both max-height and opacity, and transitionend
    // bubbles. Without these checks the shorter opacity transition fired first
    // and snapped the panel to full height instead of easing it open.
    if (e && (e.target !== el || e.propertyName !== 'max-height')) return;
    el.style.maxHeight = 'none';
    el.removeEventListener('transitionend', done);
  };
  el.addEventListener('transitionend', done);
  // transitionend never fires if the transition is disabled or the tab is not
  // painting, so make sure the section opens either way.
  setTimeout(done, TRANSITION_FALLBACK_MS);
}

function closeDeepDive() {
  els.revealDeepDive.classList.remove('active');
  els.revealDeepDive.style.maxHeight = '';
  els.btnDiveDeeper.classList.remove('hidden', 'is-open');
  els.btnDiveDeeper.setAttribute('aria-expanded', 'false');
  els.btnDiveDeeper.firstChild.textContent = 'Read the full story ';
}

function renderRevealScreen(p, userRating) {
  closeDeepDive();

  els.revPainting.src = p.image;
  els.revPainting.alt = `${p.title} by ${p.artist}`;

  els.revUserRating.textContent = userRating.primary;
  els.revCommAvg.textContent = p.community.average.toFixed(1);
  els.revCommTotal.textContent = `${p.community.totalRatings.toLocaleString()} ratings`;
  els.revCritic.textContent = p.criticRating.toFixed(1);

  const pct = percentileRank(p.community.distribution, userRating.primary);
  const gap = userRating.primary - p.community.average;
  els.revVerdict.textContent =
    Math.abs(gap) < CONSENSUS_GAP
      ? 'Dead on consensus'
      : `${Math.abs(gap).toFixed(1)} ${gap > 0 ? 'above' : 'below'} the crowd`;
  els.revVerdict.classList.toggle('is-hot', Math.abs(gap) >= HOT_VERDICT_GAP);

  // Always saying "kinder than" meant a rating of 1 read "kinder than 0% of
  // voters", which is a strange way to tell someone they were the harshest
  // person in the room.
  const rank = Math.round(pct);
  const standing =
    rank >= 55 ? `Kinder than ${rank}% of them`
      : rank <= 45 ? `Harsher than ${100 - rank}% of them`
        : 'Right in the middle of them';
  els.revSplitNote.textContent =
    p.community.polarization >= SPLIT_ROOM ? `${standing}, and this one splits the room` : standing;

  renderHistogram(p.community.distribution, userRating.primary);

  els.revTitle.textContent = p.title;
  els.revArtist.textContent = p.artist;
  els.revYear.textContent = p.year;
  els.revCountry.textContent = p.country || 'Unknown';
  els.revMovement.textContent = p.movement;
  els.revLocation.textContent = p.location || '';
  els.revLocation.style.display = p.location ? '' : 'none';

  // "Oil on canvas" is true of most of the set and tells you nothing. Only
  // show the medium when it is actually a distinguishing fact.
  const medium = p.medium || '';
  const dull = medium.toLowerCase() === 'oil on canvas';
  els.revMedium.style.display = dull || !medium ? 'none' : '';
  els.revMedium.textContent = medium;

  renderCredit(p);
  els.revKiller.innerHTML = highlightArtist(p.story.killer, p.artist);
  renderAxisSections(p, userRating);
  resetRecognition();

  announce(
    `${p.title} by ${p.artist}. You gave it ${userRating.primary}. ` +
      `The crowd averages ${p.community.average.toFixed(1)}, critics ${p.criticRating.toFixed(1)}.`
  );
}

function resetRecognition() {
  els.recognition.classList.remove('is-answered');
  els.btnSeenYes.setAttribute('aria-pressed', 'false');
  els.btnSeenNo.setAttribute('aria-pressed', 'false');
}

/**
 * Builds the deep-dive sections from ADVANCED_AXES, so the reveal cannot drift
 * out of sync with the sliders. v0.4 hand-wrote these in the HTML and shipped
 * the Craft block twice with the same id, which meant the duplicate never
 * populated and rendered as an empty section.
 */
function renderAxisSections(p, userRating) {
  const sections = [
    {
      title: 'Context & History',
      text: p.story.axesText.context,
      compare: ''
    },
    // Filtering before the map, not after. The old order called
    // community.toFixed(1) for every axis and only then dropped the ones with
    // no prose, so a painting missing both the text and the community score
    // threw and blanked the entire deep dive. Every painting in the set has all
    // five today, which is exactly why nobody noticed.
    ...ADVANCED_AXES.filter((axis) => p.story.axesText[axis.id]).map((axis) => {
      const community = p.community.axes[axis.id];
      const you = userRating.advanced[axis.id];
      const hasCommunity = Number.isFinite(community);
      return {
        title: axis.title,
        text: p.story.axesText[axis.id],
        compare: !hasCommunity
          ? you === undefined ? '' : `You ${you}`
          : you === undefined
            ? `Crowd ${community.toFixed(1)}`
            : `You ${you} · Crowd ${community.toFixed(1)}`,
        diverges: you !== undefined && hasCommunity && Math.abs(you - community) >= DIVERGENT_AXIS
      };
    })
  ];

  els.revAxisSection.innerHTML = sections
    .filter((s) => s.text)
    .map(
      (s) => html`
      <div class="reveal__axis-item">
        <div class="reveal__axis-header">
          <span class="reveal__axis-title">${s.title}</span>
          ${s.compare ? raw(html`<span class="reveal__axis-avg${s.diverges ? ' is-hot' : ''}">${s.compare}</span>`) : ''}
        </div>
        <p class="reveal__axis-text">${raw(highlightArtist(s.text, p.artist))}</p>
      </div>`
    )
    .join('');
}

/**
 * Names the image source under every reveal.
 *
 * Most of the set is public domain, where this is courtesy. At least one image
 * is CC BY, where naming the photographer and the licence is a condition of
 * using it at all, and the app ships the file rather than hotlinking it. Doing
 * it uniformly means a future CC BY addition cannot silently go uncredited.
 */
function renderCredit(p) {
  const c = p.credit;
  if (!c) {
    els.revCredit.textContent = '';
    return;
  }
  const who = c.author && c.author !== p.artist ? `${c.author}, ` : '';
  els.revCredit.innerHTML = html`Image: ${who}${c.license} via <a href="${safeUrl(c.source)}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>`;
}

function renderHistogram(dist, userRating) {
  const width = 1000;
  const height = 300;
  const step = width / 9;
  const maxCount = Math.max(...Object.values(dist));

  const points = [];
  for (let i = 1; i <= 10; i++) {
    const share = maxCount > 0 ? (dist[i] || 0) / maxCount : 0;
    points.push({ x: (i - 1) * step, y: height - 10 - share * (height - 30) });
  }

  let path = `M 0,${height} L ${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const cx = (a.x + b.x) / 2;
    path += ` C ${cx},${a.y} ${cx},${b.y} ${b.x},${b.y}`;
  }
  path += ` L ${width},${height} Z`;

  const user = points[userRating - 1];

  // preserveAspectRatio="none" stretches the viewBox horizontally, which also
  // stretches strokes and circles. vector-effect and a separate unstretched
  // marker layer keep the linework honest.
  const labels = Array.from({ length: 10 }, (_, i) => {
    const n = i + 1;
    return `<div class="reveal__hist-label${n === userRating ? ' is-user' : ''}">${n}</div>`;
  }).join('');

  els.revHistogram.innerHTML = `
    <div class="reveal__hist-plot">
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" class="reveal__hist-svg" aria-hidden="true">
        <defs>
          <linearGradient id="histGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent-gold)" stop-opacity="0.55" />
            <stop offset="100%" stop-color="var(--accent-gold)" stop-opacity="0" />
          </linearGradient>
        </defs>
        <path d="${path}" fill="url(#histGrad)" stroke="var(--accent-gold)" stroke-width="3"
              stroke-linejoin="round" vector-effect="non-scaling-stroke" />
        <line x1="${user.x}" y1="${user.y}" x2="${user.x}" y2="${height}"
              stroke="var(--accent-gold)" stroke-width="2" stroke-dasharray="6 6"
              vector-effect="non-scaling-stroke" opacity="0.7" />
      </svg>
      <div class="reveal__hist-marker" style="left: ${(userRating - 1) * (100 / 9)}%; bottom: ${((height - user.y) / height) * 100}%">
        <span class="reveal__hist-you">You</span>
      </div>
    </div>
    <div class="reveal__hist-axis">${labels}</div>
  `;
}

function handleNext() {
  // Same self-clearing guard: a double-click on Next must not skip a painting.
  if (state.screen !== 'reveal') return;
  state.currentIndex++;

  if (state.currentIndex >= state.deck.length) {
    state.profile.rounds += 1;
    storage.write(state.profile);
    renderSummaryScreen();
    switchScreen('summary');
  } else {
    loadCurrentPainting();
    switchScreen('painting');
  }
}

// --- Taste profile ---

/**
 * Turns a set of ratings into claims about the person who made them.
 *
 * Everything here is derived from data already in the file: how far the user
 * sits from the crowd, whether their ordering tracks critics or the public,
 * which movements and eras they reward, and which of the five axes they lean
 * on. No backend, no model, just arithmetic on 23 paintings.
 */
/** The whole saved profile as computeTasteProfile entries. */
function lifetimeEntries() {
  return Object.entries(state.profile.ratings).map(([paintingId, r]) => ({
    paintingId,
    primary: r.primary,
    advanced: r.advanced || {},
    seenBefore: typeof r.seenBefore === 'boolean' ? r.seenBefore : null
  }));
}

function computeTasteProfile(entries) {
  const rated = entries
    .map((e) => ({ ...e, painting: paintingById(e.paintingId) }))
    .filter((e) => e.painting);

  if (!rated.length) return null;

  const you = rated.map((e) => e.primary);
  const crowd = rated.map((e) => e.painting.community.average);
  const critics = rated.map((e) => e.painting.criticRating);
  const gaps = rated.map((e, i) => you[i] - crowd[i]);
  const meanGap = mean(gaps);

  const rCrowd = pearson(you, crowd);
  const rCritic = pearson(you, critics);

  const byMovement = {};
  rated.forEach((e) => {
    const m = e.painting.movement;
    (byMovement[m] = byMovement[m] || []).push(e.primary);
  });
  const movementGroups = Object.entries(byMovement)
    .map(([name, xs]) => ({ name, score: mean(xs), n: xs.length }))
    .sort((a, b) => b.score - a.score);
  const movements = movementGroups.filter((m) => m.n >= MIN_PER_MOVEMENT);
  // How close the next group is to qualifying, so the card can say what it is
  // waiting for instead of just not appearing.
  const nextMovement = movementGroups
    .filter((m) => m.n < MIN_PER_MOVEMENT)
    .sort((a, b) => b.n - a.n)[0] || null;

  const years = rated.map((e) => parseYear(e.painting.year));
  const eraYears = years.filter((y) => Number.isFinite(y));
  const eraR = pearson(you.filter((_, i) => Number.isFinite(years[i])), eraYears);

  // Axis lean: how far above or below your own primary score you pushed each
  // axis. Positive means that dimension is what you actually reward.
  const axisLean = ADVANCED_AXES.map((axis) => {
    const deltas = rated
      .filter((e) => e.advanced && e.advanced[axis.id] !== undefined)
      .map((e) => e.advanced[axis.id] - e.primary);
    return { id: axis.id, label: axis.label, lean: deltas.length ? mean(deltas) : null, n: deltas.length };
  }).filter((a) => a.lean !== null && a.n >= MIN_PER_AXIS);

  const hottest = rated.reduce((best, e) => {
    const gap = Math.abs(e.primary - e.painting.community.average);
    return !best || gap > best.gap ? { entry: e, gap } : best;
  }, null);

  // Recognition premium: the one number here that owes nothing to the authored
  // crowd. It compares the user against themselves.
  const knew = rated.filter((e) => e.seenBefore === true).map((e) => e.primary);
  const didnt = rated.filter((e) => e.seenBefore === false).map((e) => e.primary);
  const recognition = {
    knew: knew.length,
    didnt: didnt.length,
    answered: knew.length + didnt.length,
    premium: knew.length && didnt.length ? mean(knew) - mean(didnt) : null
  };

  return {
    n: rated.length,
    average: mean(you),
    meanGap,
    meanAbsGap: mean(gaps.map(Math.abs)),
    // Spread around your OWN level, which is what "contrarian" actually means.
    // meanAbsGap cannot tell disagreement apart from marking everything low:
    // crowd averages here run 3.2 to 9.4 and skew high, so a rater who honestly
    // gives everything a flat 6 scores about 2 on meanAbsGap while disagreeing
    // with nobody about anything, and used to be labelled The Contrarian for it.
    gapSpread: mean(gaps.map((g) => Math.abs(g - meanGap))),
    rCrowd,
    rCritic,
    movements,
    nextMovement,
    eraR,
    axisLean: axisLean.sort((a, b) => b.lean - a.lean),
    hottest,
    recognition,
    rated
  };
}

/**
 * Roughly how far apart two correlations have to be on this sample before the
 * difference is worth a sentence.
 *
 * This is a guard, not a significance test. rCritic and rCrowd are correlations
 * of the same ratings against two columns that are themselves correlated, so the
 * sampling variance of their difference is large and a fixed 0.15 cutoff was
 * firing on noise after a single ten-painting round.
 */
const correlationMargin = (n) => Math.max(0.15, 1.2 / Math.sqrt(Math.max(1, n - 3)));

function archetypeFor(t) {
  if (t.n < MIN_FOR_ARCHETYPE) {
    const left = MIN_FOR_ARCHETYPE - t.n;
    return {
      name: 'Still looking',
      desc: `${left} more painting${left === 1 ? '' : 's'} and this becomes a label worth putting on you. Four ratings can say a lot about four paintings and almost nothing about a person.`
    };
  }
  if (t.gapSpread >= CONTRARIAN_SPREAD) {
    return {
      name: 'The Contrarian',
      desc: `Your scores scatter ${t.gapSpread.toFixed(1)} points around your own baseline rather than tracking the consensus up and down. You are not reading the room, which is the whole point of rating blind.`
    };
  }
  // Level before ordering. Correlation only describes how you rank paintings,
  // so someone who scores everything two points high still correlates ~1.0
  // with the crowd and would otherwise be labelled a Populist, which buries
  // the far more obvious fact that they are generous. Critic vs Populist is
  // reserved for raters whose level is roughly calibrated.
  if (t.meanGap > LEVEL_GAP) {
    return {
      name: 'The Enthusiast',
      desc: `You rate ${t.meanGap.toFixed(1)} points above the crowd on average. Generous, or possibly just having a good time.`
    };
  }
  if (t.meanGap < -LEVEL_GAP) {
    return {
      name: 'The Hard Marker',
      desc: `You rate ${Math.abs(t.meanGap).toFixed(1)} points below the crowd on average. Nothing is quite good enough, and a ten from you would mean something.`
    };
  }

  const canOrder = t.n >= MIN_FOR_CORRELATION && t.rCritic !== null && t.rCrowd !== null;
  const margin = correlationMargin(t.n);

  if (canOrder && t.rCritic - t.rCrowd > margin) {
    return {
      name: 'The Critic',
      desc: 'Your ordering tracks the critical consensus more closely than the popular one. You reward the works that reward study.'
    };
  }
  if (canOrder && t.rCrowd - t.rCritic > margin) {
    return {
      name: 'The Populist',
      desc: 'Your ordering tracks the crowd more closely than the critics. You like what is likeable, and you are unembarrassed about it.'
    };
  }
  if (!canOrder) {
    const left = Math.max(1, MIN_FOR_CORRELATION - t.n);
    return {
      name: 'The Level Head',
      desc: `Your scores sit close to consensus in level. Whether you order paintings like a critic or like the public needs about ${left} more rating${left === 1 ? '' : 's'} before it is worth claiming either way.`
    };
  }
  return {
    name: 'The Calibrated Eye',
    desc: 'Your scores sit close to consensus without simply copying it. Boring to look at on a chart, genuinely hard to do.'
  };
}

/**
 * The taste profile, as cards.
 *
 * Every card here either clears a threshold in the constants block at the top of
 * this file or renders as a "pending" card that names what it is still waiting
 * for. Nothing is silently withheld and nothing is asserted off a sample that
 * cannot carry it. Before this the era card fired at r > 0.25 on as few as three
 * paintings and told people they would have been happier before 1800.
 *
 * `body` may contain markup and is injected raw by the caller, so anything from
 * the data has to go through the html tag here.
 */
function buildProfileCards(t) {
  const cards = [];
  const pending = (label, waiting) => ({ label, value: 'Not yet', body: escapeHtml(waiting), pending: true });

  if (t.hottest && t.hottest.gap >= HOT_TAKE_GAP) {
    const e = t.hottest.entry;
    const above = e.primary > e.painting.community.average;
    cards.push({
      label: 'Your hottest take',
      value: `${e.primary} / 10`,
      body: html`You gave <strong>${e.painting.title}</strong> a ${e.primary} where the crowd settled on ${e.painting.community.average.toFixed(1)}. That is ${t.hottest.gap.toFixed(1)} points ${above ? 'above' : 'below'} everyone else.`,
      image: e.painting.image
    });
  } else if (t.hottest) {
    cards.push(pending('Your hottest take', 'You have not disagreed with the crowd by more than a point and a half yet. Keep going and something will give.'));
  }

  const margin = correlationMargin(t.n);
  if (t.n < MIN_FOR_CORRELATION || t.rCritic === null || t.rCrowd === null) {
    const left = Math.max(1, MIN_FOR_CORRELATION - t.n);
    cards.push(pending('Critics or crowd', `Comparing your ordering against critics and the public needs ${left} more rating${left === 1 ? '' : 's'}. A correlation on this few paintings would be a coin flip with two decimal places on it.`));
  } else if (t.rCritic < 0 && t.rCrowd < 0) {
    // Picking the larger of two negative correlations and calling it a lean
    // would be a lie: someone anti-correlated with both is not siding with
    // either, they are inverting the whole received order.
    cards.push({
      label: 'Critics or crowd',
      value: 'Neither',
      body: html`You run against both. Your ranking correlates ${t.rCritic.toFixed(2)} with critical opinion and ${t.rCrowd.toFixed(2)} with popular opinion. An ordering that inverts the received one this cleanly is hard to produce by accident.`
    });
  } else if (Math.abs(t.rCritic - t.rCrowd) < margin) {
    cards.push({
      label: 'Critics or crowd',
      value: 'Both, about equally',
      body: html`You correlate ${t.rCritic.toFixed(2)} with critics and ${t.rCrowd.toFixed(2)} with the public, which on ${t.n} paintings is too close to call a lean. That usually means you are rating the paintings rather than the reputations.`
    });
  } else {
    cards.push({
      label: 'Critics or crowd',
      value: t.rCritic > t.rCrowd ? 'Critics' : 'Crowd',
      body: html`Your ranking correlates ${t.rCritic.toFixed(2)} with critical opinion and ${t.rCrowd.toFixed(2)} with popular opinion.`
    });
  }

  if (t.movements.length >= MIN_MOVEMENTS) {
    const top = t.movements[0];
    const bottom = t.movements[t.movements.length - 1];
    cards.push({
      label: 'Where your taste sits',
      value: top.name,
      body: html`You averaged ${top.score.toFixed(1)} across ${top.n} ${top.name} works, and ${bottom.score.toFixed(1)} across ${bottom.n} ${bottom.name}.`
    });
  } else if (t.nextMovement) {
    const need = MIN_PER_MOVEMENT - t.nextMovement.n;
    cards.push(pending('Where your taste sits', `${need} more ${t.nextMovement.name} painting${need === 1 ? '' : 's'} and this can say something. A movement needs ${MIN_PER_MOVEMENT} before an average means more than the individual works in it.`));
  } else if (t.movements.length === 1) {
    // Everything rated so far is one already-qualifying movement with nothing
    // else to compare it against. Without this branch the card vanished
    // outright, which is exactly the silent omission this whole file exists
    // to avoid: nextMovement is only populated from under-populated groups, and
    // there isn't one when every rating landed in a single movement.
    cards.push(pending('Where your taste sits', `Everything you have rated so far is ${t.movements[0].name}. Rate something outside it and this can compare.`));
  }

  if (t.eraR !== null && t.n >= MIN_FOR_CORRELATION && Math.abs(t.eraR) > ERA_R) {
    cards.push({
      label: 'Your century',
      value: t.eraR > 0 ? 'The moderns' : 'The old masters',
      body: html`Your scores ${t.eraR > 0 ? 'rise' : 'fall'} as the calendar advances, at ${Math.abs(t.eraR).toFixed(2)} correlation across ${t.n} paintings. ${t.eraR > 0 ? 'The closer a work sits to the present, the more you like it.' : 'The older it is, the better you treat it.'}`
    });
  } else if (t.n >= MIN_FOR_CORRELATION) {
    cards.push(pending('Your century', 'Your scores do not track the calendar in either direction. Either you genuinely do not care when something was painted, or the effect is smaller than this many paintings can detect.'));
  }

  if (t.axisLean.length >= MIN_AXES) {
    const top = t.axisLean[0];
    const bottom = t.axisLean[t.axisLean.length - 1];
    cards.push({
      label: 'What you reward',
      value: top.label,
      body: html`Across the axes you scored, you pushed <strong>${top.label}</strong> ${top.lean >= 0 ? 'up' : 'down'} ${Math.abs(top.lean).toFixed(1)} points relative to your own overall score, and <strong>${bottom.label}</strong> ${bottom.lean >= 0 ? 'up' : 'down'} ${Math.abs(bottom.lean).toFixed(1)}.`,
      bars: t.axisLean
    });
  } else {
    cards.push(pending('What you reward', `Open the advanced axes while you rate. Once ${MIN_AXES} of them have ${MIN_PER_AXIS} ratings each, this works out which dimension you are actually responding to.`));
  }

  // The only card that does not depend on the authored crowd at all.
  const r = t.recognition;
  if (r.premium !== null && r.knew >= MIN_PER_AXIS && r.didnt >= MIN_PER_AXIS) {
    const rounded = Math.abs(r.premium);
    cards.push({
      label: 'Recognition premium',
      value: fmtSigned(r.premium),
      body:
        rounded < 0.5
          ? html`You score paintings you already knew within half a point of ones you did not. Whatever you are responding to, it is not familiarity.`
          : html`You score works you had seen before ${rounded.toFixed(1)} points ${r.premium > 0 ? 'higher' : 'lower'} than works you had not. ${r.premium > 0 ? 'Some of what feels like taste is recognition.' : 'Novelty is doing real work for you, which is rarer than the other way round.'}`
    });
  } else {
    const need = Math.max(MIN_PER_AXIS - r.knew, MIN_PER_AXIS - r.didnt);
    cards.push(pending('Recognition premium', `Answer "had you seen this before?" on ${need} more painting${need === 1 ? '' : 's'} in each direction and this compares how you treat the familiar against the new. It is the one measure here that does not involve anyone else's opinion.`));
  }

  return cards;
}

// --- Summary screen ---

/**
 * One computed profile, shared by the summary, the share text and the canvas
 * card.
 *
 * All three used to call computeTasteProfile(lifetimeEntries()) from scratch,
 * and all three then wrote the hottest-take sentence in three different
 * wordings, so the PNG, the clipboard and the screen could disagree about what
 * the user's own biggest disagreement was.
 */
let profileViewCache = null;

function invalidateProfileView() {
  profileViewCache = null;
}

function profileView() {
  if (!profileViewCache) {
    const t = computeTasteProfile(lifetimeEntries());
    profileViewCache = t
      ? { t, archetype: archetypeFor(t), cards: buildProfileCards(t), hottest: hottestTakeLine(t) }
      : null;
  }
  return profileViewCache;
}

/** The one sentence three renderers all need. */
function hottestTakeLine(t) {
  if (!t.hottest || t.hottest.gap < HOT_TAKE_GAP) return null;
  const e = t.hottest.entry;
  return `${e.primary}/10 for ${e.painting.title}, where everyone else says ${e.painting.community.average.toFixed(1)}`;
}

function renderSummaryScreen() {
  const view = profileView();

  // Used to early-return and leave whatever was on screen before, which is
  // reachable: erase, undo, erase again.
  if (!view) {
    renderEmptySummary('Nothing rated yet', 'Rate a round and this fills in.');
    return;
  }

  const { t, archetype, cards } = view;
  els.archetypeName.textContent = archetype.name;
  els.archetypeDesc.textContent = archetype.desc;

  els.sumAvg.textContent = t.average.toFixed(1);
  els.sumGap.textContent = fmtSigned(t.meanGap);
  els.sumGap.classList.toggle('is-negative', t.meanGap < 0);
  els.sumRated.textContent = `${t.n}`;

  els.profileCards.innerHTML = cards
    .map(
      (c) => html`
      <div class="profile-card${c.pending ? ' is-pending' : ''}">
        ${c.image ? raw(html`<img class="profile-card__thumb" src="${safeUrl(c.image)}" alt="">`) : ''}
        <div class="profile-card__body">
          <div class="profile-card__label">${c.label}</div>
          <div class="profile-card__value">${c.value}</div>
          <p class="profile-card__text">${raw(c.body)}</p>
          ${c.bars ? raw(renderAxisBars(c.bars)) : ''}
        </div>
      </div>`
    )
    .join('');

  renderRoundList();
  resetShareButton();
  resetUndoButton();
}

function renderEmptySummary(name, desc) {
  els.archetypeName.textContent = name;
  els.archetypeDesc.textContent = desc;
  els.sumAvg.textContent = '-';
  els.sumGap.textContent = '-';
  els.sumGap.classList.remove('is-negative');
  els.sumRated.textContent = '0';
  els.profileCards.innerHTML = '';
  els.sumList.innerHTML = '';
}

/**
 * Bars are scaled to the largest lean present, with a floor of 1 point so a
 * profile whose leans are all tiny does not render them as dramatic. The floor
 * means the same bar length means different things for different users, which
 * is why the signed number is always printed beside it.
 */
function renderAxisBars(bars) {
  const scale = Math.max(1, ...bars.map((b) => Math.abs(b.lean)));
  return `<div class="axis-bars">${bars
    .map((b) => {
      const pct = (Math.abs(b.lean) / scale) * 50;
      const positive = b.lean >= 0;
      return html`
        <div class="axis-bars__row">
          <span class="axis-bars__label">${b.label}</span>
          <span class="axis-bars__track">
            <span class="axis-bars__fill${positive ? '' : ' is-negative'}"
                  style="width:${pct.toFixed(2)}%; left:${(positive ? 50 : 50 - pct).toFixed(2)}%"></span>
          </span>
          <span class="axis-bars__value">${fmtSigned(b.lean)}</span>
        </div>`;
    })
    .join('')}</div>`;
}

/** The list under the profile shows this round if there was one, else everything. */
function renderRoundList() {
  const source = state.roundRatings.length
    ? state.roundRatings
    : Object.entries(state.profile.ratings).map(([paintingId, r]) => ({ paintingId, primary: r.primary }));

  const rows = source
    .map((r) => ({ r, p: paintingById(r.paintingId) }))
    .filter((x) => x.p)
    .sort((a, b) => b.r.primary - a.r.primary);

  els.sumList.innerHTML = rows
    .map(({ r, p }) => {
      const gap = r.primary - p.community.average;
      return html`
      <li class="summary__painting-row">
        <img class="summary__painting-thumb" src="${safeUrl(p.image)}" alt="">
        <div class="summary__painting-info">
          <div class="summary__painting-title">${p.title}</div>
          <div class="summary__painting-artist">${p.artist}</div>
        </div>
        <div class="summary__painting-gap">${fmtSigned(gap)}</div>
        <div class="summary__painting-rating ${ratingColorClass(r.primary)}">${r.primary}</div>
      </li>`;
    })
    .join('');
}

function ratingColorClass(val) {
  if (val >= 9) return 'rating-color-perfect';
  if (val >= 7) return 'rating-color-high';
  if (val >= 5) return 'rating-color-mid';
  return 'rating-color-low';
}

// --- Share ---

function buildShareText() {
  const view = profileView();
  if (!view) return 'Connoisseurd 🎨';

  const { t, archetype, hottest } = view;
  const lines = [
    'Connoisseurd 🎨',
    archetype.name,
    `Average ${t.average.toFixed(1)} · ${Math.abs(t.meanGap).toFixed(1)} ${t.meanGap >= 0 ? 'above' : 'below'} the crowd`
  ];

  if (hottest) lines.push(`Hottest take: ${hottest}`);
  if (t.movements.length) lines.push(`Best on: ${t.movements[0].name}`);
  if (t.axisLean.length) lines.push(`Rewards: ${t.axisLean[0].label}`);
  if (t.recognition.premium !== null) lines.push(`Recognition premium: ${fmtSigned(t.recognition.premium)}`);
  lines.push(`${t.n} paintings rated blind`);

  return lines.join('\n');
}

function resetShareButton() {
  els.btnShare.textContent = 'Copy as text';
  els.btnShare.classList.remove('is-done');
  els.btnShareImage.textContent = 'Save as image';
  els.btnShareImage.classList.remove('is-done');
}

async function handleShare() {
  const text = buildShareText();
  let copied = false;

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (e) {
    copied = false;
  }

  if (!copied) {
    // Clipboard API needs a secure context, which file:// is not. Fall back to
    // the old selection trick rather than failing silently.
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {
      copied = false;
    }
  }

  els.btnShare.textContent = copied ? '✓ Copied' : 'Could not copy';
  els.btnShare.classList.toggle('is-done', copied);
}

// --- Share as an image ---

/**
 * Draws the profile onto a canvas and hands it back as a PNG download.
 *
 * Text on a clipboard is fine but nobody posts text. This is drawn by hand
 * rather than screenshotting the DOM because html2canvas and friends would be
 * a runtime dependency, and the app deliberately has none and must keep
 * working offline.
 */
const CARD = { w: 1200, h: 630, pad: 64 };

function cardPalette() {
  const cs = getComputedStyle(document.documentElement);
  const read = (name, fallback) => (cs.getPropertyValue(name) || fallback).trim();
  return {
    bg: read('--bg-primary', '#0a0a0c'),
    card: read('--bg-card', '#1a1a22'),
    text: read('--text-primary', '#f0ece4'),
    muted: read('--text-muted', '#a6a39c'),
    accent: read('--accent-gold', '#d4a853')
  };
}

/** Greedy word wrap. Returns the y coordinate after the last line drawn. */
function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = String(text).split(/\s+/);
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const candidate = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width > maxWidth && line) {
      if (maxLines && lines + 1 >= maxLines) {
        ctx.fillText(`${line}...`, x, y);
        return y + lineHeight;
      }
      ctx.fillText(line, x, y);
      y += lineHeight;
      lines++;
      line = words[i];
    } else {
      line = candidate;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function drawProfileCard(t, archetype, hottest) {
  const c = cardPalette();
  const canvas = document.createElement('canvas');
  canvas.width = CARD.w;
  canvas.height = CARD.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, CARD.w, CARD.h);

  ctx.fillStyle = c.accent;
  ctx.fillRect(0, 0, CARD.w, 8);

  let y = CARD.pad + 34;
  ctx.textBaseline = 'alphabetic';

  ctx.font = '600 26px Outfit, sans-serif';
  ctx.fillStyle = c.muted;
  ctx.fillText('CONNOISSEURD', CARD.pad, y);

  y += 78;
  ctx.font = '700 68px Outfit, sans-serif';
  ctx.fillStyle = c.accent;
  ctx.fillText(archetype.name, CARD.pad, y);

  y += 46;
  ctx.font = '400 25px Inter, sans-serif';
  ctx.fillStyle = c.text;
  y = wrapText(ctx, archetype.desc, CARD.pad, y, CARD.w - CARD.pad * 2, 36, 3);

  // Stat strip
  const statY = CARD.h - CARD.pad - 108;
  const stats = [
    ['AVERAGE', t.average.toFixed(1)],
    ['VS CROWD', fmtSigned(t.meanGap)],
    ['RATED', String(t.n)]
  ];
  if (t.axisLean.length) stats.push(['REWARDS', t.axisLean[0].label]);

  const colW = (CARD.w - CARD.pad * 2) / stats.length;
  ctx.fillStyle = c.card;
  ctx.fillRect(CARD.pad, statY, CARD.w - CARD.pad * 2, 108);

  stats.forEach(([label, value], i) => {
    const cx = CARD.pad + colW * i + colW / 2;
    ctx.textAlign = 'center';
    ctx.font = '600 19px Outfit, sans-serif';
    ctx.fillStyle = c.muted;
    ctx.fillText(label, cx, statY + 38);
    ctx.font = '700 42px Outfit, sans-serif';
    ctx.fillStyle = c.accent;
    ctx.fillText(value, cx, statY + 84);
  });
  ctx.textAlign = 'left';

  if (hottest) {
    ctx.font = '400 22px Inter, sans-serif';
    ctx.fillStyle = c.muted;
    wrapText(ctx, `Hottest take: ${hottest}`, CARD.pad, statY - 34, CARD.w - CARD.pad * 2, 30, 1);
  }

  return canvas;
}

async function handleShareImage() {
  const view = profileView();
  if (!view) return;

  // Awaiting the fonts has to happen before the draw, not after. The old order
  // did every fillText first and then waited, which defeated the exact thing
  // the wait was added for: the first card of a session rendered in a fallback
  // face, and only a second click produced the real one.
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch (e) {
      /* proceed with whatever is loaded */
    }
  }

  const canvas = drawProfileCard(view.t, view.archetype, view.hottest);
  if (!canvas) {
    els.btnShareImage.textContent = 'Could not draw the card';
    return;
  }

  const done = (ok) => {
    els.btnShareImage.textContent = ok ? '✓ Saved' : 'Could not save';
    els.btnShareImage.classList.toggle('is-done', ok);
  };

  try {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'connoisseurd-taste-profile.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    done(true);
  } catch (e) {
    done(false);
  }
}

// --- Reset ---
// Instant and genuinely reversible rather than a confirmation dialog: the
// button becomes an undo that restores the exact previous profile, with no
// countdown on it.

function resetUndoButton() {
  state.undoSnapshot = null;
  els.btnReset.textContent = 'Erase my profile';
  els.btnReset.classList.remove('is-undo');
}

function handleReset() {
  if (state.undoSnapshot) {
    state.profile = state.undoSnapshot;
    storage.write(state.profile);
    invalidateProfileView();
    resetUndoButton();
    renderSummaryScreen();
    return;
  }

  state.undoSnapshot = JSON.parse(JSON.stringify(state.profile));
  const theme = state.profile.theme;
  state.profile = { ...emptyProfile(), theme };
  state.roundRatings = [];
  storage.write(state.profile);
  invalidateProfileView();

  els.btnReset.textContent = 'Undo erase';
  els.btnReset.classList.add('is-undo');

  renderEmptySummary('Profile erased', 'Nothing is saved. Undo above, or start a fresh round.');
}

// --- Test surface ---
// The pure functions are the parts worth asserting on. Exposing them keeps the
// test suite from having to drive the whole UI to check arithmetic.

if (typeof window !== 'undefined') {
  window.Connoisseurd = {
    state,
    ADVANCED_AXES,
    ROUND_SIZE,
    STORAGE_KEY,
    MIN_FOR_ARCHETYPE,
    MIN_FOR_CORRELATION,
    MIN_PER_MOVEMENT,
    MIN_PER_AXIS,
    pearson,
    percentileRank,
    parseYear,
    escapeHtml,
    safeUrl,
    html,
    raw,
    computeTasteProfile,
    archetypeFor,
    buildProfileCards,
    buildShareText,
    drawProfileCard,
    profileView,
    invalidateProfileView,
    lifetimeEntries,
    buildDeck,
    switchScreen,
    highlightArtist,
    loadProfile,
    handleLockIn,
    recordRecognition
  };
}

// --- Start ---

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
