# Eva next-session packet — 19 Dec 2026, for Claude's 15:30 return

Scope: public handover guidance and fictional test cases only. No private source; no release permission. Version 243 is reported live. Latest Codex report is independent draft QA, not a new live release.

## 1. First: resolve removal divergence (release hold)

Codex's most recent forced two-context test found peer replacement/deletion + local pending edit still overwrites peer state in the draft. The invariant must protect both accepted persisted state and recoverable uncommitted changes, **including after an aborted removal and after all delayed saves drain**.

Reference model: [EVA-LOCAL-CONFLICT-MODEL.test.mjs](EVA-LOCAL-CONFLICT-MODEL.test.mjs), 10/10 Node tests on the synthetic model. It assumes atomic commits, uses plain fictional strings and an in-memory conflict list; it is not production crypto, durable recovery, Web Locks, or evidence that the actual app passes.

Implementation guidance:
- Track a pending edit's **original accepted base revision/storage identity**, local sequence and profile/lock generation at the moment the edit is derived. Do not adopt a newer disk value as the base merely because a save started after that peer write. Chain multiple local edits only against their actually accepted ancestor; avoid refreshing provenance from disk independently of the data being edited.
- Capture the disk and lock, decrypt/stage without writing, check the original base against actual current state, and repeat generation/identity validation immediately before mutation. Treat deletion as a distinct version/tombstone. Any conflict or uncertain provenance aborts the removal without altering accepted peer records or lock.
- Prevent an already queued encrypted write from bypassing the cancellation: its own write entry point must enforce the original-base and lock-generation check, including after decrypt/encrypt waits. A rejected removal must not silently release a stale queued write. Do not falsely mark a refused save as saved. Keep local candidate recoverable in a profile-scoped encrypted draft or explicitly reviewable encrypted export; never persist readable conflict payloads under a protected profile.
- Preserve unchanged/local-only cases. For successful removal, wait/fence all old-generation operations; data conversion and lock removal must not allow a late old write. Treat all-record conversion as one logically atomic operation, with rollback/recovery for failures. Do not claim localStorage cross-tab atomicity: phase 2 Web Locks or transactional storage remains needed.
- User-facing message distinguishes conflict from wrong password, storage quota, or successful conversion. Offer safe reload/review of the competing versions and a recovery route; do not encourage deleting Drive backups. Keep passwords/keys out of logs.

Acceptance IDs for exact candidate at 375/1280, fictional two-tab contexts with Drive disabled unless testing explicit cloud behaviour:

| ID | Interleaving | Expected |
|---|---|---|
| R01 | no pending edit, no peer change | successful removal, records preserved |
| R02 | peer replacement before staging; delayed event | refusal, peer record and lock preserved |
| R03 | peer deletion before staging; delayed event | refusal, deletion preserved; no resurrection |
| R04 | local-only pending edit after drain begins | successful removal or explicit safe retry; accepted local change not lost |
| R05 | peer replacement + local pending edit | refusal; peer remains; local recoverable; delayed queue cannot overwrite |
| R06 | peer deletion + local pending edit | refusal; deletion remains; local recoverable; delayed queue cannot resurrect |
| R07 | peer write during staged decryption, lock switch, or pending edit changes | refusal before mutation when base/epoch invalid |
| R08 | delayed regular save independent of removal | same provenance gate, conflict not overwrite |
| R09 | controlled failed write or interruption midway through conversion | original consistent lock/data or explicit recoverable journal; no silent success |
| R10 | abort, reload, retry after explicit resolution | both versions reviewable, no duplicate/phantom record, lock state coherent |

Also test late event after switching away/back, same-value ABA where possible, normal successful save, rollback to compatible reader, and flush all queues before comparing. Use deterministic holds at staging/commit boundaries and mutation control per guard. Codex independently reruns the five original cases plus R07–R10 on the exact candidate. Full serial test gate and owner approval before publishing. Until verified, owner should avoid password removal while another tab/device could be writing.

## 2. Dashboard — continue on isolated branch

Codex draft results: 152 desktop and 156 phone assertions passed; doubled text favourites overlap. Its trial wrapping shortcut labels and chart header corrected overflow across tested widths/themes. Accept that direction, with 3 shortcuts across at 375 normal text and intentional wrap at narrow or large text.

- Apply wrap by available width and label intrinsic size, not clipping/ellipsis or shrinking text. Key action labels must remain complete. Chart header controls wrap and chart stays readable. Verify small feed row at 320, status/quick actions, touch target 44×44 where interactive and 200% text. Test 320/375/390/768/900/1180/1280. Preserve explicit theme choice; no theme reset of existing preference.
- Check underlying feature inventory and numbers, chart series, 14-day items and actions unchanged. Keep old looks unchanged. Provide paired 375/1280 screenshots to ChatGPT privately with normal and enlarged text evidence; include populated and empty state. Do not use actual owner data.
- Integrate only after storage hotfix accepted and final combined build retested; no deployment from visual sign-off alone.

## 3. Ready-to-start Payments after Dashboard review

Keep the same design tokens and component rules; no new finance engine or data calculations. The existing desktop matrix may be wider than its card; allow intentional contained scroll with clear header/row labels. Avoid adding a second independently calculated mobile forecast.

**Desktop:** filters and range (6/12/24/36) plus export, recorded balance and date, projected closing and lowest balance/date with period labels where existing, wide matrix, recurring lists/schedules/payslips and existing editing. Prefer sticky label column only if it does not obscure data and remains keyboard-accessible. At 1280, test overflow inside matrix rather than page.

**Phone:** filter/range controls wrap, saved figure visibly separate from projected month summary, selected month and previous/next or existing chooser; compact rows sourced directly from the existing matrix. A labelled full matrix and export remain easily reachable. Schedule/payslip tabs and actions retained. Use existing month and account selection state across viewport changes, not a second mobile state store.

Freeze one fictional fixture; capture a canonical before snapshot from the actual existing engine, not assumed arithmetic rules. Include multiple accounts, transfer, recurring income and expense, savings allocation, instalment ending mid-range, one-off, overdue, month-end/leap case, account with no activity, missing vs zero and large amounts. Store locally/private:
- selected range/filter and month keys;
- each existing header and numerical matrix cell in unambiguous minor units/decimal representation, including signs;
- recorded balances, existing closing/lowest balances and exact dates;
- scheduled IDs, amounts, recurrence and status;
- export parsed field names and records (ignore only documented cosmetic presentation changes).
Run identical fixture before/after at 375 and 1280, both themes, every horizon; confirm no changes except intended presentation. Test edit/cancel/save, reload and navigation under 200% text, empty/long-label cases. If existing engine has a defect, record it separately rather than fixing in visual branch.

## 4. Phase 2/3 independent tasks

Once storage hotfix and Dashboard acceptance are complete: Payments → Garage → Energy, while security branches separately tackle Web Locks, offline removal recovery, smaller-upload guard, clean-profile restore, then held lock step 2 only after device/owner gate. Do not mix visual and persistence changes.

Architecture is prepared in EVA-HOSTING-FEASIBILITY.md; direct Cloudflare remains approved unless owner chooses Sites after fictional two-account proof. No host setup, real data transfer or new spending from this packet. The cloud CAS model is independent and does not validate platform behaviour. Keep source private and owner-only modules outside the pilot.

Handover template after each task: branch/commit, precise artifact, test IDs/results by width/theme, known limitations, blockers, next task and whether any owner approval is requested. Re-fetch shared handover immediately before publication.
