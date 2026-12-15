# Uniform Run

Find when the family will run out of clean school or work clothing under its actual wash and return calendar.

A parent, Lu, has two matching school shirts for three mornings. Monday’s shirt returns from laundry on Thursday. Wednesday is short by one. Lu wants to test a Tuesday evening wash returning Wednesday against simply having one spare.

## Size the starting wardrobe

A separate full-demand replay calculates the minimum clean inventory for each kit and wash calendar. The regular calendar needs three shirts by June 3. Including the trial wash reduces the starting requirement to two.

A wash comparison finds garments sent away past the first peak that could return sooner in unused slots on a later wash.

![Uniform Run offline decision workspace](preview.png)

## Try it locally

Download and extract the source. Open [index.html](index.html) directly in a modern desktop browser. The example runs immediately. It needs no account, server or package installation.

1. Choose **Set baseline** below the inputs. Change one value in the sample and press **Calculate**. Compare the rows in each result tab.
2. Use **Open JSON** for a whole case, or replace individual tables with **Import CSV**. Choose **Paste cells** for tab-separated rows copied from a spreadsheet. Use the displayed headers or uncheck the header box and keep the exact order. The arrow buttons move rows when sequence or tie-breaking matters. Export CSV headers from the selected input tab. Match the displayed column names and the example’s cell types. Boolean fields use true or false. An imported table replaces the whole active table.
3. If your headers differ, choose **Match columns**. Load a comma, tab or semicolon file. Assign each field once using the preview of the first row. Extra columns are ignored. Press **Replace table** to apply the mapping. Undo and Redo step through up to twelve edits.
4. Save a workspace before closing the page. A results download contains computed tables only. Use JSON for exact values, or filter a table and export matches as CSV. Formula-like text in CSV receives a protective apostrophe. Direct printing includes all result tables up to 10,000 rows, 60,000 cells and four million text characters. Use a file export for larger runs.

## Read the decision

Select `stockTargets` in Results. Check minimumClean for the smallest starting count that meets every recorded morning. Compare extraNeeded across the regular and trial calendars, then check peakDay for the first date requiring that many items.

Use fasterReturns to see how many units to hold back from holdFrom and send with sendWith. Check the return against peakDay for the chosen calendar.

The counts assume the entered evening dispatch order and morning returns. They omit unscheduled wear and shared limits across kits. Suggestions assume full demand and require setting garments aside. They leave the original dispatch ledger and stock targets unchanged.

Click a result header once to sort, again to reverse, and a third time to restore the calculated order. With a baseline set, use the row menu to inspect additions, removals or the previous table. CSV exports follow the selected view and include matches across all pages. **Save HTML report** writes a script-free, printable copy of the complete current results, up to 50,000 rows and 24 million characters of table body markup. Results can contain private values. Check the report before sharing.

## Compare two cases

**The extra wash returns late** — Move the trial return to June 4. Both the baseline and the extra wash miss one shirt on June 3, while a spare still covers all mornings.

Choose **Compare examples** to load the second case and inspect `options`. The [scenario file](scenario.json) includes the changed input and expected rows. **Undo** brings your previous input back. **Start blank** clears all tables and removes the baseline. For a printable handoff choose **Save text report**. The report includes all results and limits. It can contain private information.

Washes on the same evening take worn garments in wash-code order. Check dispatches before relying on a trial wash to return a spare.

## Input reference

- **`garments`** · Use a unique kit code including wearer and size, plus a nonnegative whole count clean at the start. All garments begin clean.
  
  Headers — `kit`, `clean`
- **`wear`** · Each row requests count whole garments from kit on a day in YYYY-MM-DD. Multiple requests on a date add together.
  
  Headers — `kit`, `day`, `count`
- **`washes`** · Each wash has a unique wash code, kit, evening send and later morning back dates, a positive whole limit and boolean trial. Mark at most one optional wash per kit.
  
  Headers — `wash`, `kit`, `send`, `back`, `limit`, `trial`

The shared reader accepts up to 20,000 rows per table and 20,000 characters per text field. Imports and saved workspaces are limited to 8,000,000 bytes in UTF-8. Use a smaller case if a save fails. Results have a separate conservative limit of 64 million UTF-16 code units of indented JSON, with up to eight million per value. Product limits may be tighter. Start from [example.json](example.json). Keep personal data outside this repository.

## Example result

- `options` · 3 sample rows
- `daily` · 12 sample rows
- `dispatches` · 4 sample rows
- `stockTargets` · 2 sample rows
- `fasterReturns` · 0 sample rows

First row of `stockTargets` from the included example

```json
{
  "kit": "Lu school M",
  "calendar": "Baseline",
  "startingClean": 2,
  "minimumClean": 3,
  "peakDay": "2026-06-03",
  "extraNeeded": 1,
  "surplus": 0
}
```

Use daily to inspect clean, worn and away counts by scenario. Compare options to choose where to test a spare or a different wash. Verify return dates before relying on them.

## Command line

Node.js 22 or newer is sufficient. There are no package dependencies.

```sh
node cli.mjs example.json
node cli.mjs --scenario --text
node cli.mjs --demo --csv stockTargets
node cli.mjs --scenario --compare --demo
node cli.mjs --demo --html > results.html
node cli.mjs --example > my-case.json
node cli.mjs my-case.json --replace garments=records.csv
npm test
```

Use `node cli.mjs revised.json --compare original.json` for row differences between saved cases. The last data command expects your own matching CSV file. Substitute `-` for the workspace path to read JSON from standard input. Use `--scenario --input` for the alternate workspace. Add `--input` to save a type-checked combined input instead of the results. For an optional local command, run `npm install --global .` in a trusted, extracted copy and use `uniform-run --demo`. Remove it with `npm uninstall --global uniform-run`.

## Method and limits

For each kit, process morning returns, issue clean units, then send worn units up to each evening limit in wash code order. Record unmet demand without inventing worn garments. Replay with one extra starting unit and separately with the trial wash when supplied. Compare first shortage and total missed units.

Kits cannot exchange sizes. Each worn unit needs washing before reuse. Separate kit limits must reflect actual shared capacity.

Read the [product report](REPORT.md) for examples, adjacent projects and acceptance cases. This is an early local release. Validate recommendations independently.

## Development

Edit the decision logic in engine.mjs. The workspace module handles types, CSV and result validation. The CLI and standalone page share that calculation. Regenerate index.html and example.json with `npm run build`. The tests check generated artifacts and calculation behavior.

[Contributing](CONTRIBUTING.md) · [Conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Support](SUPPORT.md) · [MIT license](LICENSE)
