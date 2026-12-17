'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { build } = require('../tools/build-cloudflare.js');

const ROOT = path.join(__dirname, '..');
const fresh = () => fs.mkdtempSync(path.join(os.tmpdir(), 'eva-pages-'));
const listAll = dir => fs.readdirSync(dir, { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => fs.statSync(path.join(dir, f)).isFile()).sort();

test('the upload folder holds exactly the site files, unchanged, and nothing else', () => {
  const out = fresh();
  build(out);
  assert.deepEqual(listAll(out), ['404.html', '_headers', 'app.js', 'cashflow-engine.js', 'csv-import.js', 'icons/eva-192.png', 'icons/eva-512.png',
    'idb-resilience.js', 'index.html', 'manifest.webmanifest', 'register-sw.js', 'styles.css', 'sw.js']);
  assert.ok(!fs.readFileSync(path.join(out, '_headers'), 'utf8').includes('\r'), '_headers has LF line endings');
  for (const f of listAll(out).filter(f => !['404.html', '_headers'].includes(f))) {
    assert.ok(fs.readFileSync(path.join(out, f)).equals(fs.readFileSync(path.join(ROOT, f))), `${f} is copied unchanged`);
  }
});

test('_headers keeps scripts to the site, forbids framing and stops MIME sniffing', () => {
  const headers = fs.readFileSync(path.join(ROOT, 'deploy', 'cloudflare', '_headers'), 'utf8');
  const csp = /Content-Security-Policy: (.*)/.exec(headers)[1];
  assert.match(csp, /script-src 'self';/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  // The header policy must not be looser than the page's own meta policy.
  const meta = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'))[1];
  assert.equal(csp.replace("; frame-ancestors 'none'", ''), meta);
});

test('a folder the tool did not make is never wiped', () => {
  const out = fresh();
  fs.writeFileSync(path.join(out, 'keep-me.txt'), 'not Eva');
  assert.throws(() => build(out), /not empty and was not made by this tool/);
  assert.ok(fs.existsSync(path.join(out, 'keep-me.txt')));
  const ours = fresh(); build(ours); fs.writeFileSync(path.join(ours, 'stale.js'), 'old');
  build(ours);
  assert.ok(!fs.existsSync(path.join(ours, 'stale.js')), 'a rebuild drops files from the last build');
});
