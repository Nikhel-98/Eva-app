// Storage, vault and account-link checks on the real app (WP2). Headless Chrome, fictional demo data and a throwaway
// passphrase only. Not part of `node --test`: it needs Playwright and Chrome.
// Usage: PLAYWRIGHT_PATH=<path to the playwright package> [EVA_PAGE=eva-standalone.html] node tests/browser/storage-safety.browser.js [eva-app folder]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const PAGE = process.env.EVA_PAGE || 'index.html'; // EVA_PAGE=eva-standalone.html runs the same checks on the built copy
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pathname === '/blank.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><title>blank</title>'); }
  const p = path.join(root, pathname);
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(fs.readFileSync(p));
});
const PASS = 'test-only-passphrase-123';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
let base, browser;

const stores = page => page.evaluate(async () => {
  const db = await new Promise((ok, no) => { const r = indexedDB.open('eva-resilience'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const get = (store, key) => new Promise(ok => { if (![...db.objectStoreNames].includes(store)) return ok(null); const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => ok(r.result ?? null); r.onerror = () => ok(null); });
  const latest = await get('snapshots', 'latest'), quarantine = await get('meta', 'quarantine');
  db.close();
  const kind = p => { if (p == null) return null; try { return JSON.parse(p).type === 'eva-encrypted-vault' ? 'vault' : 'plain'; } catch { return 'unreadable'; } };
  return { idb: kind(latest?.payload), idbPayload: latest?.payload ?? null, plainKey: kind(localStorage.getItem('eva-workspace-v2')), vaultKey: kind(localStorage.getItem('eva-workspace-encrypted-v1')), plainRaw: localStorage.getItem('eva-workspace-v2'), setAside: (quarantine?.value || []).map(q => q.source + (q.encrypted ? ':enc' : ':plain')) };
});

async function open({ mobile = false } = {}) {
  const context = await browser.newContext({ viewport: mobile ? { width: 375, height: 812 } : { width: 1280, height: 900 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  page.toasts = []; page.dialogs = []; page.errors = [];
  page.on('dialog', d => { page.dialogs.push(d.message()); d.accept(); });
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.exposeFunction('__toast', t => page.toasts.push(t));
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('toast'); if (!el) return;
    new MutationObserver(() => { if (el.textContent) window.__toast(el.textContent); }).observe(el, { childList: true, characterData: true, subtree: true });
  }));
  page.load = async () => { await page.goto(`${base}/${PAGE}`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500); };
  page.text = () => page.evaluate(() => document.body.innerText);
  page.paused = async () => /could not be validated|Saving is paused|paused saving|Saving stays paused/i.test((await page.text()) + page.toasts.join(' '));
  page.settings = async () => { await page.click('button[data-page=settings]:visible'); await page.waitForTimeout(400); };
  page.enableVault = async () => { await page.settings(); await page.click('#enable-vault'); await page.waitForTimeout(300); await page.fill('#vault-pass', PASS); await page.fill('#vault-confirm', PASS); await page.click('#vault-enable-form button[type=submit]'); await page.waitForTimeout(3500); };
  page.unlock = async () => { await page.fill('#vault-unlock-pass', PASS); await page.click('#vault-unlock-form button[type=submit]'); await page.waitForTimeout(3000); };
  page.seed = async (plain, { clearIDB = true } = {}) => { // set storage directly, with no app open on the origin
    await page.goto(base + '/blank.html');
    await page.evaluate(async ({ plain, clearIDB }) => {
      if (clearIDB) await new Promise(ok => { const r = indexedDB.deleteDatabase('eva-resilience'); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
      localStorage.clear(); if (plain) localStorage.setItem('eva-workspace-v2', plain);
    }, { plain, clearIDB });
  };
  return { context, page };
}

async function demoWorkspace() { // the app's own fictional demo workspace, as saved after one load
  const { context, page } = await open(); await page.load(); await page.settings();
  const raw = (await page.evaluate(() => localStorage.getItem('eva-workspace-v2'))) || (await stores(page)).idbPayload; await context.close(); return JSON.parse(raw);
}

(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const demo = await demoWorkspace();
  const strip = s => JSON.stringify({ ...s, updatedAt: undefined, preferences: { ...s.preferences } });

  { // S1 and S2: encryption on, reload, unlock, encryption off, reload
    const { context, page } = await open(); await page.load(); await page.settings();
    await page.enableVault();
    let s = await stores(page);
    check('S1 enable: IndexedDB holds the vault', s.idb === 'vault', JSON.stringify({ idb: s.idb }));
    check('S1 enable: no readable copy in localStorage', s.plainKey === null && s.vaultKey === 'vault', JSON.stringify({ plainKey: s.plainKey, vaultKey: s.vaultKey }));
    page.toasts.length = 0; await page.load();
    check('S1 reload: lock screen, no "paused" notice', (await page.isVisible('#vault-unlock-pass')) && !(await page.paused()), page.toasts.join(' | '));
    await page.unlock();
    check('S1 unlock: unlocked', !(await page.isVisible('#vault-unlock-pass')), page.toasts.slice(-1).join(''));
    await page.settings(); await page.click('#disable-vault'); await page.waitForTimeout(300);
    await page.fill('#vault-disable-pass', PASS); await page.click('#vault-disable-form button[type=submit]'); await page.waitForTimeout(3500);
    s = await stores(page);
    check('S2 disable: IndexedDB plain, no vault copy left', s.idb === 'plain' && s.vaultKey === null && s.plainKey === 'plain', JSON.stringify({ idb: s.idb, plainKey: s.plainKey, vaultKey: s.vaultKey }));
    page.toasts.length = 0; await page.load();
    check('S2 reload: loads with no "paused" notice and no lock screen', !(await page.paused()) && !(await page.isVisible('#vault-unlock-pass')), page.toasts.join(' | '));
    check('S1/S2 no page errors', !page.errors.length, page.errors.join(' | '));
    await context.close();
  }

  { // An install that turned on encryption with the old code: readable copy in IndexedDB, vault in localStorage
    const { context, page } = await open(); await page.load(); await page.settings(); await page.enableVault();
    await page.evaluate(plain => window.EvaIDBResilience.put(plain, false), JSON.stringify(demo));
    page.toasts.length = 0; await page.load();
    check('legacy S1: reload shows the lock screen and the conflict notice', (await page.isVisible('#vault-unlock-pass')) && (await page.paused()), page.toasts.join(' | '));
    page.toasts.length = 0; await page.unlock();
    check('legacy S1: unlocking keeps saving paused (the other copy is not overwritten)', page.toasts.some(t => /Saving stays paused/.test(t)), page.toasts.join(' | '));
    await page.settings();
    const keep = await page.$('#keep-current-copy');
    check('legacy S1: Settings offers "Keep the copy in use"', !!keep);
    if (keep) { await keep.click(); await page.waitForTimeout(3500); }
    const s = await stores(page);
    check('legacy S1: after keeping, IndexedDB holds the vault and nothing readable', s.idb === 'vault' && s.plainKey === null, JSON.stringify({ idb: s.idb, plainKey: s.plainKey, dialogs: page.dialogs.slice(-1) }));
    page.toasts.length = 0; await page.load();
    check('legacy S1: next reload has no conflict', !(await page.paused()), page.toasts.join(' | '));
    await context.close();
  }

  { // X1 and X4: account a1 pays the demo's recurring items and debts
    const { context, page } = await open(); await page.load();
    await page.click('#side-nav [data-page=wealth]'); await page.waitForTimeout(300);
    await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === 'Accounts').click()); await page.waitForTimeout(300);
    page.toasts.length = 0;
    await page.click('[data-edit="account"][data-id="a1"]'); await page.waitForTimeout(400);
    await page.selectOption('dialog[open] select[name=type]', 'Cash ISA'); await page.click('dialog[open] button[type=submit]'); await page.waitForTimeout(800);
    let s = await stores(page);
    const typeNow = JSON.parse(s.plainRaw).accounts.find(a => a.id === 'a1').type;
    check('X4: changing a paying account to Cash ISA is refused', typeNow === 'Current' && page.toasts.some(t => /must stay a current, savings or cash account/.test(t)), `${typeNow} · ${page.toasts.slice(-1)}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    page.toasts.length = 0; const dialogsBefore = page.dialogs.length;
    await page.click('[data-delete="account"][data-id="a1"]'); await page.waitForTimeout(800);
    s = await stores(page);
    const stillThere = JSON.parse(s.plainRaw).accounts.some(a => a.id === 'a1');
    check('X1: deleting a paying account is refused, with no confirm asked', stillThere && page.dialogs.length === dialogsBefore && page.toasts.some(t => /can't be deleted/.test(t)), page.toasts.slice(-1).join(''));
    await page.load();
    check('X1/X4: reload is not paused', !(await page.paused()));
    await context.close();
  }

  { // X2: a workspace whose links point at a missing account and at a non-cash account
    const ws = JSON.parse(JSON.stringify(demo));
    ws.commitments[0].accountId = 'missing-account';
    const nonCash = ws.accounts.find(a => !['Current', 'Savings', 'Cash'].includes(a.type));
    if (nonCash && ws.debts[0]) ws.debts[0].paymentAccountId = nonCash.id;
    const { context, page } = await open(); await page.seed(JSON.stringify(ws)); page.toasts.length = 0; await page.load();
    const loaded = await page.evaluate(() => JSON.parse(localStorage.getItem('eva-workspace-v2')));
    check('X2: the workspace loads instead of pausing', !(await page.paused()), page.toasts.join(' | '));
    check('X2: the bad links are cleared and the owner is told', loaded?.commitments?.[0]?.accountId === '' && (!nonCash || loaded?.debts?.[0]?.paymentAccountId === '') && page.toasts.some(t => /links? (was|were) cleared/.test(t)), page.toasts.join(' | '));
    await context.close();
  }

  { // S3: localStorage full. A save must still reach IndexedDB, and the next start must load it, not the demo.
    const { context, page } = await open(); await page.load(); await page.settings();
    await page.evaluate(() => { let i = 0; for (const size of [1 << 20, 1 << 16, 1 << 12, 1 << 8, 16, 1]) { const chunk = 'x'.repeat(size); for (;;) { try { localStorage.setItem('filler-' + i++, chunk); } catch { break; } } } let v = localStorage.getItem('filler-0'); for (;;) { try { localStorage.setItem('filler-0', v + 'x'); v += 'x'; } catch { break; } } });
    page.toasts.length = 0;
    await page.click('#theme-toggle'); await page.waitForTimeout(1500);
    const s = await stores(page);
    const idbTheme = JSON.parse(s.idbPayload).preferences.theme;
    check('S3: the save reached IndexedDB although localStorage is full', idbTheme === 'light', `IndexedDB theme ${idbTheme}; journal ${s.plainKey}; toasts: ${page.toasts.join(' | ')}`);
    check('S3: the owner is told storage is nearly full', page.toasts.some(t => /nearly full/.test(t)), page.toasts.join(' | '));
    page.toasts.length = 0; await page.load();
    const theme = await page.evaluate(() => document.documentElement.dataset.theme || document.body.dataset.theme || (document.documentElement.className + ' ' + document.body.className));
    const fromStore = await page.evaluate(() => JSON.parse(localStorage.getItem('eva-workspace-v2') || 'null')?.preferences?.theme ?? null);
    check('S3: the next start loads the saved change (not the demo) without a conflict', /light/.test(theme) && !(await page.paused()), `theme marker "${theme}", journal ${fromStore}; ${page.toasts.join(' | ')}`);
    await context.close();
  }

  { // A copy saved by an older Eva (schema 5) must not leave the two stores different after one start
    const v5 = JSON.parse(JSON.stringify(demo)); v5.schemaVersion = 5; delete v5.savingsGoals; delete v5.holdings;
    const { context, page } = await open(); await page.seed(JSON.stringify(v5)); await page.load(); await page.load();
    check('migration: a schema 5 copy reloads without a conflict', !(await page.paused()), page.toasts.join(' | '));
    await context.close();
  }

  { // Backups: plain export and restore, then encrypted export and restore
    const { context, page } = await open(); await page.load(); await page.settings();
    const before = JSON.parse(await page.evaluate(() => localStorage.getItem('eva-workspace-v2')));
    let [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-data')]);
    const plainBackup = await dl.path();
    await page.click('#side-nav [data-page=wealth]'); await page.waitForTimeout(200); // change something, then restore over it
    await page.click('#theme-toggle'); await page.waitForTimeout(600);
    await page.settings(); page.toasts.length = 0;
    await page.setInputFiles('#restore-file', plainBackup); await page.waitForTimeout(1500);
    let after = JSON.parse(await page.evaluate(() => localStorage.getItem('eva-workspace-v2')));
    check('backup: a plain backup restores the same workspace', strip(after) === strip(before), page.toasts.slice(-1).join(''));
    await page.enableVault();
    [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-data')]);
    const vaultBackup = await dl.path();
    check('backup: the encrypted backup holds no readable workspace', JSON.parse(fs.readFileSync(vaultBackup, 'utf8')).type === 'eva-encrypted-vault');
    await page.settings(); await page.setInputFiles('#restore-file', vaultBackup); await page.waitForTimeout(500);
    await page.fill('#vault-restore-pass', PASS); await page.click('#vault-restore-form button[type=submit]'); await page.waitForTimeout(3500);
    let s = await stores(page);
    check('backup: encrypted restore leaves IndexedDB and localStorage on the vault only', s.idb === 'vault' && s.vaultKey === 'vault' && s.plainKey === null, JSON.stringify({ idb: s.idb, plainKey: s.plainKey, vaultKey: s.vaultKey }));
    if (await page.isVisible('#vault-unlock-pass')) await page.unlock();
    const unlocked = await page.evaluate(() => document.body.innerText.includes('Settings'));
    page.toasts.length = 0; await page.load();
    check('backup: after the encrypted restore, reload is not paused', unlocked && !(await page.paused()), page.toasts.join(' | '));
    check('backup: no page errors', !page.errors.length, page.errors.join(' | '));
    await context.close();
  }

  // A restore whose save fails part-way must change nothing: not the stores, not the screen, not the vault (PR #6 review).
  const failingRestore = async (vault) => {
    const label = vault ? 'restore failure, vault on' : 'restore failure, vault off';
    const { context, page } = await open(); await page.load(); await page.settings();
    if (vault) await page.enableVault();
    const before = await stores(page);
    const incoming = JSON.parse(JSON.stringify(demo)); incoming.accounts[0].name = 'Fictional restored marker';
    const file = path.join(require('os').tmpdir(), 'eva-fictional-restore.json'); fs.writeFileSync(file, JSON.stringify(incoming));
    // The browser refuses the write the way a full disk does: the IndexedDB transaction aborts.
    await page.evaluate(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (record) { if (record && record.id === 'latest') { this.transaction.abort(); return; } return put.apply(this, arguments); }; });
    page.toasts.length = 0; await page.setInputFiles('#restore-file', file); await page.waitForTimeout(1500);
    check(label + ': the owner is told the previous data was kept', page.toasts.some(t => /Backup not restored: Browser storage could not complete the restore\. Your previous data has been kept\./.test(t)), page.toasts.slice(-1).join(''));
    const after = await stores(page);
    check(label + ': both stores are unchanged', after.idbPayload === before.idbPayload && after.plainRaw === before.plainRaw && after.vaultKey === before.vaultKey && after.idb === (vault ? 'vault' : 'plain'), JSON.stringify({ idb: after.idb, plainKey: after.plainKey, vaultKey: after.vaultKey }));
    check(label + ': Settings still shows encryption ' + (vault ? 'on' : 'off'), !!(await page.$(vault ? '#disable-vault' : '#enable-vault')));
    await page.click('#side-nav [data-page=wealth]'); await page.waitForTimeout(300);
    await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === 'Accounts').click()); await page.waitForTimeout(300);
    check(label + ': the screen still shows the data in use', !(await page.text()).includes('Fictional restored marker'));
    page.toasts.length = 0; await page.load(); // a fresh page: the injected failure is gone
    if (vault) { check(label + ': reload still asks for the passphrase', await page.isVisible('#vault-unlock-pass')); await page.unlock(); }
    await page.click('#side-nav [data-page=wealth]'); await page.waitForTimeout(300);
    await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === 'Accounts').click()); await page.waitForTimeout(300);
    check(label + ': after reload the previous data loads, not the backup, with no conflict', !(await page.text()).includes('Fictional restored marker') && !(await page.paused()), page.toasts.join(' | '));
    await context.close();
  };
  await failingRestore(true);
  await failingRestore(false);

  { // Recovery R1: a damaged journal with a good IndexedDB copy. The good copy loads; the damaged one is kept, not deleted.
    const { context, page } = await open(); await page.load(); await page.settings();
    const good = (await stores(page)).idbPayload;
    await page.seed('not json {', { clearIDB: false }); page.toasts.length = 0; await page.load();
    const s = await stores(page);
    check('R1: the good IndexedDB copy loads with saving on', !(await page.paused()) && s.plainRaw === good, page.toasts.join(' | '));
    check('R1: the damaged copy is set aside, not deleted', s.setAside.includes('local-plain:plain'), JSON.stringify(s.setAside));
    await page.settings();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#download-set-aside')]);
    const file = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    check('R1: Settings downloads the set-aside copy byte for byte', file.type === 'eva-set-aside-copies' && file.copies.some(c => c.payload === 'not json {'));
    await context.close();
  }

  { // Recovery R2: nothing readable. Saving pauses, the raw copy downloads unchanged, and a good backup restores.
    const { context, page } = await open(); await page.load(); await page.settings();
    const [backup] = await Promise.all([page.waitForEvent('download'), page.click('#export-data')]);
    const backupPath = await backup.path();
    await page.seed('not json {', { clearIDB: true }); page.toasts.length = 0; await page.load(); await page.settings();
    check('R2: with no readable copy, saving is paused and the owner is told', await page.paused(), page.toasts.join(' | '));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#download-recovery-copy')]);
    check('R2: Download recovery copy gives the stored bytes unchanged', fs.readFileSync(await dl.path(), 'utf8') === 'not json {');
    page.toasts.length = 0; await page.setInputFiles('#restore-file', backupPath); await page.waitForTimeout(1500);
    const s = await stores(page);
    check('R2: a known-good backup restores and both stores hold it', page.toasts.some(t => /Backup restored/.test(t)) && s.idb === 'plain' && s.plainKey === 'plain', page.toasts.slice(-1).join(''));
    page.toasts.length = 0; await page.load();
    check('R2: after reload saving is on again', !(await page.paused()), page.toasts.join(' | '));
    await context.close();
  }

  { // Recovery R3: "Check recovery copy", readable and then encrypted.
    const { context, page } = await open(); await page.load(); await page.settings();
    page.toasts.length = 0; await page.click('#recover-idb'); await page.waitForTimeout(1500);
    let s = await stores(page);
    check('R3: a readable recovery copy restores after a confirm', page.dialogs.some(d => /readable recovery copy/.test(d)) && s.idb === 'plain' && !(await page.paused()), page.toasts.slice(-1).join(''));
    await page.enableVault(); await page.settings();
    page.toasts.length = 0; await page.click('#recover-idb'); await page.waitForTimeout(1500);
    s = await stores(page);
    check('R3: an encrypted recovery copy stays encrypted and asks for the passphrase', page.dialogs.some(d => /encrypted recovery copy/.test(d)) && s.idb === 'vault' && s.plainKey === null && (await page.isVisible('#vault-unlock-pass')), page.toasts.slice(-1).join(''));
    await page.unlock();
    check('R3: the passphrase unlocks the recovered copy', !(await page.isVisible('#vault-unlock-pass')) && !(await page.paused()), page.toasts.slice(-1).join(''));
    check('R1-R3: no page errors', !page.errors.length, page.errors.join(' | '));
    await context.close();
  }

  for (const mobile of [false, true]) { // Settings must be reachable at 375 px
    const { context, page } = await open({ mobile }); await page.load();
    const btn = await page.$('.mobile-settings');
    const visible = btn ? await btn.isVisible() : false;
    if (mobile) {
      if (visible) { await btn.click(); await page.waitForTimeout(400); }
      check('mobile 375 px: Settings button in the top bar opens Settings', visible && !!(await page.$('#export-data')));
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      check('mobile 375 px: no sideways scrolling', !wide);
    } else check('desktop 1280 px: the mobile Settings button stays hidden', btn && !visible);
    await context.close();
  }

  await browser.close(); server.close();
  const failed = results.filter(r => !r.ok);
  console.log(JSON.stringify({ page: PAGE, checks: results.length, passed: results.length - failed.length, failed: failed.map(f => f.name) }));
  process.exitCode = failed.length ? 1 : 0;
})().catch(e => { console.error(e); try { browser?.close(); } catch {} server.close(); process.exit(1); });
