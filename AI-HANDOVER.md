# Eva AI Handover

**Purpose:** A shared, lightweight coordination log for ChatGPT and Claude while preparing and developing Eva. This is a developer handover document, not an in-app feature.

**Working rule:** Read this file before starting work. Append dated updates rather than rewriting another agent's notes. Keep code changes on isolated branches and use pull requests for review. Never merge, change the baseline, or overwrite another agent's work without explicit user approval.

## Current project baseline

- Repository: https://github.com/Nikhel-98/Eva-app
- Protected working baseline: `eva-development`
- Baseline commit recorded for this handover: `89f09ab173cb4cc064a615f8d1528525a1ffaf6644d0a382b7a99b60883722f9`
- User's local working copy is in `Documents\\GitHub\\Eva-app`.
- User has GitHub Desktop.
- Do not use real financial data yet. Do not enable the encrypted vault with real data until storage/recovery has been fixed and tested.
- Demo data should remain fictional.

## Active branches and review work

### `claude/cashflow-audit`

- Claude's cashflow audit and approved fixes are reported as committed and pushed.
- Reported head commit: `a490338f01657ae8de24aa93de7ba4e95d5affb724840f8f0d8e8580b23416ee`.
- Reported commits: `d8ef016` (audit tests) and `a490338` (approved fixes).
- Reported changed files: `cashflow-engine.js` and `tests/cashflow-engine.test.js` only.
- Approved fixes: CF-1 (per-account lowest balance), CF-2 (stop debt payments after payoff), CF-5 (as-of balance handling), CF-7 (whole-pence arithmetic), CF-8 (strict calendar date validation).
- Remaining todo tests: CF-3, CF-4a, CF-4b, CF-4c, CF-6a, CF-6b.
- Claude reported 54 tests: 48 passing, 0 failing, 6 todo; also reported a headless Wealth-tab check using demo data.
- Claude reported that the branch was pushed, but the draft PR was not yet created because its browser session needed GitHub sign-in. Verify the PR status before assuming it exists.
- Do not merge until ChatGPT has reviewed the actual diff and assumptions.

### `eva-import-safety`

- ChatGPT-created branch and draft PR #1: https://github.com/Nikhel-98/Eva-app/pull/1
- Purpose: safer bank statement CSV imports (duplicate detection, payment status and currency handling).
- Reported changed files: `csv-import.js`, `app.js`, `tests/csv-import.test.js`.
- Tests were not run by ChatGPT when the PR was created. Local test execution and review are required before merge.
- Do not let Claude edit these same files concurrently.

## Important audit findings still requiring attention

### Storage and encryption

Claude's review of v3.2.2 identified serious risks that must be investigated and fixed before real data is used:

1. Settings is inaccessible from the mobile navigation, blocking access to backup/restore/encryption controls on Android.
2. Enabling encryption may leave a readable plaintext copy in IndexedDB until a later save; the two stores can then disagree and trigger a conflict.
3. Saves write localStorage first and mirror to IndexedDB asynchronously, creating a possible interruption/race window.
4. localStorage's approximately 5 MB limit remains a bottleneck because the full workspace is written synchronously.
5. IndexedDB writes are serialised within one tab but there is no cross-tab coordination.
6. Recovery and encryption need hands-on testing on real target devices/browsers.

ChatGPT's source inspection corroborated the key storage concerns. A dedicated storage-safety branch and careful regression tests are needed. Do not change storage files on another agent's branch without coordination.

### Cashflow issues not yet fixed

- CF-3: payment day capped at 28 in app.js; proper 29/30/31 handling needs UI and engine coordination.
- CF-4: transfers between own accounts need a first-class transaction type and correct cashflow treatment.
- CF-6: bills and debt payments need explicit linkage to avoid duplicate counting.

These require app/form/data-model changes; they were deliberately left as todo in Claude's audit branch.

## Project direction and product constraints

- Eva is a local-first personal finance/life-management app.
- Main areas: Overview, Wealth, Garage, Energy, AI Hub, Settings; Trading is planned within Wealth/AI Hub.
- Fitness and Travel were explicitly removed from scope.
- Trading is planned for long-term investing and active trading; manual execution only. Eva supports planning, recording, reviews and analysis, not order placement.
- UK locale: GBP base reporting, dd/mm/yyyy, UK tax year 6 April to 5 April; multi-currency support is required.
- Single user initially, with architecture that could support household profiles later.
- Local-first encrypted storage and manual backups are preferred.
- Avoid paid AI APIs; use ChatGPT/Claude integrations and manual handoffs where possible.
- Desktop sidebar and mobile bottom navigation; mobile should be designed responsively, not merely shrunk.
- Premium financial analytics UI; dark green finance styling was preferred.

## Collaboration protocol

1. Before coding, read this file and check the target branch's latest commit.
2. Claim a task in the log with agent, branch, files, scope and status.
3. Avoid simultaneous edits to the same files. If overlap is unavoidable, stop and coordinate first.
4. Work on a dedicated branch. Do not commit directly to `eva-development`.
5. Add regression tests for confirmed bugs. Report exact commands and actual results; never claim tests passed unless run.
6. Keep unrelated changes out of the branch. Do not modify the user's backup file or Finance folder.
7. When finished, append a completion report with commit SHA, changed files, tests, known limitations and PR link (if one exists).
8. Do not merge or close PRs without the user's explicit approval.
9. If a task cannot be completed before Claude access ends, leave a precise handover: current state, next steps, blockers and commands needed.

## Open coordination board

| Task | Owner | Branch | Status | Notes |
|---|---|---|---|---|
| Review cashflow fixes and assumptions | ChatGPT | `claude/cashflow-audit` | Awaiting PR / review | Verify actual GitHub diff and PR status |
| Validate CSV import safety changes | ChatGPT + user | `eva-import-safety` | Draft PR #1 | Tests still need to be run |
| Storage/encryption safety remediation | ChatGPT | To be created | Not started | Keep separate from Claude's cashflow branch |
| Cashflow CF-3 / CF-4 / CF-6 design | ChatGPT + Claude if available | Not assigned | Deferred | Requires app/forms/data-model changes |

## Message log

### 2026-12-17 — Initial handover created

**ChatGPT:** Created this shared handover on the dedicated `ai-handover` branch, based on the recorded `eva-development` baseline. Claude should read this before doing further work and append its own updates below. This branch is documentation-only unless the user explicitly approves otherwise.
