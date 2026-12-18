# Eva 1.0.1: application audit, storage and security assessment, test evidence

**Written:** 18 Dec 2026 by Claude.

**Commit audited:** `claude/release-1.0.1` @ `93f3e56` (draft PR #10).

**Data:** fictional demo data only. Passphrases are disposable test values.

**Nothing was merged or deployed.** The live site is unchanged.

**Severity:**
- **Critical:** loses data or shows a wrong money figure with no warning.
- **High:** misleads about money, or blocks a core task.
- **Medium:** wrong or unclear, but recoverable.
- **Low:** polish.

**Status:**
- **Fixed:** in 1.0.1, with a regression test.
- **Open → 1.1:** recorded for later.
- **OK:** checked; no issue.

## 1. Method

- **Source review of `app.js`:**
  - every form config (13 kinds) and the shared submit handler;
  - `removeRecord` and `accountLinkUsers`;
  - the money and date helpers behind every headline figure.
- **An audit sweep**, a scratch Playwright script and not a committed test:
  - pressed every visible button on every screen and every tab of the built Cloudflare folder, at 1280 px;
  - dismissed every confirmation, so nothing was deleted;
  - recorded dead controls, unnamed buttons, unlabelled inputs, dialog names, focus on Escape, the confirmation texts
    and console errors.
- **Keyboard probes:** Tab order from load; opening, closing and saving a dialog by keyboard; the Reminders
  Complete/Reopen toggle.
- **Spot checks:**
  - that file buttons open a file chooser;
  - what the AI briefing contains with areas ticked and unticked;
  - the label of the solar meter field.
- **The suites** in section 5, on both the upload folder and `eva-standalone.html`.

**The sweep's headline:**
- 0 console errors;
- 0 buttons without a name;
- 0 dialog inputs without a label;
- 61 dialogs opened, all with focus inside and all closing on Escape;
- 39 confirmations, all with clear wording.

It flagged 16 "dead" controls. All were checked:
- 13 were clicks on the tab already selected (nothing to do);
- 2 open the system file chooser (confirmed with a file-chooser probe);
- 1, Reminders "Complete", works when clicked directly (the probe showed the status change). The sweep's page-change
  measure missed it.

**There are no real dead controls.**

## 2. Findings by screen

### Overview

| ID | Sev. | Finding | Evidence | Status |
|---|---|---|---|---|
| A1 | Critical | "Budget used" divided **all** spending (mortgage and insurance included, which have no budget) by the budgets: 100% shown against a real 35% | Fictional December: £1,117 of all spending vs £317.90 in budgeted categories | **Fixed** 92e375d; checked against figures worked out independently (`cloudflare-pages.browser.js`, figures block) |
| A2 | Medium | "On your radar" shows three fixed sample tasks. Their text ("Garage · 14 days") never changes, and there is no way to add, edit or delete one, so it is a dead end once real data is in | `tasks` exists only in `demoState`; no `task` form config | Open → 1.1 (UX U1) |
| A3 | Low | Net worth counts vehicle values as assets (£178,260 assets includes the £20,000 car). That is correct, but the card does not say so | `assetTotal()` adds `vehicles[].value` | Open → 1.1: add "includes vehicles" to the card |

### Wealth

| ID | Sev. | Finding | Evidence | Status |
|---|---|---|---|---|
| A4 | High | Holdings are **not** counted in net worth (accounts are), and the screen did not say so. A pension entered only as a holding silently dropped out of net worth | `assetTotal()` sums accounts and vehicles only; the demo has the same £10,000 ISA as an account and a holding, so adding holdings would double count | **Fixed** 93f3e56: Goals & holdings says "Holdings are not added to net worth: record the same balance under Accounts." Check added. Long term: link a holding to its account (architecture 6.2) |
| A5 | Medium | Deleting an account is blocked only when recurring items or debts use it. Transactions and savings goals that point to it are left pointing at nothing (a goal then shows "Account") | `removeRecord` → `accountLinkUsers` checks commitments and debts only; goal render falls back to `'Account'` | Open → 1.1: the confirmation should say how many transactions and goals use it |
| A6 | High | A stray `}` showed on Plan | Seen on screen; source had `}}` | **Fixed** 92e375d; the tour checks every tab for stray braces, `${`, `undefined`, `NaN` |
| A7 | Low | A budget can be saved with no limit (£0), so it counts towards nothing | `limit` is not in the required list; `bPct` is guarded against dividing by zero | Open → 1.1: make the limit required |
| A8 | OK | Number inputs: `min=0` (except an account balance, which may be overdrawn), `step=0.01`; transfers need two different accounts and an amount above zero; a transfer linked to a recurring item must use its accounts; a paying account cannot change to a non-cash type | Source; storage suite X1 and X4 | — |
| A9 | OK | Cash-flow rules CF-3, CF-4 and CF-6 (payment days 29–31, transfers, links to recurring items and debts) are in schema 7 | Unit test "schema 7: transfers, links…"; `cashflow-schema7` 22/22 | — |
| A10 | Medium | Wealth tables scroll sideways at 375 px | 1.0.1 phone screenshots | Open → 1.1 (UX U2) |

### Garage

| ID | Sev. | Finding | Evidence | Status |
|---|---|---|---|---|
| A11 | High | Deleting a vehicle also deleted its running costs and reminders, but the question named only the vehicle | `removeRecord` filtered `garageCosts` and `reminders`; the confirmation said "Delete 'Electric saloon'?" | **Fixed** 93f3e56: "Its 3 running costs and 3 reminders will be deleted too." The check failed on 55380ca and passes now |
| A12 | OK | Reminders Complete/Reopen toggles the status | Keyboard probe: "Due in 7d" ↔ "Complete" | — |
| A13 | Medium | Garage tables scroll sideways at 375 px | As A10 | Open → 1.1 |

### Energy

| ID | Sev. | Finding | Evidence | Status |
|---|---|---|---|---|
| A14 | High | Rates shown in pounds ("£0.27" per kWh); billing period shown as "2026-11"; tables scrolled sideways on a phone | 1.0 screenshots | **Fixed** 92e375d: 27p; "Nov 2026"; rows stack; checked at 375 px |
| A15 | OK | "Solar recorded" is the latest reading's solar value, and the field is labelled "Solar generation for period (kWh)", so it is a period figure, not a meter total | Form config | — |
| A16 | OK | A meter reading lower than the previous one is treated as a reset (usage 0), not negative | `energyPeriod().reset` | — |

### AI Hub

| ID | Sev. | Finding | Evidence | Status |
|---|---|---|---|---|
| A17 | OK | The briefing carries no account names, no transaction descriptions and no registration, even with every area ticked; with every area unticked it carries only the header and limitations | Probe on the built folder: 0 of 5 account names, 0 descriptions, no registration; unticked: no net worth, no vehicle, no kWh | — |
| A18 | Medium | Two near-identical cards; no question box; answers cannot come back; nothing local is said | Screen text | Open: UX review section 2, architecture section 8 |

### Settings

| ID | Sev. | Finding | Evidence | Status |
|---|---|---|---|---|
| A19 | High | Persistent storage was requested, but the result was not shown in a way the owner could act on | 1.0 Settings | **Fixed** 92e375d: granted, refused and unsupported wording, each with what to do; checked with each state stubbed |
| A20 | Low | "Fitness and Travel: removed from this edition as requested" now contradicts the plan | Screen text | Open: change once the architecture is agreed |
| A21 | Low | No version number shown | — | Open → 1.1 |

### Across the app

| ID | Sev. | Finding | Evidence | Status |
|---|---|---|---|---|
| A22 | Medium | The four dialogs had no accessible name; a screen reader said only "dialog" | Sweep: 61 of 61 opened dialogs unnamed | **Fixed** 93f3e56 (`aria-labelledby` on each); check added |
| A23 | Medium | After saving a form, focus drops to `<body>`; a keyboard user loses their place | Probe: after Enter saves "Add account", `document.activeElement` is BODY | Open → 1.1 |
| A24 | OK | Tab order: the six screens, theme, Quick add; visible 3 px focus ring; Escape closes a dialog and returns focus to its button; `lang="en-GB"`, one `h1`, `main` and `nav` landmarks | Keyboard probe | — |
| A25 | Low | No skip link | Probe | Open, low value |
| A26 | Low | The README body still describes schema 6 / v3.2.2 | README | Open → 1.1 (docs only) |
| A27 | OK | The tab title is "Eva" on every screen; there are no leftover test files | Tour check; `chromium-dom.html` and the `TEST-RESULTS` files removed | Fixed 92e375d |

## 3. Storage and security assessment

The status of each finding from `STORAGE-SECURITY-AUDIT.md` (17 Dec), on 93f3e56:

| ID | Risk | Status now | Proof |
|---|---|---|---|
| S1 | Turning encryption on left a readable copy | **Fixed** | Unit tests S1 (2); browser storage-safety S1 (4); restart suite B3: after a real browser restart only the lock screen shows and neither store holds readable data |
| S2 | Turning it off left a vault copy | **Fixed** | Unit S2; storage-safety S2; restart B5: opens without a passphrase |
| S3 | Saving stopped at localStorage's ~5 MB limit | **Fixed**: IndexedDB first, and a full journal never stops a save | Unit S3; storage-safety S3 (3 checks) |
| S4 | A save cut off between steps | **Mitigated** (`a895de7`): IndexedDB write, read back, then the journal. A stop between them is a conflict, and nothing is overwritten. Eva no longer picks a copy by its clock time. Settings lists each readable copy with its record count, how many records are new or changed compared with the other copy, and its time marked as this device's clock; the owner chooses with **Use this copy**. ChatGPT reviewed this at 17:03 and accepted it. The counts are a guide, not a merge or a recommendation | Unit fault tests (4) and S4 (no copy picked by time); restart I1–I3 (I3: the older copy has the later clock time) and C1 (two tabs on one conflict, on `claude/1.1-storage`) |
| S5 | The last change lost if the tab closes during an encrypted save | **Tested on `claude/1.1-storage`** (`3035143`): with the vault on, closing straight after a change leaves the vault unlockable with every earlier record, and in headless Chrome the last change was kept too. Other browsers are untested | Restart B6 (plain), B7 (vault) |
| S6 | Two tabs race | **Fixed on `claude/1.1-storage`** (`a2652a6`, not in 1.0.1): a Web Lock and a check of the stored copy before each save. An out-of-date tab saves nothing and offers Reload. Limit: without Web Locks (Safari before 15.4), two saves in the same instant can race | Unit S6 (2); restart T1–T5 with real tabs; T1 and T2 fail on 93f3e56 |
| S7 | A wrong passphrase or damaged vault | **OK**: AES-GCM rejects it; nothing is overwritten | Unit "damaged vault envelope… untouched" |
| S8 | A forgotten passphrase means the data is gone | **By design**; the enable dialog warns | — |
| S9 | Restoring a backup | **Tested**: plain and encrypted; the vault is touched only after decrypting and validating | storage-safety backup (5) |
| S10 | One delete made Eva refuse its own data | **Fixed**: linked deletes are refused, and bad links are cleared on load with a notice | storage-safety X1, X2, X4 |
| S11 | Schema mixing | **Tested**: an older copy migrates; a newer copy is set aside, not overwritten | Unit S11; storage-safety migration |
| S12 | Another site on the same origin | **Addressed by hosting**: Eva has its own `eva-app.<account>.workers.dev` address (Cloudflare Workers static assets, not Pages) | Live check 18 Dec: all 12 files are 1.0's, byte for byte; headers match `_headers` exactly |
| S13 | XSS | **OK**: `script-src 'self'`, no inline script, `esc()` on user text; no console or CSP errors on any screen | Sweep; tour |
| S14 | A lost or shared device | **Design**: the vault protects stored data; plain backups in Downloads do not. `BACKUP-AND-RECOVERY.md` says so | — |
| S15 | The browser clears storage | **Mitigated**: persistence is requested on every start and the result shown. Headless Chrome reports "not granted". **Real phones and Safari are untested** | Restart suite P (3 states) |
| S16 | PBKDF2 at 250,000 iterations (OWASP 2023: 600,000) | **Fixed on `claude/1.1-storage`** (`3035143`): new vaults use 600,000 rounds; older vaults are re-encrypted on unlock, and the old copy is kept if that fails | Restart V1–V3; V1 and V2 fail before the change |

**How to read "Fixed", "Tested" and "OK"** (ChatGPT's review, 18 Dec): they hold for the transitions the tests run, in headless Chrome, with a Chromium storage engine. They are not proof against every crash, browser, device or storage failure, and not a penetration test. In particular:
- S3 covers the localStorage limit, not IndexedDB quota or eviction;
- S9 covers the tested restore cases, not restores on real devices;
- S10 covers the tested link cases;
- S11 covers the schemas listed;
- S12 covers origin separation and the live 1.0 headers; 1.0.1 must be rechecked once uploaded.

**Verdict.** Under test, storage and recovery now behave correctly in every case Eva can simulate:
- saving;
- a real browser restart;
- vault on, off and unlock;
- export and restore;
- a damaged or newer copy;
- a full journal;
- a save interrupted at either step.

**That is not yet the same as "safe for real financial data".** The owner's own rule says storage and recovery must
first pass an independent review. These are still unproven:
1. persistence and restore on the owner's actual phone and laptop (especially iOS Safari, which can clear site data
   after 7 days without a visit);
2. two tabs open at once (S6);
3. closing the tab during an encrypted save (S5);
4. ~~the live security headers~~: checked on 1.0, 18 Dec (section 5). Check again after the 1.0.1 upload.

**Recommendation:** keep fictional data only until items 1–4 are done and an independent reviewer has signed off.

## 4. Fixes made in this round (all on `claude/release-1.0.1`, not merged, not deployed)

| Commit | What | Test that proves it |
|---|---|---|
| 92e375d | Budget figures (A1), Plan brace (A6), tab title, Energy units, periods and phone tables (A14), leftovers removed (A27), persistence wording (A19), `sw.js` cache `eva-shell-1-0-1` | 10 new checks in `cloudflare-pages.browser.js`; all failed on 1.0 (7af6361) |
| 0ff0150 | `BACKUP-AND-RECOVERY.md`: the manual backup, test-restore and recovery routine | Docs |
| 55380ca | Interrupted save: a conflict shows the newest copy (I1); new restart suite (16 checks) | 2 unit tests and I1/I2; failed before the fix |
| 93f3e56 | Vehicle delete warning (A11), holdings and net worth (A4), named dialogs (A22) | 3 new checks; all failed on 55380ca (run on that commit's files: 32/35) |

## 5. Test results (commit 93f3e56)

**Environment:**
- Windows 11 Home 10.0.26300;
- Node v24.19.0;
- Chrome 159, headless, through Playwright;
- a clean working tree.

**Builds tested:**
- the upload folder, `node tools/build-cloudflare.js "…/Eva-1.0.1-rc-upload"`;
- `eva-standalone.html`, rebuilt with `node tools/build-standalone.js` and checked up to date.

| Suite | What it covers | Upload folder | Standalone |
|---|---|---|---|
| `node --test tests/*.test.js` | Unit: storage faults, migrations, cash-flow engine, CSV parser, build checks, source checks | 128 of 128 (one run, not per build) | — |
| Standalone up to date | `eva-standalone.html` holds the current 4 scripts | — | yes |
| `cloudflare-pages.browser.js` | Production build: headers file, 404, redirect, every screen and tab, figures against independent sums, 375 px, CSP, the three new audit checks | **35 / 35** | n/a (Pages only) |
| `csv-import.browser.js` | CSV import, mapping, review, duplicates | **16 / 16** | **16 / 16** |
| `cashflow-schema7.browser.js` | Transfers, recurring links, payment days 1–31, projection | **22 / 22** | **22 / 22** |
| `storage-safety.browser.js` | S1–S3, X1–X4, migration, backup and restore, R1–R3 recovery, 375 px Settings | **51 / 51** | **51 / 51** |
| `storage-restart.browser.js` (new) | Persistence wording, real browser restart (B1–B6: save, survive, vault lock, vault unlock, vault off, instant close), interrupted saves (I1, I2) | **16 / 16** | **16 / 16** |

Total browser checks: 140 on the upload folder and 105 on the standalone copy, 0 failed, 0 skipped. Exact commit
recorded by the run: `93f3e5623ee658bd37ee5552f6e24761aa8e3d1a0a945db66d179339c687ca28`, 0 files changed.

**Not covered by any test:**
- real devices (iPhone Safari, Android Chrome);
- a browser other than Chrome;
- two tabs at once;
- an instant close during an encrypted save;
- the live Cloudflare headers (checked on the live 1.0, 18 Dec; see below).

The live headers need the real address. The service worker is checked for its cache name and file list, and the
production-build suite runs with the service worker blocked. An offline reload was not tested in this round.

**Live 1.0 check** (18 Dec, `eva-app.<account>.workers.dev`, read only, in a throwaway browser profile):
- **Files:** all 12 are byte for byte the 1.0 upload (`appVersion` 3.2.2, cache `eva-shell-v3-2-2-schema7`).
- **Headers on every response,** matching `_headers` line for line:
  - CSP with `frame-ancestors 'none'`;
  - nosniff;
  - `X-Frame-Options: DENY`;
  - `Referrer-Policy: no-referrer`;
  - Permissions-Policy;
  - COOP and CORP same-origin;
  - HSTS one year.
- **Service worker and routing:**
  - `/sw.js` is `no-cache`;
  - `/_headers` is not served (404);
  - an unknown path gets the 404 page;
  - `/index.html` redirects to `/` with a **307** (Workers) rather than Pages' 308, which is harmless.
- **In headless Chrome 159, at 1280 and 375 px:**
  - all six screens open, with no page errors or CSP violations;
  - no request to any other site;
  - no sideways scroll;
  - the service worker controls the page after a reload;
  - **an offline reload still shows Eva.**

## 6. Outstanding issues and next actions

**Before any upload of 1.0.1 (the owner's decisions):**
1. Approve the 1.0.1 release candidate in PR #10. The owner uploads `Eva-1.0.1-rc-upload.zip`; Claude does not
   deploy.
2. ~~Give Claude the real address~~: done (a workers.dev address). After the 1.0.1 upload, Claude rechecks the live files and headers.

**Before real financial data (separate decision):**

3. An independent review of storage, encryption, backup and restore: PR #10 plus this document.
4. On the owner's own phone and laptop, follow `BACKUP-AND-RECOVERY.md` once:
   - make a backup;
   - do a test restore in a private window;
   - turn the vault on, restart, unlock;
   - check that Settings says storage is persistent, or install Eva to the Home Screen.

**1.1, in this order** (architecture phase 1):

5. S6: a cross-tab lock. S5: a test of the encrypted save with an instant close.
6. S16: PBKDF2 600,000, re-wrapping on unlock.
7. A10/A13: phone tables in Wealth and Garage. A23: focus after a save.
8. A5: the account delete warning. A7: the budget limit required. A3: "includes vehicles" on the net worth card.
9. A2: "Needs a look" from data, replacing the sample tasks.
10. A26 and A21: README and the version in Settings.

**Then:** the architecture phases 2–5 (`EVA-ARCHITECTURE.md`) and the UX list (`EVA-VISION-GAP-AND-UX-REVIEW.md`).
