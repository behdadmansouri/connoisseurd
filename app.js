/**
 * Connoisseurd v0.2
 * Core Application Logic
 */

// Application State
const state = {
  paintings: [],
  currentIndex: 0,
  ratings: [], // Array of { paintingId, primary, advanced: {} }
  currentAdvancedRating: {},
  sliderInteracted: false
};

const ADVANCED_AXES = [
  { id: 'beauty', label: 'Beauty' },
  { id: 'emotion', label: 'Emotion' },
  { id: 'craft', label: 'Craft' },
  { id: 'intrigue', label: 'Intrigue' },
  { id: 'impact', label: 'Impact' }
];

// DOM Elements
const screens = {
  landing: document.getElementById('screen-landing'),
  painting: document.getElementById('screen-painting'),
  reveal: document.getElementById('screen-reveal'),
  summary: document.getElementById('screen-summary')
};

// UI Elements
const els = {
  // Painting Screen
  progressBar: document.getElementById('progress-bar'),
  counter: document.getElementById('painting-counter'),
  image: document.getElementById('current-painting'),
  loading: document.getElementById('image-loading'),
  primarySlider: document.getElementById('primary-rating-slider'),
  primaryDisplay: document.getElementById('primary-rating-display'),
  advancedToggle: document.getElementById('btn-toggle-advanced'),
  advancedPanel: document.getElementById('advanced-panel'),
  advancedContainer: document.getElementById('advanced-axes-container'),
  btnSubmit: document.getElementById('btn-lock-in'),
  
  // Reveal Screen
  revPainting: document.getElementById('reveal-painting'),
  revUserRating: document.getElementById('reveal-user-rating'),
  revCommAvg: document.getElementById('reveal-community-avg'),
  revCommTotal: document.getElementById('reveal-community-total'),
  revHistogram: document.getElementById('reveal-histogram'),
  revTitle: document.getElementById('reveal-title'),
  revArtist: document.getElementById('reveal-artist'),
  revYear: document.getElementById('reveal-year'),
  revMovement: document.getElementById('reveal-movement'),
  revMedium: document.getElementById('reveal-medium'),
  revKiller: document.getElementById('reveal-killer'),
  
  // Axes Content
  revAxisContext: document.getElementById('reveal-axis-context'),
  revAxisCraft: document.getElementById('reveal-axis-craft'),
  revAxisEmotion: document.getElementById('reveal-axis-emotion'),
  
  // Axes Averages
  revAvgCraft: document.getElementById('reveal-avg-craft'),
  revAvgEmotion: document.getElementById('reveal-avg-emotion'),
  revAvgBeauty: document.getElementById('reveal-avg-beauty'),
  revAvgIntrigue: document.getElementById('reveal-avg-intrigue'),
  revAvgImpact: document.getElementById('reveal-avg-impact'),
  
  btnNext: document.getElementById('btn-next'),
  
  // Summary Screen
  sumAvg: document.getElementById('stat-avg'),
  sumHigh: document.getElementById('stat-highest'),
  sumLow: document.getElementById('stat-lowest'),
  sumList: document.getElementById('summary-list'),
  btnShare: document.getElementById('btn-share'),
  btnRestart: document.getElementById('btn-restart')
};

// --- Initialization ---

async function init() {
  try {
    const res = await fetch('data/paintings.json');
    state.paintings = await res.json();
    
    // Shuffle paintings for randomness
    state.paintings.sort(() => Math.random() - 0.5);
    
    bindEvents();
    buildAdvancedUI();
  } catch (err) {
    console.error("Failed to load painting data:", err);
    els.landing.innerHTML = "<h2>Error loading data. Please run 'npx serve' to view locally.</h2>";
  }
}

function bindEvents() {
  document.getElementById('btn-start').addEventListener('click', () => {
    switchScreen('painting');
    loadCurrentPainting();
  });
  
  els.advancedToggle.addEventListener('click', toggleAdvanced);
  els.btnSubmit.addEventListener('click', handleLockIn);
  els.btnNext.addEventListener('click', handleNext);
  els.btnRestart.addEventListener('click', () => location.reload());
  
  // Slider Events
  els.primarySlider.addEventListener('input', (e) => {
    state.sliderInteracted = true;
    els.primaryDisplay.textContent = e.target.value;
    els.primaryDisplay.classList.add('active');
    els.primarySlider.classList.add('active');
    els.btnSubmit.classList.add('visible');
  });
  
  // Keyboard Navigation
  window.addEventListener('keydown', handleKeydown);
}

function handleKeydown(e) {
  if (!screens.painting.classList.contains('active')) return;
  
  // Rating shortcuts: 1-9, 0 for 10
  if (['1','2','3','4','5','6','7','8','9','0'].includes(e.key)) {
    const val = e.key === '0' ? 10 : parseInt(e.key);
    els.primarySlider.value = val;
    
    // Manually trigger input event logic
    state.sliderInteracted = true;
    els.primaryDisplay.textContent = val;
    els.primaryDisplay.classList.add('active');
    els.primarySlider.classList.add('active');
    els.btnSubmit.classList.add('visible');
  }
  
  // Enter to lock in
  if (e.key === 'Enter' && state.sliderInteracted) {
    handleLockIn();
  }
}

// --- Navigation ---

function switchScreen(screenName) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[screenName].classList.add('active');
  window.scrollTo(0, 0);
}

// --- Painting Screen ---

function loadCurrentPainting() {
  const p = state.paintings[state.currentIndex];
  
  // Reset UI
  state.sliderInteracted = false;
  state.currentAdvancedRating = {};
  els.primarySlider.value = 5;
  els.primaryDisplay.textContent = '-';
  els.primaryDisplay.classList.remove('active');
  els.primarySlider.classList.remove('active');
  els.btnSubmit.classList.remove('visible');
  
  if (els.advancedToggle.classList.contains('open')) toggleAdvanced();
  
  // Reset advanced buttons
  document.querySelectorAll('.rating__axis-btn').forEach(btn => btn.classList.remove('selected'));
  
  // Update Header
  els.counter.textContent = `${state.currentIndex + 1} / ${state.paintings.length}`;
  els.progressBar.style.width = `${(state.currentIndex / state.paintings.length) * 100}%`;
  
  // Load Image (without crossOrigin to avoid CORS issues on Wikipedia images)
  els.image.classList.remove('loaded');
  els.loading.classList.remove('hidden');
  
  const img = new Image();
  img.onload = () => {
    els.image.src = p.image;
    els.image.classList.add('loaded');
    els.loading.classList.add('hidden');
  };
  img.src = p.image;
}

function buildAdvancedUI() {
  els.advancedContainer.innerHTML = ADVANCED_AXES.map(axis => `
    <div class="rating__axis">
      <div class="rating__axis-label">${axis.label}</div>
      <div class="rating__axis-buttons" id="axis-group-${axis.id}">
        ${[1,2,3,4,5,6,7,8,9,10].map(n => `
          <button class="rating__axis-btn" data-axis="${axis.id}" data-val="${n}">${n}</button>
        `).join('')}
      </div>
    </div>
  `).join('');
  
  // Bind advanced buttons
  document.querySelectorAll('.rating__axis-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const axis = e.target.dataset.axis;
      const val = parseInt(e.target.dataset.val);
      
      state.currentAdvancedRating[axis] = val;
      
      // Update visual selection
      document.querySelectorAll(`#axis-group-${axis} .rating__axis-btn`).forEach(b => b.classList.remove('selected'));
      e.target.classList.add('selected');
    });
  });
}

function toggleAdvanced() {
  els.advancedToggle.classList.toggle('open');
  els.advancedPanel.classList.toggle('open');
}

function handleLockIn() {
  if (!state.sliderInteracted) return;
  
  const primaryVal = parseInt(els.primarySlider.value);
  
  state.ratings.push({
    paintingId: state.paintings[state.currentIndex].id,
    primary: primaryVal,
    advanced: { ...state.currentAdvancedRating }
  });
  
  renderRevealScreen();
  switchScreen('reveal');
}

// --- Reveal Screen ---

function renderRevealScreen() {
  const p = state.paintings[state.currentIndex];
  const userRating = state.ratings[state.currentIndex];
  
  // Visuals
  els.revPainting.src = p.image;
  
  // Grouped Scorecard
  els.revUserRating.textContent = userRating.primary;
  els.revCommAvg.textContent = p.community.average;
  els.revCommTotal.textContent = `${p.community.totalRatings.toLocaleString()} ratings`;
  
  // Vertical Histogram
  renderHistogram(p.community.distribution, userRating.primary);
  
  // Metadata
  els.revTitle.textContent = p.title;
  els.revArtist.textContent = p.artist;
  els.revYear.textContent = p.year;
  els.revMovement.textContent = p.movement;
  els.revMedium.textContent = p.medium;
  
  // Story (Axis-based)
  els.revKiller.textContent = p.story.killer;
  
  els.revAxisContext.innerHTML = p.story.axesText.context || '';
  els.revAxisCraft.innerHTML = p.story.axesText.craft || '';
  els.revAxisEmotion.innerHTML = p.story.axesText.emotion || '';
  
  // Community Axes Averages
  if (p.community.axes) {
    els.revAvgCraft.textContent = `Community Avg: ${p.community.axes.craft}`;
    els.revAvgEmotion.textContent = `Community Avg: ${p.community.axes.emotion}`;
    els.revAvgBeauty.textContent = p.community.axes.beauty;
    els.revAvgIntrigue.textContent = p.community.axes.intrigue;
    els.revAvgImpact.textContent = p.community.axes.impact;
  }
}

function renderHistogram(dist, userRating) {
  // dist is { 1: 50, 2: 120, ... 10: 4000 }
  const maxCount = Math.max(...Object.values(dist));
  
  let html = '';
  for (let i = 1; i <= 10; i++) {
    const count = dist[i] || 0;
    const heightPercent = maxCount > 0 ? (count / maxCount) * 100 : 0;
    const isUser = i === userRating;
    
    html += `
      <div class="reveal__hist-col ${isUser ? 'is-user' : ''}">
        <div class="reveal__hist-bar-wrapper">
          <div class="reveal__hist-bar" style="height: ${Math.max(2, heightPercent)}%"></div>
        </div>
        <div class="reveal__hist-label">${i}</div>
      </div>
    `;
  }
  els.revHistogram.innerHTML = html;
}

function handleNext() {
  state.currentIndex++;
  if (state.currentIndex >= state.paintings.length) {
    renderSummaryScreen();
    switchScreen('summary');
  } else {
    loadCurrentPainting();
    switchScreen('painting');
  }
}

// --- Summary Screen ---

function renderSummaryScreen() {
  const ratings = state.ratings.map(r => r.primary);
  const avg = (ratings.reduce((a,b) => a+b, 0) / ratings.length).toFixed(1);
  const high = Math.max(...ratings);
  const low = Math.min(...ratings);
  
  els.sumAvg.textContent = avg;
  els.sumHigh.textContent = high;
  els.sumLow.textContent = low;
  
  // Combine data for sorting
  const combined = state.paintings.map((p, i) => ({
    painting: p,
    rating: state.ratings[i].primary
  }));
  
  // Sort by rating descending
  combined.sort((a, b) => b.rating - a.rating);
  
  els.sumList.innerHTML = combined.map(item => `
    <div class="summary__painting-row">
      <img class="summary__painting-thumb" src="${item.painting.image}" alt="">
      <div class="summary__painting-info">
        <div class="summary__painting-title">${item.painting.title}</div>
        <div class="summary__painting-artist">${item.painting.artist}</div>
      </div>
      <div class="summary__painting-rating ${getRatingColorClass(item.rating)}">
        ${item.rating}
      </div>
    </div>
  `).join('');
}

function getRatingColorClass(val) {
  if (val >= 9) return 'rating-color-perfect';
  if (val >= 7) return 'rating-color-high';
  if (val >= 5) return 'rating-color-mid';
  return 'rating-color-low';
}

// Start
document.addEventListener('DOMContentLoaded', init);
