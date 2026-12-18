# Eva 1.1.0 — in progress

## Data safety
- Two tabs: a tab that is out of date stops saving and offers Reload, so it cannot overwrite what another tab saved.
- Encrypted vault: new vaults use 600,000 PBKDF2 rounds (was 250,000). Older vaults open as before and are re-encrypted when unlocked.
- Storage conflict: when two saved copies disagree, Eva lists both and you choose with "Use this copy". Neither is picked by clock time.

## Phone and Settings
- Tables stack as cards on a phone in Wealth and Garage, as Energy did in 1.0.1.
- Settings shows the version (Eva 1.1.0). The offline cache is renamed eva-shell-1-1-0, so installed copies pick up this release.

More 1.1 items to follow.

# Eva 1.0.1 — stability and data safety (release candidate)

## Fixes
- Overview: "Budget used" and the spending card now compare spending in budgeted categories with the budgets. Before, all spending (including a mortgage with no budget) was compared, so the bar showed 100% when 35% was used.
- Budgets: shows spending outside any budget, and its categories, so the Budgets and Overview figures reconcile.
- Wealth > Plan: removed a stray "}" under the stat cards.
- The browser tab title is "Eva" on every screen.
- Energy: rates in pence (27p/kWh, 65p/day), bill periods as a month ("December 2026"), and on a phone each table row is a card showing every column.
- Settings: when the browser has not made storage persistent, it says what to do (install Eva or add it to the Home Screen, and keep a backup).

## Tidying
- Removed leftover files (an empty chromium-dom.html and old v3.2 test logs) and a global variable the CSV importer used between steps.
- Saves and backups record app version 1.0.1. The offline cache is renamed eva-shell-1-0-1, so installed copies pick up this release.

# Eva v3.2 — wealth workflow and data integrity improvements

## UI improvements
- Replaced browser prompt sequences for savings goals and investment/pension holdings with accessible in-app modal forms.
- Added date-aware contribution entry for savings goals, including optional notes.
- Added contribution history and holding valuation history views.
- Improved form spacing, mobile stacking, and action-button touch targets.

## Data-flow and integrity improvements
- Fixed a critical IndexedDB validation mismatch: v3.1 wrote schema v5 while the IndexedDB adapter only recognised schemas v2–v4. The adapter now recognises v2–v6.
- Bumped workspace schema to v6; existing v2–v5 workspaces migrate with backward-compatible history defaults.
- Savings contributions and holding valuations are stored as dated records; historical entries are retained when editing metadata.
- Added validation for nested history amounts and dates.
- Bumped service-worker cache to eva-shell-v3-2-0 and regenerated the standalone build.

## Limitations
- Savings-goal contributions are tracking entries only; they do not automatically create bank transactions or move account balances.
- Holdings and pension valuations remain manually entered. No provider connections, market feeds, return calculations, pension forecasts or tax calculations are included.
- Browser storage, encryption and multi-tab flows still need full cross-browser testing before real data is used.


## v3.2.1 – storage validation and conflict handling
- Bootstrap now validates each candidate using the application's workspace normaliser or encrypted-envelope validator before promotion.
- Local encrypted and plaintext copies are inspected independently instead of always preferring the encrypted key.
- When both local formats are valid but differ, bootstrap preserves them, reports a conflict and pauses normal saving.
- Encrypted vault metadata is structurally checked; cryptographic authentication still occurs only after passphrase entry.
- Added regression coverage for validation gating and conflict handling.


## v3.2.2 – conservative snapshot conflict handling
- Compare every application-valid snapshot across IndexedDB, local encrypted storage and local plaintext storage.
- If any valid snapshots differ, return a conflict without promoting or overwriting any candidate.
- Keep valid local journal entries untouched when synchronising IndexedDB; only fill missing/invalid entries.
- Report snapshot availability from the actual validated candidate count.
- Prevent startup cleanup from deleting the plaintext journal when a conflict has been detected.
- Bumped app version and service-worker cache to 3.2.2.
- Automated regression suite: 31 tests passed. Browser E2E, quota, multi-tab and mobile accessibility checks remain outstanding.
