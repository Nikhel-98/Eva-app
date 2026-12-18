# Eva 1.1 (commit b29beaf) against the old app: gap report

Read-only planning report, 18 Dec 2026. Sources: old app `Finance/src/assistant.html` (banner comments), `docs/review-guide.md`,
`docs/backup-schema.md`, `docs/backups.md`, `README.md`, `AGENTS.md`; Eva `app.js`, `index.html`, `README.md`, `csv-import.js`
at b29beaf. No personal data was opened or is quoted: features and formats only. "Old" below means the old app.

## 1. Summary

- **Can the owner use Eva like the old app tomorrow? No, not as a full replacement.** Eva is a small manual tracker (about 480
  long lines in `app.js`): accounts, activity, budgets, debts, recurring items, a 6-month cash-flow forecast, savings goals,
  manual holdings, vehicles, costs, reminders, meter readings, bills, and manual AI briefings. The old app is around 34,000
  lines with live feeds, payslips, pensions, Drive sync and much more.
- **Most that can honestly be done by tomorrow:** use Eva for accounts, activity, budgets, debts and a few Garage and Energy
  records, with fictional or newly typed data, while the old app stays the master. Real data in Eva is blocked by the owner's
  own rule (no real data until storage and restore pass an independent review) and by there being no importer.
- **Gaps that matter most for daily use:**
  1. **No way to bring the old data across.** The old backup (`assistant-backup`, three stores) and Eva's workspace share no format;
     Eva's restore (`normalise()`) refuses anything that is not an Eva workspace. An importer is the first job.
  2. **No live data.** The old app's feeds (SolaX, Octopus/Bright meters, Monzo, share prices, Tesla, bins, Nest) and Drive sync
     do not exist in Eva; everything is typed. Daily "what happened to my money" becomes CSV import and typing.
  3. **No payslip/income, pension or investment-detail depth.** Old has monthly payslips with lines, student loan, tax code,
     State Pension, pension forecasts, broker ledger, per-holding prices. Eva has one value and a valuation history per holding.
  4. **Garage is thin.** Old has charging log, service intervals, insurance quotes, MOT/tax dates, TCO, depreciation. Eva has
     vehicle details, a cost list and reminders.
  5. **No "what needs attention" dashboard, search, Ask Claude, profiles or phone-ready layout parity** (Eva's table-to-cards on
     phone landed in 1.1 A10/A13; real-phone checks are still outstanding per its README).
- **Fitness is deliberately out of Eva** ("Fitness and Travel remain excluded"). If the owner still wants Fitness, the old app
  stays for it.

## 2. Feature table

Old column: yes / owner-only (inside `/*PERSONAL-CODE-BEGIN*/` regions, named by feature only). Eva column: yes / partly / no.

| Area | Old | Eva | Notes |
|---|---|---|---|
| **Dashboard** | yes (`Shell: top bar, Home`, `What needs attention`, `Recent activity and what is coming up`, `Dashboard charts`, `Search`, `Menu`) | partly | Eva Overview shows stat cards, tasks and net-worth chart (needs 2+ manual snapshots). No attention list, search, hide/reorder or counts. |
| Accounts | yes (`Account form`, `Update every balance in one pass`, drag-to-reorder, closed accounts, currency, AER/APR, history per account) | partly | Eva: name, provider, type, balance, balance date. No history per account, no reorder, no closed flag, no currency, no multi-balance update. |
| Transactions / statements | yes (`Statement import`, `Past balances and spending, from bank statements`, `Spending anomalies`, payee rules, own payees, custom categories) | partly | Eva: income/expense/transfer records, CSV import with column mapping and review (`csv-import.js`), CSV export. No payee rules, anomalies, statements log, bank feed (Monzo). |
| Budgets | yes (`budgets` map, per category) | yes | Eva: category + monthly limit, progress bars, "outside any budget". |
| Recurring payments | yes (`Recurring entries`, `Recurrence engine`, overrides per month, skip dates, custom intervals, history, calendar, `Committed each month`, `This month`) | partly | Eva `commitments`: weekly/fortnightly/monthly/quarterly/annually, start/end, active, link to account/debt, settle via transaction. No overrides, skipped dates, custom interval, history. |
| Forecast / plan | yes (`Balance forecast`, `The next 12 months`, `The plan in numbers`, `Outlook, debt review, alerts`) | partly | Eva `cashflow-engine.js`: daily projection, 6 months. Less depth. |
| Debts | yes (debts are accounts of type creditcard/credit/debt with APR, minimum, 0% deal dates; `Debts: when each clears`, `Debt payoff planner` snowball/avalanche) | partly | Eva debts: balance, APR, monthly payment, payment day, account; per-debt payoff estimate. No planner, no 0% deal end, no snowball/avalanche (Eva deliberately gives no repayment advice). |
| Savings goals | yes (`Savings goals`: target, date, linked account, savings challenges) | partly | Eva: target, current, date, account label, dated contributions (tracking only). No challenges, no live balance link. |
| Investments / holdings | yes (`Investments`, `Live prices via a Google Sheet`, `Growth, spread`, `Holdings`, `Broker records`, `Platforms card`) | partly | Eva holding = one value + valuation history + tax-year contribution. No units, avg cost, ticker, price feed, dividends, ledger, broker feed. |
| Trading, "Claude's pot" | owner-only (and the Trading desk is a separate app, `src/trading.html`) | no | Out of scope by owner decision (trading deferred in Eva). |
| Pensions | yes (`Pensions`, `State Pension`, `Pension chart`, pension settings) | partly | Eva: a holding of wrapper "Workplace pension" with valuations. No forecast, State Pension, drawdown ages. Armed Forces pension is owner-only: no. |
| Payslips / income / tax | yes (`Income`: monthly `income.months` with lines, tax, NI, student loan, pension, tax code; `Summary`, `Month by month`, `Pay lines`, suggestions) | no | Eva has only an "Income" transaction type. Biggest missing Wealth block. |
| Claims, allowances, attendance | owner-only | no | Excluded from Eva by design (friends/shared hard rule 2). |
| Net worth history | yes (`Net worth over time`, `netWorthHistory`, `portfolioHistory`) | partly | Eva: manual snapshots (assets, debts, net worth). No auto daily record. |
| Reminders / contracts / documents / who to call / todos / vouchers / receipts / subscriptions | yes (`Reminders`, `Contracts`, `Documents`, `Who to call`, `To do`, `Gift cards, vouchers`, `Receipts`, `Subscriptions`, `weekly review`) | partly | Eva has vehicle reminders and a tasks list on Overview only. No contracts, documents, vouchers, receipts, subscriptions finder. |
| Home buying / Lifetime ISA | yes (`homeBuying`, LISA year tracking) | partly | Eva has a "LISA" account type and nothing more. |
| **Garage**: cars | yes (`Car details`, `Car templates`, `At a glance`, `Tesla`, `Compare cars`) | partly | Eva vehicle: make, name, reg, year, odometer, value, annual insurance, MOT date, service date, notes. Multi-car OK. |
| Garage costs | yes (`Costs: one entry point over four stores`, `Where the money goes`, `Month by month`, CSV handoff, `Total cost of ownership`) | partly | Eva cost list by category with mileage; no TCO, filters, period tools. Home-charging and bank-derived costs are not offered. |
| Charging | yes (`Charge calculator`, networks, rates, efficiency, `Home charging from the meter`) | no | Missing. |
| Service, MOT, tax, warranties, tyres, lease/HP | yes (`Service intervals`, `Warranties`, `Lease and HP`, `Official checks`, `Tyres`) | partly | Eva: MOT/service dates and generic reminders only. |
| Insurance | yes (`Insurance`, `Insurance quotes`, `Answers for insurers`, `Insurance tab`, linked to payment) | no | Eva: annual insurance figure only. The owner's renewal kit lives in the old app. |
| Valuation, depreciation, selling | yes | no | Eva keeps one estimated value. |
| **Energy** | yes | partly | Eva: meter readings (import/export/solar), tariff rate/export/standing charge, bills, usage and cost estimate. |
| Live feeds (SolaX, Octopus, Bright, battery levelise, Nest, bins, FiT claims) | yes (`feeds/assistant-feeds.gs`; `SolaX`, `Meter readings: Octopus and Bright`, `Home battery`, `Feed-in Tariff claims`, `Heating: Nest`, `Bin days`) | no | Eva README: "No ... energy supplier ... is connected." Manual readings only. |
| Tariff history, multiple tariffs | yes (`finance.energy.tariffs[]`) | no | Eva has one flat set of rates. |
| **Fitness** | yes (bleep, run, throws, plans, activities; Army kit/roadmap owner-only) | no | Excluded from Eva on purpose. |
| AI features | yes (`Ask Claude`, briefings, memory, weekly review) | partly | Eva AI Hub: reviewed copy-paste briefings for Muse and ChatGPT; no live model, no tools. |
| Drive sync | yes (`Shared: Google Drive sync`) | no | Eva is browser-only. Backup is a manual JSON file. |
| Encryption | yes (`Encryption at rest`, `Vault`) | yes | Eva: optional AES-256-GCM vault, PBKDF2 600,000 rounds. |
| Backups | yes (`checkedBackupText`, checksum, counts, restore drill) | partly | Eva: plain or encrypted JSON export, restore with confirm, IndexedDB + localStorage journal, recovery copies, conflict choice. No checksum or counts in the file. |
| Profiles (multi-user) | yes (`Multi-user profiles`) | no | Eva has one workspace. |
| Phone layout | yes (`Layout: ... phone layout`, tested at 375 px) | partly | Eva 1.1 stacks tables as cards at 375 px; not yet tested on a real phone per README. |
| Themes, features on/off, setup guide | yes | partly | Eva: dark/light only. |

## 3. Moving data across

### 3.1 The two file formats

**Old backup** (`buildFullBackup()` at `src/assistant.html` ~L24985, schema in `docs/backup-schema.md`): one JSON object:
`format: "assistant-backup"`, `schema: 1`, `exportedAt`, `profile`, `appVersion`, `storeSchema: 1`, `counts`, `entities`,
`checksum {algorithm "SHA-256", of "data", value}` (of `JSON.stringify(data)`), `deviceSettings`, `diagnostics`, and
`data: { car, finance, fitness }` (three stores, each with `schemaVersion`). Money is a plain number of pounds, dates are
`YYYY-MM-DD`, months `YYYY-MM`, ids are strings (`c...` or `eg-...` for examples).

**Eva export** (`exportBackup()`, `app.js` ~L395): the workspace state itself, `JSON.stringify(state, null, 2)`, file
`eva-backup-YYYY-MM-DD.json`; no wrapper, no checksum. `normalise()` (`app.js` L74-124) accepts `schemaVersion` 2 to 7 and
writes 7 (`appVersion` '1.0.1'). It throws if `accounts, debts, transactions, budgets, vehicles, garageCosts, reminders, tasks,
captures` are not arrays; it defaults `commitments, netWorthSnapshots, savingsGoals, holdings` to `[]`. It also demands:
real `YYYY-MM-DD` dates (`validDate`), unique non-empty ids per list, non-negative amounts (except account balance),
transaction `type` in income/expense/transfer, commitment `frequency` in Weekly/Fortnightly/Monthly/Quarterly/Annually and a
`startDate`. Bad links (account/debt not found, non-cash account) are cleared with a warning, not refused. A plain-JSON
file written by an importer therefore restores through Eva's own Settings restore with no code change in Eva.

### 3.2 Field mapping, record by record

Eva fields come from the form configs in `app.js` (`configs`, ~L326-345) and the seed state (~L24-70).

**Accounts** (old `finance.accounts[]` -> Eva `accounts[]`)

| Old | Eva | Notes |
|---|---|---|
| `id` | `id` | keep; must be unique, needed for links |
| `name` | `name` | |
| `bank` | `institution` | free text in Eva |
| `type` current/savings | `type` Current / Savings | Eva cash types are only Current, Savings, Cash |
| `type` asset | `type` Property / Investment / Other asset / Cash ISA / LISA / Stocks & Shares ISA / Pension | old asset has no sub-type, so the importer needs a rule or a choice |
| `type` creditcard / credit / debt | **debts[]**, not accounts | see Debts |
| `balance` | `balance` | |
| `lastUpdated` | `balanceAsOfDate` | |
| `closed`, `closedOn`, `currency`, `aer`, `apr`, `history[]`, `checkEvery`, `rolledTo`, `scheduledSince`, LISA fields | no home | closed accounts: skip or record in a note; `history[]` could seed `netWorthSnapshots` only in aggregate |

**Debts** (old accounts of type `creditcard`, `credit`, `debt`; stored positive) -> Eva `debts[]`

| Old | Eva | Notes |
|---|---|---|
| `id`, `name` | `id`, `name` | |
| `type` creditcard / credit / debt | `type` Credit card / Credit card (balance transfer has no value) / Personal loan | map by rule; Eva list: Mortgage, Credit card, Personal loan, Vehicle finance, Student loan, Other |
| `balance` (positive) | `balance` (positive) | both positive, no sign flip; Eva rejects negative |
| `apr` | `apr` | percent in both |
| `minPayment` (or `minPct`) | `minPayment` | `minPct` (a percentage) needs a figure computed from balance, and is a suggestion to confirm |
| payment day (from linked `recurring[]`) | `paymentDay`, `paymentAccountId` | derive from the payment's `startDate` and `fromAccountId` |
| `btStartDate`, `btDurationMonths`, `loanStartDate`, `loanDurationMonths`, `creditLimit`, `paysInFull` | no home | 0% deal end date is lost |

**Transactions** (`finance.transactions[]`: `a`, `acc`, `c`, `d`, `id`, `n`, `reviewed`, `t`) -> Eva `transactions[]`

| Old | Eva | Notes |
|---|---|---|
| `d` | `date` | already `YYYY-MM-DD` |
| `n` | `description` | |
| `a` signed (negative = out) | `amount` positive + `type` | `a < 0` -> `expense`, `a > 0` -> `income`; Eva rejects negative amounts. Transfers between own accounts cannot be told apart by sign alone |
| `acc` | `accountId` | must exist in Eva accounts; if it points at a debt, Eva needs the debt id in `debtId` and `accountId` blank |
| `c` | `category` | old category names differ from Eva's list (Housing, Groceries, Utilities, Transport, Eating out, Insurance, Subscriptions, Shopping, Health, Other); Eva budgets match by category text, so unmapped names fall "outside any budget" |
| `t`, `reviewed`, `id` | `id` only | `t` meaning to be confirmed against the code before mapping |

Old `statements[]` (import log) has no home.

**Budgets** (`finance.budgets`: an object keyed by category, per `docs/backup-schema.md`) -> Eva `budgets[] {id, category, limit}`.
The old value may be a number or an object; confirm before coding. Generate ids.

**Recurring payments** (`finance.recurring[]`) -> Eva `commitments[]`

| Old | Eva | Notes |
|---|---|---|
| `name` | `name` | |
| `category` income / expense / transfer | `type` | direction |
| `tag` | `category` | Eva category is free text |
| `amount` (positive) | `amount` | |
| `frequency` once / weekly / monthly / annually / custom | `frequency` Weekly / Monthly / Annually; `Fortnightly` = custom 14 days; Quarterly = custom 3 months; once has no equivalent | `once` can become a dated transaction or reminder instead |
| `startDate`, `endDate` | `startDate`, `endDate` | Eva requires `startDate`; `endDate` must not be earlier |
| `fromAccountId`, `toAccountId` | `accountId`, `toAccountId` | for income, the old destination is the Eva `accountId` ("affects account"); a `toAccountId` that is a debt becomes `debtId` on an expense |
| `overrides`, `skippedDates`, `history[]`, `customInterval/Unit` | no home | month overrides would be silently lost: list them in an import report |

**Savings goals** (`finance.savingsGoals[]`; shape not in the field list because unused so far, see `Savings goals` banner ~L15506,
and the challenge settings) -> Eva `savingsGoals[] {id, name, target, current, targetDate, accountId, notes, contributions[]}`.
Old goals follow a linked account's live balance, so `current` = that account's balance on import day, plus one opening
contribution. Challenge settings have no home.

**Investments / holdings** (`finance.investments[]`, `investAccounts[]`) -> Eva `holdings[] {id, name, wrapper, provider, value, valuationDate, contributionsTaxYear, notes, valuationHistory[{id, date, value, note}]}`

| Old | Eva | Notes |
|---|---|---|
| `name` | `name` | |
| `broker` | `provider` | |
| `units x currentPrice` | `value` | computed |
| `priceUpdated` | `valuationDate` | |
| `priceHistory[]` x units | `valuationHistory[]` | approximate, since units change |
| `investAccounts[].snapshots[]` (`date`, `value`, `paidIn`) | `valuationHistory[]` | closer match for ISA-level value history |
| `avgCost`, `units`, `ticker`, `isin`, `dividends`, `investLedger[]` | no home | cost basis and dividends are lost |

**Pensions** (`finance.pensions[]`: `value`, `valueDate`, `history[]`, `monthlyIn`, `provider`, `type`) -> Eva `holdings[]` with
`wrapper` "Workplace pension" (or similar), `value`, `valuationDate`, `valuationHistory`. `monthlyIn`, `annualPension`, `inMonths`,
`pensionSettings`, State Pension and the Armed Forces pension have no home.

**Net worth** (`finance.netWorthHistory[] {date, value}`) -> Eva `netWorthSnapshots[] {id, date, assets, debts, netWorth, source}`.
Old stores one number; Eva requires `assets` and `debts` (non-negative). Set `netWorth` = value, put the total in `assets`
and `debts` at 0 only if flagged as an estimate, or split from `portfolioHistory` where it exists (do not invent a split silently).

**Reminders** (`finance.reminders[] {title, date, amount, note, done, doneOn}`) -> Eva `reminders[] {id, title, date, category, done, vehicleId}`.
Eva reminders are vehicle reminders with a category; the old ones are general (bills, admin). Car reminders (`car.cars[].reminders`) map
with `vehicleId`. `amount`, `note`, `doneOn` have no home; `note` could be appended to `title`.

**Vehicles** (`car.cars[]`) -> Eva `vehicles[]`

| Old | Eva | Notes |
|---|---|---|
| `id` | `id` | |
| `make` | `make` | |
| `model` (and `nickname`) | `name` | |
| `registration` | `registration` | |
| `firstRegistered` (`YYYY-MM`) | `year` | take the year |
| latest `odometerLog[]` `mileage` (or `initialMileage`) | `odometer` | |
| latest `valuations[].value` | `value` | |
| `insurancePremium` (adjusted by `insuranceFrequency`) | `annualInsurance` | convert monthly x 12 only after confirming |
| `motDate`, `serviceDate` | `motDate`, `serviceDate` | old may hold non-date strings ("date or string"); Eva refuses invalid dates, so blank them |
| `vehicleNotes` | `notes` | |
| `chargeLog`, `serviceLog`, `warranties`, `insuranceQuotes`, `insuranceAnswers`, `lease/HP`, `taxDate`, `v5cIssued`, `specs`, `photo`, drivers, links | no home | |

**Garage costs** (`car.cars[]`: `serviceLog[] {date, cost, mileage, type, notes}`, `chargeLog[] {date, cost, kWh, mileage, notes}`,
`insurancePaymentLog[]`, `extraPaymentLog[]`) -> Eva `garageCosts[] {id, date, vehicleId, category, description, amount, mileage}`.
Mapping: `serviceLog` -> Maintenance/MOT/Repairs; `chargeLog` -> Charging (`kWh` dropped); insurance log -> Insurance; extra -> Other.
`cost` -> `amount` (must be >= 0).

**Energy** -> Eva `energy {tariffRate, exportRate, standingCharge, unit, readings[], bills[]}`

| Old | Eva | Notes |
|---|---|---|
| active `energy.tariffs[]` `dayRate` (pence or pounds: confirm) | `tariffRate` (pounds per kWh) | unit check needed: Eva is 0.27 = 27p |
| `exportRate` (and tariff `exportRate`) | `exportRate` | |
| `standing` | `standingCharge` (pounds per day) | |
| `fitReads[] {d, kwh, paid, src}` | closest to `readings[]` (`export` meter) | not the same thing: FiT reads are generation; list as a suggestion, not a silent map |
| SolaX / meter readings | feed caches, not in the backup | "Not in the backup at all, as they are caches" (`backup-schema.md`) |
| bills | none stored in the old stores (derived from feeds) | `bills[]` starts empty |

**Preferences**: old `deviceSettings.assistantTheme` -> Eva `preferences.theme` ('dark' or 'light').

### 3.3 No home in Eva (will be lost or left in the old app)

Payslips and income months, claims, attendance, student loan, tax codes; pensions' forecast/State Pension/Armed Forces pension; broker
ledger, dividends, cost basis, Trading desk data, Claude's pot; contracts, documents, vouchers, receipts, subscriptions,
trips, todos, bins, who-to-call; charging logs and networks, service intervals, warranties, insurance quotes and answers,
drivers; FiT claims, battery, tariffs history; the whole `fitness` store (including Army, owner-only); custom categories, payee rules,
dashboard layout, features on/off, Drive and Calendar settings, `assistantMemory`, `patchesDone`, `diagnostics`.
Eva also has stores the old one lacks that the importer should leave empty: `tasks`, `captures`.

### 3.4 Conventions to respect in the importer

- **Debts positive** in both apps, so no sign flip, but old debts live in `accounts[]` and must be split out into Eva `debts[]`.
- **Transaction sign**: old signed `a`; Eva positive `amount` plus `type`.
- **Dates**: both `YYYY-MM-DD` local dates; Eva validates each field against a real calendar date and throws otherwise. Old
  "date or string" fields (`motDate`, `serviceDate`, `endDate`, `startDate`) must be validated and blanked when not dates.
- **Money**: numbers in pounds, two decimals, both apps. Never convert pence.
- **Ids**: strings, unique per list, never empty. Keep the old ids so links (`accountId`, `debtId`, `vehicleId`) survive.
- **Money figures are the owner's to change (AGENTS rule 3):** any derived figure (monthly insurance x 12, units x price, a debt
  minimum from a percentage) should appear in an import report for the owner to confirm, not be applied silently. Never
  force totals to reconcile; list what does not.
- **Output as plain Eva JSON**, restored through Eva's own Settings restore, so Eva's validation and storage path do the writing.
  An importer must not touch Eva's storage format, vault or IndexedDB code.
- **No personal data in either repo.** Build and test the importer with made-up data only; run it on the real backup locally,
  never committing the output.

## 4. Shortest path to "use Eva like the old app"

Sizes are rough and assume one developer with the old backup shape above. None of this is promised.

| # | Step | Size | Notes |
|---|---|---|---|
| 1 | **Decide the line**: tomorrow, Eva alongside the old app with fictional or newly typed data; the old app remains the master. Real data only after the independent storage/restore review the owner set (PR #11). | 0.5 h | Honest minimum for "tomorrow". |
| 2 | **Importer: old backup file -> Eva workspace JSON** (a standalone script or a page, outside Eva's code, in `tools/`). Covers accounts, debts, transactions, budgets, recurring, vehicles, garage costs, reminders, savings goals, holdings, net worth snapshots, energy rates, theme. Produces an import report listing every dropped or derived figure. Tests use fictional data and check that Eva's `normalise()` accepts the output. | 1.5 to 2.5 days | Includes verifying the unknowns: old `budgets` and transaction `t`/`c` shape, old `frequency` set. |
| 3 | **Run it on a copy of the real backup locally**, review the report, restore into a fresh Eva browser profile, compare totals (net worth, debts, month's spending) against the old app, flag differences. | 0.5 day | After step 1's review gate. |
| 4 | **Payslip / income tracking** (monthly net, tax, NI, pension, student loan lines; simple summary). Biggest daily gap in Wealth. | 2 to 4 days | New records, tests, a 375 px layout. |
| 5 | **Investment and pension depth**: units, average cost, price (manual), dividends, pension forecast basics. | 2 to 3 days | Eva holdings need extra fields and normalise() additions with a schema step. |
| 6 | **Garage depth**: odometer log, service intervals/MOT/tax dates as reminders, charging log with kWh and rate, insurance renewal dates and quotes (the owner's renewal kit). | 3 to 5 days | Largest of the three module gaps. |
| 7 | **Energy**: tariff history, FiT reads, meter-reading import from a file (Octopus CSV) before any live feed. | 1 to 2 days | Live feeds (Apps Script, Drive) are separate and credentials-sensitive; leave to later. |
| 8 | **Dashboard "needs attention"**: overdue reminders, MOT/insurance due, budgets over limit, statements stale. | 1 to 2 days | Reuses data Eva already has. |
| 9 | **Recurring depth**: per-month overrides, skipped dates, custom intervals, so the forecast matches the old one. | 1 to 2 days | Changes cash-flow engine inputs, so needs tests first. |
| 10 | **Later, not for the move**: live feeds, Drive sync, Ask Claude, profiles, search, Trading, Fitness (stays in the old app). | weeks | |

**Order of value:** 2 (importer), 4 (income), 6 (Garage, if the car matters), 8 (attention list), then 5, 9, 7. Steps 2 and 3 are
the real blocker for "tomorrow": without them Eva starts empty. Even if the importer is finished in a day, the real move
needs the storage/restore review and phone checks (Eva's README says full real-browser migration, quota, multi-tab,
encrypted-vault and mobile accessibility testing remains outstanding), so the safe plan is: keep the old app as the master,
run Eva in parallel with an imported test copy, and cut over only when steps 2 to 4 pass.

### Open questions for the developers

1. Is an importer allowed in the Eva repo (a `tools/` script) or should it live in the old repo, which already knows the shape?
2. Old `finance.budgets`, `recurring[].frequency`, and transaction `t`/`c` were not read down to code in this pass (field list only);
   confirm before coding.
3. Should `tasks` and `captures` stay empty on import (Eva requires the arrays to exist)?
4. Eva restore replaces everything. For a first import into an empty profile that is fine; for later re-imports an
   append mode would be needed.

*What was not checked: code paths in the old app beyond banners and the schema document; Eva's styles, service worker and tests; nothing was run.*