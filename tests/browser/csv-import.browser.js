// Statement import checks on the real app: headless Chrome, fictional statements only.
// Not part of `node --test`: it needs Playwright and Chrome.
// Usage: PLAYWRIGHT_PATH=<path to the playwright package> [EVA_PAGE=eva-standalone.html] node tests/browser/csv-import.browser.js [eva-app folder]
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const PAGE = process.env.EVA_PAGE || 'index.html';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(fs.readFileSync(p));
});
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const file = (name, lines) => { const p = path.join(os.tmpdir(), name); fs.writeFileSync(p, lines.join('\n')); return p; };
// A bank export with two lines above the headings, a quoted comma, a pending row, a decimal comma and a thousands separator.
const statement = file('eva-fictional-statement.csv', ['Account name,Fictional everyday account', 'Sort code,00-00-00', 'Date,Description,Amount,Status',
  '16/12/2026,Fictional cafe,-3.50,Completed', '17/12/2026,"Fictional shop, Ltd",-9.99,Completed', '18/12/2026,Fictional refund,12.00,Pending',
  '19/12/2026,Fictional decimal comma,"-12,34",Completed', '20/12/2026,Fictional salary,"1,234.56",Completed']);
// A semicolon table under a comma preamble.
const semicolons = file('eva-fictional-semicolons.csv', ['Account,Fictional, savings', 'Date;Description;Amount', '16/12/2026;Fictional bakery;-2.40', '17/12/2026;Fictional interest;0.85']);

(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const mobile of [false, true]) {
    const size = mobile ? '375 px' : '1280 px';
    const context = await browser.newContext({ viewport: mobile ? { width: 375, height: 812 } : { width: 1280, height: 900 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${base}/${PAGE}`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500);
    const count = () => page.evaluate(async () => { const raw = localStorage.getItem('eva-workspace-v2'); return raw ? JSON.parse(raw).transactions.length : null; });
    const before = await count();

    await page.setInputFiles('#statement-file', statement); await page.waitForTimeout(500);
    const mapping = await page.textContent('#import-modal-body');
    check(`${size}: the headings are found on line 3 and the two lines above are ignored`, /column headings on line 3/.test(mapping));
    await page.click('#preview-statement'); await page.waitForTimeout(400);
    const preview = await page.textContent('#import-modal-body');
    check(`${size}: 3 rows ready, 2 skipped with reasons`, /3 valid rows/.test(preview) && /2 skipped/.test(preview) && /Payment status is pending/.test(preview) && /decimal comma/.test(preview), preview.replace(/\s+/g, ' ').slice(0, 160));
    check(`${size}: a quoted comma stays in the description and 1,234.56 reads as 1234.56`, preview.includes('Fictional shop, Ltd') && /£1,234\.56/.test(preview));
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check(`${size}: the preview has no sideways scrolling`, !wide);
    await page.selectOption('#import-account', 'a1'); await page.click('#confirm-statement-import'); await page.waitForTimeout(800);
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('eva-workspace-v2')));
    const added = s.transactions.filter(t => t.description?.startsWith('Fictional'));
    check(`${size}: confirming adds exactly the 3 previewed rows to the chosen account`, (await count()) === before + 3 && added.length === 3 && added.every(t => t.accountId === 'a1'), `${before} -> ${await count()}`);

    await page.setInputFiles('#statement-file', statement); await page.waitForTimeout(500);
    await page.click('#preview-statement'); await page.waitForTimeout(400);
    const again = await page.$$eval('[data-import-row]', rows => rows.map(r => r.checked));
    check(`${size}: importing the same file again marks all 3 as possible duplicates, unticked`, again.length === 3 && again.every(c => !c));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);

    await page.setInputFiles('#statement-file', semicolons); await page.waitForTimeout(500);
    await page.click('#preview-statement'); await page.waitForTimeout(400);
    check(`${size}: a semicolon table under a comma line is read`, /2 valid rows/.test(await page.textContent('#import-modal-body')));
    check(`${size}: no page errors`, !errors.length, errors.join(' | '));
    await context.close();
  }
  await browser.close(); server.close();
  const failed = results.filter(r => !r.ok);
  console.log(JSON.stringify({ page: PAGE, checks: results.length, passed: results.length - failed.length, failed: failed.map(f => f.name) }));
  process.exitCode = failed.length ? 1 : 0;
})().catch(e => { console.error(e); server.close(); process.exit(1); });
