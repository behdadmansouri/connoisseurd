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

// For testing purposes
if (typeof window !== 'undefined') window.appState = state;

const ADVANCED_AXES = [
  { id: 'beauty', label: 'Beauty', tooltip: 'Pure aesthetic appeal and visual harmony.' },
  { id: 'emotion', label: 'Emotion', tooltip: 'Ability to evoke strong feelings or empathy.' },
  { id: 'craft', label: 'Craft', tooltip: 'Technical skill and mastery of the medium.' },
  { id: 'intrigue', label: 'Intrigue', tooltip: 'Originality, mystery, and ability to hold attention.' },
  { id: 'impact', label: 'Impact', tooltip: 'Intellectual depth, symbolism, or historical significance.' }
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
  bgBlur: document.getElementById('painting-bg-blur'),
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
  
  calibrationContainer: document.getElementById('calibration-container'),
  calibrationValue: document.getElementById('calibration-value'),
  calibrationThumbs: document.getElementById('calibration-thumbnails'),
  
  // Reveal Screen
  revPainting: document.getElementById('reveal-painting'),
  revUserRating: document.getElementById('reveal-user-rating'),
  revCommAvg: document.getElementById('reveal-community-avg'),
  revCommTotal: document.getElementById('reveal-community-total'),
  revHistogram: document.getElementById('reveal-histogram'),
  revTitle: document.getElementById('reveal-title'),
  revArtist: document.getElementById('reveal-artist'),
  revYear: document.getElementById('reveal-year'),
  revCountry: document.getElementById('reveal-country'),
  revMovement: document.getElementById('reveal-movement'),
  revMedium: document.getElementById('reveal-medium'),
  revKiller: document.getElementById('reveal-killer'),
  
  // Scorecard
  revCriticRating: document.getElementById('reveal-critic-rating'),
  
  // Axes Content
  revAxisContext: document.getElementById('reveal-axis-context'),
  revAxisCraft: document.getElementById('reveal-axis-craft'),
  revAxisEmotion: document.getElementById('reveal-axis-emotion'),
  revAxisBeauty: document.getElementById('reveal-axis-beauty'),
  revAxisIntrigue: document.getElementById('reveal-axis-intrigue'),
  revAxisImpact: document.getElementById('reveal-axis-impact'),
  
  // Axes Averages
  revAvgCraft: document.getElementById('reveal-avg-craft'),
  revAvgEmotion: document.getElementById('reveal-avg-emotion'),
  revAvgBeauty: document.getElementById('reveal-avg-beauty'),
  revAvgIntrigue: document.getElementById('reveal-avg-intrigue'),
  revAvgImpact: document.getElementById('reveal-avg-impact'),
  
  btnDiveDeeper: document.getElementById('btn-dive-deeper'),
  revealDeepDive: document.getElementById('reveal-deep-dive'),
  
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

function init() {
  if (typeof window.PAINTINGS_DATA === 'undefined') {
    console.error("Failed to load painting data: window.PAINTINGS_DATA is undefined.");
    els.landing.innerHTML = "<h2>Error loading data. Make sure data/paintings.js is loaded properly.</h2>";
    return;
  }
  
  bindEvents();
  buildAdvancedUI();
}

function bindEvents() {
  document.getElementById('btn-start-discover').addEventListener('click', () => {
    // Discover Mode: Mix of everything, fully randomized
    state.paintings = [...window.PAINTINGS_DATA];
    state.paintings.sort(() => Math.random() - 0.5);
    state.currentIndex = 0;
    
    switchScreen('painting');
    loadCurrentPainting();
  });

  document.getElementById('btn-start-letterboxd').addEventListener('click', () => {
    // Letterboxd Mode: Only rate masterpieces (criticRating > 8.0 or high community avg)
    state.paintings = window.PAINTINGS_DATA.filter(p => p.rating > 8.0 || p.criticRating > 8.0);
    state.paintings.sort(() => Math.random() - 0.5);
    state.currentIndex = 0;
    
    switchScreen('painting');
    loadCurrentPainting();
  });
  
  els.advancedToggle.addEventListener('click', toggleAdvanced);
  els.btnSubmit.addEventListener('click', handleLockIn);
  els.btnNext.addEventListener('click', handleNext);
  els.btnRestart.addEventListener('click', () => location.reload());
  
  els.btnDiveDeeper.addEventListener('click', () => {
    els.btnDiveDeeper.classList.add('hidden');
    els.revealDeepDive.classList.add('active');
  });
  
  // Slider Events
  els.primarySlider.addEventListener('input', (e) => {
    state.sliderInteracted = true;
    const val = parseInt(e.target.value);
    els.primaryDisplay.textContent = val;
    els.primaryDisplay.classList.add('active');
    els.primarySlider.classList.add('active');
    els.btnSubmit.classList.add('visible');
    
    // Calibration Logic
    const currentId = state.paintings[state.currentIndex].id;
    const pastRatings = state.ratings.filter(r => r.primary === val && r.paintingId !== currentId);
    
    if (pastRatings.length > 0) {
      els.calibrationValue.textContent = val;
      els.calibrationThumbs.innerHTML = pastRatings.map(r => {
        const p = state.paintings.find(painting => painting.id === r.paintingId);
        return `<img src="${p.image}" class="rating__calibration-thumb" alt="${p.title}" title="${p.title} - ${p.artist}">`;
      }).join('');
      els.calibrationContainer.classList.remove('hidden');
    } else {
      els.calibrationContainer.classList.add('hidden');
    }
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
    els.primarySlider.dispatchEvent(new Event('input'));
  }
  
  // Enter to lock in
  if (e.key === 'Enter' && state.sliderInteracted) {
    handleLockIn();
  }
}

// --- Navigation ---

function switchScreen(screenName) {
  const currentScreen = Object.values(screens).find(s => s.classList.contains('active'));
  
  if (currentScreen) {
    currentScreen.classList.remove('active');
    currentScreen.classList.add('fade-out');
    
    setTimeout(() => {
      currentScreen.classList.remove('fade-out');
      showNewScreen(screenName);
    }, 300);
  } else {
    showNewScreen(screenName);
  }
}

function showNewScreen(screenName) {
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
  els.btnSubmit.classList.remove('locked');
  els.btnSubmit.textContent = 'Lock it in';
  els.calibrationContainer.classList.add('hidden');
  els.calibrationThumbs.innerHTML = '';
  
  if (els.advancedToggle.classList.contains('open')) toggleAdvanced();
  
  // Reset advanced sliders
  document.querySelectorAll('.rating__advanced-slider').forEach(slider => {
    slider.value = 5;
    const axis = slider.dataset.axis;
    const display = document.getElementById(`display-${axis}`);
    if (display) {
      display.textContent = '-';
      display.classList.remove('active');
    }
  });
  
  // Update Header
  els.counter.textContent = `${state.currentIndex + 1} / ${state.paintings.length}`;
  els.progressBar.style.width = `${(state.currentIndex / state.paintings.length) * 100}%`;
  
  // Load Image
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
  };
  img.onerror = () => {
    console.error(`Failed to load image for: ${p.title}`);
    els.bgBlur.style.backgroundColor = '#222';
    els.image.alt = "Image failed to load";
    // Provide a fallback or just show the alt text
    els.image.classList.add('loaded');
    els.bgBlur.classList.add('loaded');
    els.loading.classList.add('hidden');
  };
  img.src = p.image;
}

function buildAdvancedUI() {
  els.advancedContainer.innerHTML = ADVANCED_AXES.map(axis => `
    <div class="rating__axis" title="${axis.tooltip}">
      <div class="rating__axis-label" style="display: flex; justify-content: space-between; width: 100%;">
        ${axis.label}
        <span style="font-size: 0.8em; opacity: 0.5; cursor: help;">ⓘ</span>
      </div>
      <div class="rating__slider-container" style="flex-direction: row; justify-content: space-between; width: 100%;">
        <input type="range" min="1" max="10" step="1" value="5" class="rating__slider rating__advanced-slider" data-axis="${axis.id}" style="flex: 1;">
        <div class="rating__advanced-display" id="display-${axis.id}" style="width: 30px; text-align: center; font-family: var(--font-display); font-weight: 700; color: var(--text-muted); transition: color var(--duration-fast);">
          -
        </div>
      </div>
    </div>
  `).join('');
  
  // Bind advanced sliders
  document.querySelectorAll('.rating__advanced-slider').forEach(slider => {
    slider.addEventListener('input', (e) => {
      const axis = e.target.dataset.axis;
      const val = parseInt(e.target.value);
      
      state.currentAdvancedRating[axis] = val;
      
      // Update display
      const display = document.getElementById(`display-${axis}`);
      if (display) {
        display.textContent = val;
        display.style.color = 'var(--accent-gold)';
      }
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
  
  // Trigger animation
  els.btnSubmit.classList.add('locked');
  els.btnSubmit.innerHTML = '✓ Locked';
  
  setTimeout(() => {
    // Save Rating
    state.ratings.push({
      paintingId: state.paintings[state.currentIndex].id,
      primary: primaryVal,
      advanced: { ...state.currentAdvancedRating }
    });
    
    renderRevealScreen();
    switchScreen('reveal');
  }, 500); // Wait for animation
}

// --- Reveal Screen ---

function renderRevealScreen() {
  const p = state.paintings[state.currentIndex];
  const userRating = state.ratings[state.currentIndex];
  
  // Reset progressive reveal state
  els.btnDiveDeeper.classList.remove('hidden');
  els.revealDeepDive.classList.remove('active');
  
  // Visuals
  els.revPainting.src = p.image;
  
  // Grouped Scorecard
  els.revUserRating.textContent = userRating.primary;
  els.revCommAvg.textContent = p.community.average;
  els.revCommTotal.textContent = `${p.community.totalRatings.toLocaleString()} ratings`;
  els.revCriticRating.textContent = p.criticRating || '-';
  
  // Vertical Histogram
  renderHistogram(p.community.distribution, userRating.primary);
  
  // Metadata
  els.revTitle.textContent = p.title;
  els.revArtist.textContent = p.artist;
  els.revYear.textContent = p.year;
  els.revCountry.textContent = p.country || 'Unknown';
  els.revMovement.textContent = p.movement;
  
  if (p.medium.toLowerCase() === 'oil on canvas') {
    els.revMedium.style.display = 'none';
  } else {
    els.revMedium.style.display = 'inline-block';
    els.revMedium.textContent = p.medium;
  }
  
  // Highlight Artist in Story
  const highlightArtist = (text, artist) => {
    if (!text || !artist) return text;
    let match = artist;
    if (!text.toLowerCase().includes(artist.toLowerCase())) {
      const parts = artist.split(' ');
      match = parts.length > 2 && parts[parts.length-2].toLowerCase() === 'van' 
        ? parts.slice(-2).join(' ') 
        : parts[parts.length - 1];
    }
    const regex = new RegExp(`(${match})`, 'gi');
    return text.replace(regex, '<strong class="highlight-artist">$1</strong>');
  };
  
  // Story (Axis-based)
  els.revKiller.innerHTML = highlightArtist(p.story.killer, p.artist);
  
  els.revAxisContext.innerHTML = highlightArtist(p.story.axesText.context || '', p.artist);
  els.revAxisCraft.innerHTML = highlightArtist(p.story.axesText.craft || '', p.artist);
  els.revAxisEmotion.innerHTML = highlightArtist(p.story.axesText.emotion || '', p.artist);
  els.revAxisBeauty.innerHTML = highlightArtist(p.story.axesText.beauty || 'A visual masterpiece composed with striking balance.', p.artist);
  els.revAxisIntrigue.innerHTML = highlightArtist(p.story.axesText.intrigue || 'A unique and provocative piece of its era.', p.artist);
  els.revAxisImpact.innerHTML = highlightArtist(p.story.axesText.impact || 'Deeply influential in the broader scope of art history.', p.artist);
  
  // Community Axes Averages
  if (p.community.axes) {
    els.revAvgCraft.textContent = `Community Avg: ${p.community.axes.craft}`;
    els.revAvgEmotion.textContent = `Community Avg: ${p.community.axes.emotion}`;
    els.revAvgBeauty.textContent = `Community Avg: ${p.community.axes.beauty}`;
    els.revAvgIntrigue.textContent = `Community Avg: ${p.community.axes.intrigue}`;
    els.revAvgImpact.textContent = `Community Avg: ${p.community.axes.impact}`;
  }
}

function renderHistogram(dist, userRating) {
  const maxCount = Math.max(...Object.values(dist));
  const points = [];
  const width = 1000;
  const height = 300;
  const step = width / 9; // 10 points

  let userX = 0;
  let userY = 0;

  for (let i = 1; i <= 10; i++) {
    const count = dist[i] || 0;
    const hPercent = maxCount > 0 ? (count / maxCount) : 0;
    const x = (i - 1) * step;
    const y = height - 10 - (hPercent * (height - 30));
    points.push({ x, y });
    
    if (i === userRating) {
      userX = x;
      userY = y;
    }
  }

  // Generate smooth cubic bezier curve path
  let pathD = `M 0,${height} L ${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const cx = (p1.x + p2.x) / 2;
    pathD += ` C ${cx},${p1.y} ${cx},${p2.y} ${p2.x},${p2.y}`;
  }
  pathD += ` L ${width},${height} Z`;

  let html = `
    <div style="position: relative; width: 100%; height: 120px;">
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" style="width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 0 10px rgba(197, 160, 89, 0.3));">
        <defs>
          <linearGradient id="histGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent-gold)" stop-opacity="0.6" />
            <stop offset="100%" stop-color="var(--accent-gold)" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        <path d="${pathD}" fill="url(#histGrad)" stroke="var(--accent-gold)" stroke-width="6" stroke-linejoin="round" />
        <circle cx="${userX}" cy="${userY}" r="12" fill="var(--bg-card)" stroke="var(--accent-gold)" stroke-width="6" />
      </svg>
    </div>
    <div style="display: flex; justify-content: space-between; width: 100%; margin-top: 12px; color: var(--text-muted); font-size: 0.9rem; font-weight: 600;">
  `;
  
  for (let i = 1; i <= 10; i++) {
    const isUser = i === userRating;
    html += `<div style="flex: 1; text-align: center; ${isUser ? 'color: var(--accent-gold);' : ''}">${i}</div>`;
  }
  html += `</div>`;
  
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
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
