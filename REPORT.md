# Uniform Run

Household logistics · Product report · Version 0.2.0 · 15 December 2026

**Find when the family will run out of clean school or work clothing under its actual wash and return calendar.**

## Who would open it

A parent, Lu, has two matching school shirts for three mornings. Monday’s shirt returns from laundry on Thursday. Wednesday is short by one. Lu wants to test a Tuesday evening wash returning Wednesday against simply having one spare.

## Size the starting wardrobe

A family sees that one extra shirt still leaves a shortage. Uniform Run simulates the current stock, a single spare and an optional wash separately. It cannot say how many clean shirts would cover every morning or whether a faster wash removes the need for more than one spare.

A separate full-demand replay calculates the minimum clean inventory for each kit and wash calendar.

Select `stockTargets` in **Results**. Check minimumClean for the smallest starting count that meets every recorded morning. Compare extraNeeded across the regular and trial calendars, then check peakDay for the first date requiring that many items.

**Worked example** — The regular calendar needs three shirts by June 3. Including the trial wash reduces the starting requirement to two.

## Research and comparison

* [Anton Uniforms wardrobe guide](https://antonuniforms.com/blogs/news/how-many-school-uniforms-does-your-child-need) — The supplier’s suggested quantities vary with how often the family washes each week and which pieces are worn daily. This gives a starting estimate before checking actual return dates.

* [CATELS linen inventory example](https://www.catels.com/resources/hotel-linen-par-levels) — The example separates pieces in service, in laundry and on the shelf. It highlights how time away from stock affects the number of interchangeable sets needed.

A weekly shopping chart helps estimate a wardrobe. Uniform Run has enough information to calculate a minimum for the recorded dates because every wash has its own send time, return morning and limit. Two washes per week can give different results depending on which mornings they serve.

## Design and verification for version 0.2

Show the minimum starting stock for each kit under the normal calendar and again with its optional wash. Give the first date that determines each minimum, additional units needed and any existing surplus over that minimum.

Replay each calendar assuming every request is filled. After morning returns, count prior issued units still worn or away plus today’s demand. The largest such number is necessary and sufficient because evening dispatches follow the same fixed rule whenever all earlier issues succeeded. Send only actual worn units up to each limit. Keep the existing actual-stock ledger separate.

**Check this case** — The sample requires three shirts under the normal schedule, reaching its maximum on June 3. Including the trial wash reduces the minimum to two. A trial returning June 4 cannot help June 3. With one shirt and four wear dates before any return, three extras are needed.

This is a minimum for the dates and dispatch order entered. It has no allowance for damage, unscheduled wear or shared wash capacity across kits.

**Implementation limits** — The counts assume the entered evening dispatch order and morning returns. They omit unscheduled wear and shared limits across kits.

## Follow-up review

A wash comparison finds garments sent away past the first peak that could return sooner in unused slots on a later wash.

Use fasterReturns to see how many units to hold back from holdFrom and send with sendWith. Check the return against peakDay for the chosen calendar.

**Regression case** — Two units sent in Monday’s slow wash can each use a different fast wash slot before the trial peak. Returning Monday’s batch on the peak morning removes both suggestions.

Suggestions assume full demand and require setting garments aside. They leave the original dispatch ledger and stock targets unchanged.

## Alternate example · The extra wash returns late

Move the trial return to June 4. Both the baseline and the extra wash miss one shirt on June 3, while a spare still covers all mornings.

Choose **Compare examples** in the app. It sets the built-in example as a baseline, loads the alternate inputs and selects the `options` result. Review the changed rows. Use Undo to return to the previous input or Restore example to start over.

**Review tip** — Washes on the same evening take worn garments in wash-code order. Check dispatches before relying on a trial wash to return a spare.

## Why build a separate tool

Simulate daily clean, worn and in-wash counts by size and compare adding one wash with keeping a spare for each first shortage.

Try that task with [jpdempsey/closet](https://github.com/jpdempsey/closet) or your existing workflow as a benchmark. Include preparation time in the comparison. The specific question is whether the resulting decision is useful enough to repeat.

The GitHub screen used two queries. [`wardrobe laundry planner stars:>=1000`](https://github.com/search?type=repositories&q=wardrobe+laundry+planner+stars%3A%3E%3D1000) returned 0 of up to 12 leads. [`wardrobe laundry planner in:name,description,topics stars:1..999`](https://github.com/search?type=repositories&q=wardrobe+laundry+planner+in%3Aname%2Cdescription%2Ctopics+stars%3A1..999) returned 1 of up to 5 leads. The counts include unrelated results and may change. The comparison project was selected separately. Similar work may exist elsewhere.

## What to bring

* **`garments`** — Use a unique kit code including wearer and size, plus a nonnegative whole count clean at the start. All garments begin clean.

* **`wear`** — Each row requests count whole garments from kit on a day in YYYY-MM-DD. Multiple requests on a date add together.

* **`washes`** — Each wash has a unique wash code, kit, evening send and later morning back dates, a positive whole limit and boolean trial. Mark at most one optional wash per kit.

Start with one small case that you can check by hand. Keep identifiers as text where the example uses text, including leading zeroes. Use consistent units throughout a case. Replace sample tables together so that references stay meaningful. Use aliases for personal records. When possible, work on copies with sensitive columns removed.

## How the decision works

For each kit, process morning returns, issue clean units, then send worn units up to each evening limit in wash code order. Record unmet demand without inventing worn garments. Replay with one extra starting unit and separately with the trial wash when supplied. Compare first shortage and total missed units.

## What to do with the result

Use daily to inspect clean, worn and away counts by scenario. Compare options to choose where to test a spare or a different wash. Verify return dates before relying on them.

Keep a baseline before changing assumptions. Compare the rows affected by a single change and retain the original input with the decision. A reviewer should be able to reproduce the conclusion and point to the records behind it.

## Data reference

Input headers and cell types follow the bundled example.

* **`garments`** — `kit` (string), `clean` (number)

* **`wear`** — `kit` (string), `day` (string), `count` (number)

* **`washes`** — `wash` (string), `kit` (string), `send` (string), `back` (string), `limit` (number), `trial` (boolean)

The counts below compare the original example with the alternate case, in that order. Columns are those observed in the two runs. Other inputs can reveal additional diagnostics.

* **`options`** · 3 → 3 rows. `kit`, `scenario`, `firstShortage`, `totalMissed`.

* **`daily`** · 12 → 12 rows. `kit`, `scenario`, `day`, `returned`, `requested`, `issued`, `missing`, `sent`, `clean`, `worn`, `away`.

* **`dispatches`** · 4 → 4 rows. `kit`, `scenario`, `day`, `wash`, `limit`, `sent`, `back`.

* **`stockTargets`** · 2 → 2 rows. `kit`, `calendar`, `startingClean`, `minimumClean`, `peakDay`, `extraNeeded`, `surplus`.

* **`fasterReturns`** · 0 → 0 rows. Empty in both examples.

## Components and data flow

1. **Workspace.** An offline page opens with editable sample data. The table editor handles adding, duplicating and removing records. Whole-workspace JSON preserves data types and supports a repeatable handoff. Load a table from a matching CSV or paste cells copied from a spreadsheet. Use Match columns to map renamed headers, semicolon exports or tab-delimited data and skip unused columns. When pasting without a header, follow the displayed column order.
2. **Input checks.** The example defines table names, required columns and cell types. A shared validator rejects malformed records before the product rules run. The decision engine applies the domain rules above. Errors must leave the input available for correction.
3. **Calculation.** A standalone JavaScript module consumes the supplied records. It makes no calls to remote services. The same calculation powers the command line and the browser edition so the example can become an automated regression check.
4. **Review.** Output tables retain detail for inspection. Filter the rows to investigate a particular case. Select a result header to sort, reverse or reset its order. Set a baseline and review the added and removed rows before acting. An empty table may mean no matching evidence, so interpret it alongside the other results and the stated limitations.
5. **Handoff.** Save the source workspace separately from the result. JSON preserves the calculated values. A CSV supplies a single result table for a spreadsheet. Direct printing includes all result tables together, up to 10,000 rows, 60,000 cells and four million text characters. Larger cases need a file export. The plain-text and static HTML reports include every current output table with the limitations. HTML export supports up to 50,000 rows and 24 million characters of table body markup. Anyone receiving those files can read their contents.
6. **Recovery.** The browser works in memory. An explicit workspace download provides a checkpoint that survives closing the page. A file must fit within 8 MB in UTF-8. Oversized saves are blocked. Results have a separate conservative budget of 64 million UTF-16 code units for indented JSON, with a limit of eight million per value. Split calculations that exceed it. Store it privately. Edits to the working copy do not change the external source files.

## Boundaries and failure modes

Kits cannot exchange sizes. Each worn unit needs washing before reuse. Separate kit limits must reflect actual shared capacity.

## Acceptance cases

Two shirts leave Wednesday short. One spare closes that gap. A Wednesday evening send cannot satisfy that morning’s request.

Also check a malformed import, compare a repeated run with identical data and verify the saved result independently of screen formatting. Treat the cases above as a test specification. The automated test files define the checks actually run.

Product checks in `engine.test.mjs` include the following cases.

* One spare or one extra wash eliminates the Wednesday shortage
* An evening wash cannot fix the same morning
* Multiple requests accumulate and no missing shirt goes into laundry
* Return dates must follow dispatch
* Competing evening washes record zero dispatches and respect wash code order
* The regular calendar needs three shirts and the trial needs two
* A minimum can exceed a single spare, while unused kits retain all stock
* Brute-force starting counts confirm the minima under competing evening limits
* Spare fast-wash slots release earlier batches once, including a same-morning return

## Pilot before broader release

Run the next school week alongside your calendar. Record unexpected shortages and avoidable extra wash runs.

Record setup time as well as time spent interpreting results. Ask a second person to work from the export without coaching. If the incumbent catches the same issues faster or the preparation cost exceeds the benefit, revisit the workflow before promotion. No pilot, adoption figure or future star count is implied.
