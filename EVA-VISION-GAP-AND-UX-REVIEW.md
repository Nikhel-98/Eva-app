# Eva: the original vision against 1.0.1, and a prioritised UX review

Written 18 Dec 2026 by Claude. This is a review, not a redesign: nothing here has been built.

**What it compares:**
- **The original vision:** the owner's earlier single-file personal assistant, described feature by feature in that
  project's own review guide. Only its features are compared here; none of its data or personal details are copied.
- **Eva 1.0.1:** the release candidate on `claude/release-1.0.1`.

**What the evidence comes from:**
- the audit sweep, which presses every button on every screen and tab;
- the screen text at 1280 px;
- the 375 px checks in `tests/browser/cloudflare-pages.browser.js`.

**The priority labels:**
- **P1:** makes Eva feel like one assistant, or blocks real use.
- **P2:** clearly better.
- **P3:** polish or later.

## 1. What was lost in the scope reduction

| Original feature | Eva 1.0.1 | Worth restoring? | When |
|---|---|---|---|
| **Needs attention:** one list from every area, worst first, five shown, then "Show all" | "On your radar" shows three fixed sample tasks. Their text ("Garage · 14 days") never changes, and there is no way to add, edit or delete one | **Yes: the single most important pattern.** It is what makes it feel like an assistant | P1, phase 1–2 |
| **Coming up, next 14 days:** payments, car dates, goals and bins together | "Upcoming reminders" covers Garage only | Yes, from every module's dates | P1, phase 2 |
| **Search from anywhere** (`/`), across every record | None | Yes | P2, phase 2 |
| **Daily briefing** written for the owner | A manual export in AI Hub | Yes: a local briefing first, then an assistant's read | P2, phase 3 |
| **Net worth over 12 months, and "Where your money is"** | Net worth snapshots and one small chart | A trend from the snapshots, and a split of cash, savings, investments and property | P2 |
| **Update balances** (accounts due a check are flagged) | Balances have an "as of" date, but nothing says one is stale | Yes: a "balance last checked 45 days ago" line in "Needs a look" | P2 |
| **First-run setup:** what to track, first account, protect your data | Eva opens on fictional demo data | **Yes, before real data:** "Start with my own data" should clear the demo, offer the vault and make a first backup | P1 when real data is approved |
| **Statement import** (CSV, Excel, PDF, pasted text) | CSV with column mapping and review | Keep CSV; add more formats later | P3, phase 5 |
| **Payments schedule and the next 12 months** | Recurring items, and Plan's cash-flow projection | Present in a simpler form | — |
| **Pay, payslips and UK tax workings** | None | Later, and only test-driven: high risk of wrong figures | P3 |
| **Investments and pensions with valuations** | Goals & holdings, with manual valuations | Present. The gap is that holdings are not in net worth, which 1.0.1 now says on screen | — |
| **Lifetime ISA planner** | None | Later | P3 |
| **Garage extras:** tyres, insurance quotes, valuations, mileage, charging cost | Vehicles, costs and reminders | Insurance quotes and the renewal are the most useful | P3 |
| **Energy feeds:** solar, battery and smart meters, fetched automatically | Manual meter readings | Later, through a user-owned feed (architecture section 12) | P3, phase 5 |
| **Fitness:** routines, tests, goals, "Am I on track" | Removed | Phase 4, first of the new modules | Phase 4 |
| **Ask the assistant with per-area switches, default-deny, read-only look-ups, and actions offered and accepted with a tap** | AI Hub: three area tick-boxes, preview, copy or download. No questions, no answers back, no actions | **Yes: the permission and offer pattern is the good part to restore** (architecture sections 8–9) | P1 design, phase 3 build |
| **Sync between devices** | Manual backup files | Manual is right until the storage review passes; later, an encrypted backup to a place the owner picks | P3 |
| **Keyboard and screen-reader care:** named dialogs, focus kept after a save | 1.0.1 names every dialog. Focus still drops to the page after a save | Restore focus | P2, phase 1 |
| **Phone tables:** each row stacks, nothing scrolls sideways | Energy stacks from 1.0.1. Wealth and Garage tables still scroll sideways at 375 px | Yes | P1, phase 1 |

**Good patterns to restore, in short:**
- one "Needs a look" list fed by every area;
- one "Coming up" list;
- search from anywhere;
- assistant actions offered as "Do it / Not now" with nothing saved until tapped;
- per-area sharing switches that default to off;
- "see exactly what goes with a question".

Eva already has the last one (Preview briefing).

## 2. AI Hub: weaknesses

1. **Two cards that do the same thing.** "Prepare a Muse briefing" and "Prepare a ChatGPT briefing" differ only in
   wording. One "Prepare a briefing" with the assistant as a choice is simpler, and leaves room for Claude.
2. **It starts with tools, not the owner's question.** The heading is "Two assistants. Your choice." There is nowhere
   to say what help is wanted ("why was December expensive?"), so the briefing is a data dump without a task. A
   question box, with a few suggested questions from the data, would make the pasted text far more useful.
3. **The loop is one way.** Answers cannot come back. Without a "Paste a reply" step, any suggestion an assistant
   makes has to be retyped, which is exactly where mistakes in figures creep in (architecture section 8).
4. **Sharing is coarse.** Three tick-boxes (finance, vehicles, energy), all or nothing within each. The original had
   a switch per area with default-deny. The architecture proposes Off / Totals / Summary / Detail per area, with
   identifiers always redacted.
5. **Eva itself says nothing.** AI Hub has no insights of its own. Simple local checks would give value without any
   assistant: spending against last month, a renewal with no quote, a stale balance. Those checks belong in "Needs a
   look" and the briefing.
6. **It is a separate place.** Apart from one Overview button, no screen offers "ask about this". A small "Ask Eva"
   on each module's summary card, pre-filling the question and that area's data, would connect it to the rest of the
   app.
7. **"Good uses for your assistants" is static guidance** that takes a third of the screen. Keep one line of it;
   suggested questions would do the job better.

## 3. Navigation

- **Desktop** (sidebar with six items, Quick add and theme at the top): clear today.
- **Phone:** the bottom bar has five screens, and Settings sits apart.
- With Fitness, Army and Travel coming there will be nine to ten destinations. A bottom bar holds five.
- **Recommendation** (architecture section 11):
  - bottom bar: Today, two pinned modules, Eva (the assistant), More;
  - More is a grid of every other module and Settings;
  - Quick add floats above the bar.
- **Tabs inside a screen:** Wealth has seven (Overview, Accounts, Activity, Debts, Budgets, Plan, Goals & holdings).
  On a phone they wrap or scroll. Grouping them would cut that to four:
  - Overview;
  - Money: Accounts and Activity;
  - Plan: Budgets, Debts and Plan;
  - Goals.

  **Decision for the owner:** this changes where things are.
- **Keyboard:** Tab goes through the six screens in order, then theme, then Quick add. A visible 3 px focus ring is
  present, and dialogs open with focus inside and return it on Escape. There is no skip link; with six nav buttons
  that is minor.

## 4. Making it feel like one connected assistant

In order of value:
1. **"Needs a look" from real data** (P1). Every module contributes lines, so the Overview starts with what matters
   today, not three samples.
2. **"Coming up" from every module** (P1): Garage dates, recurring payments, goal dates, and later trips and
   training.
3. **Links shown both ways** (P2): a Garage cost shows "paid from Everyday current account", and the same payment in
   Wealth shows "Garage: Electric saloon". This needs the linked-record design (architecture section 6.2), which also
   ends double counting.
4. **One voice** (P2): Eva's copy is calm and plain already. Keep the headings consistent ("A clearer view of
   everything", "Make your money make sense"), and say what to do next on every empty state.
5. **An assistant entry point on every screen** (P2): "Ask Eva about this", leading to the same question box and
   preview.
6. **One search** (P2).

## 5. Prioritised UX list

| # | Priority | Change | Evidence | Size |
|---|---|---|---|---|
| U1 | P1 | Replace the sample "On your radar" with "Needs a look" built from data, and let the owner add their own tasks | The tasks are fixed demo records (`tasks` in `demoState`); no add, edit or delete exists; "14 days" never changes | M |
| U2 | P1 | Stack Wealth and Garage tables on a phone, as Energy's now do | At 375 px, Wealth and Garage `.table-wrap` scroll sideways (Energy fixed and checked in 1.0.1) | S |
| U3 | P1 | A "Start with my own data" path: clear the demo, offer the vault, make a first backup | Eva opens on fictional data, and nothing guides the switch | M |
| U4 | P1 | One AI briefing with a question box and suggested questions; a single assistant choice | AI Hub screen text (section 2) | M |
| U5 | P2 | Focus returns to the list, or the new row, after saving a form | Keyboard probe: after Enter saves "Add account", focus is on `<body>` | S |
| U6 | P2 | "Coming up, next 14 days" from every module | Overview shows Garage reminders only | M |
| U7 | P2 | Search from anywhere | None today | M |
| U8 | P2 | Group Wealth's seven tabs into four (decision) | Seven tabs at 375 px | M |
| U9 | P2 | Show a stale balance ("checked 45 days ago") in "Needs a look" | `balanceAsOfDate` is stored but never compared with today | S |
| U10 | P2 | Net worth trend and "Where your money is" | One small chart today | M |
| U11 | P3 | Settings: "Fitness and Travel: coming later" once the architecture is agreed | Settings says they were removed | XS |
| U12 | P3 | Budgets header `<small>` is too bright in dark mode | Seen in 1.0.1 screenshots | XS |
| U13 | P3 | The version number shown in Settings | Not shown anywhere | XS |
| U14 | P3 | Skip link to the page content | None; low value with six nav items | XS |

The owner's rule for this round is "no cosmetic changes while critical storage issues remain". Only U2 and U5 are
recommended for 1.1. U1, U3, U4, U6 and U7 belong with the architecture phases they depend on.
