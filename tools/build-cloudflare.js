'use strict';
// Builds the Cloudflare Pages upload folder: the files sw.js caches for offline use, sw.js itself, and
// deploy/cloudflare/ (_headers, 404.html). Nothing else is copied, so tests, tools, notes, the standalone copy and any
// backup lying in the repo never reach the site.
// Usage: node tools/build-cloudflare.js [folder]   (default dist/cloudflare-pages)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');

function siteFiles() {
  const list = /const FILES = \[([\s\S]*?)\];/.exec(read('sw.js'));
  if (!list) throw new Error('sw.js has no FILES list.');
  const cached = [...list[1].matchAll(/'\.\/([^']*)'/g)].map(m => m[1] || 'index.html');
  const files = [...new Set([...cached, 'sw.js'])];
  // Everything the page and the manifest load must be in the offline list, or it breaks offline.
  const html = read('index.html');
  const wanted = [...html.matchAll(/(?:src|href)="([^"#?:]+)"/g)].map(m => m[1].replace(/^\.\//, ''));
  wanted.push(...JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src.replace(/^\.\//, '')));
  const missing = wanted.filter(f => !files.includes(f));
  if (missing.length) throw new Error(`index.html or the manifest loads ${missing.join(', ')}, which sw.js does not cache.`);
  for (const f of files) if (!fs.existsSync(path.join(ROOT, f))) throw new Error(`${f} is listed in sw.js but does not exist.`);
  return files;
}

function build(out = path.join(ROOT, 'dist', 'cloudflare-pages')) {
  // Only an empty folder or one this tool made (it has _headers) is replaced, so a wrong path cannot wipe other files.
  if (fs.existsSync(out) && fs.readdirSync(out).length && !fs.existsSync(path.join(out, '_headers'))) {
    throw new Error(`${out} is not empty and was not made by this tool; choose another folder.`);
  }
  fs.rmSync(out, { recursive: true, force: true });
  const copied = [];
  const copy = (from, to) => { fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.copyFileSync(from, path.join(out, to)); copied.push(to); };
  for (const f of siteFiles()) copy(path.join(ROOT, f), f);
  for (const f of fs.readdirSync(path.join(ROOT, 'deploy', 'cloudflare'))) copy(path.join(ROOT, 'deploy', 'cloudflare', f), f);
  return copied.sort();
}

module.exports = { siteFiles, build };

if (require.main === module) {
  try {
    const out = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'cloudflare-pages'));
    const files = build(out);
    console.log(`Wrote ${files.length} files to ${out}:\n  ${files.join('\n  ')}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
