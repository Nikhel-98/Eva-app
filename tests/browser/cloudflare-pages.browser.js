// Checks the Cloudflare Pages upload folder in headless Chrome, served the way Pages serves it: the _headers rules,
// /index.html and other *.html URLs redirected (308) to the clean URL, 404.html for anything else, _headers not served.
// Fictional demo data and a throwaway passphrase only. Not part of `node --test`: it needs Playwright and Chrome.
// Usage: PLAYWRIGHT_PATH=<playwright package> [SHOTS=<folder for screenshots>] node tests/browser/cloudflare-pages.browser.js [upload folder]
const http = require('http'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const repo = path.join(__dirname, '..', '..');
const root = path.resolve(process.argv[2] || path.join(repo, 'dist', 'cloudflare-pages'));
const SHOTS = process.env.SHOTS;
const PASS = 'test-only-passphrase-123';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

// _headers: a URL pattern line, then indented "Name: value" lines; # starts a comment.
const rules = [];
for (const line of fs.readFileSync(path.join(root, '_headers'), 'utf8').split(/\r?\n/)) {
  if (!line.trim() || line.trim().startsWith('#')) continue;
  if (!/^\s/.test(line)) rules.push({ re: new RegExp('^' + line.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'), headers: [] });
  else { const i = line.indexOf(':'); rules.at(-1).headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
}
const handler = (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const headers = {}; for (const r of rules) if (r.re.test(p)) for (const [k, v] of r.headers) headers[k] = v;
  if (p.endsWith('.html')) { res.writeHead(308, { ...headers, location: p === '/index.html' ? '/' : p.slice(0, -5) }); return res.end(); }
  let file = path.join(root, p.endsWith('/') ? p + 'index.html' : p);
  if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
  const found = file.startsWith(root) && fs.existsSync(file) && !fs.statSync(file).isDirectory() && !path.basename(file).startsWith('_');
  if (!found) file = path.join(root, '404.html');
  res.writeHead(found ? 200 : 404, { ...headers, 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
};
let server, port = 0; const sockets = new Set();
const start = () => new Promise(ok => { server = http.createServer(handler); server.on('connection', s => { sockets.add(s); s.on('close', () => sockets.delete(s)); }); server.listen(port, '127.0.0.1', () => { port = server.address().port; ok(); }); });
const stop = () => new Promise(ok => { for (const s of sockets) s.destroy(); server.close(() => ok()); });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
let browser;
async function open({ mobile = false, workers = 'allow' } = {}) {
  const context = await browser.newContext({ viewport: mobile ? { width: 375, height: 812 } : { width: 1280, height: 900 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: workers, acceptDownloads: true });
  const page = await context.newPage();
  page.errors = []; page.toasts = [];
  page.on('dialog', d => d.accept());
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.exposeFunction('__report', (kind, text) => (kind === 'toast' ? page.toasts : page.errors).push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', e => window.__report('csp', `CSP blocked ${e.blockedURI || 'inline'} (${e.violatedDirective})`));
    document.addEventListener('DOMContentLoaded', () => { const el = document.getElementById('toast'); if (el) new MutationObserver(() => { if (el.textContent) window.__report('toast', el.textContent); }).observe(el, { childList: true, characterData: true, subtree: true }); });
  });
  page.home = async () => { await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500); };
  page.go = async name => { await page.click(mobile ? (name === 'settings' ? '.mobile-settings' : `#mobile-nav button[data-page=${name}]`) : `.sidebar button[data-page=${name}]`); await page.waitForTimeout(350); };
  page.shot = async name => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  page.wide = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  page.workspace = () => page.evaluate(() => localStorage.getItem('eva-workspace-v2'));
  page.filled = () => page.evaluate(() => (document.getElementById('page-content')?.textContent.length || 0) > 200).catch(() => false);
  return { context, page };
}

(async () => {
  await start();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const base = `http://127.0.0.1:${port}`;

  { // Assets and headers, as Pages would send them
    const shipped = []; const walk = d => { for (const f of fs.readdirSync(path.join(root, d))) { const r = d ? `${d}/${f}` : f; fs.statSync(path.join(root, r)).isDirectory() ? walk(r) : shipped.push(r); } }; walk('');
    const bad = [];
    for (const f of shipped.filter(f => !f.startsWith('_') && !f.endsWith('.html'))) { const r = await fetch(`${base}/${f}`); if (r.status !== 200 || !r.headers.get('content-security-policy')) bad.push(`${f} ${r.status}`); }
    const rootRes = await fetch(`${base}/`);
    check(`every asset in the folder loads with the security headers (${shipped.length} files)`, !bad.length && rootRes.status === 200, bad.join(', '));
    const csp = rootRes.headers.get('content-security-policy') || '';
    check('CSP: scripts from the site only, no inline scripts, no framing', /script-src 'self';/.test(csp) && !/script-src[^;]*unsafe/.test(csp) && /frame-ancestors 'none'/.test(csp) && rootRes.headers.get('x-content-type-options') === 'nosniff');
    const idx = await fetch(`${base}/index.html`, { redirect: 'manual' });
    check('/index.html redirects to / (as on Pages)', idx.status === 308 && idx.headers.get('location') === '/');
    const sw = await fetch(`${base}/sw.js`);
    check('sw.js is served with Cache-Control: no-cache', sw.headers.get('cache-control') === 'no-cache');
    const missing = await fetch(`${base}/wealth/accounts`), hidden = await fetch(`${base}/_headers`);
    check('an unknown path gets the 404 page; _headers is not served', missing.status === 404 && /Open Eva/.test(await missing.text()) && hidden.status === 404);
  }

  for (const mobile of [false, true]) { // Every screen, both themes, no errors, nothing wider than the screen
    const size = mobile ? '375 px' : '1280 px';
    const { context, page } = await open({ mobile, workers: 'block' }); await page.home();
    const wideOn = [], strayText = [], badTitle = [], hiddenCells = [];
    const look = async view => {
      if (await page.wide()) wideOn.push(view);
      const seen = await page.evaluate(() => ({
        title: document.title,
        // Template leftovers: a lone brace, an unfilled ${...}, or a value that never resolved.
        stray: document.getElementById('page-content').innerText.split('\n').filter(l => /^[{}]\s*$|\$\{|\bundefined\b|\bNaN\b|\[object /.test(l.trim())),
        // A table cell pushed off the side of its frame (the frame scrolls but nothing says so).
        hidden: [...document.querySelectorAll('.table-wrap')].filter(w => w.offsetParent && w.scrollWidth > w.clientWidth + 1).length
      }));
      if (seen.title !== 'Eva') badTitle.push(`${view}: "${seen.title}"`);
      if (seen.stray.length) strayText.push(`${view}: ${JSON.stringify(seen.stray.slice(0, 2))}`);
      if (seen.hidden && mobile) hiddenCells.push(view);
    };
    for (const theme of ['first', 'second']) {
      for (const name of ['overview', 'wealth', 'garage', 'energy', 'ai', 'settings']) {
        await page.go(name);
        const tabs = await page.$$eval('[role=tab]', t => t.map(x => x.textContent.trim()));
        if (!tabs.length) await look(`${name} (${theme} theme)`);
        for (const tab of tabs) { await page.evaluate(n => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === n).click(), tab); await page.waitForTimeout(250); await look(`${name}/${tab} (${theme} theme)`); }
        if (theme === 'first' && ['overview', 'wealth', 'energy', 'settings'].includes(name)) await page.shot(`${mobile ? 'phone' : 'desktop'}-${name}`);
      }
      await page.click('#theme-toggle'); await page.waitForTimeout(300);
    }
    check(`${size}: every screen and tab in both themes fits the width`, !wideOn.length, wideOn.join(', '));
    check(`${size}: the browser tab says "Eva" on every screen`, !badTitle.length, badTitle.slice(0, 3).join(', '));
    check(`${size}: no stray braces, unfilled placeholders, undefined or NaN on any screen`, !strayText.length, strayText.slice(0, 3).join(' | '));
    if (mobile) check('375 px: tables on every screen show every column without sideways scrolling (Energy; Wealth A10 and Garage A13 since 1.1)', !hiddenCells.length, hiddenCells.join(', '));
    check(`${size}: no console errors or CSP violations on any screen`, !page.errors.length, page.errors.slice(0, 3).join(' | '));
    await context.close();
  }

  { // Spending against budgets, and Energy rates and bill periods, as shown on screen
    const { context, page } = await open({ workers: 'block' }); await page.home();
    const ws = JSON.parse(await page.workspace());
    const gbp = n => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2 }).format(n);
    const d = new Date(), month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const spent = ws.transactions.filter(t => t.type === 'expense' && t.date.slice(0, 7) === month);
    const budgeted = new Set(ws.budgets.map(b => b.category));
    const inBudgets = spent.filter(t => budgeted.has(t.category)).reduce((a, t) => a + Number(t.amount), 0);
    const total = spent.reduce((a, t) => a + Number(t.amount), 0), limits = ws.budgets.reduce((a, b) => a + Number(b.limit), 0);
    const overview = await page.evaluate(() => document.getElementById('page-content').innerText);
    const used = Math.round(Math.min(100, inBudgets / limits * 100));
    check(`Overview: budget figures count budgeted categories only (${gbp(inBudgets)} of ${gbp(limits)}, ${used}% used)`,
      overview.includes(`${gbp(inBudgets)} of ${gbp(limits)} budgeted`) && new RegExp(`Budget used\\s+${used}%`).test(overview), overview.match(/Spending this month[^\n]*\n[^\n]*\n[^\n]*/)?.[0]);
    await page.go('wealth'); await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === 'Budgets').click()); await page.waitForTimeout(300);
    const budgets = await page.evaluate(() => document.getElementById('page-content').innerText);
    check(`Budgets: shows the spending outside any budget (${gbp(total - inBudgets)}), so it reconciles with the Overview total`, budgets.includes(gbp(total - inBudgets)) && budgets.includes(gbp(inBudgets)));
    await page.go('energy');
    const pence = v => `${+(v * 100).toFixed(2)}p`;
    const energy = await page.evaluate(() => document.getElementById('page-content').innerText);
    await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === 'Tariff & bills').click()); await page.waitForTimeout(300);
    const tariff = await page.evaluate(() => document.getElementById('page-content').innerText);
    check(`Energy: rates in pence (${pence(ws.energy.tariffRate)}/kWh, ${pence(ws.energy.standingCharge)}/day)`, energy.includes(`${pence(ws.energy.tariffRate)}/kWh`) && energy.includes(`${pence(ws.energy.standingCharge)}/day`) && tariff.includes(pence(ws.energy.exportRate)) && !/£0\.\d\d\b/.test(energy + tariff));
    check('Energy: bill periods read as a month, not a raw key like 2026-12', !/\b\d{4}-\d{2}\b/.test(energy + tariff), (energy + tariff).match(/.{0,30}\b\d{4}-\d{2}\b.{0,10}/)?.[0]);
    await page.go('settings');
    const settings = await page.evaluate(() => document.getElementById('page-content').innerText);
    const persisted = await page.evaluate(() => navigator.storage.persisted());
    check(`Settings: says whether storage is persistent (${persisted ? 'granted' : 'not granted here'}) and what to do if not`, persisted ? /persistent storage (is )?(on|granted)/i.test(settings) : /not (yet )?(made|kept|granted)[^\n]*(install|Home Screen)[^\n]*backup/i.test(settings), settings.match(/[^\n]*ersistent[^\n]*/)?.[0]);
    // Holdings sit beside accounts and are not counted in net worth; the screen must say so, or a pension entered only
    // as a holding silently drops out of net worth.
    await page.go('wealth'); await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === 'Goals & holdings').click()); await page.waitForTimeout(300);
    check('Goals & holdings: says holdings are not added to net worth', /not added to net worth/i.test(await page.evaluate(() => document.getElementById('page-content').innerText)));
    // Every dialog is announced with its title (a <dialog> has no name of its own).
    const named = await page.evaluate(() => [...document.querySelectorAll('dialog')].map(d => [d.id, (document.getElementById(d.getAttribute('aria-labelledby') || '')?.id || '')]));
    check('dialogs: each is named by its title for screen readers', named.length >= 4 && named.every(([, t]) => t), JSON.stringify(named));
    // Deleting a vehicle also deletes its running costs and reminders, so the confirmation must say so before it happens.
    await page.go('garage');
    const asked = [];
    const vehicle = ws.vehicles[0], costs = ws.garageCosts.filter(c => c.vehicleId === vehicle.id).length, reminders = ws.reminders.filter(r => r.vehicleId === vehicle.id).length;
    page.removeAllListeners('dialog'); page.on('dialog', d => { asked.push(d.message()); d.dismiss(); });
    await page.click(`[data-delete="vehicle"][data-id="${vehicle.id}"], [data-delete][data-id="${vehicle.id}"]`); await page.waitForTimeout(300);
    page.removeAllListeners('dialog'); page.on('dialog', d => d.accept());
    check(`Garage: deleting a vehicle says its ${costs} running costs and ${reminders} reminders go too (dismissed, nothing deleted)`,
      new RegExp(`${costs} running cost`).test(asked[0] || '') && new RegExp(`${reminders} reminder`).test(asked[0] || '') && JSON.parse(await page.workspace()).vehicles.length === ws.vehicles.length, asked[0]);
    // A23: after a save the page is redrawn, so focus must land back inside the page, not on <body>.
    await page.go('wealth'); await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === 'Accounts').click()); await page.waitForTimeout(300); await page.click('[data-add="account"]'); await page.fill('#modal-body input[name=name]', 'Focus test account'); await page.press('#modal-body input[name=name]', 'Enter'); await page.waitForTimeout(400);
    const focusAdd = await page.evaluate(() => ({ inPage: document.getElementById('page-content').contains(document.activeElement), tag: document.activeElement.tagName }));
    check('A23: after saving a new account, focus is inside the page (not <body>)', focusAdd.inPage, JSON.stringify(focusAdd));
    const accId = JSON.parse(await page.workspace()).accounts.find(a => a.name === 'Focus test account')?.id;
    await page.click(`[data-edit="account"][data-id="${accId}"]`); await page.press('#modal-body input[name=name]', 'Enter'); await page.waitForTimeout(400);
    const focusEdit = await page.evaluate(() => { const a = document.activeElement; return { edit: a.dataset?.edit, id: a.dataset?.id }; });
    check('A23: after editing an account, focus is on that record\'s Edit button', focusEdit.edit === 'account' && focusEdit.id === accId, JSON.stringify(focusEdit));
    await page.click(`[data-edit="account"][data-id="${accId}"]`); await page.click('#edit-modal [data-close="edit-modal"].secondary'); await page.waitForTimeout(200);
    check('A23: cancelling the form returns focus to the Edit button', await page.evaluate(id => document.activeElement.dataset?.id === id, accId));
    check('figures: no console errors or CSP violations', !page.errors.length, page.errors.slice(0, 3).join(' | '));
    await context.close();
  }

  { // Service worker, offline, refresh and a deep link
    const { context, page } = await open(); await page.home();
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1500);
    check('the service worker registers and controls the page', await page.evaluate(() => !!navigator.serviceWorker.controller));
    const redirected = await page.evaluate(async () => { const out = []; for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) if ((await c.match(r)).redirected) out.push(r.url); } return out; });
    check('no cached response is a redirect (Chrome refuses those for navigation)', !redirected.length, redirected.join(', '));
    await page.click('#theme-toggle'); await page.waitForTimeout(800);
    const saved = await page.workspace();
    await stop();
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await page.waitForTimeout(1500);
    check('offline: reload opens Eva with the saved data', (await page.filled()) && (await page.workspace()) === saved);
    const manifestStart = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8')).start_url;
    await page.goto(new URL(manifestStart, base + '/').href, { waitUntil: 'domcontentloaded' }).catch(() => {}); await page.waitForTimeout(1200);
    check(`offline: the installed app's start page (${manifestStart}) opens`, await page.filled());
    await start();
    await page.goto(`${base}/wealth/accounts`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500);
    check('a deep link or refresh on an unknown path lands on Eva at /', page.url() === `${base}/` && (await page.filled()), page.url());
    const real = page.errors.filter(e => !/Failed to load resource|ERR_CONNECTION_REFUSED|ERR_INTERNET_DISCONNECTED|404/.test(e));
    check('no console errors or CSP violations with the service worker (offline fetch failures aside)', !real.length, real.slice(0, 3).join(' | '));
    await context.close();
  }

  { // Backup and restore, then the vault: enable, reload, unlock, disable, reload
    const { context, page } = await open(); await page.home(); await page.go('settings');
    const before = JSON.parse(await page.workspace());
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-data')]);
    const backup = await dl.path();
    await page.click('#theme-toggle'); await page.waitForTimeout(500); await page.go('settings');
    await page.setInputFiles('#restore-file', backup); await page.waitForTimeout(1500);
    const strip = s => JSON.stringify({ ...s, updatedAt: undefined });
    check('backup: export, change, restore gives the same workspace', strip(JSON.parse(await page.workspace())) === strip(before), page.toasts.slice(-1).join(''));
    await page.go('settings'); await page.click('#enable-vault'); await page.waitForTimeout(300);
    await page.fill('#vault-pass', PASS); await page.fill('#vault-confirm', PASS); await page.click('#vault-enable-form button[type=submit]'); await page.waitForTimeout(3500);
    const plainLeft = await page.workspace();
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2000);
    check('vault: after enabling, no readable copy is left and reload asks for the passphrase', plainLeft === null && await page.isVisible('#vault-unlock-pass'));
    await page.fill('#vault-unlock-pass', PASS); await page.click('#vault-unlock-form button[type=submit]'); await page.waitForTimeout(3000);
    check('vault: the passphrase unlocks the data', !(await page.isVisible('#vault-unlock-pass')) && (await page.filled()));
    await page.go('settings'); await page.click('#disable-vault'); await page.waitForTimeout(300);
    await page.fill('#vault-disable-pass', PASS); await page.click('#vault-disable-form button[type=submit]'); await page.waitForTimeout(3500);
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2000);
    const after = JSON.parse(await page.workspace() || 'null');
    check('vault: after disabling, reload opens without a passphrase or a conflict, data intact', !(await page.isVisible('#vault-unlock-pass')) && after && strip(after) === strip(before) && !/paused/i.test(page.toasts.join(' ')), page.toasts.slice(-2).join(' | '));
    check('backup and vault: no console errors or CSP violations', !page.errors.length, page.errors.slice(0, 3).join(' | '));
    await context.close();
  }

  { // The standalone copy opened from disk (it is not part of the site)
    const { context, page } = await open({ workers: 'block' });
    await page.goto(pathToFileURL(path.join(repo, 'eva-standalone.html')).href, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500);
    check('standalone from disk: Eva opens with no errors', (await page.filled()) && !page.errors.length, page.errors.slice(0, 2).join(' | '));
    await context.close();
  }

  await browser.close(); await stop();
  const failed = results.filter(r => !r.ok);
  console.log(JSON.stringify({ folder: root, checks: results.length, passed: results.length - failed.length, failed: failed.map(f => f.name) }));
  process.exitCode = failed.length ? 1 : 0;
})().catch(async e => { console.error(e); try { await browser?.close(); } catch {} try { await stop(); } catch {} process.exit(1); });
