#!/usr/bin/env node
import { readFileSync, openSync, closeSync, readSync } from "node:fs";
import { example } from "./engine.mjs";
import {
  calculate,
  readTable,
  csv,
  serialize,
  checkSize,
  handoffText,
  handoffDocument,
  differences,
} from "./workspace.mjs";
const [source, ...flags] = process.argv.slice(2);
function read(path) {
  const source = path === "-" ? 0 : openSync(path, "r");
  const parts = [];
  let total = 0;
  try {
    for (;;) {
      const chunk = Buffer.allocUnsafe(Math.min(65536, 8000001 - total));
      const n = readSync(source, chunk, 0, chunk.length, null);
      if (!n) break;
      total += n;
      if (total > 8000000) throw Error("The workspace exceeds 8 MB. Reduce the input and try again.");
      parts.push(chunk.subarray(0, n));
    }
  } finally {
    if (path !== "-") closeSync(source);
  }
  const s = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts, total));
  checkSize(s);
  return s.replace(/^\uFEFF/, "");
}
function run() {
  if (!source || source === "--help")
    return "Pass a workspace JSON path, - for stdin, --demo, --scenario or --example. Optionally add --replace table=file.csv (repeatable), --csv resultName, --text for a report, --html for a self-contained results page, --compare baseline.json for a row comparison or --input to print the updated workspace.\n";
  const local = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
  let report = false,
    html = false,
    base = null;
  let data =
      source === "--scenario"
        ? local("./scenario.json").input
        : source === "--demo" || source === "--example"
          ? structuredClone(example)
          : JSON.parse(read(source)),
    output = null,
    input = source === "--example";
  for (let i = 0; i < flags.length; i++) {
    let arg = flags[i];
    if (arg === "--csv" && flags[i + 1]) output = flags[++i];
    else if (arg === "--text") report = true;
    else if (arg === "--html") html = true;
    else if (arg === "--compare" && flags[i + 1]) base = flags[++i];
    else if (arg === "--input") input = true;
    else if (arg === "--replace" && flags[i + 1]) {
      let spec = flags[++i],
        pos = spec.indexOf("="),
        key = spec.slice(0, pos);
      if (pos < 1 || !Object.hasOwn(example, key))
        throw Error("Expected table=path.csv using an existing input table");
      data[key] = readTable(read(spec.slice(pos + 1)), key);
    } else throw Error("Unknown or incomplete option " + arg);
  }
  if (Number(input) + Number(report) + Number(html) + Number(base !== null) + Number(output !== null) > 1)
    throw Error("Choose one output format");
  if (input) return serialize(data);
  if (flags.includes("--replace")) serialize(data);
  const result = calculate(data);
  if (html) return handoffDocument(local("./product.json"), result);
  if (base !== null) {
    const baseline =
      base === "--demo"
        ? example
        : base === "--scenario"
          ? local("./scenario.json").input
          : JSON.parse(read(base));
    return JSON.stringify(differences(calculate(baseline), result), null, 2) + "\n";
  }
  if (report) return handoffText(local("./product.json"), result);
  if (output !== null) {
    if (!Object.hasOwn(result, output)) throw Error("Choose one of " + Object.keys(result).join(", "));
    return csv(result[output]);
  }
  return JSON.stringify(result, null, 2) + "\n";
}
try {
  process.stdout.write(run());
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
