# Eva visual design specification v1

19 December 2026 · ChatGPT design lead · Approved direction, implementation specification for Claude/Codex.

**Scope:** refresh the existing private app, not rewrite it. The public fictional-data app is a reference only. Dashboard first, then Payments, Garage, Energy. Security fixes remain separate. No changes to calculations, data model, storage, exports, features or access rules in visual branches. This specification is a starting implementation contract; reconcile exact selectors and component inventory with the existing app and refine after the requested screenshots/reference arrive. Do not put private source, figures or screenshots on the public branch.

## 1. Design intent

Eva should feel like a calm personal control centre: dense enough to work with, clear enough to use daily on a phone. Prioritise data, actionable problems and direct navigation over decorative branding. Midnight is the primary concept and Pearl its equally functional light counterpart. Ice blue = action/current; violet = forecast/secondary emphasis. Green/red/amber are reserved for semantic statuses, never the main brand palette. Use text/shape as well as colour; no gradient behind important figures. Existing dark/light preference is retained and reversible; do not introduce a second conflicting theme mechanism.

## 2. Token mapping (map to existing theme variables)

Map each semantic role to an existing CSS variable where present; add a semantic variable only where no equivalent exists, and report the mapping in the private branch. E.g. existing accent and muted roles should retain their meaning. Do not globally replace every colour with a brand colour. These are design values, not assertions about the current variable names.

| Semantic role | Midnight (dark) | Pearl (light) | Usage |
|---|---|---|---|
| Page | #0B1224 | #F4F5F9 | App canvas |
| Surface | #121D34 | #FFFFFF | Cards, sheets, table background |
| Surface raised | #1A2944 | #E8ECF5 | Hover, selected row, secondary panel |
| Text | #F2F6FF | #18243B | Main labels and figures |
| Text muted | #B3C3DA | #52637B | Supporting text, never disabled action text |
| Accent | #9BD8FF | #145D9C | Primary action, current values, links |
| On accent | #0B1224 | #FFFFFF | Text/icons on filled accent |
| Projection/secondary | #A78BFA | #5339A9 | Forecast, secondary highlight |
| Subtle divider | #425674 | #D6DDEA | Decorative grouping only |
| Control outline | #758AA8 | #75849A | Input/control boundaries |
| Success | #75DBB1 | #156848 | Confirmed positive/status |
| Warning | #F8C878 | #875300 | Attention/approaching due |
| Danger | #FFA3AB | #A52A3D | Error, negative/overdue where appropriate |

Calculated contrast for principal text/accent/projection on normal surface: Midnight 15.51/10.92/6.17:1; Pearl 15.51/6.83/8.31:1. Muted text on raised surface: 8.12/5.18:1. Control outline on raised: 4.12/3.21:1. These are theoretical solid-colour checks, not a rendered accessibility audit. Verify actual compositing, chart lines, focus indicators and disabled states in both themes.

**Typography:** system stack or existing locally available font; prefer system font until external loads are resolved. Use tabular numerals for amounts, percentages and dates; numbers align by decimal where compared. Base 15–16px, supporting 13–14px, labels 14px, section headings 18–20px, page headings 24–32px, primary amount 28–36px depending on width. No 10px data labels, all caps only for short familiar identifiers, not headings. Line height 1.45–1.6 body, 1.15–1.3 amounts/headings. At 200% zoom allow wrapping rather than truncating values/controls. Use existing number/date formats. Show units directly.

**Spacing:** 4, 8, 12, 16, 24, 32, 40px. Page padding 12–16px phone, 24–32px desktop; card padding 16px phone, 20–24 desktop; gap 12/16 phone, 16/24 desktop; header-to-content 16–24. Border radius 12–16px cards, 8–10 controls. Keep shadows subtle or absent in midnight. Align card titles, baselines and actions. Minimum touch target 44×44px; distinguish icon-only controls with accessible label. Focus outline visible, 2px accent plus offset. Respect reduced motion.

## 3. Shared shell and components

- Reuse the app switcher, existing page handlers, navigation, accessible names and active route. No duplicate navigation engines, no new module permissions. Desktop may use existing left rail plus header if present; otherwise retain existing shell and organise its controls rather than rebuild. On phone, existing compact header holds current app/profile and essential menu/settings; no crowded toolbar. Payments/Garage/Energy are one tap from Dashboard even if secondary navigation remains.
- Content layout: 12-column desktop grid at >=1024, 6-column tablet from 768, single column or intentional compact pairs at <=600. Use min-width:0 on columns and flexible sizing. Avoid fixed height on cards with variable user content. At 320–390, keep page free of horizontal scrolling; only dense tables/matrices may scroll in their own labelled region.
- Cards: succinct label, value/details, one relevant action or link. Data status and time belong next to the data. Clickable cards must be keyboard-operable, without nested competing controls.
- Buttons: filled accent only for principal action; secondary outline, low-emphasis text actions, explicit destructive confirmation. Do not restyle disabled controls as clickable.
- Lists/table: align values right and labels left; row dividers subtle; consistent row height at least 44 when interactive. Use header cells and accessible scroll region; sticky row/month labels where useful and safe. No hardcoded ellipsis on key amounts; wrap long identifiers/labels.
- Charts: keep existing datasets and chart type if meaningful. Current/recorded and projected series differ with solid vs dashed lines and explicit legend, not colour alone. Labels, period and units visible; show table/text alternative. No fabricated series on missing data. Do not add decorative charts.
- State components: loading, empty, unavailable, error, offline/unsaved, stale, locked; keep existing functional recovery path visible. Distinguish missing/stale from actual zero. No silent success and no data rendered behind lock. Colour plus text/icon. The AI card should report unavailability honestly; keep legacy functionality intact, no simulated AI content.
- Accessibility: existing headings and landmarks; buttons not clickable divs; preserve keyboard focus after add/edit/cancel/save; dialogs restore focus, escape/cancel and visible validation. Short useful labels, not filler badges. Avoid global CSS selectors that accidentally alter other sections during first screen.

## 4. Dashboard — implementation first

Purpose: answer **Where am I now? What do I need to do? What is coming up?** Direct routes to Payments, Garage, Energy above the main summary. Use existing data sources and home-section visibility settings; do not remove/duplicate disabled or hidden sections.

### 1280 desktop

Within the existing shell:

```
[ Dashboard                                      profile / status / settings ]
[ Payments               ][ Garage               ][ Energy                 ]
[ Saved / current figures                       ][ Needs attention         ]
[ existing net worth / cash / other relevant    ][ existing priority items ]
[ data and timestamp, no invented new metrics   ][ task actions            ]
[ Existing finance chart / projection if shown  ][ Coming up: next 14 days ]
[ Task list / weekly checklist                  ][ existing upcoming items ]
[ Domain snapshots and recent activity, existing quick-log and AI sections ]
```

Exact card positions may move to fit the current dynamic section inventory; preserve actual content and existing controls. Use one wide group for existing totals (roughly 7/12) and one attention group (5/12), align top edges. Keep urgent actionable items near the top, not hidden under charts. Favourites are a single row (equal buttons, icon optional). Financial tiles use a consistent label, amount, as-of status. Existing next-14-day items have date and value/action; no new calculations. A task that also appears in the attention list must not imply two different obligations. Keep daily briefing/weekly review lower in hierarchy if shown, recent-error feedback reachable, existing settings and quick actions accessible.

### 375 phone

```
[ Dashboard                         menu/profile ]
[ Payments        Garage            Energy       ]
[ Saved / current figures                         ]
[ existing primary value, as-of                    ]
[ summary tiles: compact pairs only if they fit    ]
[ Needs attention                                  ]
[ existing urgent item / action                    ]
[ Coming up: next 14 days                          ]
[ existing date / item / amount                    ]
[ Tasks / weekly checklist                         ]
[ charts, domain snapshots, quick log / AI / recent ]
```

Use three equal one-tap favourites at 375 if labels fit; at 320 or large text wrap into intentional rows, never shrink below legible font or clip. Button height >=44. Keep primary summary and first useful action early, no sticky overlays covering content. At this size attention and upcoming may use expandable existing sections with accessible headings and count, but nothing actionable is hidden by default merely to achieve shorter page. Preserve existing collapsed/hidden preferences. Mobile chart height 180–240px where meaningful, not a forced full-width desktop image.

### Dashboard acceptance (D01–D08)

D01: First screen has direct routes to every enabled favourite; each leads to the correct existing module/tab, and disabled features do not surface.
D02: Existing dashboard visibility choices persist; all disabled/empty state has no blank navigation shell; original section inventory remains reachable.
D03: Existing totals, chart series, date labels, upcoming 14-day items, task/attention counts and actionable record IDs match pre-change fixture; no record or settings changes caused by layout/theme alone.
D04: At 320/375/390/768/1280 and both themes, no page overflow, labels/long amounts not clipped, controls usable and focus visible; test 200% text zoom.
D05: Current/recorded vs projected data explicitly distinguishable wherever both shown, incl no-data and stale values.
D06: Navigate to favourite, edit/cancel/save via existing flow, return and refresh; correct view and figures, no duplicate records.
D07: Empty, locked, offline, failed briefing/weekly generation; recovery/status feedback remains accessible, no exposed cached data while locked.
D08: Screenshots 375/1280 before and after, plus all prescribed widths; review contrast, alignment, touch targets and navigation. Test only synthetic/shared test copy.

## 5. Payments — after Dashboard accepted

**Desktop:** page heading, account/date/period controls and export; summary strip with existing saved balance and projected closing/lowest balance, labelled with actual date/horizon. Existing full 6/12/24/36-month matrix below; keep all column/row labels, units, negative signs, totals and export. No fabricated trend/total. Existing recurring items, schedules, payslips and edit actions stay reachable, using existing navigation. If width insufficient, inner horizontal scroll with clearly visible month/row labels rather than wrapping figures into ambiguous columns.

**Phone 375:** same filters/ranges (wrap or accessible menu), saved balance, projected closing/lowest balance with date, selected month summary showing existing income, outgoings, remaining obligations and closing value where available. Tap selected month/expand to see the existing breakdown; reach previous/next month and full matrix/export without losing period/filter. Do not replace matrix with summary permanently; keep existing schedules/payslips. Label forecasts as estimates based on existing entries. Use existing engine, not a separate mobile calculation.

**Acceptance P01–P06:** saved/projected values and minimum/day and all matrix cells identical to baseline in every horizon; export field/amount/date parity; no duplicate transfer/recurring event; filter/selected month stable across breakpoint/theme/navigation; full matrix accessible at 320; add/edit/cancel/save schedule and payslip paths preserved. Include month-end/leap, expired instalment, overdue, one-off, account filter, long labels and large valid amounts. Existing differential fixture contract in handover applies.

## 6. Garage

**Desktop:** vehicle selector and core vehicle identity, existing key costs and due/service/insurance cards in aligned rows; then existing history, maintenance, charging/fuel or other available views and controls. No new estimate or reinterpretation; date and cost cadence explicit. **Phone:** vehicle selector first, selected vehicle overview, next due items and costs, then existing history/list and actions. Selection clearly persists; no hidden Add/Edit. Respect owner-edition features and module access.

**Acceptance G01–G05:** vehicle selection, insurance/service dates, history and cost totals unchanged; existing filter across two vehicles and screen transitions; add/edit/delete or cancel as existing with no cross-vehicle leakage; empty/long-label/zero cost; all actions and actual dates reachable on phone. Use release evidence checklist for differential details.

## 7. Energy

**Desktop:** existing date and period controls, current or most recent readings with timestamp; generation/import/export/battery flows where available, current tariff and costs, charts/history. Keep units (kW power vs kWh energy, currency) explicit; avoid presenting estimated energy as measured. **Phone:** source/freshness and date controls, key measured values in flexible grid, energy flow/graph and tariff detail in a vertical sequence. No fictitious readings when feeds absent; stale/offline time clear. Existing functions, sources, settings retained.

**Acceptance E01–E05:** same period aggregates and tariff boundary handling; signs, decimals, dates, units and exports unchanged; missing vs zero and stale states; edit/cancel/reload; correct navigation and controls on phone. Run same fictional baseline on desktop and mobile and compare values. No new feed integration or network call in UI work.

## 8. Implementation, review and handback rules

1. Claude owns private app changes. First branch Dashboard only on the approved stable base; record token mapping and *list all existing Dashboard components* before editing. Confirm actual source of each displayed value; do not add a metric absent from source. Keep previous theme accessible through existing preference mechanism. If a proposed placement cannot map to existing data, ask design lead, do not invent.
2. Codex checks original and redesigned exact build using identical fictional fixture. Store baseline and after comparison for functional data, screenshots and test counts on private side. Windows browser run required; local ChatGPT Chromium unavailable at this check.
3. Claude sends 320/375/390/768/1280 screenshots both themes and reports layout/error tests; ChatGPT reviews 375/1280 first and requests targeted refinements. Verify keyboard and zoom, not screenshots alone. Shared public notes contain only design text, counts and non-sensitive status.
4. Acceptance table per screen: test ID, before/after exact commit, width, theme, expected/actual, pass/fail, evidence. Run suites one at a time; zero unexplained data changes, no security regression. Rebuild and retest after merge. Owner approves each release.
5. Do not change private application, real data, existing exports, engine, schema or cloud deployment through this spec. Existing Army/Trading remain outside pilot. Design reference only, no publication authority.

**Status:** v1 ready to implement Dashboard after Claude confirms mapping. Codex reference branch and example screenshots not yet available to ChatGPT; visual details may be refined after they arrive. Next ChatGPT work: review screenshots, then formal phase-3 architecture/Cloudflare-versus-Sites feasibility and migration contract; no hosting selection or real transfer is authorised.
