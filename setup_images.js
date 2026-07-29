const fs = require('fs');
const https = require('https');
const path = require('path');
const { execSync } = require('child_process');

const generateDataPath = path.join(__dirname, 'generate_data.js');
let generateData = fs.readFileSync(generateDataPath, 'utf8');

const imageRegex = /image:\s*"([^"]+)"/g;
let match;
const urls = [];

while ((match = imageRegex.exec(generateData)) !== null) {
  urls.push(match[1]);
}

const imagesDir = path.join(__dirname, 'data', 'images');
if (!fs.existsSync(imagesDir)) {
  fs.mkdirSync(imagesDir, { recursive: true });
}

// Download images
urls.forEach((url, i) => {
  if (!url.startsWith('http')) return; // Already local
  
  let filename = '';
  // match ID which is above image in generate_data.js
  const urlIndex = generateData.indexOf(url);
  const beforeUrl = generateData.substring(0, urlIndex);
  const idMatch = beforeUrl.match(/id:\s*"([^"]+)"\s*,\s*image:\s*$/);
  
  if (idMatch) {
    filename = idMatch[1] + '.jpg';
  } else {
    filename = `image_${i}.jpg`;
  }
  
  const dest = path.join(imagesDir, filename);
  
  console.log(`Downloading ${filename}...`);
  try {
    execSync(`curl -s -L -A "Mozilla/5.0" "${url}" -o "${dest}"`);
    console.log(`Downloaded ${filename}`);
  } catch(e) {
    console.error(`Failed to download ${filename}`, e.message);
  }
  
  // replace in generate_data.js
  generateData = generateData.replace(`image: "${url}"`, `image: "data/images/${filename}"`);
});

fs.writeFileSync(generateDataPath, generateData);
console.log("Updated generate_data.js with local paths!");
