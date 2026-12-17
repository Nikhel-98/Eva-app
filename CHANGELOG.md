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
