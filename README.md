# Eva 1.0.1 (release candidate)

Eva is a local-first personal life-admin workspace focused on Wealth, Garage and Energy. Fitness and Travel remain excluded. Muse and ChatGPT integrations are manual, review-before-sharing briefings; no paid AI API is used.

## Run
- Serve this folder from localhost or HTTPS for PWA and secure-crypto features. Do not open `index.html` as a `file://` URL if you need service-worker or secure-crypto features.
- `eva-standalone.html` is a self-contained preview. Browser storage behaviour varies by browser and origin.

## Wealth
- Accounts, transactions, CSV review/import, budgets, debts, recurring commitments, daily cash-flow projection and net-worth snapshots.
- Savings goals with targets, target dates, linked-account labels, dated contribution records and contribution history. Contribution entries are tracking-only and do not create bank transactions.
- Manually valued investments and pensions with wrapper/provider, valuation dates, dated valuation history and user-entered tax-year contributions.
- UK tax-year date reference uses 6 April to 5 April. It is not a tax calculator.

## Data and privacy
- **How to back up and recover your data:** [BACKUP-AND-RECOVERY.md](BACKUP-AND-RECOVERY.md).
- IndexedDB is the preferred canonical workspace store; localStorage remains a compatibility journal/fallback.
- Schema v6 supports v2–v5 migrations. The IndexedDB adapter recognises schema v5 and v6. v3.2.2 validates every candidate before promotion, detects disagreements across IndexedDB and both localStorage formats, preserves valid copies during conflicts, and pauses saves until recovery is reviewed.
- Encrypted vault data remains encrypted at rest in the IndexedDB snapshot. AES-256-GCM with PBKDF2-SHA-256 protects the optional vault. Eva cannot recover a forgotten passphrase.
- No bank, investment provider, pension provider, Google Drive, energy supplier, vehicle provider or AI API is connected.
- Keep using fictional data. Full real-browser migration, quota, multi-tab, encrypted-vault and mobile accessibility testing remains outstanding. The automated tests are regression checks, not a security certification. Export backups regularly.

## Project files
- `app.js`: app state, UI and workflows
- `csv-import.js`: statement CSV parsing and review workflow
- `cashflow-engine.js`: daily cash-flow projection
- `idb-resilience.js`: IndexedDB adapter with localStorage journal fallback
- `styles.css`: visual system
- `sw.js`, `register-sw.js`, `manifest.webmanifest`: PWA shell
- `tests/`: Node regression tests

## Test
Run `node --test tests/*.test.js` from this folder. Automated source, CSV and cash-flow tests do not replace real-browser testing.
