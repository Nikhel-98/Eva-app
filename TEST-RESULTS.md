# Eva v3.2 — verification

## Automated checks
- 29 Node regression tests passed, 0 failed.
- JavaScript syntax checks passed for app.js, idb-resilience.js, csv-import.js and cashflow-engine.js.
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
