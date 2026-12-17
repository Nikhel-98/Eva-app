# Eva integration and release plan

**Author:** Claude, 17 Dec 2026.
**Status:** documentation only. Nothing was merged or deployed, and no release branch was created. Every merge is the user's decision.
**Updated 17 Dec 2026, evening:** sections 1 and 3 now show where things actually stand, and section 8 has the integration results. **Trading is deferred** at the owner's request, so WP4 is out of scope. The full handover is in `CLAUDE-ENGINEERING-HANDOVER.md`.
**Read against:**
- `eva-development` @ `89f09ab`;
- PR #1 @ `c830fd8`, PR #2 @ `a490338`, PR #3 @ `0647c56`;
- `chatgpt/storage-safety` @ `89f09ab` (no commits yet);
- the documents on `ai-handover`.

## 1. Where everything stands

| Item | Branch / head | State (17 Dec, evening) |
|---|---|---|
| PR #1, CSV import safety | `eva-import-safety` @ `c830fd8` (ChatGPT) | Carried, repaired, by PR #5. |
| PR #2, cash-flow fixes | `claude/cashflow-audit` @ `a490338` | Draft. Carried by PR #7. |
| PR #3, standalone build | `claude/standalone-build-pipeline` @ `0647c56` | Draft. |
| PR #4, CSV repair | `claude/csv-import-repair` @ `7cb3b35` → `eva-import-safety` | Draft. Carried by PR #5. |
| PR #5, CSV import (WP1) | `claude/csv-import` @ `ac7c8ad` | Draft. Review findings (decimal comma, delimiter under a preamble) fixed. |
| PR #6, storage and links (WP2) | `claude/storage-safety` @ `8b5d8a0` | Draft. Review's failed-restore test added; recovery R1–R3 checked. |
| PR #7, cash flow schema 7 (WP3) | `claude/cashflow-rules` @ `3e8e432` | Draft. CF-3, CF-4, CF-6 and P2 done. Contains #2 and #6. |
| PR #8, integration (WP5) | `claude/eva-integration` @ `02938b5` | Draft, not for merging. All of the above merged; results in section 8. |
| Trading MVP | — | **Deferred** by the owner. |
| Deployment | none | `DEPLOYMENT-READINESS.md`. A separate origin is needed before real data. |

## 2. What was checked for conflicts (run at about 16:18)

**Text:** `git merge-tree` reports each pair of PR #1, #2 and #3 as **clean**.

**Merged in a scratch worktree, not pushed:**
- **PR #2 + PR #3:** 63 tests, 56 pass, **1 fail**, 6 todo. The failure is "committed `eva-standalone.html` matches a fresh build", because PR #2 changed `cashflow-engine.js`. After `node tools/build-standalone.js`: **57 pass, 0 fail**, 6 todo.
- **Adding PR #1 (`c830fd8`):** `csv-import.js` fails to parse at line 208. Three test files fail: the CSV tests, the standalone up-to-date test and its module-load test.

**Conflicts in meaning that the text merge can't see:**
1. **`eva-standalone.html` is generated.** Any merge that changes `index.html`, `styles.css` or the four app scripts makes it stale. **Resolve by regenerating, never by hand-editing or hand-merging it.**
2. **`app.js` is one file that everything edits:** storage, links, CF-4 forms and Trading. Two branches editing it at the same time **will** conflict. One `app.js` branch at a time, rebased after each merge.
3. **`tests/cashflow-engine.test.js`:** the CF-3/4/6 work removes the `todo` markers that PR #2 added. It must start from PR #2 once merged.
4. **Schema versions:** CF-6 takes 7 and Trading takes 8. If the storage branch needs a schema change, agree the number first. One branch owns each bump.
5. **The load path (`normalise`):** the X fixes (no throwing on dangling links) and `chatgpt/storage-safety` both touch it. Decide who owns it before either starts. I recommend the storage branch takes X1–X4, since they're lockouts.
6. **No CI** in the repo. The up-to-date and other tests only run when someone runs `node --test`.

## 3. Safe merge order

```mermaid
flowchart TD
  P3["PR #3 standalone build"] --> P2["PR #2 cash-flow fixes"]
  CSV["CSV repair (Task 1)"] --> P1["PR #1 CSV import safety"]
  P2 --> P1
  P1 --> ST["Storage safeguards S1 S2 S3 + link integrity X1-X4"]
  ST --> CF3["CF-3 + P2 rounding"]
  CF3 --> CF6["CF-6 links (schema 7)"]
  CF6 --> CF4["CF-4 transfers"]
  CF4 --> DEV["Real-device checks"]
  ST --> DEP["Deploy fictional demo on a separate origin"]
  DEV --> REAL["Real data allowed"]
  DEP --> REAL
```

| # | Merge | Before merging | Then every open branch |
|---|---|---|---|
| 1 | **PR #3** | Review | Rebase, run `node tools/build-standalone.js`, commit the regenerated file |
| 2 | **PR #2** | ChatGPT's review; rebuild the standalone | Rebase and rebuild |
| 3 | **CSV repair, then PR #1** | Lines 208 onwards deleted; `node --check` and all tests pass; rebuild | Rebase and rebuild |
| 4 | **Storage + link integrity** | Fault-injection tests (audit section 5); X1–X4 tests; rebuild | Rebase and rebuild |
| 5 | **CF-3, then CF-6, then CF-4** | The spec's rule tests and the "never counted twice" checks | Rebase and rebuild |
| 6 | ~~Trading MVP~~ | Deferred by the owner | — |

**Why PR #3 goes first:** from then on, its test catches a stale standalone file in every later PR, at the cost of one command per PR.

**PR #1 and PR #2 could swap order;** they share no files. PR #2 is ready and PR #1 isn't.

## 4. Rules for every branch until release

- Start from the latest `eva-development`, and rebase after every merge.
- Before asking for a merge:
  - `node --check` on each changed `.js` file;
  - `node tools/build-standalone.js`;
  - `node --test tests/*.test.js` with 0 failures;
  - `node tools/build-standalone.js --check`.
- Bump `sw.js`'s cache name only on the release branch, never in a feature PR, so two PRs don't fight over it.
- Fictional data only in tests, fixtures, screenshots and PR text.
- **Suggested, needs the user's yes:** a GitHub Actions workflow that runs `node --test` and `--check` on every PR. I haven't added one, because workflows were out of scope.

## 5. Release acceptance checklist (fictional data only)

Run on a release candidate from a `release` branch (to be created by the user's decision), at 1280 px and 375 px, in Chrome and on one real phone.

**Automated**
- [ ] `node --test tests/*.test.js`: 0 failures. `--check`: up to date. `node --check` on every script.

**Desktop and mobile**
- [ ] Every screen renders, with no console errors and no sideways scrolling at 375 px.
- [ ] **Settings can be reached on mobile.** Today it can't, so this is a blocker: every recovery path goes through Settings.
- [ ] Keyboard only: every dialog opens, saves and closes.

**Offline and PWA**
- [ ] Install, go offline, reload: Eva loads with its data.
- [ ] After a release with a new cache name, one reload serves the new version, never a mix of old and new scripts (audit S11).

**Backup and restore**
- [ ] Export plain and encrypted, clear the site's data, restore each one: the data deep-equals the original.
- [ ] Restore a v6 backup into the new version: it loads unchanged. A newer-schema backup is refused, with nothing overwritten.

**Encryption and recovery**
- [ ] Turn encryption on, then reload: locked, with **no conflict notice**, and IndexedDB `latest` is encrypted (S1).
- [ ] A wrong passphrase leaves everything unchanged. Turning encryption off and reloading gives no conflict (S2).
- [ ] With a damaged local copy, "Download recovery copy" saves the original bytes.

**Data integrity**
- [ ] Deleting a linked account, or changing it to a non-cash type, is refused with a list of what uses it (X1, X4).
- [ ] With localStorage full (simulated), saves still reach IndexedDB and the user is told (S3).

**CSV import**
- [ ] Each sample file shows a preview. Duplicates are skipped. The £, €, $ and code columns are handled as documented. Nothing is imported without confirming.

**Cash-flow forecasts**
- [ ] The spec's worked examples on the demo data. Lowest cash and the low for each account. Months add up: opening + income − outgoings + transfers = closing.

**Standalone file**
- [ ] `eva-standalone.html` opened from disk: no CSP errors, and the same Overview and Plan figures as the hosted copy.

**Fictional data**
- [ ] The demo badge is visible. There are no real names, accounts or registrations in the repo, the tests or the screenshots.

## 6. Deployment

- **GitHub Pages at `nikhel-98.github.io/Eva-app/` shares an origin with the user's existing `nikhel-98.github.io` site.** Storage and service workers belong to the origin (audit S12). Use it for **fictional data only**.
- **Before real financial data:** its own origin, either a Cloudflare Pages project or a custom subdomain that hosts nothing else.
- **Release:**
  - the user creates the `release` branch from `eva-development`;
  - bump the `sw.js` cache name;
  - rebuild the standalone file;
  - run section 5;
  - deploy.
- **Rollback:** redeploy the previous release **with a new cache name**, so phones drop the bad version.

## 7. Waiting on the user

1. **Task 1:** may Claude push `claude/csv-import-repair` (delete lines 208 onwards) and open a draft PR into `eva-import-safety`? ChatGPT can also make the same deletion itself.
2. **Merging:** the order in section 3, starting with PR #3 and PR #2.
3. **Who owns X1–X4:** the storage branch (recommended), or a separate branch.
4. **The four spec decisions** in `CASHFLOW-IMPLEMENTATION-SPEC.md` section B.
5. **Hosting:** Cloudflare Pages or a custom subdomain, before real data.
6. **Whether to add a CI workflow** (section 4).

## 8. Integration results (17 Dec 2026, evening)

**Integration branch `claude/eva-integration` @ `02938b52329d`** (clean tree; Node v24.19.0; Windows 11; headless Chrome 159.0.8154.107 on 127.0.0.1 with the service worker blocked; fictional demo data and a throwaway passphrase):

| Suite | `index.html` | `eva-standalone.html` |
|---|---|---|
| `node --test tests/*.test.js` | **124 pass, 0 fail, 0 todo** | n/a |
| `node tools/build-standalone.js --check` | up to date (4 scripts) | n/a |
| `tests/browser/csv-import.browser.js` (1280 and 375 px) | **16 of 16** | **16 of 16** |
| `tests/browser/cashflow-schema7.browser.js` (1280, dialog at 375 px) | **22 of 22** | **22 of 22** |
| `tests/browser/storage-safety.browser.js` (1280 and 375 px) | **51 of 51** | **51 of 51** |

No console or CSP errors appeared on either page.

**Each PR on its own head:**

| PR | Commit | Unit tests | Browser checks |
|---|---|---|---|
| #5 | `ac7c8ad` | 48 pass, 0 fail | — (its import flow is covered by `csv-import.browser.js` on #8) |
| #6 | `8b5d8a0` | 46 pass, 0 fail | `storage-safety` 51 of 51 |
| #7 | `3e8e432` | 97 pass, 0 fail, 0 todo | `cashflow-schema7` 22 of 22; storage 51/51 (the #6 suite, run against this commit's app files) |

**Tests that prove they catch the bug:**
- **Cash-flow engine:** the 59 engine tests on PR #2's engine (`a490338`) give 25 pass and 34 fail. The new rules are not there.
- **Failed restore:** with the restore changed to not wait for its save, 9 of the 11 checks fail, and a readable copy is left next to the vault.
- **CSV:** the 5 new import tests all fail on the previous head `758d4b4`.
- **Storage:** 9 of the first 12 `idb-resilience` fault-injection tests fail on `eva-development`.
