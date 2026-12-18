# Eva 1.0 on Cloudflare Pages: release notes and upload guide

**Author:** Claude, 17 Dec 2026.
**What is being published:** a **fictional-data demo** of Eva as a static site on Cloudflare Pages Free. Nothing is merged into `eva-development` or `main`, and nothing was deployed by Claude: the owner uploads the folder.
**Related:** the earlier hosting audit is `DEPLOYMENT-READINESS.md`; the merge plan is `INTEGRATION-AND-RELEASE-PLAN.md`.

**Eva is not approved for real personal financial data.** Publishing the demo and approving it for real data are separate decisions; see section 6.

## 1. What goes live

| | |
|---|---|
| Source branch | `claude/release-1.0-cloudflare` (draft PR #9) |
| Commit | `7af63611af09a87a6f261b9a58597c269370fec78cb71f93981eb571acca6b50` |
| Built on | PR #8 `claude/eva-integration` @ `02938b5`: PRs #3, #2, #5, #6, #7 together. The app code is the same as PR #8. |
| Upload folder | `Desktop\Claude test\Eva-1.0-cloudflare-upload\` (13 files) |
| Same as a zip | `Desktop\Claude test\Eva-1.0-cloudflare-upload.zip` (72.5 KB) |
| Address | **Not** https://eva-app.pages.dev. That name belongs to another Cloudflare user's unrelated site (checked 18 Dec 2026), so Pages gave this project a suffixed address. Use the address Cloudflare shows for the project. |
| Rebuild the folder | `node tools/build-cloudflare.js <folder>` on the commit above |

**The 13 files:**
- `index.html`, `styles.css`, `app.js`, `csv-import.js`, `cashflow-engine.js`, `idb-resilience.js`;
- `register-sw.js`, `sw.js`, `manifest.webmanifest`, `icons/eva-192.png`, `icons/eva-512.png`;
- `_headers` (security headers), `404.html` (sends any unknown address back to Eva).

Nothing else is included: no tests, tools, notes, backups, the standalone copy or personal data. The build copies only the files the service worker caches. A scan of the folder found no names, e-mail addresses or account details.

**What the site does:**
- It runs entirely in the visitor's browser. It makes **no network requests**.
- Data stays in that browser (IndexedDB and localStorage). Each visitor sees their own copy, starting with fictional demo data.
- The only links out are the "Open ChatGPT" button and copying an AI briefing, and both happen only when the visitor chooses.

## 2. How to upload (the "Upload and deploy" screen)

1. On the Cloudflare **Upload and deploy** screen, enter the project name **`eva-app`** and select **Create project**.
2. Under **Upload your project assets**, either:
   - drag in the **files inside** `Eva-1.0-cloudflare-upload` (select all 13 items, including `_headers`, plus the `icons` folder); or
   - choose **Select from computer → Upload zip** and pick `Eva-1.0-cloudflare-upload.zip`. Its files sit at the zip's root, as Pages needs.
3. Check that the file list shows **13 files** (or 12 plus the `icons` folder), with `_headers` among them. Then select **Deploy site**.
4. When it says **Success**, open the address it shows. Use **the address Cloudflare shows**. `eva-app.pages.dev` was already taken by an unrelated site, so the project has a suffixed address such as `eva-app-xxx.pages.dev`.
5. **Two-minute check on the live site:**
   - The footer says "Fictional demo data".
   - Every screen opens, including Settings on a phone (the ⚙ button at the top).
   - **Offline:** reload once, then turn on airplane mode and reload. Eva should still open.
   - Add it to your phone's home screen if you want it installed.
6. **Leave Cloudflare Web Analytics off.** It would add a third-party script, which the page's security policy blocks anyway.

**To update later:**
- **Build:** run `node tools/build-cloudflare.js` on the new release commit.
- **Upload:** in the `eva-app` project, choose **Create deployment** and upload the new folder.
- **Cache name:** every release must change the cache name in `sw.js`, or installed copies keep the old scripts. Open copies then show "A new Eva version is ready".

**To roll back:** in the project, open **Deployments**, find the previous one and choose **Rollback to this deployment**.

## 3. Test results

All results are on commit `7af63611af09`, a clean tree.

**Conditions:**
- Node v24.19.0, Windows 11, headless Chrome 159.0.8154.107.
- **Upload folder:** served the way Cloudflare Pages serves it: the `_headers` rules, `/index.html` → `/` (308), and `404.html` for unknown paths.
- **Data:** fictional demo data and a throwaway passphrase only.

| Suite | Upload folder | `eva-standalone.html` |
|---|---|---|
| `node --test tests/*.test.js` | **127 pass, 0 fail, 0 todo** | — |
| `node tools/build-standalone.js --check` | — | up to date (4 scripts) |
| `tests/browser/cloudflare-pages.browser.js` | **21 of 21** | opened from disk: no errors |
| `tests/browser/csv-import.browser.js` (1280 and 375 px) | **16 of 16** | **16 of 16** |
| `tests/browser/cashflow-schema7.browser.js` | **22 of 22** | **22 of 22** |
| `tests/browser/storage-safety.browser.js` (1280 and 375 px) | **51 of 51** | **51 of 51** |

**What `cloudflare-pages.browser.js` checked on the upload folder:**
- All 13 files load with the security headers. The CSP allows scripts from the site only, with no inline scripts, and forbids framing.
- `/index.html` redirects to `/`, `sw.js` is served `no-cache`, and an unknown path gets the 404 page, which returns to Eva. `_headers` itself is not served.
- At 1280 and 375 px, in both themes, every screen and every Wealth tab fits the width, with no console errors or CSP violations.
- The service worker registers and controls the page, and no cached response is a redirect.
- **Offline:** a reload opens Eva with the saved data, and so does the installed app's start page.
- A deep link such as `/wealth/accounts` lands on Eva at `/`.
- **Backup:** export, change something, restore → the same workspace.
- **Vault:** turning it on leaves no readable copy, and the reload asks for the passphrase. The passphrase unlocks. Turning it off, then reloading, opens with no passphrase and no conflict, and the data is intact.
- The standalone copy opens from disk with no errors.

**Screenshots** of Overview, Wealth and Settings at 1280 and 375 px were reviewed by eye.

## 4. Release blockers

**For publishing the fictional-data demo tonight:** none found.
- The review of PR #8 found no critical defect in storage, backup and restore, account integrity, CSV import, cash flow, navigation, the builds or offline behaviour.
- The release adds only packaging. The app code is PR #8's.

**For entering real personal financial data:** these are outstanding, and each one blocks it:
1. **Independent review.** ChatGPT, or another reviewer, has not reviewed PRs #5–#8. All testing so far is Claude's own.
2. **Real devices.** Nothing has been tested on an iPhone (Safari), an Android phone or Firefox; all checks ran in headless Chrome on Windows. Storage limits and clean-up rules differ by browser.
3. **iPhone storage clean-up.** Safari can delete a website's stored data after about 7 days without a visit, unless Eva is added to the Home Screen. Eva asks the browser to keep its storage, but it has not been tested whether Safari honours that.
4. **Two tabs at once** can overwrite each other's changes; there is no cross-tab lock (audit S5).
5. **Not merged.** The live site comes from an unmerged branch. Merge PRs #3, #2, #5, #6 and #7 into `eva-development` after review, so GitHub's main line matches what is live.
6. **The owner's decisions:**
   - the reversible defaults B1–B4 (`CLAUDE-ENGINEERING-HANDOVER.md` section 4);
   - what a missing debt balance means compared with a zero one.
7. **A backup routine.** Backups are manual. Before real data, agree how often to export one and where to keep it. An encrypted backup needs its passphrase; a forgotten passphrase cannot be recovered, by design.

## 5. Deferred to Eva 1.1

**Features:**
- **Trading,** in full (`TRADING-MODULE-SPEC.md` is parked).
- Advanced analytics and cosmetic polish.
- Suggested links between payments and bills (B4, "link likely matches"). Linking is manual in 1.0.
- A recurring transfer from an ISA, pension or other non-cash account. One-off transfers can already use any account.
- A transfer type in the CSV importer. Today Eva's own export of a transfer does not re-import as a transfer.
- A visible version number in the app.

**Hardening:**
- **Offline edge case:** the service worker should cache the page under `./` rather than `./index.html`. Pages redirects `/index.html` to `/`, and Chrome will not use a redirected copy to open a page. In normal use the app re-caches the page on first load, and the tests show offline works. The edge is a first visit closed before that happens, then an offline start.
- **Cross-tab lock** (S5).
- **CI:** run `node --test` and the `--check` builds on every PR.

## 6. Is real personal financial data safe to enter?

**Not yet.** This is not a statement that the app is unsafe. The checks needed to call it safe have not been done.

**What is solid, on the evidence so far:**
- Data never leaves the browser.
- Encryption uses AES-GCM with a PBKDF2 key from a passphrase of at least 10 characters.
- Turning encryption on leaves no readable copy.
- A failed save or restore keeps the previous copy.
- Damaged copies are set aside, not deleted.
- Backups round-trip exactly.
- 127 unit tests and the browser suites pass.

**What is missing:**
- independent validation;
- real-device and Safari testing;
- protection against two tabs;
- a tested backup routine.

**Until all of section 4 is done,** use the live site with fictional data only. If you want to try your own figures first, use made-up amounts, keep an exported backup, and expect that you may need to restore it.
