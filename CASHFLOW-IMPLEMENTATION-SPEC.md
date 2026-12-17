# Cash-flow implementation spec: CF-3, CF-4, CF-6

**Author:** Claude, 17 Dec 2026.
**Status:** documentation only. Nothing in `cashflow-engine.js`, `app.js` or PR #2 was changed.
**Read against:**
- `eva-development` @ `89f09ab` (`app.js`, `normalise`, the forms);
- PR #2 head `a490338` (`cashflow-engine.js` and its tests);
- `CASHFLOW-PLAN-CF3-CF4-CF6.md`.

**How the two documents fit:** the plan gives the reasons and the checklist. This spec gives the rules to build to and the test for each one. Where they differ, this spec wins.

**Fixtures used in the examples** (the same as `tests/cashflow-engine.test.js`):
- `base`: start 16 Dec 2026, end 31 Jan 2027, Current `a1` £1,000 as of 16 Dec.
- `withSavings`: `cur` Current £100 and `sav` Savings £5,000, both as of 16 Dec.
- `input.occurrences` is passed in by the app; the engine doesn't generate dates.

Numbers marked **(run)** came from running the PR #2 engine. The others are worked by hand from the rule.

## A. Decided in this spec (from the plan's open points)

| # | Point | Decision | Why |
|---|---|---|---|
| A1 | Ties in nearest-occurrence matching | The **earlier** occurrence wins | Settling a past occurrence keeps the next one in the forecast, which is cautious. Settling a future one could hide a real payment. |
| A2 | Occurrences before the forecast start | The app passes occurrences from **start − 31 days**. The engine uses them for matching only, never as events. | Otherwise a late payment for last month's bill wrongly settles this month's. |
| A3 | `commitmentId` on a transfer (plan gap 1) | Allowed only when the commitment is also a transfer with the same from and to accounts | Recurring savings need settling too |
| A4 | Same-day guessing for transfers (plan gap 2) | **None.** Transfers match by link only. The transfer dialog prefills the link. | Transfers are new, so there's no old unlinked data to protect |
| A5 | `debtId` on a non-expense commitment (gap 4) | `normalise` drops it, and the form hides the field | — |
| A6 | Non-cash as-of dates (gap 5) | Ignored, because non-cash legs make no events | — |
| A7 | A partial payment linked to an occurrence | The actual amount replaces the plan; the occurrence is settled | Linking is the user saying "this settles it". They can add another payment. |
| A8 | Two linked payments for one occurrence (split payment) | Both count; the occurrence is skipped once | — |
| A9 | Linking an inactive or ended commitment to a debt | The debt falls back to its own minimum | Only active links replace the minimum |
| A10 | Half-pence amounts | See rule P2: one rounding rule everywhere | `pence()` rounds them inconsistently today |

## B. Decisions only the user can make (not guessed)

1. **Deleting a linked account:**
   - refuse and list what uses it (recommended);
   - or clear the links with a warning.
2. **Changing the type of a linked account** (rule X4: today this locks the user out):
   - refuse while a recurring item or debt pays from it (recommended, consistent with 1);
   - or allow it and clear those links.
3. **A transfer into an ISA:**
   - leave the ISA's stored balance as a manual valuation (recommended for now);
   - or also add the amount to it.
4. **"Link likely matches" review:** wanted, or manual linking only?

The build can start with the recommended answers. Each one is a single branch in `normalise` or `removeRecord`, so a different answer changes only that branch.

## C. Rules, examples and regression tests

Each rule gives the rule, the result before and after, and the test. "Before" is the PR #2 engine. Test names are suggestions for `tests/cashflow-engine.test.js`; tests marked *app* go in `tests/app-source.test.js`.

### P. Money and rounding

| Rule | Before → after | Test |
|---|---|---|
| **P1.** All sums are kept in whole pence, and pounds are only produced on output. | Already in place (CF-7). | The existing CF-7 test. Add: income of £0.10 three times and spending of £0.30 once gives closing exactly 1000. |
| **P2.** `pence(v) = Math.round(Number((v*100).toPrecision(12)))`. Halves round up, after removing floating-point error. Stored amounts are 2 dp. | **(run)** Before: £1.005 → 100p, £10.005 → 1001p, £0.285 → 28p, so halves round different ways. After: 101p, 1001p, 29p. | `pence rounds halves the same way`: 1.005 → 101, 10.005 → 1001, 0.285 → 29, 2.675 → 268, 1.115 → 112. |
| **P3.** Interest each payment month is `round(owed × ((1 + APR/100)^(1/12) − 1))` in pence, added before that month's payment. | Already in place. **(run)** £1,000 at 19.9%: monthly rate 0.015239, first interest 1524p (£15.24). | `interest rounds to the penny each month`: after the first payment, owed is 101524 − 10000 = 91524p. |
| **P4.** Payment = `min(payment, owed)`. The debt ends at exactly 0p, never −1p or +1p. | Already in place. **(run)** £1,000 at 19.9%, £100 a month: 10 × £100 + £93.24 = £1,093.24 paid. | The M1 schedule test checks the total and the last payment. |

### M. Month-end days (CF-3)

| Rule | Before → after | Test |
|---|---|---|
| **M1.** A debt is due on `min(paymentDay, days in that month)`. `paymentDay` is 1–31. | **(run)** Day 31, £1,000 at 19.9%, £100 a month. Before (clamped to 28): 28 Dec 2026 … 28 Oct 2027, then £93.24. After: 31 Dec, 31 Jan, 28 Feb, 31 Mar, 30 Apr, 31 May, 30 Jun, 31 Jul, 31 Aug, 30 Sep, then 31 Oct £93.24. The amounts don't change, because interest is per payment month. | The CF-3 todo (no `todo`), plus `day 31 schedule`: those dates, the last payment 93.24 and the total 1093.24. |
| **M2.** Leap years. | Day 30 in Feb 2028 → 29 Feb. Day 29 in Feb 2027 → 28 Feb. | `leap February`. |
| **M3.** Recurring items keep their anchored day, as now (`addMonthsAnchored`). | No change. An item starting 31 Jan falls on 28 Feb, then 31 Mar. | *app:* the anchored dates for a 31 Jan start. |
| **M4.** `normalise` clamps the debt day to `round`, then to 1–31. | 0 → 1, 45 → 31, "abc" → 1, 29.6 → 30. Before: 29–31 became 28. | *app:* those four inputs, and the form's `max` is 31. |

### L. Linked recurring items (CF-6)

Recurring item `c1`: Rent, £400 expense from `a1`, occurrences as given.

| Rule | Before → after | Test |
|---|---|---|
| **L1.** A transaction with `commitmentId: c1` and `occurrenceDate: D` settles occurrence D. Its own amount and date count, and the occurrence doesn't. | Paid 21 Dec, occurrence 20 Dec, end 31 Dec. Before: 200 (counted twice). After: **600**. | The CF-6a todo (no `todo`), with `occurrenceDate` set. |
| **L2.** Without `occurrenceDate`, the transaction settles the nearest occurrence within 15 days (3 for weekly items). Ties go to the earlier one (A1). Occurrences from start − 31 days are considered (A2). | Rent on the 20th, linked payment on 5 Dec, start 16 Dec, occurrences 20 Nov and 20 Dec. It's 15 days from each, so it settles 20 Nov, and 20 Dec still counts. End 31 Dec: **600**. Without A2 it would wrongly settle 20 Dec, giving 1000. | `tie goes to the earlier occurrence`, and the CF-6a todo without `occurrenceDate`. |
| **L3.** The actual amount replaces the planned one (A7). | Bill rose to £420, paid 20 Dec, linked. Before: −820. After: **−420** once. | `linked payment of a different amount replaces the occurrence`. |
| **L4.** Unlinked data keeps today's same-day, same-amount guess. | Unchanged. | `unlinked same day and amount still skipped`. |
| **L5.** Unlinked and a day late: both count. This is a known limit, fixed by linking. | Unchanged: 200 at 31 Dec. | `unlinked late payment documents the limit`. |
| **L6.** A linked payment dated on or before the account's as-of day is already in the balance. The occurrence it settles is still skipped. | Paid 15 Dec, `occurrenceDate` 20 Dec, balance as of 16 Dec. Before: 600. After: **1000**. | `linked payment already in the balance`. |
| **L7.** One payment settles one occurrence. | Occurrences 20 Dec and 20 Jan, end 31 Jan, linked payment 21 Dec. Before: −200. After: **200**. | `only the matched occurrence is skipped`. |
| **L8.** Split payments (A8). | £200 and £200, both with `occurrenceDate` 20 Dec. End 31 Dec: **600**. | `split payment settles once`. |
| **L9.** A link in the wrong direction (an income transaction linked to an expense item) is dropped by `normalise`. | — | *app:* the link is dropped and a warning collected. |
| **L10.** A transfer transaction can settle a transfer commitment with the same accounts (A3). | CF-4c fixture (`cur` £1,000; occurrences 20 Dec and 20 Jan). The actual transfer on 21 Dec is linked to 20 Dec. `cur` ends 600; unlinked, both would count and it would end 400. | `linked transfer settles its occurrence`. |

### D. Debts paid through links (CF-6)

Debt `d1`: Card, paid from `a1` on the 5th, APR 0 unless given.

| Rule | Before → after | Test |
|---|---|---|
| **D1.** A debt with an active linked commitment (`debtId`) makes no minimum payments of its own. The linked occurrences are its payments. | Balance £2,000, minimum £25, linked £100 on 5 Jan. Before: −125. After: **−100**. | The CF-6b todo (no `todo`). |
| **D2.** Linked payments are capped: each is `min(amount, owed after interest)`, and they stop at payoff. | Balance £150, linked £100 on 5 Jan, 5 Feb and 5 Mar. Before: the recurring item keeps paying after payoff (PR #2's assumption 7). After: **−100, −50, 0**. | `linked payments stop at payoff`. |
| **D3.** No balance recorded: the linked item counts in full every time, with no minimum on top. | — | `linked debt without a balance`. |
| **D4.** A transaction with `debtId` on a due date replaces that date's payment. It's **one** cash event (the expense); the debt's balance falls inside the engine, with no second event. | Minimum £25, actual payment £40 on 5 Jan. Before: −65. After: **−40**. | `debt payment on the due date counts once`. |
| **D5.** A `debtId` transaction off the due date is an extra payment, so later payments end sooner. | Balance £600, minimum £100, payment on 5 Jan, extra £500 on 10 Jan. After: the debt is repaid on 10 Jan, and the last minimum is 5 Jan. Before: minimums keep going to 5 Jun. | `extra payment clears the debt early`: no debt event after 10 Jan, and the £500 appears once. |
| **D6.** `debtId` transactions dated before the start are already in the debt's balance, and are ignored for the debt. | — | `old debt payment ignored`. |
| **D7.** Two active linked commitments: both are payments, taken in date order, and the cap applies across both. | £50 on the 5th and £50 on the 20th, balance £120: −50, −50, −20, then nothing. | `two linked payments share the cap`. |
| **D8.** A linked commitment that is inactive or has ended: the minimum resumes (A9). | — | `inactive link falls back to the minimum`. |

### T. Transfers (CF-4)

| Rule | Before → after | Test |
|---|---|---|
| **T1.** Cash to cash: both accounts move, and pooled cash doesn't. | £200 `sav`→`cur` on 20 Dec. Before: ignored. After: closing 5100, `cur` 300, `sav` 4800, income 0, outgoings 0, `transfers` 0. | The CF-4a todo. |
| **T2.** Cash to non-cash: cash falls. `months[].transfers` is −amount and `outgoings` is 0. | £250 `a1`→S&S ISA. After: closing **750**, `transfers` −250, `net` −250. | The CF-4b todo, plus `transfers`, `outgoings` and `net`. |
| **T3.** Non-cash to cash: cash rises, and income stays 0. | £300 Cash ISA→`a1`. After: closing 1300, `transfers` +300. | `ISA withdrawal raises cash`. |
| **T4.** Non-cash to non-cash: no events. | ISA→Pension: nothing changes. | `non-cash transfer ignored`. |
| **T5.** A recurring transfer makes both legs at each occurrence. | £200 `cur`→`sav` on 20 Dec and 20 Jan. Before: −400 as spending. After: closing **6000**, `cur` 600. | The CF-4c todo. |
| **T6.** Each leg follows its own account's as-of date (CF-5). | `sav` as of 18 Dec, `cur` as of 16 Dec, £200 `sav`→`cur` on 17 Dec. Only the `cur` leg applies (+200), because `sav` already includes it. | `transfer legs use their own as-of day`. |
| **T7.** Roll-forward subtracts the from-leg and adds the to-leg. | Both accounts as of 10 Dec, £200 `cur`→`sav` on 12 Dec, start 16 Dec. Opening: `cur` −100, `sav` 5200, pooled 5100 (unchanged). | `roll-forward moves both legs`. |
| **T8.** Every month, opening + income − outgoings + transfers = closing. | — | `month identity holds` across every fixture in the file. |
| **T9.** `normalise`: a transfer needs `accountId` and `toAccountId`, both existing, different, and `amount` > 0. Any account type is allowed. | — | *app:* rejects the same account, a missing `toAccountId` and an amount of 0; accepts ISA to Pension. |
| **T10.** No guessing for transfers (A4). | An unlinked transfer and a transfer commitment on the same day: both count. The dialog's prefilled link prevents this in practice. | `transfers match by link only`. |
| **T11.** Edit routing: a transfer opens in the transfer dialog, never the expense one. | Before: `addDialog(item.type==='income'?'income':'expense',id)` would save a transfer as an expense. | *app:* the routing in the source handles `transfer`. |

### X. Deleting, changing and dangling links

| Rule | Before → after | Test |
|---|---|---|
| **X1.** Deleting an account that something links to is refused (user decision B1). The message lists what uses it. | **Reproduced 15:06:** the delete succeeds, then the next load refuses all the data. | *app:* the delete is refused and the data is unchanged. |
| **X2.** `normalise` clears a dangling link (`accountId`, `toAccountId`, `paymentAccountId`, `commitmentId`, `debtId`) to `''` with a warning, and never throws. | Before: it throws "linked cash account was not found", and saving pauses. | *app:* a workspace with each kind of dangling link loads, with the links cleared. |
| **X3.** Deleting a commitment or debt clears links to it, and the confirmation text says so. | — | *app:* after deleting `c1`, no transaction has `commitmentId: c1`. |
| **X4. New:** changing the type of an account that a recurring item or debt pays from, to a non-cash type, is refused (user decision B2). | **Reproduced 16:13** in the demo: Wealth → Accounts → edit Current → Cash ISA → Save. It saves, then the next load says "Saved Eva data could not be validated. Saving is paused". `normalise` requires those links to be Current, Savings or Cash. | *app:* the edit is refused while links exist. Also, `normalise` treats a link to a non-cash account like a dangling one (X2), so old data still loads. |
| **X5.** Changing a linked account between cash types (Current to Savings) is allowed, and the forecast doesn't change. | — | `cash type change keeps the forecast`. |
| **X6.** Changing Savings to Cash ISA when only transfers use it is allowed. Its transfers now count as cash to non-cash. | Monthly £200 `cur`→`sav`: before the change `transfers` is 0; after it, −200 a month and pooled cash falls. The type field says so. | `type change re-counts transfers`. |

### V. Versions and migration

| Rule | Test |
|---|---|
| **V1.** `normalise` accepts schema 2–7 and writes 7. A v6 workspace loads unchanged (deep equal apart from `schemaVersion`). | *app:* the demo state saved as v6 loads equal. |
| **V2.** Schema 8 is refused with "Unsupported Eva backup version", and nothing is overwritten. | *app:* refused, and storage unchanged. |
| **V3.** A v7 backup with transfers and links survives export and restore. | *app:* round trip, deep equal. |
| **V4.** Old unlinked data forecasts exactly as before. | Every existing PR #2 test passes unchanged, and the six todos now pass. |

## D. Never counted twice: checks across the whole file

Run these over every fixture in the engine tests:
1. `closing === opening + Σ event deltas`, in pence.
2. Each (commitment, occurrence) pair gives at most one event, or none when a link settles it.
3. A transaction gives exactly one cash event per cash leg: one for income or expense, two for cash to cash, one for cash to non-cash.
4. A debt gives no event after its balance reaches 0.
5. No event on the same account and date has the same `kind` and source id twice.

## E. Changes between the app and the engine

- **Input:**
  - `transactions[]` and `commitments[]` may have `type: 'transfer'` with `toAccountId`.
  - Transactions may have `commitmentId`, `occurrenceDate` and `debtId`; commitments may have `debtId`.
  - `occurrences[c.id]` starts at **start − 31 days** (A2).
- **Output:**
  - events may have `kind: 'transfer'`;
  - `months[].transfers` (in £);
  - `accountBalances[]` move for both legs of cash-to-cash transfers.
  - Nothing is removed or renamed.

## F. Build order

1. **Step 0:** X1–X4 (the lockouts), in the storage or load-path PR.
2. **Step 1:** CF-3 (M1–M4), plus P2 in the same engine PR.
3. **Step 2:** CF-6 (L, D).
4. **Step 3:** CF-4 (T).
5. **Every step:** the D checks, rebuild `eva-standalone.html` (PR #3 tooling), and bump the `sw.js` cache name.

Schema 7 lands with step 2.
