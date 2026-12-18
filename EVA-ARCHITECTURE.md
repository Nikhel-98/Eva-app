# Eva: long-term architecture and roadmap

Written 18 Dec 2026 by Claude, for the owner's review. Nothing in this document is built yet. It describes where Eva
should go after 1.0.1, so that Wealth, Garage and Energy today, and later Fitness, Army, Travel and EVA Intelligence,
grow into one app rather than seven. Trading stays deferred and is not designed here.

Decisions the owner needs to make are marked **Decision**.

## 1. What Eva is for

One private assistant for the owner's life admin. Each area keeps its own records, and Eva as a whole understands how
they connect:
- the car's insurance renewal is a Garage date and a Wealth payment;
- an energy bill is an Energy record and a spending line;
- a trip is a Travel plan, a budget and a set of dates.

EVA Intelligence is the layer that reads across the areas, notices patterns, writes briefings and suggests actions.
The owner approves every action that changes anything.

The nine design goals the owner set, and how this design meets each:

| Goal | How |
|---|---|
| 1. One consistent app | One shell, one design system, one Quick add, one search, one "Today" view (section 4) |
| 2. Independently maintainable modules | Each module is its own file with a manifest and its own tests (section 5) |
| 3. Shared data services, clear ownership | Every collection has one owner module; others read through services (section 6) |
| 4. A central AI orchestration layer | EVA Intelligence reads module summaries and produces briefings and proposals (section 8) |
| 5. Permission-based access | Default-deny areas × levels, per assistant, revocable, logged (section 9) |
| 6. Local-first privacy and security | Data stays in the browser, the vault encrypts it, nothing is sent without a visible step (section 10) |
| 7. Mobile-first | The phone layout is designed first; bottom navigation with a module launcher (section 11) |
| 8. Future integrations and automation | Adapters produce suggestions into a review queue; they never write records directly (section 12) |
| 9. Approval for sensitive actions | Every write that AI or automation proposes, and every destructive action, needs a tap (section 9.3) |

## 2. Where Eva is today (1.0.1 release candidate)

- **One page, no framework, no server.**
  - `index.html` loads, in order:
    - `csv-import.js` (`EvaCSV`);
    - `cashflow-engine.js` (`EvaCashflow`);
    - `idb-resilience.js` (`EvaIDBResilience`);
    - `app.js`, one 124 KB closure holding every screen.
  - `eva-standalone.html` inlines all of them into a single file.
- **One workspace object** (`state`, schema 7), with top-level arrays:
  - `accounts`, `transactions`, `debts`, `budgets`, `commitments`;
  - `savingsGoals`, `holdings`, `netWorthSnapshots`;
  - `vehicles`, `garageCosts`, `reminders`;
  - `energy.{readings,bills,…}`;
  - `tasks`, `preferences`.
- **Storage:**
  - IndexedDB is the primary copy, with a localStorage journal behind it.
  - An optional AES-GCM vault.
  - Export and restore of JSON backups.
  - Conflict detection that never picks a copy on its own.
- **Screens:** Overview, Wealth, Garage, Energy, AI Hub and Settings.
- **AI Hub** builds a text briefing that the owner reviews and pastes into Muse or ChatGPT. Eva calls no model and
  makes no network request.

What already works in the right direction:
- money and dates are formatted in one place;
- deletes check links between records;
- the AI briefing is summary-first and previewed before it leaves.

What will not scale to seven modules:
- **Screen code is mixed together.** Every screen's rendering, forms and calculations sit in one closure, so a change
  to Garage can break Wealth.
- **No module owns its data.** `removeRecord` knows every collection, and each new module would add to it.
- **Overview is hand-assembled.** It picks figures from each area itself, with no way for a module to contribute.
- **"On your radar" has nowhere to grow.** It is three fixed sample tasks, with no source in the data.

## 3. Shape of the app

```mermaid
flowchart TB
  subgraph Shell["Shell (one app)"]
    Nav[Navigation: sidebar / bottom bar + module launcher]
    Today[Today view]
    QuickAdd[Quick add]
    Search[Search]
    Dialogs[Dialogs, notices, theme]
  end

  subgraph Core["Core services (shared, no screens of their own)"]
    Store[Store: IndexedDB + journal, vault, backup/restore, recovery, migrations]
    Records[Records: typed collections, ownership, links, delete rules]
    Bus[Change events]
    Dates[Dates & reminders: 'Coming up']
    Attention[Attention: 'Needs a look']
    Consent[Permissions & approvals + audit log]
    Format[Formatting: GBP, dates, UK tax year]
  end

  subgraph Modules["Modules (each its own file + tests)"]
    Wealth
    Garage
    Energy
    Fitness["Fitness (later)"]
    Army["Army (later)"]
    Travel["Travel (later)"]
  end

  subgraph Intel["EVA Intelligence"]
    Brief[Briefings]
    Patterns[Patterns & checks]
    Proposals[Proposed actions queue]
    Bridge[External assistant bridge: Muse / ChatGPT / Claude]
  end

  subgraph Integrations["Integrations (opt-in, later)"]
    Importers[File importers: CSV today]
    Feeds[User-owned feeds]
  end

  Shell --> Modules
  Modules --> Records
  Records --> Store
  Records --> Bus
  Bus --> Attention
  Bus --> Dates
  Modules -- contribute --> Attention
  Modules -- contribute --> Dates
  Modules -- summaries via Consent --> Intel
  Intel -- proposals --> Consent
  Consent -- approved action --> Modules
  Integrations -- suggestions --> Proposals
  Today --> Attention
  Today --> Dates
  Today --> Brief
```

There are three rules that the rest of this document follows:
1. **Only a module writes its own records.** Core services, EVA Intelligence and integrations ask; the module does.
2. **Everything that leaves the device, or changes data without the owner typing it, goes through Consent.**
3. **The Store is the only code that touches IndexedDB, localStorage or the vault.** It is today's
   `idb-resilience.js` plus the vault and backup code from `app.js`. It does not change format as part of this work
   (see section 7).

## 4. One consistent app

- **The shell** owns navigation, the page frame, the theme, dialogs, notices (toasts), Quick add and search. Modules
  render into the page area only.
- **Today** replaces the hand-built Overview over time. It is made of:
  - "Needs a look": the Attention service, worst first, five shown;
  - "Coming up, next 14 days": the Dates service;
  - one tile per module, from its `summaryTile()`;
  - the latest briefing, if one was made today.
- **One record pattern everywhere:** a list or table, a row with Edit and Delete, and the same dialog form. This is
  what Eva already does. New modules reuse `formField`, `table`, `statCard` and `addDialog`, not their own versions.
- **One Quick add** that offers every module's "add" kinds. It puts the current screen's kinds first.
- **One search** across every module's records. Each module supplies `search(text)` results with a link to the record.

## 5. Modules

A module is one script file (`modules/garage.js`) that registers a manifest with the shell. The shape is a plain
object, not a framework:

```js
Eva.modules.register({
  id: 'garage', title: 'Garage', icon: '▱', order: 3,
  owns: ['vehicles', 'garageCosts', 'reminders'],      // collections it alone writes
  screens: { Vehicles, Costs, Reminders },              // render functions for its tabs
  forms: { vehicle, garageCost, reminder },             // the configs addDialog already uses
  onDelete: { vehicle: id => ({ alsoDeletes: [...], blocks: [...] }) }, // link rules (section 6.2)
  attention: () => [...],    // 'MOT due in 9 days', worst first
  comingUp: days => [...],   // dated items for the Today view and the calendar
  summaryTile: () => ({...}),
  summary: level => ({...}), // what EVA Intelligence may see at a permission level (section 9)
  actions: { completeReminder, addCost },  // things a proposal may ask it to do, each validated here
  search: text => [...],
});
```

Each module:
- keeps its calculations in plain functions that the module's unit tests can run in Node, as `cashflow-engine.js`
  does today;
- has its own browser suite (`tests/browser/garage.browser.js`) run on both builds;
- can be switched off in Settings. Switched off, it hides and contributes nothing, but its data is kept and backed up.

**Migration path, with no behaviour change:**
1. Move one screen at a time out of `app.js` into its file.
2. Run the current suites at each step.
3. Do Garage first (smallest, fewest links), then Energy, then Wealth.

`build-standalone.js` and `build-cloudflare.js` already take a list of scripts, and `sw.js` lists what it caches.
Each new file is added to all three in the same commit.

## 6. Shared data and ownership

### 6.1 Who owns what

| Collection | Owner | Read by (through services) | Links out |
|---|---|---|---|
| accounts | Wealth | Garage, Energy, Travel (to choose "paid from") | — |
| transactions | Wealth | Today, Intelligence | accountId, toAccountId, commitmentId, debtId |
| debts, budgets, commitments | Wealth | Today, Intelligence | accountId, paymentAccountId, debtId |
| savingsGoals, holdings, netWorthSnapshots | Wealth | Today | accountId |
| vehicles, garageCosts, reminders | Garage | Today, Wealth (vehicle value in net worth) | vehicleId; later accountId |
| energy.* | Energy | Today | later accountId |
| fitness.* (later) | Fitness | Today | none financial |
| army.* (later) | Army | Today; Wealth only for pay and allowance figures the owner links | later accountId |
| travel.* (later) | Travel | Today, Dates | later accountId, budget |
| intelligence.* (later: proposals, briefings, audit log, notes) | EVA Intelligence | Settings | record references |
| preferences, permissions | Shell / Consent | all | — |

### 6.2 Links between modules

A cost in another module is recorded **once**, by the module it belongs to:
- a Garage cost stays a Garage cost;
- an energy bill stays an Energy bill.

When the owner also wants it in spending, the module asks Wealth to create a linked transaction (`sourceModule`,
`sourceId`). Both screens then show the same payment, and deleting either one asks about the other. This carries
schema 7's links between payments, recurring items and debts (CF-6, done in 1.0) across modules, so nothing is
counted twice.

Delete rules are declared by each module's `onDelete` and enforced by the Records service:
- **blocks:** this record cannot go while others point at it. An account with recurring items does this today.
- **alsoDeletes:** these records go with it. A vehicle takes its costs and reminders, and from 1.0.1 the question
  says how many.
- **unlinks:** others keep their data but lose the link. A deleted debt does this today.

Today these rules live in `removeRecord` and `accountLinkUsers`. They move, with the same behaviour and tests, when
the modules are split.

### 6.3 One workspace, namespaced growth

Keep the existing top-level arrays exactly as they are. Each new module stores its data under one key (`fitness`,
`army`, `travel`), with its own `version` inside that key, so its migrations never touch Wealth's data. The workspace
`schemaVersion` changes only when the envelope changes. A backup is still one file holding every module.

## 7. The Store (persistence)

Nothing here changes during the module work. It is listed so that the rules are written down:
- **Writes:** IndexedDB first, read back, then the localStorage journal. A full journal never stops a save.
- **Conflicts:** on start, a conflict is never resolved automatically. In 1.0.1 the newest unencrypted copy is shown
  while saving is paused.
- **The vault:** AES-GCM, PBKDF2-SHA-256. 1.0.1 uses 250,000 iterations; raise it to 600,000 (finding S16), re-wrapping
  on the next unlock.
- **Backups:** one JSON file, encrypted when the vault is on, and checked before anything is replaced.
- **Module migrations:** they run inside the Store's load step, on a copy. The original is kept until the migrated
  copy has been written and read back.
- **Still to come:**
  - a cross-tab lock: Web Locks around each write, plus a BroadcastChannel "reload" message;
  - an encrypted backup to a place the owner picks: File System Access API where supported, download elsewhere.

## 8. EVA Intelligence

EVA Intelligence is the central assistant: one place that understands every module, within the permissions the owner
has given.

**What it does, in the order to build it:**
1. **Local insights, no model.** Rules each module supplies run in the page:
   - spending this month against the same point last month;
   - a renewal within 30 days with no quote recorded;
   - a meter period that does not add up;
   - a goal behind its pace.

   These feed "Needs a look" and cost nothing.
2. **Briefings.** A short daily or weekly text built from module summaries and insights. Eva writes it locally from
   templates. The owner can then send the same summary to an assistant for a fuller read, as AI Hub does today.
3. **Questions.** The owner asks something. Eva sends the question with the summaries the permissions allow to the
   assistant the owner chose. Today that means copy and paste. Later it could mean a direct call to a model the owner
   connects with their own key or account (section 12).
4. **Proposed actions.** An assistant's answer, or an insight, can carry a proposal, for example:
   - "mark the service reminder done";
   - "add a £42 garage cost on 3 Jan";
   - "move £200 from the savings goal".

   Proposals go into a queue. Each shows exactly what will change, and nothing happens until the owner taps Approve.
   The owning module then validates and applies it as if the owner had typed it, so the module's normal rules and
   tests apply.
5. **Approved tasks.** A proposal the owner approves can create a task with a date. Tasks live in "Needs a look" until
   they are done. This replaces the fixed sample "On your radar" items.

**What it never does:**
- write a record directly;
- change a money figure without showing the old and new value;
- delete anything without the owner's confirmation;
- send data anywhere without a visible step;
- give financial advice. It gives facts and considerations, and says so.

**Returning answers.** The briefing bridge is one-way today. The next step is a "Paste a reply" box that reads a
structured block (a fenced JSON list of proposals) from the assistant's answer and puts it into the queue, with each
item validated as untrusted input. This works with Muse and ChatGPT and needs no API.

## 9. Permissions

### 9.1 The model

Access is granted per **assistant** (Muse, ChatGPT, Claude, or "local only") × per **area** (each module, plus
Settings) × at a **level**:

| Level | What is shared |
|---|---|
| Off (default for a new area or assistant) | Nothing; the area is not mentioned beyond "kept out" |
| Totals | Figures summed per area: net worth, spend this month, kWh this period, counts |
| Summary | Totals, plus named items without identifiers: account types, vehicle make and model, upcoming dates |
| Detail | Individual records, with sensitive fields redacted |

**Fields always redacted, whatever the level:**
- account and sort-code numbers, card numbers, IBANs;
- vehicle registrations and VINs;
- addresses;
- free-text notes, unless the owner ticks "include notes" for that send;
- any Army personal identifiers (service number and similar).

Each module's `summary(level)` is the only place that decides what a level means for its own data, and its tests
check the redaction.

### 9.2 How it shows

Settings has one "What Eva may share" grid: areas down the side, assistants across the top, a level in each cell.
Every send shows a preview of exactly what will go, as AI Hub's Preview does now. A send that includes "Detail" says
so in its button.

### 9.3 Actions that always need approval

These need approval whoever starts them: the owner from a screen, a proposal, or an integration.
- Delete, or any bulk change.
- Restore a backup, reset, turn the vault on or off.
- Any change to a money figure that the owner did not type: imported, proposed or calculated.
- Anything that leaves the device: export, copy to clipboard for an assistant, any future network call.

Approval is one tap on a dialog that names the action, the records and the amounts. The audit log records the
proposal, the approval or refusal, and what changed. The log lives in the workspace, so it is backed up and
encrypted with everything else. It is append-only from the UI, and the owner can clear it only with an approval.

## 10. Local-first privacy and security

These rules are kept as Eva grows:
- **No network by default.** Today the page makes no requests, and the CSP (`connect-src 'self'`) allows only Eva's own
  address, so no other site can be reached. Any
  integration that later needs the network adds one named origin to `connect-src`. It ships behind an off-by-default
  switch, with the change listed in the release notes.
- **Credentials never live in the page or the repo.** Integrations that need a login run somewhere the owner
  controls (see section 12) and hand Eva a file or a signed summary.
- **One origin, Eva's own.** Each Cloudflare Pages project has its own address, so no other site shares its storage.
  Preview links are separate origins with separate data.
- **The vault for real data**, with a recent encrypted backup. Real data waits until the independent storage review
  has passed (owner's rule).
- **AI sharing is summary-first** (section 9), previewed, and logged.

## 11. Mobile-first navigation

Six screens fit a bottom bar today. Ten will not.

Recommended:
- **Bottom bar:** Today, two pinned modules (Wealth and Garage by default), Eva, More.
- **More:** every other module and Settings, as a grid.
- **Quick add** floats above the bar on every screen.
- **Desktop:** the sidebar lists everything, in the same order.

**Decision:** which two modules are pinned by default, and whether the owner can change them (recommended: yes, in
Settings).

Each module's screens are designed at 375 px first:
- tables stack into cards on a phone, as Energy's do from 1.0.1;
- tabs fit on one row or scroll as a row, never the page;
- every target is at least 44 px.

## 12. Integrations and automation (later)

- **Importers:** file in, suggestions out. CSV today; OFX/QIF, a bank's PDF statements and energy supplier CSVs
  later. Every imported row goes to a review list, as CSV import does now, and only approved rows become records.
- **Feeds:** a script the owner runs in their own account, for example Google Apps Script. It fetches from banks,
  meters or a vehicle API with credentials kept in that account, then writes a file Eva reads, or that the owner
  imports. The Finance assistant proved this pattern. Eva never holds the credentials.
- **Automation:** scheduled checks run in the page when it opens, and produce insights and proposals. Nothing runs
  unattended that changes data.
- **A direct model connection** (optional, much later): only with the owner's own key or account, entered by the
  owner, stored in the vault, sent only to that model's origin, and listed in Settings with a switch.
  **Decision:** the owner has preferred no API fees. Until that changes, Eva stays copy-and-paste.

## 13. Phased roadmap

Each phase starts only when the one before has passed its exit check. Each is reviewed in a draft PR and released
only on the owner's approval.

| Phase | Scope | Exit check |
|---|---|---|
| **0. 1.0.1** (now) | The release candidate in PR #10; independent storage review; persistence and restore tried on the owner's real phone and laptop | Owner approves the upload; the reviewer signs off storage and restore; then the separate decision on real data |
| **1. 1.1 hardening** | Cross-tab lock (S5/S6); PBKDF2 600,000 with re-wrap (S16); focus back to the list after a save; phone tables stack in Wealth and Garage; delete-account warning for linked transactions and goals; real "Needs a look" from data instead of the sample tasks; README tidy; version shown in Settings | All current suites plus new checks for each item, on both builds |
| **2. Modules, no behaviour change** | Split `app.js` into core plus `garage.js`, `energy.js` and `wealth.js` with manifests; Records service with declared delete rules; Attention and Dates services; Today view built from them | The same suites pass unchanged; each module has its own suite |
| **3. EVA Intelligence v1** | Permissions grid and audit log; local insights; a briefing written locally; "Paste a reply" with a proposals queue and approval | Tests for redaction at each level, for refusing proposals out of scope, for approval being required, and for the audit log |
| **4. New modules, one at a time** | Army first (owner's decision; it starts only after phase 3's permissions grid and redaction tests), then Fitness, then Travel. After them: calendar, timeline and notifications; documents and contacts | Each module ships with its own suite and its redaction tests |
| **5. Integrations** | More importers; user-owned feeds; encrypted backup to a chosen place | Every import goes through review; no credential ever in the page |
| Deferred | Trading (owner's instruction) | — |

## 14. Decisions (made by the owner, 18 Dec 2026)

1. **Split first:** `app.js` becomes a core plus one file per module (phase 2) before any new module is built.
2. **Phone bar:** Today, Wealth, Garage, Eva, More. The two pinned modules can be changed in Settings.
3. **AI:** copy and paste now. The design keeps room for the owner's own key later, behind an off-by-default switch
   (section 12).
4. **Module order: Army, then Fitness, then Travel.** Army holds the most sensitive personal data, so it starts only
   once phase 3's permissions grid, redaction tests and audit log are in.
5. **Later, from the original vision:** calendar, timeline and notifications; documents and contacts. Each will be
   designed when its turn comes.
6. **Still to do (copy only):** Settings says "Fitness and Travel: removed from this edition as requested". It
   should list Army, Fitness and Travel as "coming later". This is not made yet.
