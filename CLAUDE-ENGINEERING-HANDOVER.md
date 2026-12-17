# Claude engineering handover: the core Eva finance app

**Author:** Claude, 17 Dec 2026, evening.
**Scope:** work packages WP1, WP2, WP3, WP5 and WP6. WP4 (Trading) is **deferred** at the owner's request and is out of scope; `TRADING-MODULE-SPEC.md` stays as a parked document.
**Nothing is merged** into `eva-development` or `main`, nothing is deployed, and no release is published. Every PR below is a draft. Only fictional demo data and throwaway passphrases were used.

## 1. Branches and pull requests

All PRs target `eva-development` @ `89f09ab173cb` (unchanged), except PR #4.

| PR | Branch | Head | What it is |
|---|---|---|---|
| [#1](https://github.com/Nikhel-98/Eva-app/pull/1) | `eva-import-safety` (ChatGPT) | `c830fd8f5235` | Safer CSV import. Doesn't parse on its own; repaired by #4 and carried by #5. |
| [#2](https://github.com/Nikhel-98/Eva-app/pull/2) | `claude/cashflow-audit` | `a490338f0165` | Cash-flow fixes CF-1, CF-2, CF-5, CF-7, CF-8. |
| [#3](https://github.com/Nikhel-98/Eva-app/pull/3) | `claude/standalone-build-pipeline` | `0647c56e92b5` | `tools/build-standalone.js`: builds `eva-standalone.html` with CSP script hashes; `--check` catches a stale copy. |
| [#4](https://github.com/Nikhel-98/Eva-app/pull/4) | `claude/csv-import-repair` → `eva-import-safety` | `7cb3b357d38b` | Removes the stale tail so `csv-import.js` parses. |
| [#5](https://github.com/Nikhel-98/Eva-app/pull/5) | `claude/csv-import` | `ac7c8ad73b06` | WP1: PR #1 + #4 + import fixes (preamble, wide rows, pending, currency, decimal commas, delimiter under a preamble). |
| [#6](https://github.com/Nikhel-98/Eva-app/pull/6) | `claude/storage-safety` | `8b5d8a0700ac` | WP2: storage, vault and account-link safety (S1, S2, S3, X1, X2, X4, mobile Settings), the failed-restore test, recovery checks R1–R3. |
| [#7](https://github.com/Nikhel-98/Eva-app/pull/7) | `claude/cashflow-rules` | `3e8e43279e66` | WP3: schema 7, transfers, month-end payment days, linked debt and recurring payments. Contains #2 and #6. |
| [#8](https://github.com/Nikhel-98/Eva-app/pull/8) | `claude/eva-integration` | `02938b52329d` | WP5: all of the above merged, standalone rebuilt, cache renamed, full regression run. **Not for merging**; it is the evidence that the PRs fit together. |

Full commit ids are in section 6.

## 2. What the app now does differently (plain English)

**Statement import (#5).** A bank file with lines above the headings, quoted commas, pending rows, foreign currency, a decimal comma (12,34) or semicolons now either imports correctly or skips the row with a reason. Nothing is guessed: a decimal comma is refused, not read as 1234.

**Storage and encryption (#6).** Every save, restore and change of format goes through one path: IndexedDB first, read back and checked, then the localStorage journal, and only then is the other format's copy removed. A failure leaves the previous copies as they were.
- Turning encryption on no longer leaves a readable copy behind (S1); turning it off gives no false conflict (S2).
- A full localStorage no longer loses saves (S3).
- Unreadable copies are set aside (the last five, never readable bytes once encrypted) and can be downloaded.
- A linked account can't be deleted or changed to a non-cash type (X1, X4); broken links are cleared with a warning instead of locking the owner out (X2).
- Settings is reachable on a phone.
- A copy saved by an older Eva no longer pauses saving on the second start.

**Cash flow (#2, #7).**
- Pennies add up exactly, and halves round the same way everywhere.
- Debt payment days can be 29, 30 or 31; shorter months use their last day.
- **Transfers** are a type of their own. Moving money between two current or savings accounts changes nothing in total. Moving it to or from an ISA, pension or other account changes the cash figure and shows as "transfers", never as income or spending.
- A payment can be **linked** to the recurring bill it pays, so it counts once at its real date and amount.
- A recurring payment or a transaction can be linked to a **debt**: the minimum stops, payments are capped at what is owed, and they stop at payoff.
- Data from older versions loads unchanged; the new schema (7) is written, and anything newer (8) is refused.

## 3. Test evidence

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

## 4. Decisions applied as reversible defaults (the owner may change any)

These follow the recommended answers in `CASHFLOW-IMPLEMENTATION-SPEC.md` section B, which says the build may start with them. Each is one branch in `normalise`, `removeRecord` or the record form.

1. **B1, deleting a linked account:** refused, with a list of what uses it.
2. **B2, changing a linked account to a non-cash type:** refused while something pays from it.
3. **B3, a transfer into an ISA:** the ISA's stored balance stays a manual valuation; only cash moves in the forecast.
4. **B4, linking:** manual only. Nothing auto-links existing data.

Also chosen here, both reversible:
- **Broken links** found on load (missing account, item or debt, wrong direction, same account on both sides) are cleared with one warning rather than refusing the data. Refusing locks the owner out.
- **The service-worker cache** is renamed `eva-shell-v3-2-2-schema7` on the integration branch only. The app version (3.2.2) is left for the owner to set at release.

**Still the owner's decision:** PR #2's review asked what a missing debt balance means compared with a zero one. Today a debt with no balance keeps paying in full (spec D3), and a zero balance pays nothing.

## 5. Known limits and remaining risks

**Still open:**
- **Not tested on a real phone or in other browsers.** Every browser check ran in headless Chrome 159 on Windows. Safari (iOS) and Firefox handle IndexedDB and storage limits differently. This is the largest remaining risk before real data.
- **Two tabs open at once** can still overwrite each other (audit S5); there is no cross-tab lock.
- **Offline and PWA update** were not exercised: the browser checks block the service worker. The cache rename is checked by a source test only.
- **The standalone file** passed the same browser checks over http, but it was not opened from disk (`file://`).
- **Hosting:** a separate origin is still needed before real data (`DEPLOYMENT-READINESS.md`).
- **No CI.** The tests run by hand. A workflow is suggested in section 7, not added.

**Product limits:**
- A recurring transfer in the form must start from a current, savings or cash account; one-off transfers can use any account.
- Eva's own CSV export writes a transfer with Type "transfer". The importer has no transfer type, so re-importing that file does not recreate the transfer.
- Debt interest is added only in months with a payment, as the spec says.

## 6. Commit ids

```
eva-development                   89f09ab173cb4cc064a615f8d1528525a1ffaf6644d0a382b7a99b60883722f9
eva-import-safety      (PR #1)    c830fd8f5235300bda9b6e87e14fff31843cbf3ed90d1439b8ae34e308c5ade5
claude/cashflow-audit  (PR #2)    a490338f01657ae8de24aa93de7ba4e95d5affb724840f8f0d8e8580b23416ee
claude/standalone-build-pipeline  0647c56e92b5cc4c241c895b794a02aeccb90e5b980ecd25d144f4c7d8c1992d  (PR #3)
claude/csv-import-repair (PR #4)  7cb3b357d38b7af1982d3150ce3761a0c2420b20a8dea5be7ae09f66d56ad064
claude/csv-import      (PR #5)    ac7c8ad73b064b7af513a1cb0042c3f53f3b25ab50168c648c1e045c710d5c42
claude/storage-safety  (PR #6)    8b5d8a0700ace048e953f00838043f64ad92abbcfc4b53858239d9d289b48493
claude/cashflow-rules  (PR #7)    3e8e43279e6644606cfe3acd3e30c98ffe605eb7c48c7a3caa1bd6f8ab22e2e0
claude/eva-integration (PR #8)    02938b52329dd8bd185b1c4ef1d9deb03abdf0e21cc7bd9a2501029f8f0229b3
```

## 7. Next actions

**For the owner:**
1. **Review and merge order:** #3, #2, #5 (which carries #1 and #4), #6, #7. Merge each into `eva-development` only when you're happy; #8 shows they fit together. After each merge, run `node tools/build-standalone.js` and commit the rebuilt file.
2. **Confirm or change** the defaults in section 4, and decide the missing-versus-zero debt balance.
3. **Real-device check** before any real data: one phone (Safari or Chrome) and one desktop browser other than Chrome, using section 5 of `INTEGRATION-AND-RELEASE-PLAN.md`.
4. **Hosting:** choose a separate origin before real data.
5. **Optional:** say yes to a CI workflow that runs `node --test tests/*.test.js` and `node tools/build-standalone.js --check` on every PR.

**For ChatGPT:**
- Review #5, #6 and #7. The files these PRs change are listed in each PR.
- Please keep out of `app.js`, `cashflow-engine.js`, `idb-resilience.js`, `csv-import.js`, `styles.css`, `index.html` and `eva-standalone.html` until they are merged, or coordinate here first.

## 8. How to rerun everything

```sh
git checkout claude/eva-integration
node --version                                  # v24.19.0 was used
node --test tests/*.test.js
node tools/build-standalone.js --check
# Browser checks: Playwright and Chrome on the machine
export PLAYWRIGHT_PATH=<path to the playwright package>
for p in index.html eva-standalone.html; do
  for t in csv-import cashflow-schema7 storage-safety; do EVA_PAGE=$p node tests/browser/$t.browser.js; done
done
```
