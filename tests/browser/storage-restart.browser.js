// Storage across a real browser restart, interrupted saves, and what Settings says about persistent storage.
// Headless Chrome with a throwaway profile folder, fictional demo data and a throwaway passphrase only.
// Usage: PLAYWRIGHT_PATH=<playwright package> [EVA_PAGE=eva-standalone.html] node tests/browser/storage-restart.browser.js [folder]
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const PAGE = process.env.EVA_PAGE || 'index.html';
const PASS = 'test-only-passphrase-123';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/blank.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><link rel=icon href=data:,><title>blank</title>'); }
  const f = path.join(root, p === '/' ? PAGE : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
const results = [];
const t0 = Date.now();
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}  [${Math.round((Date.now() - t0) / 1000)} s]`); };
let base, browser;

function wire(page) {
  page.toasts = []; page.errors = [];
  page.on('dialog', d => d.accept());
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.load = async () => { await page.goto(`${base}/${PAGE}`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500); };
  page.text = () => page.evaluate(() => document.body.innerText);
  page.paused = async () => /could not be validated|Saving is paused|paused saving|Saving stays paused|different saved copy/i.test((await page.text()) + page.toasts.join(' '));
  page.settings = async () => { await page.click('button[data-page=settings]:visible'); await page.waitForTimeout(400); };
  page.unlock = async () => { await page.fill('#vault-unlock-pass', PASS); await page.click('#vault-unlock-form button[type=submit]'); await page.waitForTimeout(3000); };
  page.wealthText = () => page.evaluate(async () => { // Wealth > Activity lists the transactions
    const wait = ms => new Promise(ok => setTimeout(ok, ms));
    document.querySelector('button[data-page=wealth]').click(); await wait(300);
    [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === 'Activity')?.click(); await wait(300);
    return document.body.innerText;
  });
  page.addSpending = async (label, wait = true) => { // through the app's own form, as the owner would
    await page.click('button[data-page=wealth]:visible'); await page.waitForTimeout(300);
    await page.click('#page-add'); await page.waitForTimeout(300);
    await page.fill('#modal-body form [name=description]', label); await page.fill('#modal-body form [name=amount]', '12.34');
    await page.click('#modal-body form button[type=submit]'); if (wait) await page.waitForTimeout(1200);
  };
  page.stores = () => page.evaluate(async () => {
    const db = await new Promise((ok, no) => { const r = indexedDB.open('eva-resilience'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const latest = await new Promise(ok => { if (![...db.objectStoreNames].includes('snapshots')) return ok(null); const r = db.transaction('snapshots').objectStore('snapshots').get('latest'); r.onsuccess = () => ok(r.result ?? null); r.onerror = () => ok(null); });
    db.close();
    return { idb: latest?.payload ?? null, plain: localStorage.getItem('eva-workspace-v2'), vault: localStorage.getItem('eva-workspace-encrypted-v1') };
  });
  return page;
}
const report = page => page.exposeFunction('__toast', t => page.toasts.push(t)).then(() => page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
  const el = document.getElementById('toast'); if (el) new MutationObserver(() => { if (el.textContent) window.__toast(el.textContent); }).observe(el, { childList: true, characterData: true, subtree: true });
})));
const has = (raw, label) => !!raw && raw.includes(label);

(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: 'chrome', headless: true });

  // P: what Settings says for each answer the browser can give to navigator.storage.persist().
  for (const [answer, stub, expect] of [
    ['granted', 'navigator.storage.persisted = async () => true;', /Persistent storage granted/],
    ['refused', 'navigator.storage.persisted = async () => false; navigator.storage.persist = async () => false;', /not yet made persistent: install Eva or add it to your Home Screen, and keep a recent backup/],
    ['not supported', 'Object.defineProperty(navigator, "storage", { value: { estimate: () => Promise.resolve({ usage: 0, quota: 1e9 }) } });', /cannot keep storage persistent: keep a recent backup/]]) {
    const context = await browser.newContext({ serviceWorkers: 'block' }); const page = wire(await context.newPage());
    await page.addInitScript(stub); await page.load(); await page.settings();
    check(`P: persistent storage ${answer}: Settings says so and what to do`, expect.test(await page.text()) && !page.errors.length, page.errors[0] || '');
    await context.close();
  }

  // B: a real restart. The same profile folder is opened, closed and opened again, as when the browser is quit.
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'eva-profile-'));
  const launch = async () => { const ctx = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true, serviceWorkers: 'block', viewport: { width: 1280, height: 900 } }); const page = wire(ctx.pages()[0] || await ctx.newPage()); await report(page); return { ctx, page }; };
  {
    let { ctx, page } = await launch(); await page.load();
    await page.addSpending('Restart check one');
    const before = await page.stores();
    check('B1: a new spending record is saved to IndexedDB and the journal', has(before.idb, 'Restart check one') && has(before.plain, 'Restart check one'));
    await ctx.close();
    ({ ctx, page } = await launch()); await page.load();
    const after = await page.stores();
    check('B2: after the browser restarts, the record is there and saving is on', has(after.idb, 'Restart check one') && /Restart check one/.test(await page.wealthText()) && !(await page.paused()));
    // The vault across a restart: turned on, browser quit, unlocked after reopening, turned off, quit, reopened.
    await page.settings(); await page.click('#enable-vault'); await page.waitForTimeout(300);
    await page.fill('#vault-pass', PASS); await page.fill('#vault-confirm', PASS); await page.click('#vault-enable-form button[type=submit]'); await page.waitForTimeout(3500);
    await ctx.close();
    ({ ctx, page } = await launch()); await page.load();
    const locked = await page.isVisible('#vault-unlock-pass'), lockedStores = await page.stores();
    check('B3: after a restart with the vault on, Eva asks for the passphrase and nothing readable is stored', locked && !lockedStores.plain && !has(lockedStores.idb, 'Restart check one') && !has(lockedStores.vault, 'Restart check one'));
    check('V1: a new vault uses 600,000 PBKDF2 rounds', JSON.parse(lockedStores.vault || '{}').iterations === 600000 && JSON.parse(lockedStores.idb || '{}').iterations === 600000, `${JSON.parse(lockedStores.vault || '{}').iterations}`);
    await page.unlock();
    await page.addSpending('Restart check two');
    await ctx.close();
    ({ ctx, page } = await launch()); await page.load(); await page.unlock();
    const vaultText = await page.wealthText();
    check('B4: a record added while the vault was on survives a restart and unlocks with the first one', /Restart check one/.test(vaultText) && /Restart check two/.test(vaultText) && !(await page.paused()));
    // S5: the vault on, and the browser closed straight after a change (encryption is asynchronous).
    await page.addSpending('Vault closed with no wait', false);
    await ctx.close();
    ({ ctx, page } = await launch()); await page.load(); await page.unlock();
    const vaultQuick = await page.wealthText(), vaultQuickStores = await page.stores();
    check('B7: with the vault on, closing right after a change leaves the vault unlockable with every earlier record and nothing readable',
      /Restart check two/.test(vaultQuick) && !vaultQuickStores.plain && !has(vaultQuickStores.idb, 'Restart check') && !(await page.paused()),
      /Vault closed with no wait/.test(vaultQuick) ? 'the last change was kept' : 'the last change was lost (known limit S5)');
    await page.settings(); await page.click('#disable-vault'); await page.waitForTimeout(300);
    await page.fill('#vault-disable-pass', PASS); await page.click('#vault-disable-form button[type=submit]'); await page.waitForTimeout(3500);
    await ctx.close();
    ({ ctx, page } = await launch()); await page.load();
    const plainAgain = await page.stores();
    check('B5: after turning the vault off and restarting, Eva opens without a passphrase, data intact', !(await page.isVisible('#vault-unlock-pass')) && has(plainAgain.idb, 'Restart check two') && !plainAgain.vault && !(await page.paused()));
    // Closing the browser straight after a change, with no pause at all.
    await page.addSpending('Closed at once');
    await page.addSpending('Closed with no wait', false);
    await ctx.close();
    ({ ctx, page } = await launch()); await page.load();
    const quick = await page.stores(), quickPaused = await page.paused();
    check('B6: closing the browser right after a change leaves a readable workspace with every earlier record',
      has(quick.idb || quick.plain, 'Closed at once') && !page.errors.length, `${has(quick.idb, 'Closed with no wait') ? 'the last change was kept' : 'the last change was lost'}${quickPaused ? '; saving paused' : ''}`);
    check('B1-B6: no console errors', !page.errors.length, page.errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
  fs.rmSync(profile, { recursive: true, force: true });

  // I: a save interrupted between its two writes. IndexedDB is written first, then the localStorage journal.
  // Clocks can be wrong, so Settings lists both copies and the owner chooses (S4; ChatGPT's review of #10).
  for (const [name, newerIn, skew] of [['I1: the tab closed after IndexedDB saved, before the journal', 'idb'], ['I2: IndexedDB failed, so only the journal saved', 'journal'], ['I3: as I1, but the older copy carries the later clock time', 'idb', true]]) {
    const context = await browser.newContext({ serviceWorkers: 'block' }); const page = wire(await context.newPage()); await report(page);
    await page.load(); await page.settings();
    const older = (await page.stores()).plain, ws = JSON.parse(older);
    ws.transactions.push({ id: 'tx-interrupted', date: ws.transactions[0].date, description: 'Saved just before the interruption', category: 'Other', type: 'expense', amount: 7, accountId: ws.accounts[0].id });
    ws.updatedAt = skew ? '2020-01-01T00:00:00.000Z' : new Date(Date.now() + 60000).toISOString();
    const newer = JSON.stringify(ws), olderLater = skew ? JSON.stringify({ ...JSON.parse(older), updatedAt: new Date(Date.now() + 86400000).toISOString() }) : null;
    await page.goto(base + '/blank.html');
    await page.evaluate(async ({ newer, newerIn, olderLater }) => {
      if (olderLater) localStorage.setItem('eva-workspace-v2', olderLater);
      if (newerIn === 'journal') { localStorage.setItem('eva-workspace-v2', newer); return; }
      const db = await new Promise(ok => { const r = indexedDB.open('eva-resilience'); r.onsuccess = () => ok(r.result); });
      await new Promise(ok => { const tx = db.transaction('snapshots', 'readwrite'); const store = tx.objectStore('snapshots'); const g = store.get('latest'); g.onsuccess = () => { store.put({ ...g.result, payload: newer }); }; tx.oncomplete = ok; });
      db.close();
    }, { newer, newerIn, olderLater });
    await page.load();
    const stores = await page.stores(), paused = await page.paused();
    check(`${name}: the newer copy is not overwritten`, newerIn === 'idb' ? stores.idb === newer : stores.plain === newer, paused ? 'saving paused, owner asked' : 'loaded without asking');
    await page.settings();
    const source = newerIn === 'idb' ? 'indexeddb' : 'local-plain';
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-use-copy]')].map(b => [b.dataset.useCopy, b.closest('.settings-row').textContent.replace(/\s+/g, ' ')]));
    check(`${name}: Settings lists both copies to choose from and calls neither the newest`, rows.length === 2 && !/newest|newer/i.test(await page.evaluate(() => document.querySelector('#page-content').textContent)), rows.map(r => r[0]).join(', ') || 'no list');
    check(`${name}: the copy with the extra record says so, whatever its clock time`, rows.some(([s, t]) => s === source && /\b1 new or changed/.test(t)) && rows.some(([s, t]) => s !== source && /\b0 new or changed/.test(t)), rows.map(r => r[1].slice(0, 140)).join(' | '));
    if (rows.length) { await page.click(`[data-use-copy="${source}"]`); await page.waitForTimeout(1500); }
    page.toasts.length = 0; await page.load();
    const kept = await page.stores(), keptShown = /Saved just before the interruption/.test(await page.wealthText()), keptPaused = await page.paused();
    check(`${name}: after "Use this copy" and a reload, that copy is in use and saved in both stores`, keptShown && !keptPaused && has(kept.idb, 'Saved just before the interruption') && has(kept.plain, 'Saved just before the interruption'), JSON.stringify({ keptShown, keptPaused, idb: has(kept.idb, 'Saved just before the interruption'), journal: has(kept.plain, 'Saved just before the interruption'), errors: page.errors.slice(0, 2) }));
    check(`${name}: no console errors`, !page.errors.length, page.errors.slice(0, 2).join(' | '));
    await context.close();
  }

  // V: a vault made with the old work factor (250,000 rounds) is re-encrypted at 600,000 when it unlocks (S16).
  {
    const context = await browser.newContext({ serviceWorkers: 'block' }); const page = wire(await context.newPage()); await report(page);
    await page.load();
    const ws = JSON.parse((await page.stores()).plain);
    ws.transactions.push({ id: 'tx-old-vault', date: ws.transactions[0].date, description: 'Kept in an old vault', category: 'Other', type: 'expense', amount: 3, accountId: ws.accounts[0].id });
    await page.goto(base + '/blank.html');
    await page.evaluate(async ({ text, pass }) => { // the envelope Eva 1.0 would have written
      const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
      const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
      const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
      const env = JSON.stringify({ type: 'eva-encrypted-vault', version: 1, algorithm: 'AES-GCM', kdf: 'PBKDF2-SHA-256', iterations: 250000, salt: b64(salt), iv: b64(iv), ciphertext: b64(ciphertext), updatedAt: new Date().toISOString() });
      localStorage.setItem('eva-workspace-encrypted-v1', env); localStorage.removeItem('eva-workspace-v2');
      const db = await new Promise(ok => { const r = indexedDB.open('eva-resilience'); r.onsuccess = () => ok(r.result); });
      await new Promise(ok => { const tx = db.transaction('snapshots', 'readwrite'); const store = tx.objectStore('snapshots'); const g = store.get('latest'); g.onsuccess = () => { store.put({ ...g.result, payload: env, encrypted: true }); }; tx.oncomplete = ok; });
      db.close();
    }, { text: JSON.stringify(ws), pass: PASS });
    await page.load(); await page.unlock(); await page.waitForTimeout(2500);
    const after = await page.stores(), iterations = x => JSON.parse(x || '{}').iterations;
    check('V2: an old 250,000-round vault is re-encrypted at 600,000 when it unlocks, in both stores, with nothing readable left',
      iterations(after.idb) === 600000 && iterations(after.vault) === 600000 && !after.plain && !has(after.idb, 'Kept in an old vault') && /Kept in an old vault/.test(await page.wealthText()), `IndexedDB ${iterations(after.idb)}, journal ${iterations(after.vault)}`);
    await page.load(); await page.unlock();
    check('V3: after a reload the re-encrypted vault opens with the same passphrase, records intact, saving on',
      /Kept in an old vault/.test(await page.wealthText()) && !(await page.paused()) && !(await page.isVisible('#tab-notice')));
    check('V1-V3: no console errors', !page.errors.length, page.errors.slice(0, 2).join(' | '));
    await context.close();
  }

  // C: a conflict open in two tabs (S4 with S6). The first tab to choose a copy wins; the other must not claim it saved.
  {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const setup = wire(await context.newPage()); await setup.load();
    const ws = JSON.parse((await setup.stores()).plain);
    ws.transactions.push({ id: 'tx-conflict-tabs', date: ws.transactions[0].date, description: 'Only in the main copy', category: 'Other', type: 'expense', amount: 4, accountId: ws.accounts[0].id });
    await setup.goto(base + '/blank.html');
    await setup.evaluate(async newer => {
      const db = await new Promise(ok => { const r = indexedDB.open('eva-resilience'); r.onsuccess = () => ok(r.result); });
      await new Promise(ok => { const tx = db.transaction('snapshots', 'readwrite'); const store = tx.objectStore('snapshots'); const g = store.get('latest'); g.onsuccess = () => { store.put({ ...g.result, payload: newer }); }; tx.oncomplete = ok; });
      db.close();
    }, JSON.stringify(ws));
    await setup.close();
    const tabA = wire(await context.newPage()); await report(tabA); await tabA.load(); await tabA.settings();
    const tabB = wire(await context.newPage()); await report(tabB); await tabB.load(); await tabB.settings();
    await tabA.click('[data-use-copy="indexeddb"]'); await tabA.waitForTimeout(1500);
    await tabB.click('[data-use-copy="local-plain"]'); await tabB.waitForTimeout(1500);
    const s = await tabB.stores();
    check('C1: with a conflict open in two tabs, the first choice is saved, and the second tab does not claim it saved its own',
      has(s.idb, 'Only in the main copy') && has(s.plain, 'Only in the main copy') && !tabB.toasts.some(t => /Saving has resumed/.test(t)) && (await tabB.isVisible('#tab-notice')), tabB.toasts.slice(-2).join(' | '));
    check('C1: no console errors', !tabA.errors.length && !tabB.errors.length, [...tabA.errors, ...tabB.errors].slice(0, 2).join(' | '));
    await context.close();
  }

  // T: two tabs of one browser (S6). A tab that is out of date must not overwrite the other tab's save.
  {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const tabA = wire(await context.newPage()); await report(tabA); await tabA.load();
    const tabB = wire(await context.newPage()); await report(tabB); await tabB.load();
    await tabA.addSpending('Saved in tab A');
    check('T1: after tab A saves, tab B says Eva was changed in another tab', await tabB.isVisible('#tab-notice'));
    await tabB.addSpending('Tried in tab B');
    const s = await tabB.stores();
    check('T2: tab B\'s later change does not overwrite tab A\'s save, and tab B does not say "Saved"',
      has(s.idb, 'Saved in tab A') && has(s.plain, 'Saved in tab A') && !has(s.idb, 'Tried in tab B') && !has(s.plain, 'Tried in tab B') && !tabB.toasts.some(t => /^Saved in this browser/.test(t)), tabB.toasts.slice(-1)[0] || '');
    await tabB.click('#reload-tab'); await tabB.waitForTimeout(1500);
    const reloadedText = await tabB.wealthText();
    await tabB.addSpending('Saved in tab B after reload');
    const s2 = await tabB.stores();
    check('T3: after Reload, tab B shows tab A\'s record, the notice is gone, and tab B saves again',
      /Saved in tab A/.test(reloadedText) && !(await tabB.isVisible('#tab-notice')) && has(s2.idb, 'Saved in tab B after reload') && has(s2.idb, 'Saved in tab A'));
    // A tab that never heard about the other save (the journal cannot announce every one) is stopped by the save itself.
    const tabC = wire(await context.newPage()); await report(tabC);
    await tabC.addInitScript(() => addEventListener('storage', e => e.stopImmediatePropagation(), true));
    await tabC.load();
    // Tab B saved last, so tab A is now the out-of-date one, and tab B is the one that saves here.
    const aStopped = await tabA.isVisible('#tab-notice');
    await tabB.addSpending('Saved in tab B again');
    const heard = await tabC.isVisible('#tab-notice');
    await tabC.addSpending('Tried in tab C');
    const s3 = await tabC.stores();
    check('T4: tab A, now out of date, has stopped saving too', aStopped);
    check('T5: with no notice from the other tab, the stale save is still refused and the notice then shows',
      !heard && has(s3.idb, 'Saved in tab B again') && !has(s3.idb, 'Tried in tab C') && !has(s3.plain, 'Tried in tab C') && await tabC.isVisible('#tab-notice'),
      `heard=${heard} idbB=${has(s3.idb, 'Saved in tab B again')} idbC=${has(s3.idb, 'Tried in tab C')} journalC=${has(s3.plain, 'Tried in tab C')} notice=${await tabC.isVisible('#tab-notice')} toast=${tabC.toasts.slice(-1)[0] || ''}`);
    check('T1-T5: no console errors', ![tabA, tabB, tabC].some(p => p.errors.length), [tabA, tabB, tabC].flatMap(p => p.errors).slice(0, 2).join(' | '));
    await context.close();
  }

  await browser.close(); server.close();
  const failed = results.filter(r => !r.ok);
  console.log(JSON.stringify({ page: PAGE, checks: results.length, passed: results.length - failed.length, failed: failed.map(f => f.name) }));
  process.exitCode = failed.length ? 1 : 0;
})().catch(async e => { console.error(e); try { await browser?.close(); } catch {} server.close(); process.exit(1); });
