#!/usr/bin/env node
/**
 * Fetches painting images from Wikimedia Commons into data/images/.
 *
 * Replaces the v0.4 setup_images.js, which hotlinked upload.wikimedia.org
 * without a User-Agent and silently saved the resulting HTML error pages as
 * .jpg files. Fifteen of twenty-three paintings shipped as broken images, and
 * the eight that worked totalled 646MB because nothing capped the resolution.
 *
 * This version:
 *   - resolves every file through the Commons API, so a missing or renamed
 *     file is a loud failure rather than a 200-with-HTML,
 *   - asks the API for a width-capped thumbnail instead of the original,
 *   - verifies JPEG/PNG magic bytes before writing,
 *   - refuses to save anything whose license is not free, and
 *   - records attribution in data/credits.json.
 *
 * Usage: node scripts/fetch_images.js [--force] [--only <id>]
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const IMAGES_DIR = path.join(ROOT, 'data', 'images');
const SOURCES_PATH = path.join(ROOT, 'data', 'sources.json');
const CREDITS_PATH = path.join(ROOT, 'data', 'credits.json');

const API = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT =
  'Connoisseurd/0.5 (https://github.com/; art education demo; bmans054@uottawa.ca)';

// Wide enough to look good on a 2x desktop display, small enough that the whole
// set stays committable. The originals run to 26000px and 311MB.
const TARGET_WIDTH = 1600;
const JPEG_QUALITY = 82;

// Substrings that mark a Commons license as free enough to redistribute.
// Anything not matching is rejected rather than quietly shipped.
const FREE_LICENSE_PATTERNS = [
  'public domain',
  'pd-',
  'cc0',
  'cc by',
  'cc-by',
  'copyrighted free use',
  'no restrictions'
];

const args = process.argv.slice(2);
const force = args.includes('--force');
const onlyIndex = args.indexOf('--only');
const only = onlyIndex !== -1 ? args[onlyIndex + 1] : null;

function get(url, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'User-Agent': USER_AGENT } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft === 0) return reject(new Error('too many redirects'));
          return resolve(get(res.headers.location, redirectsLeft - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      })
      .on('error', reject);
  });
}

async function apiQuery(params) {
  const qs = new URLSearchParams({ format: 'json', ...params }).toString();
  const body = await get(`${API}?${qs}`);
  return JSON.parse(body.toString('utf8'));
}

function isFreeLicense(shortName) {
  if (!shortName) return false;
  const s = shortName.toLowerCase();
  if (s.includes('fair use') || s.includes('non-free')) return false;
  return FREE_LICENSE_PATTERNS.some((p) => s.includes(p));
}

function stripHtml(s) {
  return String(s || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikeImage(buf) {
  if (buf.length < 12) return false;
  const jpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const png = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return jpeg || png;
}

async function fetchOne(id, fileTitle) {
  const data = await apiQuery({
    action: 'query',
    titles: `File:${fileTitle}`,
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|size|mime',
    iiurlwidth: String(TARGET_WIDTH)
  });

  const pages = data.query && data.query.pages;
  const page = pages && Object.values(pages)[0];
  if (!page || page.missing !== undefined) {
    throw new Error(`Commons has no file named "${fileTitle}"`);
  }

  const info = page.imageinfo && page.imageinfo[0];
  if (!info) throw new Error(`no imageinfo for "${fileTitle}"`);

  const meta = info.extmetadata || {};
  const license = stripHtml(meta.LicenseShortName && meta.LicenseShortName.value);
  if (!isFreeLicense(license)) {
    throw new Error(
      `license "${license || 'unknown'}" is not free; refusing to redistribute "${fileTitle}"`
    );
  }

  // thumburl is the server-side resize. Fall back to the original only if the
  // source is already narrower than the target.
  const url = info.thumburl || info.url;
  const buf = await get(url);
  if (!looksLikeImage(buf)) {
    throw new Error(`downloaded bytes are not an image (got ${buf.length} bytes of something else)`);
  }

  const tmp = path.join(IMAGES_DIR, `.tmp-${id}`);
  const dest = path.join(IMAGES_DIR, `${id}.jpg`);
  fs.writeFileSync(tmp, buf);

  // Re-encode to strip metadata and normalise quality. The API thumbnail is
  // already the right pixel size; this is purely to shed weight.
  execFileSync('magick', [
    tmp,
    '-resize', `${TARGET_WIDTH}x${TARGET_WIDTH}>`,
    '-strip',
    '-interlace', 'Plane',
    '-quality', String(JPEG_QUALITY),
    dest
  ]);
  fs.unlinkSync(tmp);

  return {
    id,
    file: fileTitle,
    descriptionUrl: info.descriptionurl,
    license: license,
    artist: stripHtml(meta.Artist && meta.Artist.value),
    credit: stripHtml(meta.Credit && meta.Credit.value),
    bytes: fs.statSync(dest).size,
    sourceWidth: info.width,
    sourceHeight: info.height
  };
}

async function main() {
  const sources = JSON.parse(fs.readFileSync(SOURCES_PATH, 'utf8')).files;
  fs.mkdirSync(IMAGES_DIR, { recursive: true });

  const credits = {};
  const failures = [];
  const entries = Object.entries(sources).filter(([id]) => !only || id === only);

  for (const [id, fileTitle] of entries) {
    const dest = path.join(IMAGES_DIR, `${id}.jpg`);
    if (!force && fs.existsSync(dest)) {
      console.log(`skip  ${id} (already present, use --force to refetch)`);
      continue;
    }
    try {
      const credit = await fetchOne(id, fileTitle);
      credits[id] = credit;
      console.log(`ok    ${id.padEnd(30)} ${(credit.bytes / 1024).toFixed(0)}KB  ${credit.license}`);
    } catch (err) {
      failures.push({ id, message: err.message });
      console.error(`FAIL  ${id.padEnd(30)} ${err.message}`);
    }
    // Be a polite API client.
    await new Promise((r) => setTimeout(r, 300));
  }

  // Merge rather than overwrite, so a --only run does not wipe the rest.
  const existing = fs.existsSync(CREDITS_PATH)
    ? JSON.parse(fs.readFileSync(CREDITS_PATH, 'utf8'))
    : {};
  fs.writeFileSync(CREDITS_PATH, JSON.stringify({ ...existing, ...credits }, null, 2) + '\n');

  console.log(`\n${entries.length - failures.length}/${entries.length} images fetched.`);
  if (failures.length) {
    console.error('Failures:');
    failures.forEach((f) => console.error(`  ${f.id}: ${f.message}`));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
