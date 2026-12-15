function label(value, field) {
  ensure(
    typeof value === "string" && value.trim().length > 0 && value === value.trim() && value.length <= 150,
    field + " must be a nonblank code up to 150 characters without surrounding spaces",
  );
  return value;
}
function unique(seen, code, field) {
  ensure(!seen.has(code), "Duplicate " + field + " " + code);
  seen.add(code);
}
function dateText(day) {
  const date = new Date(day * 86400000);
  ensure(
    date.getUTCFullYear() >= 0 && date.getUTCFullYear() <= 9999,
    "Computed date is outside the supported calendar",
  );
  return date.toISOString().slice(0, 10);
}
function dayNumber(text) {
  ensure(
    /^\d{4}-\d{2}-\d{2}$/.test(text) &&
      Number.isFinite(Date.parse(text)) &&
      new Date(text).toISOString().slice(0, 10) === text,
    "Use a valid YYYY-MM-DD date, received " + text,
  );
  return Date.parse(text) / 86400000;
}
function groupBy(input, select) {
  const groups = new Map();
  for (const row of input) {
    const k = select(row);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(row);
  }
  return groups;
}
function key(...fields) {
  return JSON.stringify(fields);
}
function cmp(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function whole(value, field, low = 0, high = 1000000) {
  ensure(
    Number.isSafeInteger(value) && value >= low && value <= high,
    field + " must be a whole number from " + low + " to " + high,
  );
  return value;
}
function indexBy(table, field, maximum = 500, minimum = 1) {
  rows(table, field, maximum, minimum);
  const map = new Map();
  for (const row of table) {
    const code = label(row[field], field);
    ensure(!map.has(code), "Duplicate " + field + " " + code);
    map.set(code, row);
  }
  return map;
}
function rows(table, name, maximum = 500, minimum = 1) {
  ensure(
    Array.isArray(table) && table.length >= minimum && table.length <= maximum,
    name + " needs " + minimum + " to " + maximum + " rows",
  );
}
function ensure(condition, message) {
  if (!condition) throw new Error(message);
}
export const example = {
  garments: [{ kit: "Lu school M", clean: 2 }],
  wear: [
    { kit: "Lu school M", day: "2026-06-01", count: 1 },
    { kit: "Lu school M", day: "2026-06-02", count: 1 },
    { kit: "Lu school M", day: "2026-06-03", count: 1 },
  ],
  washes: [
    { wash: "Monday", kit: "Lu school M", send: "2026-06-01", back: "2026-06-04", limit: 2, trial: false },
    { wash: "Extra", kit: "Lu school M", send: "2026-06-02", back: "2026-06-03", limit: 1, trial: true },
  ],
};
export function analyze({ garments, wear, washes }) {
  const kits = indexBy(garments, "kit", 100);
  rows(wear, "wear", 3000, 0);
  indexBy(washes, "wash", 1000, 0);
  const need = new Map(),
    trials = new Set(),
    dates = [];
  for (const w of wear) {
    ensure(kits.has(w.kit), "Unknown kit " + w.kit);
    dates.push(dayNumber(w.day));
    const id = key(w.kit, w.day);
    need.set(id, (need.get(id) || 0) + whole(w.count, "count", 1));
  }
  for (const w of washes) {
    ensure(kits.has(w.kit), "Unknown kit " + w.kit);
    const a = dayNumber(w.send),
      b = dayNumber(w.back);
    ensure(a < b, "Return must be later than send for " + w.wash);
    dates.push(a, b);
    whole(w.limit, "limit", 1);
    ensure(typeof w.trial === "boolean", "Mark wash trial true or false");
    if (w.trial) unique(trials, w.kit, "trial wash for kit");
  }
  ensure(dates.length, "Enter at least one wear or wash date");
  const start = Math.min(...dates),
    end = Math.max(...dates);
  ensure((end - start + 1) * kits.size <= 15000, "Shorten the calendar or reduce kits to 15000 kit-days");
  const outgoing = groupBy(
    [...washes].sort((a, b) => cmp(a.wash, b.wash)),
    (w) => key(w.kit, w.send),
  );
  const dispatches = [],
    daily = [],
    options = [],
    stockTargets = [],
    fasterReturns = [];
  for (const g of garments) {
    const kit = g.kit;
    whole(g.clean, "clean");
    // With all demand met, the dispatches are determined by the calendar alone.
    for (const trial of trials.has(kit) ? [false, true] : [false]) {
      let worn = 0,
        outstanding = 0,
        minimum = 0,
        peakDay = "";
      const returns = new Map(),
        batches = [];
      for (let number = start; number <= end; number++) {
        const day = dateText(number),
          id = key(kit, day),
          requested = need.get(id) || 0;
        outstanding += requested - (returns.get(day) || 0);
        worn += requested;
        if (outstanding > minimum) {
          minimum = outstanding;
          peakDay = day;
        }
        for (const wash of outgoing.get(id) || []) {
          if (wash.trial && !trial) continue;
          const sent = Math.min(worn, wash.limit);
          batches.push({ wash, sent });
          worn -= sent;
          returns.set(wash.back, (returns.get(wash.back) || 0) + sent);
        }
      }
      // Pair garments still away at the first peak with unused capacity in
      // later dispatches that would return in time. Reserve each unit once.
      const slow = [];
      let cursor = 0;
      for (const { wash, sent } of batches) {
        if (wash.send >= peakDay) break;
        if (wash.back > peakDay) {
          if (sent) slow.push({ wash, left: sent });
          continue;
        }
        let spare = wash.limit - sent;
        while (spare && cursor < slow.length) {
          const earlier = slow[cursor],
            units = Math.min(earlier.left, spare);
          fasterReturns.push({
            kit,
            calendar: trial ? "Trial wash" : "Baseline",
            peakDay,
            holdFrom: earlier.wash.wash,
            originalReturn: earlier.wash.back,
            sendWith: wash.wash,
            send: wash.send,
            earlierReturn: wash.back,
            units,
          });
          earlier.left -= units;
          spare -= units;
          if (!earlier.left) cursor++;
        }
      }
      stockTargets.push({
        kit,
        calendar: trial ? "Trial wash" : "Baseline",
        startingClean: g.clean,
        minimumClean: minimum,
        peakDay,
        extraNeeded: Math.max(0, minimum - g.clean),
        surplus: Math.max(0, g.clean - minimum),
      });
    }
    for (const scenario of trials.has(kit) ? ["Baseline", "Spare", "Trial wash"] : ["Baseline", "Spare"]) {
      let clean = g.clean + Number(scenario === "Spare"),
        worn = 0,
        away = 0,
        totalMissed = 0,
        firstShortage = "";
      const incoming = new Map();
      for (let number = start; number <= end; number++) {
        const day = dateText(number),
          id = key(kit, day),
          returned = incoming.get(day) || 0;
        clean += returned;
        away -= returned;
        const requested = need.get(id) || 0,
          issued = Math.min(clean, requested),
          missing = requested - issued;
        clean -= issued;
        worn += issued;
        totalMissed += missing;
        if (missing && !firstShortage) firstShortage = day;
        let sent = 0;
        for (const w of outgoing.get(id) || []) {
          if (w.trial && scenario !== "Trial wash") continue;
          const batch = Math.min(w.limit, worn);
          dispatches.push({ kit, scenario, day, wash: w.wash, limit: w.limit, sent: batch, back: w.back });
          sent += batch;
          worn -= batch;
          away += batch;
          incoming.set(w.back, (incoming.get(w.back) || 0) + batch);
        }
        daily.push({ kit, scenario, day, returned, requested, issued, missing, sent, clean, worn, away });
      }
      options.push({ kit, scenario, firstShortage, totalMissed });
    }
  }
  return { options, daily, dispatches, stockTargets, fasterReturns };
}
