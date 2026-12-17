# Eva integration and release plan

**Author:** Claude, 17 Dec 2026.
**Status:** documentation only. Nothing was merged or deployed, and no release branch was created. Every merge is the user's decision.
**Read against:**
- `eva-development` @ `89f09ab`;
- PR #1 @ `c830fd8`, PR #2 @ `a490338`, PR #3 @ `0647c56`;
- `chatgpt/storage-safety` @ `89f09ab` (no commits yet);
- the documents on `ai-handover`.

## 1. Where everything stands

| Item | Branch / head | Files | State |
|---|---|---|---|
| PR #1, CSV import safety | `eva-import-safety` @ `c830fd8` (ChatGPT) | `csv-import.js`, `tests/csv-import.test.js`, `app.js` (statement-import UI only: `statementMappingForm`, `showStatementPreview`) | **Doesn't parse:** `csv-import.js` line 208, `)) return 'USD';`. The fix is to delete lines 208 to the end; checked on a trial copy, 36 of 36 tests pass. Task 1 (`claude/csv-import-repair`) waits for the user's yes. |
| PR #2, cash-flow fixes | `claude/cashflow-audit` @ `a490338` (Claude) | `cashflow-engine.js`, `tests/cashflow-engine.test.js` | 48 pass, 0 fail, 6 todo. Draft. Waiting for ChatGPT's review. |
| PR #3, standalone build | `claude/standalone-build-pipeline` @ `0647c56` (Claude) | `tools/build-standalone.js`, `tests/standalone-build.test.js`, `eva-standalone.html` | 40 of 40 pass. Draft. |
| Storage safeguards | `chatgpt/storage-safety` (ChatGPT) | (none yet) | Scope is in `STORAGE-SECURITY-AUDIT.md` (S1–S16). |
| Account-link integrity | not started | `app.js` (`normalise`, `removeRecord`, account edit) | Rules X1–X4 in `CASHFLOW-IMPLEMENTATION-SPEC.md`. Two lockouts are reproduced. |
| CF-3, CF-6, CF-4 | not started | `cashflow-engine.js`, `app.js`, both test files | `CASHFLOW-IMPLEMENTATION-SPEC.md` |
| Trading MVP | not started | `app.js` (new section), `normalise` | `TRADING-MODULE-SPEC.md` |
| Deployment | none | — | `DEPLOYMENT-READINESS.md`. A separate origin is needed before real data. |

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
  CF4 --> TR["Trading MVP (schema 8)"]
  ST --> DEP["Deploy fictional demo on a separate origin"]
  TR --> REAL["Real data allowed"]
  DEP --> REAL
```

| # | Merge | Before merging | Then every open branch |
|---|---|---|---|
| 1 | **PR #3** | Review | Rebase, run `node tools/build-standalone.js`, commit the regenerated file |
| 2 | **PR #2** | ChatGPT's review; rebuild the standalone | Rebase and rebuild |
| 3 | **CSV repair, then PR #1** | Lines 208 onwards deleted; `node --check` and all tests pass; rebuild | Rebase and rebuild |
| 4 | **Storage + link integrity** | Fault-injection tests (audit section 5); X1–X4 tests; rebuild | Rebase and rebuild |
| 5 | **CF-3, then CF-6, then CF-4** | The spec's rule tests and the "never counted twice" checks | Rebase and rebuild |
| 6 | **Trading MVP** | The worked examples in `TRADING-MODULE-SPEC.md` section 4 | — |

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
