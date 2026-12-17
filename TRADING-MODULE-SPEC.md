# Eva Trading module: architecture spec

**Author:** Claude, 17 Dec 2026.
**Status:** design only. No application code.
**Grounded in:**
- `eva-development` @ `89f09ab`;
- the product notes in `AI-HANDOVER.md` ("Project direction and product constraints").

**What it is not:**
- not investment advice;
- no order placement, broker logins, paid AI APIs or live market data.

Tax sections describe how Eva *groups records*, following HMRC's published rules. They are not a tax calculation or advice, and the screens say so.

## 1. Requirements this design meets (from the handover)

- **Scope:** trading lives inside Wealth and AI Hub. It covers long-term investing and active trading. Execution is manual: Eva plans, records, reviews and analyses.
- **Locale:** GBP base, multi-currency, dd/mm/yyyy, UK tax year 6 April to 5 April.
- **Storage and privacy:** local-first and encrypted, with manual backups. Single user now, household profiles possible later.
- **AI:** no paid AI APIs; manual handoffs to ChatGPT or Claude.
- **Layout:** desktop sidebar, mobile bottom navigation, designed for the phone rather than shrunk.

## 2. Where it sits in Eva today

- **Wealth** already has `holdings[]`: one valuation per wrapper (`wrapper`, `provider`, `value`, `valuationDate`, `contributionsTaxYear`, `valuationHistory[]`). Trading adds the detail *underneath* a holding and never replaces it.
- **Cash flow:** money paid into a broker is a transfer from a cash account to the broker's account (CF-4, rule T2). Trading doesn't add cash-flow events of its own.
- **AI Hub** builds text for the user to copy into ChatGPT or Claude. Trading adds review prompts the same way, with no API calls.
- **Storage:** trading data is part of the one workspace JSON. It's encrypted by the vault, included in backups, and checked by `normalise` on every load and restore.

## 3. Data model: `state.trading` (stored)

Everything new sits under one optional key. A workspace without it loads as `{ version: 1, …empty lists }`, so older data is unchanged.

| List | Record (main fields) | Rules |
|---|---|---|
| `portfolios` | `id, name, broker, wrapper` (`GIA`, `Stocks & Shares ISA`, `SIPP`, `LISA`, `Other`), `baseCurrency:'GBP', holdingId?, accountId?, opened, closed?` | `holdingId` links to the Wealth holding it explains. `accountId` is the Eva account that receives transfers. Never store a broker account number. |
| `instruments` | `id, kind` (`stock`, `etf`, `option`), `symbol, name, exchange?, isin?, currency` (ISO 4217), `multiplier` (1; options usually 100), plus for options `underlyingId, right` (`call`/`put`), `strike, expiry, style` | Unique by `kind + symbol + exchange (+ option terms)`. Demo data uses fictional symbols only. |
| `orders` | `id, portfolioId, instrumentId, side, qty, type` (`market`/`limit`/`stop`), `limitPrice?, stopPrice?, status` (`planned`, `placed`, `filled`, `cancelled`, `expired`), `thesis, plannedRiskGBP?, created` | A plan or a note of what was placed at the broker. Eva never sends it anywhere. |
| `trades` | `id, portfolioId, instrumentId, orderId?, side` (`buy`/`sell`), `openClose?` (options: `open`/`close`), `qty, price` (instrument currency), `fees: [{type, amount, currency}], fxToGBP, tradeDate, settleDate?, brokerRef?, source` (`manual` or `import:<batchId>`), `notes?` | `qty > 0`, `price ≥ 0`, fees ≥ 0. `fxToGBP > 0` and equal to 1 for GBP. It's the broker's rate when known. Selling more than you hold is refused, except for opening option sales (writing). |
| `dividends` | `id, portfolioId, instrumentId, payDate, exDate?, gross, withholding, currency, fxToGBP, source` | Net is gross minus withholding, worked out rather than stored. |
| `cashMovements` | `id, portfolioId, date, kind` (`deposit`, `withdrawal`, `interest`, `fee`, `fx`), `amount, currency, toCurrency?, toAmount?, source` | Only movements not implied by trades or dividends. |
| `prices` | `instrumentId, date, price, currency, source` (`manual`/`import`) | The latest is used for valuations, and its age is always shown. |
| `fxRates` | `date, currency, gbpPerUnit, source` | Used when a record has no rate of its own. |
| `watchlist` | `id, instrumentId, note, levels: [{label, price}]` | Levels are shown on screen; there are no push alerts (that would need a server). |
| `limits` | `portfolioId, maxPositionPct?, maxOpenRiskGBP?, maxOptionsNotionalGBP?, reviewLossGBP?` | The user's own rules, shown as passed or breached. Eva never suggests values. |
| `journal` | `id, tradeIds[], date, thesis, plan, outcome, lessons, tags[]` | Free text, escaped on render (`esc()`). |
| `audit` | `id, at, entity, entityId, action` (`create`/`edit`/`delete`/`import`/`undo-import`), `before?, after?` | Append-only. Every change to trades, dividends or cash movements adds one line. |

**Worked out, never stored:**
- lots and pools;
- positions;
- cash balances per currency;
- realised and unrealised profit and loss;
- allocation;
- tax-year reports.

Storing them would let them drift from the trades.

## 4. Calculations

All in whole pence for GBP, and whole minor units per currency, as the cash-flow engine already does. Rounding follows rule P2 in `CASHFLOW-IMPLEMENTATION-SPEC.md`. Each record is converted to GBP at its own `fxToGBP`.

**Positions:** for each portfolio and instrument, quantity bought minus sold (× `multiplier` for value). Option contracts held short have a negative quantity.

**Cost and realised profit, for display and the tax-year report.** Every disposal is matched in this order, following HMRC's published share-matching rules:
1. shares bought on the **same day**;
2. shares bought in the **next 30 days**;
3. the **Section 104 pool**, at average cost including buying fees.

Selling fees reduce the proceeds. ISA, SIPP and LISA portfolios are left out of the tax-year report, because those wrappers aren't subject to CGT. All portfolios are still shown in performance.

**Worked examples** (fictional instrument EXMP, GBP; these are the tests):

| Example | Records | Result |
|---|---|---|
| Pool | Buy 100 at £10 + £5 fee (4 Jan 2027). Buy 50 at £12 + £5 fee (1 Mar). Sell 60 at £15 − £5 fee (1 Jun). | Pool before the sale is 150 shares, cost £1,610. Proceeds £895. Cost £1,610 × 60/150 = £644. **Gain £251.** Pool after: 90 shares, £966. |
| 30-day rule | Pool of 100 at £10 each. Sell 100 at £8 (10 May). Buy 100 at £7.50 (20 May). Fees ignored. | The disposal matches the 20 May purchase: **gain £50**, not the £200 loss the pool alone would give. The 20 May shares don't enter the pool. |
| Same day | Buy 10 at £9 and sell 10 at £9.50 on the same day, with a pool at £10. | Matched to that day's purchase: gain £5. The pool is untouched. |
| FX | Buy 10 USDX at $100 with `fxToGBP` 0.80. Sell 10 at $120 with 0.75. | Cost £800, proceeds £900, **gain £100**. Each leg is converted on its own date. |
| Tax year | A sale on 5 Apr 2027, and another on 6 Apr 2027. | The first is in 2026/27, the second in 2027/28. |
| Option | Buy 1 call (multiplier 100) at $2.50 premium, `fxToGBP` 0.80. | Cost £200. Expiring worthless is a disposal for £0. |

**Unrealised profit:** quantity × latest price × fx, minus the matched cost. When the price is older than 7 days it's shown with its age ("price from 3 Dec").

**Allocation:** by instrument, kind, currency, wrapper and user tags, as percentages of the total GBP value.

**Limits:** checked on every render.
- Position %: the position's value divided by the portfolio's value.
- Open risk: the sum of `plannedRiskGBP` on open positions.
- Options notional: strike × multiplier × contracts × fx.

The result is only "within your limit" or "over your limit", never advice.

**Returns** (time-weighted and money-weighted): phase 3.

**Options tax:** UK treatment of options (for example, writing options, and exercise rolling into the shares' cost) is more complex. The report lists option disposals separately, labelled "check against HMRC guidance". It doesn't try to cover every case.

## 5. Screens (Wealth → Trading)

| Screen | Content |
|---|---|
| Portfolios | One card per portfolio: value in GBP, day of the latest price, unrealised and realised (this tax year), cash by currency, limit status. |
| Positions | Table on desktop, cards on mobile: quantity, average cost, last price and its age, value, unrealised £ and %, allocation %. |
| Trades | List with filters (portfolio, instrument, tax year). "Record trade" dialog. The audit trail on each record. |
| Journal | Entries linked to trades. A weekly and monthly review checklist. |
| Reports | Tax-year disposals (GIA only) with the matching rule shown on each line. Dividends received in GBP. Export to CSV. |
| Watchlist | Instruments, notes and levels. |

Every number has a source line: "From your records · price entered 3 Dec · not advice".

## 6. AI Hub

"Prepare a trading review" builds the text to copy:
- positions;
- the last 30 days of trades and journal entries;
- limit status.

It starts with a fixed preamble: "Review my record-keeping and discipline against my own stated rules. Do not recommend buying or selling specific investments."

Nothing is sent automatically. A "fictional demo" badge is added when demo data is in use.

## 7. Imports (phase 2)

- **Mapping:** a generic CSV mapper, with columns mapped once and saved per broker. It reuses `csv-import.js`, after its repair (PR #1 / `claude/csv-import-repair`).
- **Only mapped columns are kept.** Free-text columns such as notes are dropped unless the user maps them.
- **Duplicates:** matched on `brokerRef`, or on date + instrument + side + qty + price when there's no reference. They're shown and skipped, never merged silently.
- **Batches:** every import has an `import:<batchId>` and a one-click undo, which is logged in `audit`.
- **Preview first:** the user ticks what goes in.

## 8. Validation, migration, backup

- **`normalise`:**
  - checks the field rules in section 3 and that references exist;
  - clears dangling references with a warning, the same rule as X2 in the cash-flow spec, and never throws for them;
  - refuses deleting an instrument or portfolio that trades use, and lists them (same as X1).
- **Schema:** the version after the cash-flow work (8 if CF lands as 7). Older versions load with an empty `trading`. A newer version is refused, with nothing overwritten.
- **Backup and restore:** included in both, with no separate file. A round-trip test compares deep equality.
- **Size:** a trade is about 300 bytes, so 5,000 trades is about 1.5 MB. Together with transactions this reaches localStorage's limit of about 5 MB. **Trading needs audit item S3 fixed first** (IndexedDB as the store that must succeed).

## 9. Privacy and auditability

- No network calls. Prices and FX are typed in or imported from a file.
- No broker credentials or account numbers.
- Every trade, dividend and cash movement records its `source`. Edits and deletes leave a line in `audit`.
- Demo data uses fictional instruments ("EXMP", "Sample Global ETF") and a "Fictional demo" badge, so nothing looks like a recommendation.

## 10. Smallest useful MVP

1. **Records:**
   - `state.trading` v1 with `portfolios`, `instruments` (stock and ETF), `trades`, `cashMovements`, `prices`, `fxRates`, `journal` and `audit`;
   - `normalise` rules;
   - backup round trip.
2. **Trade entry:**
   - the Record trade dialog, with fees and FX;
   - manual price entry.
3. **Views:** positions, pooled cost, and realised and unrealised profit in GBP, on the Portfolios and Positions screens.
4. **Review:** a journal linked to trades, and the limits display.
5. **Report:** the tax-year disposals report for GIA, with all three matching rules.
6. **Demo:** a fictional demo portfolio.

**Tests:**
- every worked example in section 4;
- the tax-year boundary;
- selling more than held is refused;
- dangling references are cleared;
- the audit line on edit and delete;
- the backup round trip;
- the escape sweep on journal text;
- layout checks at 1280 and 375 px.

## 11. Roadmap

| Phase | Adds |
|---|---|
| 2 | Options (writing, expiry, assignment as recorded events), dividends with withholding, CSV import with saved mappings, watchlist, splits and other corporate actions. |
| 3 | AI Hub review prompts, time-weighted and money-weighted returns, allocation targets set by the user, household profiles. |
| Never in this design | Order placement, broker logins, live prices or paid AI APIs. A later optional "paste prices" import is the most it does. |

## 12. Depends on

- Storage audit items S1, S3 and S10 (lockouts and the size limit).
- CF-4 (broker deposits as transfers).
- The CSV repair (for phase 2 imports).
- A separate origin (S12) before real holdings are entered.
