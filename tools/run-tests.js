'use strict';
// Runs every Eva check in one go, with the slow browser suites side by side, so a full run takes minutes, not ~15.
// What it runs, in order:
//   1. unit tests          node --test tests/*.test.js
//   2. standalone check    node tools/build-standalone.js --check   (eva-standalone.html is up to date)
//   3. upload folder       node tools/build-cloudflare.js <fresh temp folder>
//   4. browser runs (in parallel, each with its own 10 minute timeout and its own log file):
//        cloudflare-pages on the upload folder, then csv-import, cashflow-schema7, storage-safety and
//        storage-restart, each on index.html and again on eva-standalone.html.
// Usage:   PLAYWRIGHT_PATH=<path to the playwright package> node tools/run-tests.js [--quick]
//   --quick  only the unit tests and cloudflare-pages (for small changes)
// Env:     PLAYWRIGHT_PATH   required by the browser suites (the folder of the playwright package; Chrome must be installed)
//          TEST_CONCURRENCY  how many browser runs at once (default 3; 5 made timing-sensitive storage checks fail on an 8-core PC)
// Output:  the commit, uncommitted-file count and Node version first; then one line per run; the failed check names;
//          the folder holding every run's full log. Exit code 0 only if everything passed.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const QUICK = process.argv.includes('--quick');
const CONCURRENCY = Math.max(1, Number(process.env.TEST_CONCURRENCY) || 3);
const TIMEOUT_MS = 10 * 60 * 1000;
const fmt = ms => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`; };
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout.trim();

if (!process.env.PLAYWRIGHT_PATH) {
  console.error('PLAYWRIGHT_PATH is not set. Point it at the playwright package folder, e.g.\n  PLAYWRIGHT_PATH=C:/Users/<you>/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright node tools/run-tests.js');
  process.exit(1);
}

// Runs one command, saves all its output to a log file and resolves with { code, out, ms, timedOut }.
function run(args, { env = {}, log } = {}) {
  return new Promise(resolve => {
    const start = Date.now();
    let out = '', timedOut = false;
    const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env } });
    const timer = setTimeout(() => { timedOut = true; spawnSync('taskkill', ['/pid', child.pid, '/t', '/f']); child.kill(); }, TIMEOUT_MS);
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('close', code => {
      clearTimeout(timer);
      if (log) fs.writeFileSync(log, out);
      resolve({ code, out, ms: Date.now() - start, timedOut });
    });
  });
}

// The suites end with one JSON line such as {"page":"index.html","checks":51,"passed":51,"failed":[]}.
function summary(out) {
  const line = out.trim().split(/\r?\n/).reverse().find(l => l.startsWith('{') && l.includes('"checks"'));
  try { return line && JSON.parse(line); } catch { return null; }
}

async function main() {
  const t0 = Date.now();
  const logs = fs.mkdtempSync(path.join(os.tmpdir(), 'eva-test-logs-'));
  console.log(`Commit ${git('rev-parse', 'HEAD')}, ${git('status', '--porcelain').split('\n').filter(Boolean).length} uncommitted file(s), Node ${process.version}`);
  console.log(`Logs: ${logs}\n`);

  const rows = []; // { name, result, detail, ms }
  const step = async (name, args, opts) => {
    const r = await run(args, { ...opts, log: path.join(logs, `${name.replace(/\W+/g, '-')}.log`) });
    rows.push({ name, ok: r.code === 0 && !r.timedOut, detail: r.timedOut ? 'timed out' : '', ms: r.ms, out: r.out });
    return rows[rows.length - 1].ok;
  };

  // Fast steps first: if these fail there is little point starting browsers.
  const unit = fs.readdirSync(path.join(ROOT, 'tests')).filter(f => f.endsWith('.test.js')).map(f => `tests/${f}`);
  let ok = await step('unit tests', ['--test', ...unit]);
  if (!QUICK) ok = (await step('standalone up to date', ['tools/build-standalone.js', '--check'])) && ok;
  const site = path.join(os.tmpdir(), `eva-upload-${process.pid}`);
  ok = (await step('build upload folder', ['tools/build-cloudflare.js', site])) && ok;

  const jobs = [{ name: 'cloudflare-pages', args: ['tests/browser/cloudflare-pages.browser.js', site] }];
  if (!QUICK) {
    for (const suite of ['storage-safety', 'storage-restart', 'cashflow-schema7', 'csv-import']) { // slowest first
      for (const page of ['index.html', 'eva-standalone.html']) jobs.push({ name: `${suite} (${page})`, args: [`tests/browser/${suite}.browser.js`], env: { EVA_PAGE: page } });
    }
  }
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const r = await run(job.args, { env: job.env, log: path.join(logs, `${job.name.replace(/\W+/g, '-')}.log`) });
      results.push({ name: job.name, ms: r.ms, timedOut: r.timedOut, code: r.code, sum: summary(r.out) });
    }
  }));
  fs.rmSync(site, { recursive: true, force: true });

  const width = Math.max(...rows.map(r => r.name.length), ...results.map(r => r.name.length));
  const pad = s => s.padEnd(width + 2);
  let failed = !ok;
  for (const r of rows) console.log(`${pad(r.name)}${r.ok ? 'ok' : 'FAILED'}  ${fmt(r.ms)}`);
  for (const r of jobs.map(j => results.find(x => x.name === j.name))) {
    const s = r.sum;
    const good = !r.timedOut && r.code === 0 && s && s.failed.length === 0 && s.checks === s.passed;
    if (!good) failed = true;
    const counts = s ? `${s.passed}/${s.checks}` : 'no summary';
    console.log(`${pad(r.name)}${counts.padEnd(11)}${good ? 'ok' : r.timedOut ? 'TIMED OUT' : 'FAILED'}  ${fmt(r.ms)}`);
    if (!good && s) for (const f of s.failed) console.log(`    failed: ${typeof f === 'string' ? f : JSON.stringify(f)}`);
  }
  for (const r of rows) if (!r.ok) console.log(`\n--- ${r.name} output (tail) ---\n${r.out.trim().split('\n').slice(-25).join('\n')}`);
  console.log(`\nTotal ${fmt(Date.now() - t0)}. ${failed ? 'SOMETHING FAILED' : 'All passed'}. Full logs: ${logs}`);
  process.exit(failed ? 1 : 0);
}

main();
