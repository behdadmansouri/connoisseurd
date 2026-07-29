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
  return { v: 1, theme: 'system', ratings: {}, rounds: 0 };
}

function loadProfile() {
  const stored = storage.read();
  if (!stored || stored.v !== 1 || typeof stored.ratings !== 'object') return emptyProfile();
  return { ...emptyProfile(), ...stored };
}

// --- State ---

const state = {
  profile: loadProfile(),
  deck: [],
  currentIndex: 0,
  roundRatings: [], // [{ paintingId, primary, advanced }] for this round only
  currentAdvanced: {},
  sliderInteracted: false,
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
    .replace(/"/g, '&quot;');
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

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

/** Share of community votes strictly below `rating`, as a percentage. */
function percentileBelow(distribution, rating) {
  let below = 0;
  let total = 0;
  for (let i = 1; i <= 10; i++) {
    const c = distribution[i] || 0;
    total += c;
    if (i < rating) below += c;
  }
  return total ? (below / total) * 100 : 0;
}

// --- DOM ---

const screens = {
  landing: byId('screen-landing'),
  painting: byId('screen-painting'),
  reveal: byId('screen-reveal'),
  summary: byId('screen-summary')
};

const els = {
  themeBtn: byId('btn-theme'),
  themeIcon: byId('theme-icon'),

  landingProgress: byId('landing-progress'),
  btnViewProfile: byId('btn-view-profile'),
  btnAbout: byId('btn-about'),
  aboutPanel: byId('about-panel'),

  bgBlur: byId('painting-bg-blur'),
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

const THEMES = ['system', 'dark', 'light'];
const THEME_ICON = { system: '◐', dark: '☾', light: '☀' };
const THEME_LABEL = {
  system: 'Theme: follows your system',
  dark: 'Theme: dark',
  light: 'Theme: light'
};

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
    screens.landing.innerHTML =
      '<div class="landing__content"><h2>Could not load the paintings.</h2>' +
      '<p class="landing__detail">data/paintings.js did not load. If you are opening this ' +
      'from a file path, try serving the folder instead.</p></div>';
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

  els.btnDiveDeeper.addEventListener('click', openDeepDive);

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
 */
function switchScreen(name) {
  const target = screens[name];
  const current = Object.values(screens).find((s) => s.classList.contains('active'));
  if (current === target) return;

  target.classList.add('active');
  if (current) current.classList.remove('active');

  target.scrollTop = 0;
  if (typeof window.scrollTo === 'function') window.scrollTo(0, 0);
}

// --- Painting screen ---

function loadCurrentPainting() {
  const p = state.deck[state.currentIndex];

  state.sliderInteracted = false;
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
  els.progressBar.style.width = `${((state.currentIndex + 1) / state.deck.length) * 100}%`;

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
    .map(([id]) => window.PAINTINGS_DATA.find((p) => p.id === id))
    .filter(Boolean)
    .slice(0, 8);

  if (!matches.length) {
    els.calibrationContainer.classList.add('hidden');
    return;
  }

  els.calibrationValue.textContent = val;
  els.calibrationThumbs.innerHTML = matches
    .map(
      (p) =>
        `<img src="${escapeHtml(p.image)}" class="rating__calibration-thumb" alt="${escapeHtml(p.title)}" title="${escapeHtml(p.title)}, ${escapeHtml(p.artist)}">`
    )
    .join('');
  els.calibrationContainer.classList.remove('hidden');
}

function handleKeydown(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  const tag = document.activeElement && document.activeElement.tagName;
  const typing = tag === 'INPUT' && document.activeElement.type !== 'range';
  if (typing) return;

  if (screens.painting.classList.contains('active')) {
    if (/^[0-9]$/.test(e.key)) {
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

  if (screens.reveal.classList.contains('active')) {
    if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
      handleNext();
    }
  }
}

function handleLockIn() {
  // Being on the painting screen is the guard: the first call swaps away from
  // it, so a double-click cannot record two ratings.
  if (!state.sliderInteracted || !screens.painting.classList.contains('active')) return;

  const painting = state.deck[state.currentIndex];
  const primary = parseInt(els.primarySlider.value, 10);
  const advanced = { ...state.currentAdvanced };

  els.btnSubmit.classList.add('locked');
  els.btnSubmit.textContent = '✓ Locked';

  const entry = { paintingId: painting.id, primary, advanced };
  state.roundRatings.push(entry);
  state.profile.ratings[painting.id] = { primary, advanced, at: Date.now() };
  storage.write(state.profile);

  setTimeout(() => {
    renderRevealScreen(painting, entry);
    switchScreen('reveal');
  }, 500);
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
function openDeepDive() {
  const el = els.revealDeepDive;
  els.btnDiveDeeper.classList.add('hidden');
  els.btnDiveDeeper.setAttribute('aria-expanded', 'true');
  el.classList.add('active');
  el.style.maxHeight = `${el.scrollHeight}px`;

  const done = () => {
    el.style.maxHeight = 'none';
    el.removeEventListener('transitionend', done);
  };
  el.addEventListener('transitionend', done);
  // transitionend never fires if the transition is disabled or the tab is not
  // painting, so make sure the section opens either way.
  setTimeout(done, 800);
}

function closeDeepDive() {
  els.revealDeepDive.classList.remove('active');
  els.revealDeepDive.style.maxHeight = '';
  els.btnDiveDeeper.classList.remove('hidden');
  els.btnDiveDeeper.setAttribute('aria-expanded', 'false');
}

function renderRevealScreen(p, userRating) {
  closeDeepDive();

  els.revPainting.src = p.image;
  els.revPainting.alt = `${p.title} by ${p.artist}`;

  els.revUserRating.textContent = userRating.primary;
  els.revCommAvg.textContent = p.community.average.toFixed(1);
  els.revCommTotal.textContent = `${p.community.totalRatings.toLocaleString()} ratings`;
  els.revCritic.textContent = p.criticRating.toFixed(1);

  const pct = percentileBelow(p.community.distribution, userRating.primary);
  const gap = userRating.primary - p.community.average;
  els.revVerdict.textContent =
    Math.abs(gap) < 0.5
      ? 'Dead on consensus'
      : `${Math.abs(gap).toFixed(1)} ${gap > 0 ? 'above' : 'below'} the crowd`;
  els.revVerdict.classList.toggle('is-hot', Math.abs(gap) >= 2.5);

  els.revSplitNote.textContent =
    p.community.polarization >= 0.75
      ? `You are kinder than ${Math.round(pct)}% of voters, and this one splits the room`
      : `Kinder than ${Math.round(pct)}% of voters`;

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
    ...ADVANCED_AXES.map((axis) => {
      const community = p.community.axes[axis.id];
      const you = userRating.advanced[axis.id];
      return {
        title: axis.title,
        text: p.story.axesText[axis.id],
        compare:
          you === undefined
            ? `Crowd ${community.toFixed(1)}`
            : `You ${you} · Crowd ${community.toFixed(1)}`,
        diverges: you !== undefined && Math.abs(you - community) >= 2.5
      };
    })
  ];

  els.revAxisSection.innerHTML = sections
    .filter((s) => s.text)
    .map(
      (s) => `
      <div class="reveal__axis-item">
        <div class="reveal__axis-header">
          <span class="reveal__axis-title">${escapeHtml(s.title)}</span>
          ${s.compare ? `<span class="reveal__axis-avg${s.diverges ? ' is-hot' : ''}">${escapeHtml(s.compare)}</span>` : ''}
        </div>
        <p class="reveal__axis-text">${highlightArtist(s.text, p.artist)}</p>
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
  els.revCredit.innerHTML =
    `Image: ${escapeHtml(who)}${escapeHtml(c.license)} via ` +
    `<a href="${escapeHtml(c.source)}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>`;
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
  if (!screens.reveal.classList.contains('active')) return;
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
    advanced: r.advanced || {}
  }));
}

function computeTasteProfile(entries) {
  const rated = entries
    .map((e) => ({ ...e, painting: window.PAINTINGS_DATA.find((p) => p.id === e.paintingId) }))
    .filter((e) => e.painting);

  if (!rated.length) return null;

  const you = rated.map((e) => e.primary);
  const crowd = rated.map((e) => e.painting.community.average);
  const critics = rated.map((e) => e.painting.criticRating);
  const gaps = rated.map((e, i) => you[i] - crowd[i]);

  const rCrowd = pearson(you, crowd);
  const rCritic = pearson(you, critics);

  // Movement and era need enough samples per group to say anything.
  const byMovement = {};
  rated.forEach((e) => {
    const m = e.painting.movement;
    (byMovement[m] = byMovement[m] || []).push(e.primary);
  });
  const movements = Object.entries(byMovement)
    .filter(([, xs]) => xs.length >= 2)
    .map(([name, xs]) => ({ name, score: mean(xs), n: xs.length }))
    .sort((a, b) => b.score - a.score);

  const years = rated.map((e) => parseInt(String(e.painting.year).replace(/\D/g, '').slice(0, 4), 10));
  const eraR = pearson(
    you.filter((_, i) => Number.isFinite(years[i])),
    years.filter(Number.isFinite)
  );

  // Axis lean: how far above or below your own primary score you pushed each
  // axis. Positive means that dimension is what you actually reward.
  const axisLean = ADVANCED_AXES.map((axis) => {
    const deltas = rated
      .filter((e) => e.advanced && e.advanced[axis.id] !== undefined)
      .map((e) => e.advanced[axis.id] - e.primary);
    return { id: axis.id, label: axis.label, lean: deltas.length ? mean(deltas) : null, n: deltas.length };
  }).filter((a) => a.lean !== null);

  const hottest = rated.reduce((best, e) => {
    const gap = Math.abs(e.primary - e.painting.community.average);
    return !best || gap > best.gap ? { entry: e, gap } : best;
  }, null);

  return {
    n: rated.length,
    average: mean(you),
    meanGap: mean(gaps),
    meanAbsGap: mean(gaps.map(Math.abs)),
    rCrowd,
    rCritic,
    movements,
    eraR,
    axisLean: axisLean.sort((a, b) => b.lean - a.lean),
    hottest,
    rated
  };
}

function archetypeFor(t) {
  if (t.n < 3) {
    return {
      name: 'Not enough data yet',
      desc: 'Rate a few more and this turns into something worth reading.'
    };
  }
  if (t.meanAbsGap >= 2.2) {
    return {
      name: 'The Contrarian',
      desc: `Your scores land an average of ${t.meanAbsGap.toFixed(1)} points away from the consensus. You are not reading the room, which is the whole point of rating blind.`
    };
  }
  // Level before ordering. Correlation only describes how you rank paintings,
  // so someone who scores everything two points high still correlates ~1.0
  // with the crowd and would otherwise be labelled a Populist, which buries
  // the far more obvious fact that they are generous. Critic vs Populist is
  // reserved for raters whose level is roughly calibrated.
  if (t.meanGap > 1.0) {
    return {
      name: 'The Enthusiast',
      desc: `You rate ${t.meanGap.toFixed(1)} points above the crowd on average. Generous, or possibly just having a good time.`
    };
  }
  if (t.meanGap < -1.0) {
    return {
      name: 'The Hard Marker',
      desc: `You rate ${Math.abs(t.meanGap).toFixed(1)} points below the crowd on average. Nothing is quite good enough, and a ten from you would mean something.`
    };
  }
  if (t.rCritic !== null && t.rCrowd !== null && t.rCritic - t.rCrowd > 0.15) {
    return {
      name: 'The Critic',
      desc: 'Your ordering tracks the critical consensus more closely than the popular one. You reward the works that reward study.'
    };
  }
  if (t.rCritic !== null && t.rCrowd !== null && t.rCrowd - t.rCritic > 0.15) {
    return {
      name: 'The Populist',
      desc: 'Your ordering tracks the crowd more closely than the critics. You like what is likeable, and you are unembarrassed about it.'
    };
  }
  return {
    name: 'The Calibrated Eye',
    desc: 'Your scores sit close to consensus without simply copying it. Boring to look at on a chart, genuinely hard to do.'
  };
}

function buildProfileCards(t) {
  const cards = [];

  if (t.hottest && t.hottest.gap >= 1.5) {
    const e = t.hottest.entry;
    const above = e.primary > e.painting.community.average;
    cards.push({
      label: 'Your hottest take',
      value: `${e.primary} / 10`,
      body: `You gave <strong>${escapeHtml(e.painting.title)}</strong> a ${e.primary} where the crowd settled on ${e.painting.community.average.toFixed(1)}. That is ${t.hottest.gap.toFixed(1)} points ${above ? 'above' : 'below'} everyone else.`,
      image: e.painting.image
    });
  }

  if (t.rCritic !== null && t.rCrowd !== null) {
    const spread = Math.abs(t.rCritic - t.rCrowd);
    const numbers = `Your ranking correlates ${t.rCritic.toFixed(2)} with critical opinion and ${t.rCrowd.toFixed(2)} with popular opinion.`;

    // Picking the larger of two negative correlations and calling it a lean
    // would be a lie: someone anti-correlated with both is not siding with
    // either, they are inverting the whole received order.
    if (t.rCritic < 0 && t.rCrowd < 0) {
      cards.push({
        label: 'Critics or crowd',
        value: 'Neither',
        body: `You run against both. ${numbers} An ordering that inverts the received one this cleanly is hard to produce by accident.`
      });
    } else {
      cards.push({
        label: 'Critics or crowd',
        value: t.rCritic > t.rCrowd ? 'Critics' : 'Crowd',
        body:
          spread < 0.08
            ? 'You track critics and the public about equally, which usually means you are rating the paintings rather than the reputations.'
            : numbers
      });
    }
  }

  if (t.movements.length >= 2) {
    const top = t.movements[0];
    const bottom = t.movements[t.movements.length - 1];
    cards.push({
      label: 'Where your taste sits',
      value: escapeHtml(top.name),
      body: `You averaged ${top.score.toFixed(1)} across ${top.n} ${escapeHtml(top.name)} works, and ${bottom.score.toFixed(1)} on ${escapeHtml(bottom.name)}.`
    });
  }

  if (t.eraR !== null && Math.abs(t.eraR) > 0.25) {
    cards.push({
      label: 'Your century',
      value: t.eraR > 0 ? 'The moderns' : 'The old masters',
      body:
        t.eraR > 0
          ? 'Your scores rise with the calendar. The closer a work sits to the present, the more you like it.'
          : 'Your scores fall as the calendar advances. You would have been happier before 1800.'
    });
  }

  if (t.axisLean.length >= 2) {
    const top = t.axisLean[0];
    const bottom = t.axisLean[t.axisLean.length - 1];
    cards.push({
      label: 'What you reward',
      value: escapeHtml(top.label),
      body: `Across the axes you scored, you pushed <strong>${escapeHtml(top.label)}</strong> ${top.lean >= 0 ? 'up' : 'down'} ${Math.abs(top.lean).toFixed(1)} points relative to your own overall score, and <strong>${escapeHtml(bottom.label)}</strong> ${bottom.lean >= 0 ? 'up' : 'down'} ${Math.abs(bottom.lean).toFixed(1)}.`,
      bars: t.axisLean
    });
  }

  return cards;
}

// --- Summary screen ---

function renderSummaryScreen() {
  const t = computeTasteProfile(lifetimeEntries());
  if (!t) return;

  const archetype = archetypeFor(t);
  els.archetypeName.textContent = archetype.name;
  els.archetypeDesc.textContent = archetype.desc;

  els.sumAvg.textContent = t.average.toFixed(1);
  els.sumGap.textContent = `${t.meanGap >= 0 ? '+' : ''}${t.meanGap.toFixed(1)}`;
  els.sumGap.classList.toggle('is-negative', t.meanGap < 0);
  els.sumRated.textContent = `${t.n}`;

  els.profileCards.innerHTML = buildProfileCards(t)
    .map(
      (c) => `
      <div class="profile-card">
        ${c.image ? `<img class="profile-card__thumb" src="${escapeHtml(c.image)}" alt="">` : ''}
        <div class="profile-card__body">
          <div class="profile-card__label">${c.label}</div>
          <div class="profile-card__value">${c.value}</div>
          <p class="profile-card__text">${c.body}</p>
          ${c.bars ? renderAxisBars(c.bars) : ''}
        </div>
      </div>`
    )
    .join('');

  renderRoundList();
  resetShareButton();
  resetUndoButton();
}

function renderAxisBars(bars) {
  const scale = Math.max(1, ...bars.map((b) => Math.abs(b.lean)));
  return `<div class="axis-bars">${bars
    .map((b) => {
      const pct = (Math.abs(b.lean) / scale) * 50;
      const positive = b.lean >= 0;
      return `
        <div class="axis-bars__row">
          <span class="axis-bars__label">${escapeHtml(b.label)}</span>
          <span class="axis-bars__track">
            <span class="axis-bars__fill${positive ? '' : ' is-negative'}"
                  style="width:${pct}%; ${positive ? 'left:50%' : `left:${50 - pct}%`}"></span>
          </span>
          <span class="axis-bars__value">${b.lean >= 0 ? '+' : ''}${b.lean.toFixed(1)}</span>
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
    .map((r) => ({ r, p: window.PAINTINGS_DATA.find((x) => x.id === r.paintingId) }))
    .filter((x) => x.p)
    .sort((a, b) => b.r.primary - a.r.primary);

  els.sumList.innerHTML = rows
    .map(({ r, p }) => {
      const gap = r.primary - p.community.average;
      return `
      <div class="summary__painting-row">
        <img class="summary__painting-thumb" src="${escapeHtml(p.image)}" alt="">
        <div class="summary__painting-info">
          <div class="summary__painting-title">${escapeHtml(p.title)}</div>
          <div class="summary__painting-artist">${escapeHtml(p.artist)}</div>
        </div>
        <div class="summary__painting-gap">${gap >= 0 ? '+' : ''}${gap.toFixed(1)}</div>
        <div class="summary__painting-rating ${ratingColorClass(r.primary)}">${r.primary}</div>
      </div>`;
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
  const t = computeTasteProfile(lifetimeEntries());
  if (!t) return 'Connoisseurd 🎨';

  const a = archetypeFor(t);
  const lines = [
    'Connoisseurd 🎨',
    a.name,
    `Average ${t.average.toFixed(1)} · ${Math.abs(t.meanGap).toFixed(1)} ${t.meanGap >= 0 ? 'above' : 'below'} the crowd`
  ];

  if (t.hottest && t.hottest.gap >= 1.5) {
    const e = t.hottest.entry;
    lines.push(`Hottest take: ${e.primary}/10 for ${e.painting.title} (crowd says ${e.painting.community.average.toFixed(1)})`);
  }
  if (t.movements.length) lines.push(`Best on: ${t.movements[0].name}`);
  if (t.axisLean.length) lines.push(`Rewards: ${t.axisLean[0].label}`);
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

function drawProfileCard(t, archetype) {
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
    ['VS CROWD', `${t.meanGap >= 0 ? '+' : ''}${t.meanGap.toFixed(1)}`],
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

  if (t.hottest && t.hottest.gap >= 1.5) {
    const e = t.hottest.entry;
    ctx.font = '400 22px Inter, sans-serif';
    ctx.fillStyle = c.muted;
    wrapText(
      ctx,
      `Hottest take: ${e.primary}/10 for ${e.painting.title}, where everyone else says ${e.painting.community.average.toFixed(1)}`,
      CARD.pad,
      statY - 34,
      CARD.w - CARD.pad * 2,
      30,
      1
    );
  }

  return canvas;
}

async function handleShareImage() {
  const t = computeTasteProfile(lifetimeEntries());
  if (!t) return;

  const canvas = drawProfileCard(t, archetypeFor(t));
  if (!canvas) {
    els.btnShareImage.textContent = 'Could not draw the card';
    return;
  }

  // Fonts may not have finished loading the first time this runs, which would
  // silently render the card in a fallback face.
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch (e) {
      /* proceed with whatever is loaded */
    }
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
    resetUndoButton();
    renderSummaryScreen();
    return;
  }

  state.undoSnapshot = JSON.parse(JSON.stringify(state.profile));
  const theme = state.profile.theme;
  state.profile = { ...emptyProfile(), theme };
  storage.write(state.profile);

  els.btnReset.textContent = 'Undo erase';
  els.btnReset.classList.add('is-undo');

  els.archetypeName.textContent = 'Profile erased';
  els.archetypeDesc.textContent = 'Nothing is saved. Undo above, or start a fresh round.';
  els.sumAvg.textContent = '-';
  els.sumGap.textContent = '-';
  els.sumRated.textContent = '0';
  els.profileCards.innerHTML = '';
  els.sumList.innerHTML = '';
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
    pearson,
    percentileBelow,
    computeTasteProfile,
    archetypeFor,
    buildProfileCards,
    buildShareText,
    drawProfileCard,
    lifetimeEntries,
    buildDeck,
    highlightArtist,
    loadProfile
  };
}

// --- Start ---

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
