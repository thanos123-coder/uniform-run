const get = (id) => document.getElementById(id);
function el(tag, text) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  return n;
}
function button(text, fn) {
  let n = el("button", text);
  n.onclick = fn;
  return n;
}
const names = Object.keys,
  clone = structuredClone;
const pretty = (s) =>
  s
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/^./, (s) => s.toUpperCase());
let data = clone(example),
  active = names(data)[0],
  output,
  chosen,
  baseline,
  historyStack = [],
  redoStack = [],
  orderBy = "",
  downward = false,
  draft = false,
  inPage = 0,
  outPage = 0,
  comparisonData,
  dirty = false;
const size = 40;
function status(text, error = false) {
  get("status").className = error ? "error" : "";
  get("status").textContent = text;
}
function saveAs(filename, body, type = "application/json") {
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = meta.slug + "-" + filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function remember() {
  redoStack = [];
  get("redo").disabled = true;
  historyStack.push(clone(data));
  if (historyStack.length > 12) historyStack.shift();
  get("undo").disabled = false;
}
function changed() {
  dirty = true;
  get("scenarioNote").hidden = true;
  draft = true;
  get("results").hidden = true;
  status("Inputs changed. Calculate to refresh the results.");
}
function replace(next, record = true) {
  if (record) remember();
  data = next;
  inPage = 0;
  changed();
  edit();
  get("undo").disabled = !historyStack.length;
}
function tabs(id, obj, current, fn) {
  let nav = get(id);
  nav.replaceChildren();
  for (let k of names(obj)) {
    let b = button(pretty(k) + "  ·  " + obj[k].length, () => fn(k));
    b.setAttribute("aria-pressed", k === current);
    nav.append(b);
  }
}
function draw(parent, rows, cols, page, onPage, editable = false) {
  parent.replaceChildren();
  if (!rows.length) {
    parent.append(el("p", "No rows to display."));
    return;
  }
  let frame = el("div"),
    table = el("table"),
    tr = el("tr");
  frame.className = "scroll";
  frame.tabIndex = 0;
  for (let k of cols) {
    const th = el("th");
    th.scope = "col";
    if (!editable && onPage) {
      const on = orderBy === k;
      const sort = button(pretty(k) + (on ? (downward ? " ↓" : " ↑") : ""), () => {
        if (orderBy !== k) {
          orderBy = k;
          downward = false;
        } else if (!downward) downward = true;
        else {
          orderBy = "";
          downward = false;
        }
        outPage = 0;
        show();
        const headers = [...get("report").querySelectorAll("th button")];
        headers[cols.indexOf(k)]?.focus();
      });
      sort.title = on ? (downward ? "Restore original order" : "Sort descending") : "Sort ascending";
      th.setAttribute("aria-sort", on ? (downward ? "descending" : "ascending") : "none");
      th.append(sort);
    } else th.textContent = pretty(k);
    tr.append(th);
  }
  if (editable) tr.append(el("th", "Actions"));
  table.setAttribute("aria-label", pretty(editable ? active : chosen) + (editable ? " input" : " results"));
  table.createTHead().append(tr);
  let body = table.createTBody(),
    start = onPage ? page * size : 0,
    end = onPage ? Math.min(rows.length, start + size) : rows.length;
  for (let i = start; i < end; i++) {
    let row = rows[i],
      line = el("tr");
    for (let k of cols) {
      let td = el("td");
      if (!editable) {
        td.textContent = row[k] ?? "";
        if (typeof row[k] === "number") td.className = "numeric";
      } else {
        const model = example[active][0][k],
          v = row[k],
          boolean = typeof model === "boolean";
        let input = el(
          boolean
            ? "select"
            : typeof model === "string" && (String(v).length > 45 || String(v).includes("\n"))
              ? "textarea"
              : "input",
        );
        if (boolean) for (let b of ["true", "false"]) input.append(el("option", b));
        if (typeof model === "number") input.inputMode = "decimal";
        input.value = String(v);
        if (typeof v !== typeof model) input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-label", pretty(active) + " row " + (i + 1) + " " + pretty(k));
        let noted = false;
        input.onfocus = () => {
          noted = false;
        };
        input.oninput = () => {
          if (!noted) {
            remember();
            noted = true;
          }
          try {
            row[k] = convert(input.value, model);
            input.removeAttribute("aria-invalid");
          } catch {
            row[k] = input.value;
            input.setAttribute("aria-invalid", "true");
          }
          changed();
        };
        td.append(input);
      }
      line.append(td);
    }
    if (editable) {
      let td = el("td");
      const move = (position) => {
        if (position < 0 || position >= rows.length) return;
        remember();
        rows.splice(i, 1);
        rows.splice(position, 0, row);
        inPage = Math.floor(position / size);
        changed();
        edit();
        const direction = position < i ? "up" : "down";
        const control = get("grid").querySelector(
          '[aria-label="Move ' + direction + " row " + (position + 1) + '"]',
        );
        if (control && !control.disabled) control.focus();
        else
          get("grid")
            .querySelectorAll("tbody tr")
            [position % size]?.querySelector("input,textarea,select")
            ?.focus();
      };
      const up = button("↑", () => move(i - 1)),
        down = button("↓", () => move(i + 1));
      up.disabled = i === 0;
      down.disabled = i === rows.length - 1;
      let copy = button("⧉", () => {
        if (rows.length >= 20000) {
          status("A table can have at most 20,000 rows.", true);
          return;
        }
        remember();
        rows.splice(i + 1, 0, clone(row));
        inPage = Math.floor((i + 1) / size);
        changed();
        edit();
      });
      let drop = button("×", () => {
        remember();
        rows.splice(i, 1);
        changed();
        edit();
      });
      for (let [b, name] of [
        [up, "Move up"],
        [down, "Move down"],
        [copy, "Duplicate"],
        [drop, "Remove"],
      ]) {
        b.title = name + " row " + (i + 1);
        b.setAttribute("aria-label", b.title);
        td.append(b);
      }
      line.append(td);
    }
    body.append(line);
  }
  frame.append(table);
  parent.append(frame);
  if (onPage && rows.length > size) {
    let p = el("div"),
      prev = button("Previous", () => onPage(page - 1)),
      next = button("Next", () => onPage(page + 1));
    prev.disabled = page === 0;
    next.disabled = end >= rows.length;
    p.className = "pager";
    p.append(prev, el("span", start + 1 + "–" + end + " of " + rows.length), next);
    parent.append(p);
  }
}
function edit() {
  tabs("tables", data, active, (k) => {
    active = k;
    inPage = 0;
    edit();
  });
  get("hint").textContent = meta.tables[active];
  inPage = Math.max(0, Math.min(inPage, Math.ceil(data[active].length / size) - 1));
  draw(
    get("grid"),
    data[active],
    names(example[active][0]),
    inPage,
    (p) => {
      inPage = p;
      edit();
    },
    true,
  );
}
function standardView() {
  orderBy = "";
  downward = false;
  outPage = 0;
  get("filter").value = "";
  get("view").value = "all";
}
function sourceRows() {
  const view = get("view").value;
  if (!baseline || view === "all") return output[chosen] || [];
  if (view === "before") return baseline[chosen] || [];
  return comparisonData?.[chosen]?.[view] || [];
}
function filtered() {
  const term = get("filter").value.trim().toLowerCase(),
    rows = sourceRows();
  return orderedRows(
    term ? rows.filter((r) => Object.values(r).some((v) => String(v).toLowerCase().includes(term))) : rows,
    orderBy,
    downward,
  );
}
function pickOutput(k) {
  chosen = k;
  standardView();
  if (!Object.hasOwn(output, k) && baseline) get("view").value = "removed";
  show();
}
function show() {
  const view = get("view");
  view.hidden = !baseline;
  if (!baseline) view.value = "all";
  if (baseline && !comparisonData) comparisonData = differences(baseline, output);
  const available = { ...output };
  if (baseline) for (let k of names(baseline)) if (!Object.hasOwn(available, k)) available[k] = [];
  if (!Object.hasOwn(available, chosen)) chosen = names(output)[0];
  tabs("outputs", available, chosen, pickOutput);
  const feature = meta.upgrade,
    exists = Object.hasOwn(available, feature.table);
  get("focusTable").disabled = !exists;
  get("focusTable").textContent = exists
    ? "View " + pretty(feature.table) + " · " + available[feature.table].length
    : "Unavailable for this case";
  const rows = filtered(),
    all = sourceRows();
  outPage = Math.max(0, Math.min(outPage, Math.ceil(rows.length / size) - 1));
  draw(get("report"), rows, columns(all), outPage, (p) => {
    outPage = p;
    show();
  });
  get("found").textContent = rows.length + " of " + all.length + (all.length === 1 ? " row" : " rows");
  get("export").disabled = !rows.length;
  let comparison = get("comparison");
  comparison.replaceChildren();
  get("unpin").hidden = !baseline;
  if (baseline) {
    const changes = comparisonData[chosen],
      { added, removed } = changes;
    comparison.append(
      el("strong", "Compared with baseline · " + pretty(chosen)),
      el(
        "p",
        added.length +
          " new rows · " +
          removed.length +
          " removed rows · " +
          changes.state +
          ". Edits count as a removal and an addition.",
      ),
    );
    const impacted = Object.entries(comparisonData).filter(([k, v]) => v.state !== "unchanged");
    if (impacted.length) {
      comparison.append(
        el("p", "Changed tables · " + impacted.map(([k, v]) => pretty(k) + " (" + v.state + ")").join(", ")),
      );
      comparison.append(
        button("Save all differences", () =>
          saveAs("comparison.json", JSON.stringify(comparisonData, null, 2)),
        ),
      );
    }
  }
}
function run() {
  try {
    output = calculate(data);
    comparisonData = null;
    chosen = names(output).find((k) => output[k].length) || names(output)[0];
    standardView();
    get("results").hidden = false;
    draft = false;
    show();
    status(
      "Calculated " + names(output).length + " result tables. Review the assumptions before using them.",
    );
  } catch (e) {
    draft = true;
    get("results").hidden = true;
    status(e.message, true);
  }
}
function openFile(kind, match = false) {
  const picker = get("file"),
    table = active;
  picker.value = "";
  picker.accept = match ? ".csv,.tsv,.txt" : "." + kind;
  picker.onchange = async () => {
    try {
      let file = picker.files[0];
      if (!file) return;
      if (file.size > 8000000) throw Error("Choose a file up to 8 MB.");
      let text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (match) {
        openMapping(text, table, file.name.toLowerCase().endsWith(".tsv"));
        return;
      }
      let next = kind === "json" ? JSON.parse(text) : { ...data, [table]: readTable(text, table) };
      serialize(next);
      replace(next);
      run();
    } catch (e) {
      status("Import failed · " + e.message, true);
    }
  };
  picker.click();
}
get("open").onclick = () => openFile("json");
get("import").onclick = () => openFile("csv");
get("save").onclick = () => {
  try {
    saveAs("workspace.json", serialize(data));
    dirty = false;
  } catch (e) {
    status(e.message, true);
  }
};
get("download").onclick = () => saveAs("results.json", JSON.stringify(output, null, 2));
get("export").onclick = () =>
  saveAs(
    chosen + (get("view").value === "all" ? "" : "-" + get("view").value) + ".csv",
    csv(filtered(), columns(sourceRows())),
    "text/csv",
  );
get("template").onclick = () => saveAs(active + ".csv", csv([], names(example[active][0])), "text/csv");
get("add").onclick = () => {
  if (data[active].length >= 20000) {
    status("A table can have at most 20,000 rows.", true);
    return;
  }
  remember();
  let rows = data[active];
  rows.push(
    Object.fromEntries(
      Object.entries(example[active][0]).map(([k, v]) => [
        k,
        typeof v === "boolean" ? false : typeof v === "number" ? 0 : "",
      ]),
    ),
  );
  inPage = Math.floor((rows.length - 1) / size);
  changed();
  edit();
  get("grid").querySelector("tbody tr:last-child :is(input,select,textarea)")?.focus();
};
get("scenarioTitle").textContent = scenario.title;
for (const field of ["title", "guide", "limit", "example"])
  get("focus" + pretty(field)).textContent = meta.upgrade[field];
get("focusTable").onclick = () => {
  pickOutput(meta.upgrade.table);
  get("outputs").scrollIntoView({ block: "start" });
  get("outputs").querySelector("[aria-pressed=true]")?.focus({ preventScroll: true });
};
get("webReport").onclick = () => {
  try {
    saveAs("report.html", handoffDocument(meta, output), "text/html;charset=utf-8");
  } catch (e) {
    status(e.message, true);
  }
};
get("view").onchange = () => {
  outPage = 0;
  get("filter").value = "";
  orderBy = "";
  show();
};
get("tip").textContent = meta.tip;
get("reviewGuide").textContent = meta.review.guide;
get("reviewLimit").textContent = meta.review.limit;
get("scenarioNote").textContent = scenario.note;
get("brief").onclick = () => saveAs("report.txt", handoffText(meta, output), "text/plain;charset=utf-8");
get("empty").onclick = () => {
  replace(Object.fromEntries(names(example).map((k) => [k, []])));
  baseline = null;
  comparisonData = null;
  status(
    "Blank workspace. Choose each input tab to import a CSV or add rows. Undo restores the previous case.",
  );
};
get("scenario").onclick = () => {
  baseline = calculate(clone(example));
  active =
    names(example).find((k) => JSON.stringify(example[k]) !== JSON.stringify(scenario.input[k])) ||
    names(example)[0];
  replace(clone(scenario.input));
  run();
  if (!draft) {
    chosen = scenario.table;
    get("scenarioNote").hidden = false;
    show();
    status("The original example is the baseline. Undo returns to your previous workspace.");
  }
};
get("demo").onclick = () => {
  baseline = null;
  active = names(example)[0];
  replace(clone(example));
  run();
};
get("undo").onclick = () => {
  if (historyStack.length) {
    redoStack.push(clone(data));
    get("redo").disabled = false;
    replace(historyStack.pop(), false);
    run();
  }
};
get("redo").disabled = true;
get("redo").onclick = () => {
  if (!redoStack.length) return;
  historyStack.push(clone(data));
  replace(redoStack.pop(), false);
  get("redo").disabled = !redoStack.length;
  run();
};
get("run").onclick = () => {
  run();
  (draft ? get("status") : get("results")).scrollIntoView({ block: "start" });
};
get("pin").onclick = () => {
  comparisonData = null;
  baseline = clone(output);
  standardView();
  show();
};
get("unpin").onclick = () => {
  comparisonData = null;
  baseline = null;
  standardView();
  show();
};
get("filter").oninput = () => {
  outPage = 0;
  show();
};
get("print").onclick = () => {
  if (draft) run();
  if (draft) return;
  try {
    checkPrintSize(output);
    window.print();
  } catch (e) {
    status(e.message, true);
    get("status").scrollIntoView({ block: "center" });
  }
};
window.onbeforeprint = () => {
  if (draft) return;
  let panel = get("report");
  panel.replaceChildren();
  try {
    checkPrintSize(output);
  } catch (e) {
    panel.append(el("p", e.message));
    return;
  }
  for (let [k, rows] of Object.entries(output)) {
    let slot = el("div");
    panel.append(el("h3", pretty(k)), slot);
    draw(slot, rows, columns(rows), 0, null);
    slot.querySelector("table")?.setAttribute("aria-label", pretty(k) + " results");
  }
};
window.onafterprint = () => {
  if (!draft) show();
};
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
document.title = meta.name;
get("brand").textContent = meta.name;
get("title").textContent = meta.name;
document.documentElement.style.setProperty("--accent", meta.color);
document.documentElement.style.setProperty("--tint", meta.tint);
for (let k of ["job", "category", "handoff", "limits"]) get(k).textContent = meta[k];
for (let k of ["story", "method", "checks"]) get("help").append(el("p", meta[k]));
get("undo").disabled = true;
edit();
run();
get("paste").onclick = () => {
  get("pasteHelp").textContent =
    "Replace " +
    pretty(active) +
    " using tab-separated cells. Include the headers shown below, or uncheck the box and use this exact order.";
  get("pasteHeaders").textContent = names(example[active][0]).join("\t");
  get("pasteError").textContent = "";
  get("hasHeader").checked = true;
  get("sheet").showModal();
  get("cells").focus();
};
get("sheet").onclose = () => {
  get("cells").value = "";
};
get("cancelPaste").onclick = () => get("sheet").close();
get("applyPaste").onclick = () => {
  try {
    const rows = gridText(get("cells").value, active, get("hasHeader").checked);
    if (!rows.length) throw Error("No records below the header.");
    const next = { ...data, [active]: rows };
    serialize(next);
    get("sheet").close();
    replace(next);
    run();
  } catch (e) {
    get("pasteError").textContent = e.message;
  }
};

get("map").onclick = () => openFile("csv", true);
get("cancelMap").onclick = () => get("mapping").close();
function openMapping(text, table, isTab) {
  const dialog = get("mapping"),
    delimiter = get("delimiter"),
    target = get("assign"),
    error = get("mapError"),
    apply = get("applyMap");
  const fields = names(example[table][0]);
  get("mapHelp").textContent =
    "Choose one input column for each field in " +
    pretty(table) +
    ". Unused columns will be ignored. Nothing changes until you replace the table.";
  let parsed = null,
    selectors = [];
  delimiter.value = isTab ? "tab" : ",";
  const refresh = () => {
    target.replaceChildren();
    selectors = [];
    error.textContent = "";
    apply.disabled = true;
    get("mapCount").textContent = "";
    try {
      parsed = parseGrid(text, delimiter.value === "tab" ? "\t" : delimiter.value);
      if (!parsed.rows.length) throw Error("No records below the header.");
      if (parsed.names.length < fields.length)
        throw Error("Too few columns for this table. Check the separator.");
      get("mapCount").textContent =
        parsed.rows.length +
        " rows · " +
        parsed.names.length +
        " source columns · " +
        (parsed.names.length - fields.length) +
        " will be ignored";
      for (const field of fields) {
        const id = "mapping-" + field,
          label = el("label", pretty(field)),
          select = el("select");
        select.id = id;
        label.htmlFor = id;
        const help = el("span");
        label.append(help);
        const placeholder = el("option", "Choose a column");
        placeholder.value = "";
        select.append(placeholder);
        const normalize = (s) => s.toLowerCase().replace(/[\s_-]+/g, "");
        const matches = [];
        parsed.names.forEach((v, i) => {
          const opt = el("option", i + 1 + " · " + (v.slice(0, 90) || "Untitled"));
          opt.value = String(i);
          select.append(opt);
          if (normalize(v) === normalize(field)) matches.push(i);
        });
        if (matches.length === 1) select.value = String(matches[0]);
        select.onchange = () => {
          help.textContent =
            typeof example[table][0][field] +
            (select.value !== ""
              ? " · " + (parsed.rows[0][Number(select.value)].slice(0, 90) || "(empty)")
              : "");
          error.textContent = "";
        };
        select.onchange();
        selectors.push(select);
        target.append(label, select);
      }
      apply.disabled = false;
    } catch (e) {
      error.textContent = e.message;
    }
  };
  delimiter.onchange = refresh;
  apply.onclick = () => {
    try {
      const rows = mapGrid(
        parsed,
        table,
        selectors.map((s) => (s.value === "" ? -1 : Number(s.value))),
      );
      const next = { ...data, [table]: rows };
      validate(next);
      serialize(next);
      dialog.close();
      replace(next);
      run();
    } catch (e) {
      error.textContent = e.message;
    }
  };
  dialog.onclose = () => {
    parsed = null;
    text = "";
    selectors = [];
    target.replaceChildren();
    apply.onclick = delimiter.onchange = null;
  };
  refresh();
  dialog.showModal();
  delimiter.focus();
}
