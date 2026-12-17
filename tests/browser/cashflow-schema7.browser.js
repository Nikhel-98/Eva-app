// Browser checks for schema 7 (transfers, linked payments, payment days 1-31) on the real app.
// Headless Chrome, fictional demo data only. Not part of `node --test`: it needs Playwright and Chrome.
// Usage: PLAYWRIGHT_PATH=<path to the playwright package> [EVA_PAGE=eva-standalone.html] node tests/browser/cashflow-schema7.browser.js [eva-app folder]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const PAGE = process.env.EVA_PAGE || 'index.html'; // EVA_PAGE=eva-standalone.html runs the same checks on the built copy
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pathname === '/blank.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><title>blank</title>'); }
  const p = path.join(root, pathname);
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(fs.readFileSync(p));
});
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
let base, browser;
async function open(mobile = false) {
  const context = await browser.newContext({ viewport: mobile ? { width: 375, height: 812 } : { width: 1280, height: 900 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  page.toasts = []; page.errors = [];
  page.on('dialog', d => d.accept());
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.exposeFunction('__toast', t => page.toasts.push(t));
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('toast'); if (el) new MutationObserver(() => { if (el.textContent) window.__toast(el.textContent); }).observe(el, { childList: true, characterData: true, subtree: true });
  }));
  page.load = async () => { await page.goto(`${base}/${PAGE}`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500); };
  page.stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('eva-workspace-v2') || 'null'));
  page.wealthTab = async name => {
    await page.click('button[data-page=wealth]:visible'); await page.waitForTimeout(300);
    await page.evaluate(n => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.trim() === n)?.click(), name); await page.waitForTimeout(300);
  };
  page.fill2 = async (values) => { for (const [name, v] of Object.entries(values)) { const el = await page.$(`dialog[open] [name="${name}"]`); if (!el) throw new Error('no field ' + name); if ((await el.evaluate(e => e.tagName)) === 'SELECT') await el.selectOption(v); else await el.fill(String(v)); } };
  page.submit = async () => { await page.click('dialog[open] button[type=submit]'); await page.waitForTimeout(700); };
  return { context, page };
}

(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  { // Transfers through the real dialogs
    const { context, page } = await open(); await page.load();
    await page.wealthTab('Activity');
    await page.click('[data-add="transfer"]'); await page.waitForTimeout(400);
    check('T: the transfer dialog opens from Activity', /transfer between accounts/i.test(await page.textContent('#modal-title')));
    await page.fill2({ date: day(2), description: 'Fictional move to savings', amount: '150', accountId: 'a1', toAccountId: 'a1' });
    page.toasts.length = 0; await page.submit();
    check('T9: the same account on both sides is refused', page.toasts.some(t => /two different accounts/.test(t)), page.toasts.at(-1));
    await page.fill2({ toAccountId: 'a2' }); await page.submit();
    let s = await page.stored();
    const tx = s.transactions.find(t => t.description === 'Fictional move to savings');
    check('T: a transfer is saved as type transfer with both accounts', tx && tx.type === 'transfer' && tx.accountId === 'a1' && tx.toAccountId === 'a2' && tx.amount === 150 && s.schemaVersion === 7, JSON.stringify(tx));
    const row = await page.evaluate(() => [...document.querySelectorAll('tr')].find(r => r.textContent.includes('Fictional move to savings'))?.textContent || '');
    check('T: the Activity list shows it as a transfer, not spending', /Transfer/.test(row) && /⇄/.test(row), row.replace(/\s+/g, ' ').slice(0, 120));
    await page.click(`[data-edit="transaction"][data-id="${tx.id}"]`); await page.waitForTimeout(400);
    check('T11: editing a transfer opens the transfer dialog', /edit transfer between accounts/i.test(await page.textContent('#modal-title')));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);

    // A recurring transfer from the current account to the Stocks & Shares ISA shows as a transfer in the forecast.
    await page.wealthTab('Cash flow').catch(() => {});
    await page.wealthTab('Plan'); await page.click('[data-add="commitment"]'); await page.waitForTimeout(400);
    if (!(await page.$('dialog[open] [name="toAccountId"]'))) { await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/recurring/i.test(b.textContent) && /add|＋/i.test(b.textContent)) { b.click(); break; } }); await page.waitForTimeout(400); }
    const haveForm = !!(await page.$('dialog[open] [name="toAccountId"]'));
    check('T5: the recurring-item form offers a To account', haveForm);
    if (haveForm) {
      await page.fill2({ name: 'Fictional ISA saving', type: 'transfer', amount: '250', frequency: 'Monthly', startDate: day(3), accountId: 'a1', toAccountId: 'a4' });
      await page.submit();
      s = await page.stored();
      const c = s.commitments.find(x => x.name === 'Fictional ISA saving');
      check('T5: the recurring transfer is saved with both accounts', c && c.type === 'transfer' && c.toAccountId === 'a4', JSON.stringify(c));
      const text = await page.evaluate(() => document.body.innerText);
      // L10 in the form: a transfer can settle a recurring transfer only between the same two accounts.
      await page.wealthTab('Activity'); await page.click('[data-add="transfer"]'); await page.waitForTimeout(400);
      await page.fill2({ date: day(3), description: 'Fictional ISA saving paid', amount: '250', accountId: 'a1', toAccountId: 'a2', commitmentId: c.id });
      page.toasts.length = 0; await page.submit();
      check('L10: linking a transfer to a recurring transfer between other accounts is refused', page.toasts.some(t => /uses different accounts/.test(t)), page.toasts.at(-1));
      await page.fill2({ toAccountId: 'a4' }); await page.submit();
      s = await page.stored();
      check('L10: the matching link is saved', s.transactions.some(t => t.description === 'Fictional ISA saving paid' && t.commitmentId === c.id));
      await page.wealthTab('Plan');
      check('T2: the forecast shows the ISA transfer as a transfer', /incl\. transfers −£250/.test(text) || /incl\. transfers/.test(text), (text.match(/incl\. transfers[^\n]*/) || ['(not on this screen)'])[0]);
    }
    check('no page errors in the transfer flow', !page.errors.length, page.errors.join(' | '));
    await context.close();
  }

  { // Linked payments and payment day 31
    const { context, page } = await open(); await page.load();
    await page.wealthTab('Debts');
    await page.click('[data-edit="debt"][data-id="d2"]'); await page.waitForTimeout(400);
    check('M4: the payment day field allows 31', (await page.getAttribute('dialog[open] [name="paymentDay"]', 'max')) === '31');
    await page.fill2({ paymentDay: '31' }); await page.submit();
    let s = await page.stored();
    check('M4: payment day 31 is kept, not clamped to 28', s.debts.find(d => d.id === 'd2').paymentDay === 31);
    await page.wealthTab('Activity');
    await page.click('[data-add="expense"]'); await page.waitForTimeout(400);
    const debtOptions = await page.$$eval('dialog[open] [name="debtId"] option', o => o.map(x => x.textContent));
    const linkOptions = await page.$$eval('dialog[open] [name="commitmentId"] option', o => o.map(x => x.textContent));
    check('D/L: the spending form offers debt and recurring-item links', debtOptions.includes('Mortgage') && linkOptions.length > 1, `${debtOptions.join('/')} · ${linkOptions.length - 1} recurring`);
    await page.fill2({ date: day(1), description: 'Fictional extra car payment', category: 'Transport', amount: '500', accountId: 'a1', debtId: 'd2' });
    await page.submit();
    s = await page.stored();
    check('D5: the payment is saved linked to the debt', s.transactions.some(t => t.description === 'Fictional extra car payment' && t.debtId === 'd2'));
    page.toasts.length = 0; await page.load();
    check('the linked workspace reloads cleanly', !/paused|could not be validated|cleared/i.test(page.toasts.join(' ')), page.toasts.join(' | '));
    // X3: deleting the debt clears the link.
    await page.wealthTab('Debts'); await page.click('[data-delete="debt"][data-id="d2"]'); await page.waitForTimeout(700);
    s = await page.stored();
    check('X3: deleting a debt clears links to it', !s.transactions.some(t => t.debtId === 'd2'));
    check('no page errors in the link flow', !page.errors.length, page.errors.join(' | '));
    await context.close();
  }

  { // V2 and V3: a schema 8 backup is refused, a schema 7 backup with transfers and links survives a round trip
    const { context, page } = await open(); await page.load();
    await page.click('button[data-page=settings]:visible'); await page.waitForTimeout(400);
    const before = await page.stored();
    const v8 = path.join(require('os').tmpdir(), 'eva-fictional-v8.json');
    fs.writeFileSync(v8, JSON.stringify({ ...before, schemaVersion: 8 }));
    page.toasts.length = 0; await page.setInputFiles('#restore-file', v8); await page.waitForTimeout(800);
    check('V2: a schema 8 backup is refused and nothing changes', page.toasts.some(t => /Unsupported Eva backup version/.test(t)) && JSON.stringify(await page.stored()) === JSON.stringify(before), page.toasts.at(-1));
    const v7 = { ...before, transactions: [...before.transactions, { id: 'tt1', date: day(4), description: 'Fictional transfer', category: 'Transfer', type: 'transfer', amount: 75, accountId: 'a2', toAccountId: 'a1' }, { id: 'tt2', date: day(5), description: 'Fictional rent paid', category: 'Housing', type: 'expense', amount: 10, accountId: 'a1', commitmentId: 'gone-item' }] };
    const f7 = path.join(require('os').tmpdir(), 'eva-fictional-v7.json'); fs.writeFileSync(f7, JSON.stringify(v7));
    page.toasts.length = 0; await page.setInputFiles('#restore-file', f7); await page.waitForTimeout(1500);
    const after = await page.stored();
    check('V3: a schema 7 backup with a transfer restores it intact', after.transactions.some(t => t.id === 'tt1' && t.type === 'transfer' && t.toAccountId === 'a1'));
    check('L9/X2: a link to a missing recurring item is cleared with a warning', after.transactions.find(t => t.id === 'tt2')?.commitmentId === '' && page.toasts.some(t => /cleared/.test(t)), page.toasts.at(-1));
    await context.close();
  }

  { // Phone width: the transfer dialog fits
    const { context, page } = await open(true); await page.load();
    await page.wealthTab('Activity'); await page.click('[data-add="transfer"]'); await page.waitForTimeout(400);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check('375 px: the transfer dialog opens with no sideways scrolling', /transfer/i.test(await page.textContent('#modal-title')) && !wide);
    await context.close();
  }

  await browser.close(); server.close();
  const failed = results.filter(r => !r.ok);
  console.log(JSON.stringify({ page: PAGE, checks: results.length, passed: results.length - failed.length, failed: failed.map(f => f.name) }));
  process.exitCode = failed.length ? 1 : 0;
})().catch(e => { console.error(e); try { browser?.close(); } catch {} server.close(); process.exit(1); });
