const https = require('https');
const fs = require('fs');

// We need to parse the JSON string, not the file directly since it has window.PAINTINGS_DATA
let content = fs.readFileSync('data/paintings.js', 'utf8');
content = content.replace('window.PAINTINGS_DATA = ', '').replace(/;$/, '');
const paintings = JSON.parse(content);

async function checkUrl(url, id) {
  return new Promise((resolve) => {
    https.request(url, { method: 'HEAD' }, (res) => {
      resolve({ id, url, status: res.statusCode });
    }).on('error', (err) => {
      resolve({ id, url, status: 'ERROR' });
    }).end();
  });
}

async function run() {
  const promises = paintings.map(p => checkUrl(p.image, p.id));
  const results = await Promise.all(promises);
  results.filter(r => r.status !== 200).forEach(r => console.log(`${r.id}: ${r.status} (${r.url})`));
}
run();
