import { test } from "node:test";
import assert from "node:assert/strict";
import { example, analyze } from "./engine.mjs";
test("One spare or one extra wash eliminates the Wednesday shortage", () => {
  const data = structuredClone(example);
  const r = analyze(data);
  assert.deepEqual(
    r.options.map((o) => o.totalMissed),
    [1, 0, 0],
  );
  assert.equal(r.options[0].firstShortage, "2026-06-03");
  for (const d of r.daily) assert.equal(d.clean + d.worn + d.away, d.scenario === "Spare" ? 3 : 2);
});
test("An evening wash cannot fix the same morning", () => {
  const data = structuredClone(example);
  data.washes[1].send = "2026-06-03";
  data.washes[1].back = "2026-06-04";
  assert.equal(analyze(data).options[2].totalMissed, 1);
});
test("Multiple requests accumulate and no missing shirt goes into laundry", () => {
  const data = structuredClone(example);
  data.wear.push({ ...data.wear[0], count: 3 });
  const d = analyze(data).daily[0];
  assert.equal(d.requested, 4);
  assert.equal(d.missing, 2);
  assert.equal(d.sent, 2);
});
test("Return dates must follow dispatch", () => {
  const data = structuredClone(example);
  data.washes[0].back = data.washes[0].send;
  assert.throws(() => analyze(data), /later/);
});

test("Competing evening washes record zero dispatches and respect wash code order", () => {
  const x = structuredClone(example);
  x.washes[1].send = "2026-06-01";
  const rows = analyze(x).dispatches.filter((v) => v.scenario === "Trial wash");
  assert.deepEqual(
    rows.map((v) => [v.wash, v.sent]),
    [
      ["Extra", 1],
      ["Monday", 0],
    ],
  );
});

test("The regular calendar needs three shirts and the trial needs two", () => {
  assert.deepEqual(
    analyze(example).stockTargets.map((r) => [r.minimumClean, r.peakDay, r.extraNeeded]),
    [
      [3, "2026-06-03", 1],
      [2, "2026-06-02", 0],
    ],
  );
});
test("A minimum can exceed a single spare, while unused kits retain all stock", () => {
  const d = structuredClone(example);
  d.washes = [];
  d.garments[0].clean = 1;
  d.wear.push({ ...d.wear[0], day: "2026-06-04" });
  d.garments.push({ kit: "Other size", clean: 5 });
  const r = analyze(d).stockTargets;
  assert.deepEqual([r[0].extraNeeded, r[0].minimumClean, r[1].surplus, r[1].peakDay], [3, 4, 5, ""]);
});
test("Brute-force starting counts confirm the minima under competing evening limits", () => {
  const d = structuredClone(example);
  d.washes.push({ ...d.washes[0], wash: "Earlier", limit: 1, back: "2026-06-02" });
  for (const n of [1, 2, 3]) {
    d.wear[0].count = n;
    for (const r of analyze(d).stockTargets) {
      const misses = (clean) =>
        analyze({ ...d, garments: [{ ...d.garments[0], clean }] }).options.find(
          (o) => o.scenario === r.calendar,
        ).totalMissed;
      for (let clean = 0; clean <= n + 2; clean++) assert.equal(misses(clean) === 0, clean >= r.minimumClean);
    }
  }
});

test("Spare fast-wash slots release earlier batches once, including a same-morning return", () => {
  const x = structuredClone(example);
  x.wear[0].count = 2;
  x.wear[2].count = 4;
  x.washes[1].limit = 2;
  x.washes.push({ ...x.washes[1], wash: "Fast", limit: 2, trial: false });
  const { fasterReturns } = analyze(x);
  assert.deepEqual(
    fasterReturns.map((r) => [r.calendar, r.holdFrom, r.sendWith, r.units, r.earlierReturn]),
    [
      ["Baseline", "Monday", "Fast", 1, "2026-06-03"],
      ["Trial wash", "Monday", "Extra", 1, "2026-06-03"],
      ["Trial wash", "Monday", "Fast", 1, "2026-06-03"],
    ],
  );
  x.washes[0].back = "2026-06-03";
  assert.deepEqual(analyze(x).fasterReturns, []);
});
