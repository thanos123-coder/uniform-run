import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { example } from "./engine.mjs";
import { calculate, csv, readTable, validate, convert } from "./workspace.mjs";
const key = Object.keys(example)[0];
test("deterministic, JSON portable and leaves input intact", () => {
  const copy = structuredClone(example),
    result = calculate(copy);
  assert.deepEqual(copy, example);
  assert.deepEqual(result, calculate(structuredClone(example)));
  assert.deepEqual(JSON.parse(JSON.stringify(result)), JSON.parse(JSON.stringify(calculate(example))));
  assert.ok(Object.values(result).some((rows) => rows.length));
});
test("example file and all CSV input tables round trip", () => {
  assert.deepEqual(JSON.parse(readFileSync(new URL("./example.json", import.meta.url))), example);
  for (const [k, rows] of Object.entries(example))
    assert.deepEqual(readTable(csv(rows, undefined, false), k), rows);
});
test("CSV escaping and spreadsheet safety", () => {
  assert.equal(csv([{ text: '=A1,"line"\nnext' }]), '"text"\r\n"\'=A1,""line""\nnext"\r\n');
  assert.throws(() => readTable('"oops', key), /Unclosed/);
  assert.throws(() => readTable("bad-header\n", key), /headers/);
  assert.throws(() => convert("", 0));
  assert.throws(() => convert("maybe", true));
});
test("reject unknown table, missing column and wrong type", () => {
  assert.throws(() => validate({ ...example, unexpected: [] }));
  const copy = structuredClone(example),
    field = Object.keys(copy[key][0])[0];
  copy[key][0][field] = null;
  assert.throws(() => validate(copy));
  delete copy[key][0][field];
  assert.throws(() => validate(copy));
});

import { serialize, checkSize, differences, handoffText } from "./workspace.mjs";
test("alternate case changes the intended decision", () => {
  const scene = JSON.parse(readFileSync(new URL("./scenario.json", import.meta.url)));
  const actual = calculate(scene.input);
  assert.ok(Object.hasOwn(actual, scene.table));
  assert.deepEqual(JSON.parse(JSON.stringify(actual[scene.table])), scene.expected);
  assert.notDeepEqual(actual[scene.table], calculate(example)[scene.table]);
});
test("a workspace export is readable and the size cap counts UTF-8 bytes", () => {
  assert.deepEqual(JSON.parse(serialize(example)), example);
  assert.throws(() => checkSize("α".repeat(4000001)), /8 MB/);
});
test("comparison respects duplicate counts, missing tables and column order", () => {
  const a = { one: "1", two: 2 },
    b = { two: 2, one: "1" };
  const diff = differences(
    { A: [a, a], B: [b], C: [b], D: [a, { two: 3 }] },
    { A: [b], B: [a], D: [{ two: 3 }, b] },
  );
  assert.deepEqual(diff.A.removed, [a]);
  assert.equal(diff.B.state, "unchanged");
  assert.equal(diff.C.state, "removed table");
  assert.equal(diff.D.state, "reordered");
});
test("the handoff names every output table and includes its limitations", () => {
  let product = JSON.parse(readFileSync(new URL("./product.json", import.meta.url)));
  let results = calculate(example),
    doc = handoffText(product, results);
  assert.ok(doc.includes(product.limits) && doc.includes(product.tip));
  for (let k of Object.keys(results)) assert.ok(doc.includes(k + " · "));
});
import { gridText } from "./workspace.mjs";
test("spreadsheet paste works with or without a header row", () => {
  for (const [name, rows] of Object.entries(example)) {
    const fields = Object.keys(rows[0]);
    let encoded = rows
      .map((r) => fields.map((k) => '"' + String(r[k]).replaceAll('"', '""') + '"').join("\t"))
      .join("\r\n");
    assert.deepEqual(gridText(encoded, name, false), rows);
    assert.deepEqual(gridText(fields.join("\t") + "\r\n" + encoded, name), rows);
    assert.throws(() => gridText(" ", name));
  }
});
test("Unicode, quotes, delimiters and leading zeroes survive raw table exchange", () => {
  for (const [table, rows] of Object.entries(example)) {
    const model = rows[0],
      fields = Object.keys(model).reverse();
    const samples = [
      "00042",
      "Μάθημα",
      "two,parts",
      "two\tcells",
      "a\nb",
      "'quoted'",
      'He said "yes"',
      "  ",
    ].map((value) =>
      Object.fromEntries(fields.map((k) => [k, typeof model[k] === "string" ? value : model[k]])),
    );
    const raw = csv(samples, fields, false);
    assert.deepEqual(readTable("\uFEFF" + raw, table), samples);
    assert.throws(() => readTable(raw + '\"broken', table));
  }
});

import { orderedRows, handoffDocument, parseGrid, mapGrid } from "./workspace.mjs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const product = JSON.parse(readFileSync(new URL("./product.json", import.meta.url)));
test("the decision guide points to a real output table", () => {
  const { upgrade } = product;
  assert.ok(Object.hasOwn(calculate(example), upgrade.table));
  assert.ok(upgrade.guide.length > 10 && upgrade.title && upgrade.limit && upgrade.example);
  assert.ok(handoffText(product, calculate(example)).includes(upgrade.limit));
});
test("custom import maps semicolon-separated records by position without sharing unused columns", () => {
  for (const [name, rows] of Object.entries(example)) {
    const fields = Object.keys(rows[0]),
      indices = fields.map((_, j) => fields.length - j);
    const quoted = (value) => '"' + String(value).replaceAll('"', '""') + '"';
    const source = [
      ["ignore", ...fields.map((f) => "from-" + f).reverse()],
      ...rows.map((r) => ["omit me", ...fields.map((f) => r[f]).reverse()]),
    ]
      .map((r) => r.map(quoted).join(";"))
      .join("\r\n");
    const parsed = parseGrid(source, ";");
    assert.deepEqual(mapGrid(parsed, name, indices), rows);
    assert.throws(
      () =>
        mapGrid(
          parsed,
          name,
          indices.map(() => -1),
        ),
      /Choose/,
    );
    if (indices.length > 1)
      assert.throws(
        () =>
          mapGrid(
            parsed,
            name,
            indices.map(() => 1),
          ),
        /only once/,
      );
  }
});
test("mapped import rejects ragged records and retains quoted line breaks", () => {
  const table = parseGrid('first;second\n"note;\nmore";009', ";");
  assert.equal(table.rows[0][0], "note;\nmore");
  assert.equal(table.rows[0][1], "009");
  assert.throws(() => parseGrid("one,two\n3"), /record 2/);
  assert.throws(() => parseGrid('a,b\n"bad', ","), /Unclosed/);
});
test("table ordering is numeric, stable and leaves the underlying decision unchanged", () => {
  const rows = [{ a: 10 }, { a: 2, id: "B" }, { a: 2, id: "A" }, {}];
  assert.deepEqual(orderedRows(rows, "a"), [rows[1], rows[2], rows[0], rows[3]]);
  assert.deepEqual(orderedRows(rows, "a", true), rows);
  assert.equal(orderedRows(rows, ""), rows);
});
test("the portable report renders untrusted text as data with no executable content", () => {
  const html = handoffDocument(product, {
    checks: [{ name: '"></td><script>alert(1)</script>', n: 3 }],
    other: [],
  });
  assert.ok(!/<script\b/i.test(html));
  assert.ok(html.includes("&lt;script&gt;") && html.includes("No rows.") && html.includes('href="#t1"'));
  assert.ok(html.includes("default-src 'none'"));
  assert.throws(() => handoffDocument(product, { large: Array(50001).fill({}) }), /50,000/);
});
test("CLI case comparison and portable report agree with the workspace", () => {
  const cli = (...flags) =>
    execFileSync(process.execPath, [fileURLToPath(new URL("./cli.mjs", import.meta.url)), ...flags], {
      encoding: "utf8",
    });
  const scene = JSON.parse(readFileSync(new URL("./scenario.json", import.meta.url)));
  assert.deepEqual(
    JSON.parse(cli("--scenario", "--compare", "--demo")),
    JSON.parse(JSON.stringify(differences(calculate(example), calculate(scene.input)))),
  );
  assert.equal(cli("--demo", "--html"), handoffDocument(product, calculate(example)));
});

import { checkResult, checkPrintSize, columns } from "./workspace.mjs";
test("reject nonfinite values, nested cells, single giant strings and aggregate text expansion", () => {
  for (const value of [Infinity, NaN, null, undefined, {}, [], 1n])
    assert.throws(() => checkResult({ data: [{ value }] }), /unsupported/);
  assert.throws(() => checkResult({ data: [{ label: "x".repeat(8000001) }] }), /too large/);
  const row = { label: "z".repeat(20000) };
  assert.throws(() => checkResult({ data: Array(3200).fill(row) }), /too large/);
  const valid = { data: [{ text: "ok", value: 1 }, { flag: true }] };
  assert.equal(checkResult(valid), valid);
  assert.deepEqual(columns(valid.data), ["text", "value", "flag"]);
});
test("direct printing checks all tables and never silently truncates a report", () => {
  assert.equal(checkPrintSize({ a: [{ one: 1 }], b: [{ two: 2 }] }), 2);
  assert.throws(() => checkPrintSize({ a: Array(10000).fill({ x: 1 }), b: [{}] }), /printing/);
  assert.throws(
    () => checkPrintSize({ a: Array(9999).fill({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7 }) }),
    /printing/,
  );
  assert.throws(() => checkPrintSize({ a: Array(401).fill({ label: "x".repeat(10000) }) }), /printing/);
});
test("the second decision guide accompanies saved reports", () => {
  const r = calculate(example);
  assert.ok(product.review.guide.length > 10 && product.review.limit.length > 10);
  const text = handoffText(product, r);
  assert.ok(text.includes(product.review.guide) && text.includes(product.review.limit));
  const html = handoffDocument(product, r);
  const decode = (s) =>
    s
      .replaceAll("&#39;", "'")
      .replaceAll("&quot;", '"')
      .replaceAll("&gt;", ">")
      .replaceAll("&lt;", "<")
      .replaceAll("&amp;", "&");
  assert.ok(decode(html).includes(product.review.guide) && decode(html).includes(product.review.limit));
});
