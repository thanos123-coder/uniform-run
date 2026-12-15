import { example, analyze } from "./engine.mjs";

const keys = Object.keys;
function requireValue(ok, msg) {
  if (!ok) throw new Error(msg);
}
function record(row) {
  return row && typeof row === "object" && !Array.isArray(row);
}
function sameShape(row, shape, where) {
  requireValue(
    record(row) && keys(row).length === keys(shape).length && keys(shape).every((k) => Object.hasOwn(row, k)),
    where + " needs exactly " + keys(shape).join(", "),
  );
}
export function validate(data) {
  sameShape(data, example, "Workspace");
  for (const [table, rows] of Object.entries(data)) {
    requireValue(
      Array.isArray(rows) && rows.length <= 20000,
      table + " must be a table with up to 20,000 rows",
    );
    const schema = example[table][0];
    rows.forEach((row, i) => {
      const at = table + " row " + (i + 1);
      sameShape(row, schema, at);
      for (const [k, v] of Object.entries(row)) {
        requireValue(
          typeof v === typeof schema[k] && (typeof v !== "number" || Number.isFinite(v)),
          at + " · " + k + " must be " + typeof schema[k],
        );
        if (typeof v === "string")
          requireValue(v.length <= 20000, at + " · " + k + " is over 20,000 characters");
      }
    });
  }
  return data;
}
export function calculate(data) {
  return checkResult(analyze(validate(data)));
}
export function checkResult(result) {
  requireValue(record(result) && keys(result).length, "No output tables");
  // Bound expansion before comparisons and exports stringify a result.
  // Include indentation and quoting. Repeated values are charged each time.
  let room = 64000000;
  const bound = () =>
    requireValue(room >= 0, "Result too large to export. Split this case and calculate a smaller group.");
  const fieldLength = new Map(),
    lengths = new Map();
  function textSize(s) {
    // Avoid allocating an escaped copy of a value larger than the budget.
    requireValue(s.length <= 8000000, "Result too large to export. Shorten labels or split this case.");
    if (s.length < 64 && !/[\x00-\x1f"\\\uD800-\uDFFF]/.test(s)) return s.length + 2;
    if (lengths.has(s)) return lengths.get(s);
    const length = JSON.stringify(s).length;
    if (lengths.size < 4096) lengths.set(s, length);
    return length;
  }
  for (const [name, rows] of Object.entries(result)) {
    room -= textSize(name) + 16;
    bound();
    requireValue(Array.isArray(rows), name + " must be a table");
    for (const row of rows) {
      requireValue(record(row), name + " contains a non-finite or unsupported result");
      room -= 16;
      for (const field of keys(row)) {
        if (!fieldLength.has(field)) fieldLength.set(field, textSize(field) + 10);
        room -= fieldLength.get(field);
        const value = row[field];
        if (typeof value === "string") room -= textSize(value);
        else {
          requireValue(
            typeof value === "boolean" || Number.isFinite(value),
            name + " contains a non-finite or unsupported result",
          );
          room -= String(value).length;
        }
      }
      bound();
    }
  }
  return result;
}
export function columns(rows) {
  const headers = new Set();
  for (const row of rows) for (const field of keys(row)) headers.add(field);
  return [...headers];
}
// Printing uses live table cells. Reject a large document as a whole so no rows silently disappear.
export function checkPrintSize(results) {
  let rows = 0,
    cells = 0,
    chars = 0;
  const message =
    "This report is too large for direct printing. Use Save HTML report, JSON or CSV, or print a smaller case.";
  for (const table of Object.values(results)) {
    rows += table.length;
    requireValue(rows <= 10000, message);
    cells += table.length * columns(table).length;
    requireValue(cells <= 60000, message);
    for (const row of table) {
      for (const v of Object.values(row)) if (typeof v === "string") chars += v.length;
      requireValue(chars <= 4000000, message);
    }
  }
  return rows;
}
export function convert(value, model) {
  if (typeof model === "string") return value;
  let s = value.trim();
  if (typeof model === "boolean") {
    requireValue(/^(true|false)$/i.test(s), "Expected true or false");
    return s.toLowerCase() === "true";
  }
  requireValue(
    /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) && Number.isFinite(+s),
    "Expected a finite decimal number",
  );
  return +s;
}
// Strict CSV reader. Preserve leading zeroes in text and quoted line breaks.
export function parseGrid(text, delimiter = ",") {
  requireValue([",", "\t", ";"].includes(delimiter), "Choose a comma, semicolon or tab separator.");
  let rows = [],
    row = [],
    cell = "",
    inside = false,
    closed = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    let c = text[i];
    if (inside) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        inside = false;
        closed = true;
      }
    } else if (c === delimiter || c === "\r" || c === "\n") {
      requireValue(row.length < 500, "Use 500 columns or fewer.");
      row.push(cell);
      cell = "";
      closed = false;
      if (c !== delimiter) {
        if (c === "\r" && text[i + 1] === "\n") i++;
        requireValue(rows.length <= 20000, "At most 20,000 data rows per table.");
        rows.push(row);
        row = [];
      }
    } else if (c === '"' && !cell && !closed) inside = true;
    else {
      requireValue(!closed && c !== '"', "Unexpected character near CSV offset " + i);
      cell += c;
    }
  }
  requireValue(!inside, "Unclosed quoted CSV field");
  if (row.length || cell || closed) rows.push([...row, cell]);
  requireValue(rows.length <= 20001, "At most 20,000 data rows per table.");
  const names = rows.shift() || [];
  requireValue(names.length <= 500, "Use 500 columns or fewer.");
  rows.forEach((r, i) =>
    requireValue(r.length === names.length, "Wrong cell count on CSV record " + (i + 2)),
  );
  return { names, rows };
}
export function readTable(text, table, delimiter = ",") {
  const { names, rows } = parseGrid(text, delimiter);
  requireValue(Object.hasOwn(example, table), "Unknown input table");
  const model = example[table][0];
  requireValue(
    names.length === keys(model).length && keys(model).every((k) => names.includes(k)),
    "Expected headers " + keys(model).join(", "),
  );
  return mapGrid(
    { names, rows },
    table,
    keys(model).map((k) => names.indexOf(k)),
  );
}
// Bind columns by index. Two identically named source columns can be distinguished.
export function mapGrid({ names, rows }, table, indices) {
  requireValue(Object.hasOwn(example, table), "Unknown input table");
  const model = example[table][0],
    fields = keys(model);
  requireValue(
    indices.length === fields.length &&
      indices.every((j) => Number.isInteger(j) && j >= 0 && j < names.length),
    "Choose a source column for each field.",
  );
  requireValue(new Set(indices).size === indices.length, "Use each source column only once.");
  return rows.map((r, i) => {
    return Object.fromEntries(
      fields.map((k, j) => {
        try {
          requireValue(r[indices[j]].length <= 20000, "Over 20,000 characters");
          return [k, convert(r[indices[j]], model[k])];
        } catch (e) {
          throw new Error("CSV record " + (i + 2) + ", " + k + " · " + e.message);
        }
      }),
    );
  });
}
export function csv(rows, names = columns(rows), safe = true) {
  function quote(x) {
    let s = String(x ?? "");
    if (safe && typeof x === "string" && /^(?:\s*[=+\-@＝＋－＠]|[\r\n\t])/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  }
  return (
    [names, ...rows.map((r) => names.map((k) => r[k]))].map((r) => r.map(quote).join(",")).join("\r\n") +
    "\r\n"
  );
}

// Workspace JSON has one consistent byte limit for browser and command line.
// Try a compact representation when indentation alone would overflow it.
export function checkSize(text) {
  requireValue(
    new TextEncoder().encode(text).byteLength <= 8000000,
    "The workspace exceeds 8 MB. Reduce the input and try again.",
  );
  return text;
}
export function serialize(data) {
  validate(data);
  let text = JSON.stringify(data, null, 2) + "\n";
  if (new TextEncoder().encode(text).byteLength > 8000000) text = JSON.stringify(data) + "\n";
  return checkSize(text);
}
// Output rows are flat. Ignore key order, preserve types, multiplicity and original row order.
export function differences(before, after) {
  const result = Object.create(null);
  const encode = (r) => JSON.stringify(r, keys(r).sort());
  for (const name of new Set([...keys(before), ...keys(after)])) {
    const old = before[name] || [],
      current = after[name] || [];
    const counts = new Map(),
      added = [],
      removed = [];
    const a = old.map(encode),
      b = current.map(encode);
    for (const key of a) counts.set(key, (counts.get(key) || 0) + 1);
    for (let i = 0; i < b.length; i++) {
      let key = b[i];
      if (counts.get(key)) counts.set(key, counts.get(key) - 1);
      else added.push(current[i]);
    }
    for (let i = 0; i < a.length; i++) {
      let key = a[i];
      if (counts.get(key)) {
        removed.push(old[i]);
        counts.set(key, counts.get(key) - 1);
      }
    }
    const reordered = !added.length && !removed.length && a.some((k, i) => k !== b[i]);
    const state = !Object.hasOwn(before, name)
      ? "new table"
      : !Object.hasOwn(after, name)
        ? "removed table"
        : reordered
          ? "reordered"
          : added.length || removed.length
            ? "edited"
            : "unchanged";
    result[name] = { state, added, removed };
  }
  return result;
}
export function handoffText(meta, results) {
  const lines = [meta.name, meta.job, "", meta.handoff, "", meta.tip, ""];
  if (meta.upgrade) lines.push(meta.upgrade.title, meta.upgrade.guide, "");
  if (meta.review) lines.push(meta.review.guide, "");
  lines.push("Limits", meta.limits, meta.upgrade?.limit || "", meta.review?.limit || "", "");
  for (let [name, rows] of Object.entries(results)) {
    lines.push(name + " · " + rows.length + " rows", "-".repeat(34));
    for (let [n, row] of rows.entries()) {
      lines.push(
        String(n + 1) +
          ". " +
          Object.entries(row)
            .map(([field, value]) => field + " = " + JSON.stringify(value))
            .join("   "),
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function gridText(text, table, headers = true) {
  requireValue(text.trim().length > 0, "Paste one or more rows.");
  const names = keys(example[table][0]);
  const tab = "\t";
  if (!headers) text = names.join(tab) + "\n" + text;
  return readTable(checkSize(text), table, tab);
}

// Render a result-only document. No scripts, network, attached workspace or active links.
export function handoffDocument(meta, results) {
  const escape = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
    );
  const count = Object.values(results).reduce((n, rows) => n + rows.length, 0);
  requireValue(count <= 50000, "For more than 50,000 result rows, use JSON or CSV.");
  const heading = (s) =>
    escape(s)
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/^./, (s) => s.toUpperCase());
  let length = 0;
  const tables = Object.entries(results).map(([name, rows], i) => {
    const fields = columns(rows);
    const head = fields.map((k) => "<th scope=col>" + heading(k) + "</th>").join("");
    const body = rows
      .map((r) => {
        const row = "<tr>" + fields.map((k) => "<td>" + escape(r[k]) + "</td>").join("") + "</tr>";
        length += row.length;
        requireValue(
          length <= 24000000,
          "This HTML report is too large. Export individual tables or use JSON.",
        );
        return row;
      })
      .join("\n");
    return (
      '<section id="t' +
      i +
      '"><h2>' +
      heading(name) +
      " <small> · " +
      rows.length +
      "</small></h2>" +
      (rows.length
        ? "<div><table><thead><tr>" + head + "</tr></thead><tbody>" + body + "</tbody></table></div>"
        : "<p>No rows.</p>") +
      "</section>"
    );
  });
  const links = keys(results)
    .map((name, i) => '<a href="#t' + i + '">' + heading(name) + "</a>")
    .join(" ");
  return [
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\">",
    "<title>" + escape(meta.name) + " · Results</title>",
    "<style>body{margin:4vw auto;max-width:1080px;padding:0 4vw;color:#14323a;font:16px/1.5 system-ui,sans-serif}h1{font:42px Georgia}h2{font-size:21px;margin:26px 0 10px}p{max-width:80ch}a{display:inline-block;margin:4px 12px 4px 0;color:#155f59}div{overflow:auto}table{border-collapse:collapse;font:14px/1.4 system-ui;width:100%}td,th{border:1px solid #cad7d6;text-align:left;padding:9px;white-space:pre-wrap;overflow-wrap:anywhere;min-width:76px}th{background:#e6eeed}small{color:#4d6265;font-weight:400}section{border-top:1px solid #cedbd9;margin:26px 0}@media print{body{margin:0;padding:0}div{overflow:visible}table{table-layout:fixed;font-size:8pt}th,td{padding:3px;min-width:0}tr{break-inside:avoid}h2{break-after:avoid}nav{display:none}}</style>",
    "<body><small>OFFLINE REPORT · " +
      count +
      " RESULT ROWS</small><h1>" +
      escape(meta.name) +
      "</h1><p>" +
      escape(meta.job) +
      "</p>",
    "<p>" + escape(meta.handoff) + "</p><p>" + escape(meta.tip) + "</p>",
    meta.upgrade
      ? "<h2>" + escape(meta.upgrade.title) + "</h2><p>" + escape(meta.upgrade.guide) + "</p>"
      : "",
    meta.review ? "<p>" + escape(meta.review.guide) + "</p>" : "",
    '<nav aria-label="Results">' + links + "</nav>",
    ...tables,
    "<section><h2>Limits</h2><p>" +
      escape(meta.limits) +
      "</p><p>" +
      escape(meta.upgrade?.limit) +
      (meta.review ? "</p><p>" + escape(meta.review.limit) : "") +
      "</p><small>Review before sharing. Results may include private values.</small></section></body></html>",
  ].join("\n");
}
export function orderedRows(rows, column, descending = false) {
  if (!column) return rows;
  return rows.slice().sort((a, b) => {
    const x = a[column],
      y = b[column];
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined);
    const sign = descending ? -1 : 1;
    if (typeof x === typeof y) return sign * (x < y ? -1 : x > y ? 1 : 0);
    return sign * (typeof x < typeof y ? -1 : 1);
  });
}
