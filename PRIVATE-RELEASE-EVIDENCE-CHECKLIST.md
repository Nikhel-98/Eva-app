# Private Eva v242 — release evidence checklist

Prepared by ChatGPT, 19 Dec 2026. Applies to the private old-app baseline, **not** the frozen public Eva 1.1.
This checklist contains fictional scenarios, not private source, data or screenshots. It is a proposed verification procedure; none of its unchecked scenarios is claimed to pass.

## A. Record the evidence, then decide

Record one row per exact candidate build in the private release notes. Do not join results from different commits into a single green status.

| Item | Evidence required | Result |
|---|---|---|
| Exact release identity | Commit, edition, About version, build artifact fingerprint | Not yet recorded here |
| Full suites | Serial desktop and phone runs, totals, failures, skipped cases | Pending combined-candidate results |
| Lock reader | Legacy record read/write/reopen, v2 read, wrong password vs damaged lock | Pending candidate confirmation |
| Two tabs and Drive | Late-write test and offline removal/restart test, plus existing suites | Pending new edge cases |
| Recovery drill | Restore separately, compare source records and calculations | Pending |
| Mobile | Payments, Garage, Energy, Dashboard navigation and export | Pending |
| Publication | Explicit owner approval identifying artifact/version | Not authorised |

A failure or skipped safety-critical test is not a pass. A scope decision to defer a feature must not be represented as a passing test.

## B. Restore drill — do BEFORE approval

Use a separate disposable test browser/profile and isolated fictional backup destination. Do not clear or experiment on the owner's browser profile or real Drive.

1. On the current-version test build, seed representative fictional records in all used modules, including linked records and historical dates. Record counts, stable IDs, all monetary values in minor units, meaningful date fields, ordering where significant, and selected calculated totals. Save and reopen; take an export. Keep an immutable copy of the export outside the browser.
2. Restore the export to a second clean test profile on the candidate. Compare every preserved record and declared settings against the baseline. Verify the app can reopen the restored profile after a normal save. Check cross-links resolve and optional/empty collections do not turn into invented defaults.
3. Repeat with a legacy password-protected profile using a test-only password. Correct password opens; incorrect password changes no stored bytes; a corrupted wrapped key is distinguishable from an incorrect password. Verify the candidate reader-only format still opens on the previous build.
4. Try a malformed/truncated backup, wrong backup password, incompatible/newer format, cancellation halfway through selection, and simulated failure during a restore write. The original good data must remain readable; failure must not be reported as successful. Preserve recovery copies where supported.
5. Re-run relevant sync/restore tests with a mocked or isolated backup destination. Where local and remote differ, keep both copies until a choice is made; never use zero records, newest timestamp, or file size as a sole reason to silently overwrite.
6. Capture privately: test version, test IDs, counts/deltas, result, and any redacted error messages. Delete only the disposable test profile after recording evidence, never the real profile or backup.

## C. Garage and Energy — differential regression pack

Baseline the **same** fictional workspace before the phone layout changes. Assertions compare the existing computation's result and exported values rather than imposing new business rules. When a display rounds a value, compare the underlying value or export as well.

| ID | Scenario | Compare before/after |
|---|---|---|
| G01 | Two vehicles with distinct maintenance, insurance and recurring costs | Correct association, total and filtered totals; no cross-vehicle leakage |
| G02 | Insurance covers renewal across a year boundary, a dated service and a one-off cost | Existing renewal/next-due dates, annual/monthly cost and history |
| G03 | Add/edit/cancel a vehicle cost and refresh | Exactly the intended record changes; totals and list match; cancel changes nothing |
| G04 | Long name, zero-cost entry, no vehicles and large valid value | Clear empty and populated state; controls and figures remain reachable |
| G05 | Dashboard → Garage → edit → back; switch vehicle filter | Selection/route stays coherent; no hidden records or duplicate writes |
| E01 | Fixture containing generation, import, export and battery flows where supported | Same existing energy totals, units, date range and labels |
| E02 | Two tariff periods with a boundary date; zero or missing readings | Tariff association, cost calculations and distinction between zero and missing |
| E03 | Day/month/year views or equivalent available ranges; month/year transition | Same aggregation results, dates and selected range |
| E04 | Edit a fictional reading, then cancel another edit and refresh | Expected one-record difference; no phantom writes or duplicate summaries |
| E05 | Negative export/credit representation if supported, decimal values, long labels | Sign convention, precision, totals and export unchanged |
| X01 | Change viewport and theme; export same selected view | Numeric values, field identities and ordering unchanged unless explicitly approved |
| X02 | One tap from Dashboard, then return | Correct screen opens, controls not clipped; favourites configuration persists |

Run at 375 and 1280 CSS pixels minimum, add 320/390/768 if available; allow intentional inner table scrolling, not clipped screen controls. Check both themes currently supported; do not gate security publication on a new theme. Preserve the desktop view and existing feature access. Report screenshots only on the private side.

## D. Release choice (owner decides)

- **Full v242 candidate**: choose only after combined candidate suites, restore drill, security re-review and the relevant safety blockers are resolved. Freeze that exact artifact; no last-minute untested edits.
- **Reader-only fallback**: if combined candidate is not ready, use the separately tested compatible reader, with documented legacy rollback and owner approval. The already prepared stronger-lock migration remains disabled.
- **Hold**: if even the reader cannot be validated or backup recovery is uncertain, retain 241. Continue testing privately. No pressure to ship for a calendar target.

After explicit approval of the identified artifact, use the existing private publication route. Verify the served version on each actual app/device/tab. Keep the old build and recoverable backup; if observations differ from the tested result, stop and use the pre-validated compatible rollback path. Do not assume the rollback remains compatible after step 2.

## E. Step 2 is a separate change

Only after every app tab on every device has been reopened on the step-1 compatible reader, checked via About, and the owner gives fresh approval. Confirm legacy and stronger lock formats can be distinguished, no key or record unexpectedly changes during conversion, interrupted conversion preserves a recoverable state, and a sync/restore round-trip works. Do not roll back to a reader unable to read a stronger lock.

**Current status:** checklist prepared, not executed by ChatGPT. No changes to code, live version, user data or progress percentage.
