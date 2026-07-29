const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const indexPath = path.join(__dirname, '..', 'index.html');
const appPath = path.join(__dirname, '..', 'app.js');
const dataPath = path.join(__dirname, '..', 'data', 'paintings.js');

const html = fs.readFileSync(indexPath, 'utf8');
const js = fs.readFileSync(appPath, 'utf8');

// We need to inject window.PAINTINGS_DATA for app.js to work
let dataScript = fs.readFileSync(dataPath, 'utf8');

const dom = new JSDOM(html, { runScripts: "dangerously" });
const window = dom.window;
const document = window.document;

// Execute scripts synchronously
dom.window.eval(dataScript);

// Mock Image
window.Image = class {
  constructor() {
    this.src = '';
    setTimeout(() => {
      if (this.onload) this.onload();
    }, 10);
  }
};

dom.window.eval(js);

console.log("Running tests...");
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`✅ ${message}`);
  } else {
    failed++;
    console.error(`❌ ${message}`);
  }
}

async function runTests() {
  try {
    // Test 1: Data Loaded
    assert(window.PAINTINGS_DATA && window.PAINTINGS_DATA.length > 0, "Paintings data loaded locally");

    // Fire DOMContentLoaded to initialize app
    document.dispatchEvent(new window.Event('DOMContentLoaded'));

    // Test 2: Mode Slicing (Discover)
    document.getElementById('btn-start-discover').dispatchEvent(new window.Event('click'));
    
    // Wait for img load
    await new Promise(r => setTimeout(r, 50));
    
    const paintingScreen = document.getElementById('screen-painting');
    assert(paintingScreen.classList.contains('active'), "Clicking Discover mode switches to painting screen");

    // Check if images are local
    const bgBlur = document.getElementById('painting-bg-blur');
    assert(bgBlur.style.backgroundImage.includes('data/images/'), "Images are loaded from local path (no Wikipedia URLs)");

    // Test 3: Calibration UI triggers correctly
    const slider = document.getElementById('primary-rating-slider');
    if (!slider) throw new Error("Slider not found in DOM");
    
    // Fake a past rating
    window.appState.ratings.push({ paintingId: 'starry-night', primary: 8 });
    
    slider.value = 8;
    slider.dispatchEvent(new window.Event('input'));
    
    const calContainer = document.getElementById('calibration-container');
    assert(!calContainer.classList.contains('hidden'), "Calibration UI is visible after interacting with slider");

    console.log(`\nResults: ${passed} passed, ${failed} failed.`);
    if (failed > 0) process.exit(1);
  } catch (e) {
    console.error("Test execution failed:", e);
    process.exit(1);
  }
}

runTests();
