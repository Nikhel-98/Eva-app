# Eva v3.2 — verification

## Automated checks
- 31 Node regression tests passed, 0 failed (v3.2.2).
- JavaScript syntax checks passed for app.js and idb-resilience.js; the existing CSV and cash-flow modules are also covered by the test suite.
- ZIP integrity check passed after packaging.

## New coverage
- IndexedDB accepts schema versions 2–6, including v3.1 schema v5.
- Savings contribution and holding valuation history workflows are present.
- Nested contribution and valuation amounts and dates are validated during normalisation.
- v3.2 service-worker cache is versioned.

## Not verified end-to-end
- IndexedDB v1-to-v2 upgrade and migration in real Chrome/Safari profiles.
- Quota failures, private browsing, storage eviction and multiple open tabs.
- Encrypted vault enable / lock / reload / unlock / disable / restore after migration on HTTPS or localhost.
- PWA install, offline and update prompt on a deployed HTTPS origin.
- Full financial regression against the original Eva application.

## Data safety
Keep using fictional data. Automated tests do not prove cross-browser storage safety. Continue exporting regular backups. No bank or third-party accounts are connected.


## v3.2.2 development review
- Added full application validation before IndexedDB bootstrap promotion.
- Detects differences between any valid IndexedDB, local encrypted and local plaintext snapshots.
- On conflict, no candidate is promoted and valid copies are not overwritten; normal saves are paused.
- Corrected snapshot availability reporting and prevented startup cleanup from deleting a valid plaintext copy during a conflict.
- Regression suite: 31 passed, 0 failed.
- Real-browser IndexedDB, quota/eviction, multi-tab and encrypted-vault E2E remain unverified.
