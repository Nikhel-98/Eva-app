const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { build, sha256, lf } = require('../tools/build-standalone.js');

const root = path.join(__dirname, '..');
const read = name => lf(fs.readFileSync(path.join(root, name), 'utf8'));
// What the browser hashes: the text between <script> and </script> after the HTML parser turns CRLF into LF.
const inlineScripts = html => [...lf(html).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const scriptSrc = html => (lf(html).match(/script-src ([^;"]*)/) || [])[1] || '';
const indexScripts = () => [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => f !== 'register-sw.js');

test('standalone build is deterministic', () => {
  assert.equal(build().html, build().html);
});

test('committed eva-standalone.html matches a fresh build (run node tools/build-standalone.js)', () => {
  assert.equal(read('eva-standalone.html'), build().html);
});

test('every index.html script is embedded once, unchanged, in the same order; register-sw.js is left out', () => {
  const files = indexScripts();
  assert.deepEqual(files, ['csv-import.js', 'cashflow-engine.js', 'idb-resilience.js', 'app.js']);
  const bodies = inlineScripts(build().html);
  assert.deepEqual(bodies, files.map(f => `\n${read(f)}\n`));
  assert.ok(!/<script\s[^>]*src=/i.test(build().html));
  assert.ok(!build().html.includes(read('register-sw.js').trim()));
});

test('CSP lists exactly the sha256 hash of each inline script and never unsafe-inline', () => {
  const html = read('eva-standalone.html');
  const tokens = scriptSrc(html).trim().split(/\s+/);
  assert.equal(tokens[0], "'self'");
  assert.ok(!tokens.includes("'unsafe-inline'"));
  assert.deepEqual(tokens.slice(1), inlineScripts(html).map(body => `'sha256-${sha256(body)}'`));
  assert.equal((html.match(/Content-Security-Policy/g) || []).length, 1);
});

test('hashes still match when the file is checked out with CRLF line endings', () => {
  const crlf = build().html.replace(/\n/g, '\r\n');
  const tokens = scriptSrc(crlf).trim().split(/\s+/).slice(1);
  assert.deepEqual(tokens, inlineScripts(crlf).map(body => `'sha256-${sha256(body)}'`));
});

test('the embedded pure modules load and expose their APIs', () => {
  const sandbox = { console };
  sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
  vm.createContext(sandbox);
  const bodies = inlineScripts(build().html);
  bodies.slice(0, 3).forEach((body, i) => vm.runInContext(body, sandbox, { filename: indexScripts()[i] }));
  assert.equal(typeof sandbox.EvaCSV.parseCSV, 'function');
  assert.equal(typeof sandbox.EvaCashflow.computeDailyCashflow, 'function');
  assert.equal(typeof sandbox.EvaIDBResilience, 'object');
  assert.ok(bodies[3].includes('function normalise('));
});

test('dollar patterns in sources are copied verbatim, not treated as replacement patterns', () => {
  const files = {
    'index.html': `<!doctype html>\n<meta http-equiv="Content-Security-Policy" content="script-src 'self'; style-src 'self'"><link rel="stylesheet" href="s.css">\n<script src="a.js" defer></script>\n</body></html>`,
    's.css': `a::after{content:"$'"}`,
    'a.js': "const x = s.replace(/a/, \"$' $& $1 $$\");",
  };
  const { html, scripts } = build(name => files[name]);
  assert.ok(html.includes(files['a.js']) && html.includes(files['s.css']));
  assert.equal(scripts.length, 1);
  assert.ok(html.includes(`script-src 'self' '${scripts[0].hash}'`));
});

test('build refuses sources that would break inline embedding', () => {
  const base = {
    'index.html': `<!doctype html>\n<meta http-equiv="Content-Security-Policy" content="script-src 'self'"><link rel="stylesheet" href="s.css">\n<script src="a.js" defer></script>\n</body></html>`,
    's.css': 'body{}', 'a.js': 'ok();',
  };
  const with_ = patch => name => ({ ...base, ...patch })[name];
  assert.throws(() => build(with_({ 'a.js': 'x = "</script>";' })), /<\/script/);
  assert.throws(() => build(with_({ 's.css': '/* </style> */' })), /<\/style/);
  assert.throws(() => build(with_({ 'index.html': base['index.html'].replace('</body>', '<script src="b.js" async></script></body>') })), /does not recognise/);
  assert.throws(() => build(with_({ 'index.html': base['index.html'].replace(" content=\"script-src 'self'\"", '') })), /script-src/);
  assert.throws(() => build(with_({ 'index.html': base['index.html'].replace('</body>', '<p>after</p></body>') })), /last thing in <body>/);
  assert.throws(() => build(with_({ 'index.html': base['index.html'].replace('<script', '<link href="t.css" rel="stylesheet"><script') })), /stylesheet link/);
});

test('the UTF-8 charset is declared in the first 1024 bytes, so non-ASCII script text hashes as the browser reads it', () => {
  assert.match(Buffer.from(build().html).subarray(0, 1024).toString('latin1'), /<meta charset="utf-8">/i);
});
