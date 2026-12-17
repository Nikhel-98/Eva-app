const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('encrypted backup restore authenticates and validates before replacing the stored vault', () => {
  const start = app.indexOf('function beginEncryptedBackupRestore(parsed)');
  const end = app.indexOf('function restoreBackup(file)', start);
  assert.ok(start >= 0 && end > start);
  const body = app.slice(start, end);
  const decrypt = body.indexOf('decryptVaultEnvelope(parsed,key)');
  const validate = body.indexOf('normalise(JSON.parse(plain))');
  const write = body.indexOf('commitSnapshot(serialized,true)');
  assert.ok(decrypt >= 0 && validate > decrypt && write > validate);
});

test('hosted app loads CSV helpers before app logic under a same-origin CSP', () => {
  assert.ok(index.includes('Content-Security-Policy'));
  assert.ok(index.indexOf('csv-import.js') < index.indexOf('cashflow-engine.js'));
  assert.ok(index.indexOf('cashflow-engine.js') < index.indexOf('app.js'));
  assert.ok(index.includes('register-sw.js'));
  assert.ok(!index.includes('data-page="fitness"'));
  assert.ok(!index.includes('data-page="travel"'));
});

test('settings provide persistent-storage and backup-status feedback', () => {
  assert.match(app, /navigator\.storage\?\.persist/);
  assert.match(app, /lastBackupLabel\(\)/);
  assert.match(app, /BACKUP_REMINDER_KEY/);
});

test('v4 account dates and payment links are migrated and validated', () => {
  assert.match(app, /schemaVersion:7/);
  assert.match(app, /balanceAsOfDate/);
  assert.match(app, /linkRepairs\.push/);
});

test('daily cash-flow engine is loaded before the app and included in PWA cache', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.ok(index.indexOf('cashflow-engine.js') < index.indexOf('app.js'));
  assert.ok(sw.includes("'./cashflow-engine.js'"));
  assert.ok(sw.includes("'./idb-resilience.js'"));
  assert.ok(index.indexOf('idb-resilience.js') < index.indexOf('app.js'));
  assert.ok(sw.includes('eva-shell-v3-2-2-schema7'));
});

test('standalone build embeds current CSV, cash-flow and application scripts', () => {
  const standalone = fs.readFileSync(path.join(__dirname, '..', 'eva-standalone.html'), 'utf8');
  const engine = fs.readFileSync(path.join(__dirname, '..', 'cashflow-engine.js'), 'utf8');
  assert.ok(standalone.includes('computeDailyCashflow'));
  assert.ok(standalone.includes('balanceAsOfDate'));
  assert.ok(!standalone.includes('src="app.js"'));
  assert.ok(!standalone.includes('src="cashflow-engine.js"'));
  assert.ok(standalone.includes('EvaIDBResilience'));
  assert.ok(engine.includes('root.EvaCashflow'));
});

test('IndexedDB recovery requires explicit confirmation and validates before replacement', () => {
  const start = app.indexOf('async function restoreIndexedDBRecovery()');
  const end = app.indexOf('function recordCountFrom', start);
  assert.ok(start >= 0 && end > start);
  const body = app.slice(start, end);
  assert.match(body, /EvaIDBResilience\.get/);
  assert.match(body, /normalise\(JSON\.parse\(item\.payload\)\)/);
  assert.ok(body.indexOf('normalise(JSON.parse(item.payload))') < body.indexOf('commitSnapshot(serialized,false)'));
  assert.match(body, /if\(!confirm\(/);
  assert.match(app, /id=\"recover-idb\"/);
});

test('v3.0 bootstraps IndexedDB before loading app state and retains local journal', () => {
  const idb = fs.readFileSync(path.join(__dirname, '..', 'idb-resilience.js'), 'utf8');
  assert.match(app, /\(async \(\) => \{/);
  assert.ok(app.indexOf('await window.EvaIDBResilience.bootstrap') < app.indexOf('const encryptedRaw='));
  assert.match(idb, /DB_VERSION = 2/);
  assert.match(idb, /migratedFromLocalStorage/);
  assert.match(idb, /localStorage\.setItem\(plainKey, idbItem\.payload\)/);
  assert.match(idb, /localStorage fallback/);
  assert.match(idb, /local journal retained/);
  assert.match(app, /localStorage\.setItem\(encrypted\?VAULT_KEY:KEY,payload\)/);
});

test('v3.0 service worker cache is versioned', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(sw, /eva-shell-v3-2-2-schema7/);
});

test('storage bootstrap checks snapshot shape before promoting it over another copy', () => {
  const idb = fs.readFileSync(path.join(__dirname, '..', 'idb-resilience.js'), 'utf8');
  assert.match(idb, /function isUsable\(item\)/);
  assert.match(idb, /function passesApplicationValidation\(item, validatePayload\)/);
  assert.match(idb, /validatePayload\(item\.payload, !!item\.encrypted\) === true/);
  assert.match(idb, /validatePayload\)/);
  assert.match(idb, /distinctCandidates/);
  assert.match(idb, /different valid snapshots exist/);
  assert.match(idb, /distinctCandidates/);
  assert.match(idb, /hasSnapshot: candidates.length > 0/);
  assert.match(idb, /Never overwrite a valid/);
  assert.match(app, /validatePayload:\(payload,encrypted\)=>/);
  assert.match(app, /normalise\(JSON\.parse\(payload\)\)/);
  assert.match(app, /validateVaultEnvelope\(JSON\.parse\(payload\)\)/);
});


test('v3.1 adds backwards-compatible savings goal and holdings records', () => {
  assert.match(app, /schemaVersion:7/);
  assert.match(app, /\['commitments','netWorthSnapshots','savingsGoals','holdings'\]/);
  assert.match(app, /function wealthGoalsAndHoldings\(\)/);
  assert.match(app, /function currentTaxYear\(/);
  assert.match(app, /data-goal-add/);
  assert.match(app, /data-holding-edit/);
  assert.match(app, /Tax year starts/);
});

test('wealth goals and holding inputs reject invalid values before saving', () => {
  assert.match(app, /target>0/);
  assert.match(app, /contrib<0/);
  assert.match(app, /valuationDate/);
});


test('v3.2 IndexedDB recognises schema v5 and v6 workspaces', () => {
  const idb = fs.readFileSync(path.join(__dirname, '..', 'idb-resilience.js'), 'utf8');
  assert.match(idb, /\[2, 3, 4, 5, 6, 7\]\.includes\(Number\(value\.schemaVersion\)\)/);
});

test('v3.2 records savings contributions and holding valuation history', () => {
  assert.match(app, /valuationHistory/);
  assert.match(app, /function showHoldingHistory/);
  assert.match(app, /function showGoalHistory/);
  assert.match(app, /function openWealthForm/);
  assert.match(app, /function openContributionForm/);
  assert.match(app, /goal-contribution-form/);
});


test('storage bootstrap fails closed and pauses saving when two local formats conflict', () => {
  const idb = fs.readFileSync(path.join(__dirname, '..', 'idb-resilience.js'), 'utf8');
  assert.match(idb, /typeof validatePayload !== 'function'\) return false/);
  assert.match(idb, /if \(distinctCandidates\)/);
  assert.match(app, /idbBootstrap\.conflict\?Object\.assign\(new Error/);
  assert.match(app, /Saving is paused until recovery is reviewed/);
  assert.match(app, /if\(!idbBootstrap\.conflict\)\{try\{localStorage\.removeItem\(KEY\)/);
});


test('storage bootstrap detects differing valid IndexedDB and local snapshots without promoting either', () => {
  const idb = fs.readFileSync(path.join(__dirname, '..', 'idb-resilience.js'), 'utf8');
  assert.match(idb, /const candidates = \[/);
  assert.match(idb, /candidate\.payload !== other\.payload/);
  assert.match(idb, /conflictSources: candidates\.map/);
  assert.match(idb, /if \(!validVault\) journalWrite\(\(\) => localStorage\.setItem/);
  assert.match(idb, /if \(!validPlain\) journalWrite\(\(\) => localStorage\.setItem/);
});

test('restoring a plain backup saves it before the app switches to it (PR #6 review)', () => {
  // If the save fails, the vault, the stores and the screen must stay as they were.
  assert.match(app, /try\{await commitSnapshot\(JSON\.stringify\(incoming\),false\);\}catch\(err\)\{throw new Error\('Browser storage could not complete the restore\. Your previous data has been kept\.'\);\}\}state=incoming;vaultEnabled=false;/);
});

test('schema 7: transfers, links to recurring items and debts, payment days 1-31', () => {
  assert.match(app, /\[2,3,4,5,6,7\]\.includes\(Number\(s\.schemaVersion\)\)/);
  assert.match(app, /\['income','expense','transfer'\]\.includes\(t\.type\)/);
  assert.match(app, /Math\.min\(31,Math\.round\(Number\(d\.paymentDay\)\)\)/);
  assert.match(app, /max:name==='paymentDay'\?31/);
  // Bad links are cleared with a warning (X2, T9, L9, A5), never refused.
  assert.match(app, /const transferOk=/);
  assert.match(app, /fix\.commitmentId='';fix\.occurrenceDate=''/);
  assert.match(app, /if\(t\.debtId&&\(t\.type!=='expense'\|\|!debtIds\.has\(t\.debtId\)\)\)fix\.debtId=''/);
  // T11: a transfer opens in the transfer dialog. A2: occurrences from start - 31 days. X3: deleting clears links.
  assert.match(app, /item\.type==='transfer'\?'transfer'/);
  assert.match(app, /commitmentOccurrences\(c,addDays\(start,-31\),end\)/);
  assert.match(app, /if\(kind==='commitment'\)state\.transactions\.forEach\(t=>\{if\(t\.commitmentId===id\)/);
});
