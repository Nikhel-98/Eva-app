# Cash-flow plan: CF-3, CF-4 and CF-6

**Author:** Claude, 17 Dec 2026.
**Status:** design only, for ChatGPT to implement after PR #1 and PR #2 are merged. No code has been changed.
**Read against:**
- `eva-development` @ `89f09ab` (`app.js`);
- PR #2 head `a490338` (`cashflow-engine.js`, and the todo tests in `tests/cashflow-engine.test.js`).

Locations below are given as text to search for in the baseline `app.js`, because each of its lines holds many functions.

## 0. Before CF-4: deleting a linked account breaks loading (existing bug)

**What happens:**
- `removeRecord('account', id)` removes the account. It does not clear `commitments[].accountId`, `debts[].paymentAccountId`, `transactions[].accountId` or `savingsGoals[].accountId` that point to it.
- `normalise` then throws "Recurring commitment N: linked cash account was not found" (and the same for debts).
- `normalise` runs on every load from localStorage and IndexedDB, on backup restore and on the cross-tab `storage` event.
- So deleting an account that a recurring item or debt pays from leaves data Eva refuses to load or restore.

This was found by reading the code; it has not been reproduced in a browser yet.

**Fix (small, two parts):**
1. `removeRecord('account')`: if anything links to the account, refuse and list what does ("Rent and Card payment use this account; change or delete them first"). This is simpler and safer than clearing links silently.
2. `normalise`: turn a dangling link into `''` and collect a warning, instead of throwing. Dropping one link must not cost the whole workspace.

**Coordinate with `chatgpt/storage-safety`:** part 2 is in the load path. CF-4 adds `toAccountId` and CF-6 adds `commitmentId` and `debtId`, so all of them need the same treatment.

## 1. Order of work (smallest safe sequence)

Each step is its own branch and PR. Merge PR #1 and PR #2 first.

| Step | What | Size | Why this order |
|---|---|---|---|
| 0 | Linked-account delete fix (above) | ~10 lines | CF-4 and CF-6 add more links |
| 1 | CF-3, payment days 1–31 | ~6 lines | No new fields, no migration |
| 2 | CF-6, explicit links | new optional fields, engine and 3 form fields | Additive; no new transaction type, so no list or rendering changes |
| 3 | CF-4, transfers | new `type:'transfer'`, engine, 1 new dialog, list rendering, edit routing | Touches every place that assumes "not income means expense" |

**One schema bump for steps 2 and 3:** `schemaVersion` 6 → 7, and accept 2–7 in `normalise`. If they ship in separate releases, bump at step 2 and add `transfer` under the same 7. Every new field is optional, so a v6 workspace loads unchanged.

## 2. CF-3: payment days 1–31

**Today:**
- Recurring items already handle the 29th to 31st. `addMonthsAnchored` keeps the start date's day and uses the month's last day when the month is shorter: 31 Jan, 28 Feb, 31 Mar.
- Only debts are limited to 28:
  - `normalise`, at "d.paymentDay=Math.max(1,Math.min(28": it clamps the day to 28.
  - The debt form, "Payment day of month (1–28)", with `max:name==='paymentDay'?28`.
  - The engine (PR #2 line 66), `Math.min(28,...)`. It builds the due date as `YYYY-MM-DD` from the day, so a 31 would make 2027-02-31.

**Data:** `debts[].paymentDay` is a whole number from 1 to 31. No new field and no migration: values of 1–28 stay valid.

**Rule:** the due day is `min(paymentDay, last day of that month)`. So 31 gives 31 Jan, 28 Feb (29 Feb in 2028), 31 Mar and 30 Apr.

**Changes:**
- `normalise`: clamp to `Math.min(31,...)`.
- Form: label "Payment day of month (1–31; short months use their last day)", `max` 31.
- Engine: clamp to 31, and `due = iso(new Date(y, m, Math.min(day, daysInMonth(y, m)), 12))`.

**Tests:**
1. The existing CF-3 todo: day 31 gives nothing on 28 Jan, −100 on 31 Jan and −100 on 28 Feb 2027. Remove the `todo`.
2. Day 31 over Jan to Apr 2027: due dates 31 Jan, 28 Feb, 31 Mar, 30 Apr.
3. Day 30 in Feb 2028 (a leap year): 29 Feb. Day 29 in Feb 2027: 28 Feb.
4. Day 31 with a balance of 150 and a payment of 100: −100 on 31 Jan, −50 on 28 Feb, then nothing. CF-2 payoff still works.
5. App source test: the debt form's max is 31 and `normalise` clamps to 31. Input 0 becomes 1, 45 becomes 31, "abc" becomes 1.

## 3. CF-6: explicit links (no double counting)

**Today, matching is a guess:**
- A recurring item is skipped on a date only if a transaction has the same date, type, account and amount (engine line 56).
- A debt's payment is skipped only if a recurring expense or transaction on its payment account has the same date and amount (lines 77–78).
- So a bill paid a day late, or for a different amount, is counted twice. So is a card paid by a £100 recurring payment when the minimum is £25.

**New optional fields:**

| Record | Field | Meaning |
|---|---|---|
| transaction (income or expense) | `commitmentId` | This transaction is a payment of that recurring item. |
| transaction | `occurrenceDate` | The due date it settles (YYYY-MM-DD). Set by the form; optional in data. |
| transaction (expense) | `debtId` | This is a payment to that debt. |
| commitment (expense) | `debtId` | This recurring payment pays that debt. |

**Engine rules:**

1. **Recurring items.** Occurrence D of item C is skipped when a transaction has `commitmentId === C.id` and either:
   - `occurrenceDate === D`; or
   - it has no `occurrenceDate`, and D is C's occurrence nearest the transaction date within 15 days. A weekly item uses 3 days.

   The transaction's own amount and date count: the actual replaces the plan.

   The old same-day, same-amount guess stays only for transactions without `commitmentId`, so existing data behaves as it does now.
2. **A debt paid by a linked recurring item.** A debt with at least one active commitment where `debtId === d.id` gets no minimum-payment events of its own. The linked item's occurrences are its payments. The engine handles them in the debt loop, not the commitment loop:
   - add interest on each payment (the CF-2 rule);
   - pay `min(amount, owed)`;
   - stop once the debt is repaid.

   This answers PR #2's assumption 7: linked payments now stop at payoff. A debt with no balance recorded counts the linked item's full amount every time.
3. **Transactions with `debtId` inside the forecast.**
   - They count as an expense, as now.
   - They also reduce what's owed on their date.
   - On a due date, one replaces that date's minimum payment, replacing today's `matchedTx` guess.
   - Off a due date, it's an extra payment, so later payments end sooner.

   Transactions dated before the start are already in the debt's balance and are ignored for the debt.
4. **Dangling links** (the record was deleted) are treated as no link and never cause an error.

**Forms (`app.js` `configs`):**
- Income and expense dialogs: "Payment of recurring item (optional)", a select of active commitments with the same direction. When one is chosen, fill `occurrenceDate` with its occurrence nearest the transaction date.
- Expense dialog: "Payment towards a debt (optional)", a select of debts.
- Commitment dialog, expense only: "Pays debt (optional)", a select of debts. Suggest the debt's payment account as the item's account.
- Debts list: "Paid by: Card payment, £100 monthly" when linked.
- `removeRecord('commitment' | 'debt')`: clear `commitmentId` and `debtId` that point to it, and say so in the confirm text.

**Migration (suggest, never apply silently):**
- A v6 workspace gets no links. Its forecast is unchanged, because the old guesses still apply to unlinked data.
- Offer a one-time "Link likely matches" review. Each line is ticked only by the user.
  - Debts: an active expense commitment on the debt's payment account whose amount equals `minPayment` and whose day equals `paymentDay`.
  - Transactions: same account and direction as a commitment, amount within 10%, and date within 3 days of an occurrence in the last 60 days.

**Tests:**
1. The CF-6a todo: rent due on the 20th, paid on the 21st and linked: closing 600. Remove the `todo`.
2. The CF-6b todo: a card with a £25 minimum, paid by a linked £100 recurring item: −100 once on 5 Jan. Remove the `todo`.
3. Linked with `occurrenceDate: '2026-12-20'` but paid 15 Dec, before the balance date of 16 Dec: no event on the 20th, closing 1000.
4. Linked, but the bill rose to £420: −420 once, and the occurrence is skipped.
5. Unlinked, same day and amount: still skipped (the old guess is kept).
6. Unlinked and a day late: both count. This is a known limit, fixed by linking, and the test documents it.
7. Two occurrences in range and one linked payment: only that occurrence is skipped.
8. A debt with a balance of 150 paid by a linked £100 monthly item: −100, then −50, then nothing.
9. A debt with no balance, paid by a linked item: the full amount every month, and no minimum on top.
10. A transaction with `debtId` on the due date replaces the minimum. A £500 one off the due date means the debt clears earlier: check the last payment date.
11. A `commitmentId` or `debtId` pointing at a deleted record: counted as unlinked, with no error.

## 4. CF-4: transfers between your own accounts (ISA transfers and regular saving)

**Today:**
- `normalise` allows only `income` and `expense` for transactions and commitments, so a transfer has to be entered as an expense.
- A regular saving to an ISA is subtracted like spending and counted in outgoings.
- Neither account's balance in the forecast reflects it.
- Cash accounts are `Current`, `Savings` and `Cash`. Cash ISA, LISA, Stocks & Shares ISA, Investment, Pension and Property are outside the cash pool.

**Data:**

| Record | Field | Rule |
|---|---|---|
| transaction | `type: 'transfer'` | `amount` > 0 |
| transaction | `accountId` | from: any account |
| transaction | `toAccountId` | to: any account, not the same as `accountId` |
| commitment | `type: 'transfer'`, `accountId`, `toAccountId` | Same rules; for regular savings |

Both accounts must exist; `normalise` rejects a transfer to the same account. Category defaults to "Transfer".

**Engine:**
- **Legs.** A transfer is two legs: minus `amount` on `accountId` and plus `amount` on `toAccountId`. Only legs on cash accounts become events. So:
  - cash to cash: each account moves, pooled cash doesn't;
  - cash to ISA: cash falls;
  - ISA to cash: cash rises.
- **As-of dates.** Each leg passes through `add()` with its own account, so CF-5's per-account as-of rule applies to each leg separately.
- **Roll-forward** (between an account's as-of day and the start): subtract the from-leg and add the to-leg.
- **Commitments of type transfer** make the same two legs at each occurrence (this fixes CF-4c).
- **Events** have `kind: 'transfer'`.
- **Monthly figures:**
  - `income` and `outgoings` leave out transfer events (the CF-4a test expects 0 and 0).
  - New `months[].transfers` is the net cash moved to or from non-cash accounts. A month with a £250 ISA saving gives −250.
  - `net` = `income − outgoings + transfers`, so it still equals the month's closing minus opening. Without transfers it is unchanged.
- **ISAs.** The engine doesn't track ISA subscriptions. Totalling transfers into ISA or LISA accounts per tax year (6 April to 5 April) against the allowance is a separate, later feature. It should show facts, not advice.

**`app.js` changes: every place that treats "not income" as expense.**

| Where (search for) | Today | Change |
|---|---|---|
| `normalise`: "type must be income or expense" (transactions and commitments) | throws on `transfer` | allow it; check `toAccountId` |
| `normalise`: `cashAccountIds` check on `c.accountId` | from-account must be a cash account | transfers: both accounts must exist, of any type |
| Edit routing: `addDialog(item.type==='income'?'income':'expense',id)` | **a transfer would open in the expense form and save as an expense (corrupts data)** | send `transfer` to the transfer dialog |
| Overview activity: `x.type==='income'?'↗':'⌁'` and the `+`/`−` sign | shown as spending | ⇄ icon, no sign, "Current → Savings" |
| Transactions table: `x.type==='income'?'Income':'Expense'` | "Expense" | "Transfer" with both account names |
| Recurring list: `c.type==='income'?'+':'−'` | shown as spending | "→ Cash ISA" |
| `spentThisMonth`, `incomeThisMonth`, budgets and the Ask summary filter on `'expense'` or `'income'` | | no change: transfers are already left out |
| Import preview `t.type==='income'?'positive':'negative'` | | no change: imports stay income or expense for now |

**New dialog `transfer`:** date, description, amount, "From account", "To account", category "Transfer". Add a "Record transfer" button beside "Record income" and "Record expense".

**Commitment dialog:** Direction gets a third option, "Transfer between my accounts". "To account" appears only for a transfer.

**Account delete:** count `toAccountId` as a link (see section 0).

**Imports (after PR #1):** a bank export lists a transfer as money out of one account and money into the other. Later, add "Mark as transfer":
- change an imported expense to a transfer;
- pick the other account;
- offer to delete the matching income row on that account (same amount, within 3 days), so it isn't counted twice.

It's a suggestion, never automatic. Not part of CF-4 itself.

**Non-cash balances:** recording a transfer into an ISA doesn't change the ISA account's stored value; those stay manual valuations. Later the dialog could offer "Also add £X to Cash ISA's balance" as a tick box.

**Tests:**
1. The CF-4a todo: £200 Savings to Current: closing 5100, Current 300, Savings 4800, income 0, outgoings 0. Remove the `todo`.
2. The CF-4b todo: £250 Current to S&S ISA: closing 750. Also check `months[0].transfers === -250`, `outgoings === 0` and `net === -250`.
3. The CF-4c todo: a recurring £200 Current to Savings: closing 6000, Current 600. Remove the `todo`.
4. Cash ISA to Current (a withdrawal): cash rises, and income stays 0.
5. Different as-of days: Savings as of 18 Dec, Current as of 16 Dec, a transfer on 17 Dec from Savings to Current. Only the Current leg (+) applies, because Savings already includes it.
6. Roll-forward: a transfer between the as-of day and the start moves both opening balances.
7. Per-account lowest (CF-1): a transfer out of Current that takes it overdrawn shows Current's low, while pooled cash stays positive.
8. Unknown or non-cash accounts on both legs (ISA to ISA): no events, nothing changes.
9. App source tests:
   - `normalise` rejects a transfer to the same account, a missing `toAccountId` and an amount ≤ 0;
   - edit routing opens a transfer in the transfer dialog;
   - spending this month and budgets ignore transfers.
10. Migration: a v6 backup loads in v7 with every record unchanged (deep equal apart from `schemaVersion`). A v7 backup with transfers round-trips through export and restore. `schemaVersion` 8 is rejected.

## 5. Migration and compatibility (all three)

- Only additive, optional fields. No stored value is rewritten; CF-3 widens the debt day range and doesn't change existing days.
- v6 to v7 happens in memory in `normalise`. Storage format, IndexedDB, the localStorage journal, encryption and backups are unchanged, so it doesn't overlap `chatgpt/storage-safety` apart from section 0.
- An older Eva (v6) opening a v7 backup refuses it with "Unsupported Eva backup version". That is the intended, clear failure.
- Before the first save as v7, recommend that the storage branch keeps one automatic copy of the v6 data. ChatGPT's storage work decides how.
- Release: rebuild `eva-standalone.html` and bump the `sw.js` cache name, as noted for PR #2.

## 6. Questions for the user before building

1. Linked-account delete (section 0): refuse and list the links (recommended), or clear them with a warning?
2. Should a transfer into an ISA also update the ISA account's balance, or keep ISA balances as manual valuations only (recommended for now)?
3. Is "Link likely matches" wanted at all, or only manual linking?
