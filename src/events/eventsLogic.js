// Pure logic for the Events page (no React): how an event is named, how same-day events of one
// merchant group are clubbed, subtotals, and the forecast-vs-actual comparison for one month.

const firstLine = (s) => String(s || "").split(/\r?\n/)[0].trim();

/** Name shown for an event, and the tidy name under it.
 *  Order: the user's merchant group, then the cleaned merchant, the AI merchant, the bank description.
 *  Only recurring events (Scheduled / Expected) carry the history this needs; every other event keeps its own name. */
export function eventNaming(event) {
  const hist = event && event.historicalTransactions;
  if (!event || !hist || hist.length === 0 || (event.status !== "SCHEDULED" && event.status !== "EXPECTED")) {
    return { title: (event && event.name) || "—", sub: null };
  }
  const latest = hist[hist.length - 1];
  const tidy = firstLine(latest.merchant) || firstLine(latest.aiMerchant) || firstLine(latest.description);
  const group = event.merchantGroup || null;
  const title = group || tidy || event.name || "—";
  const sub = group && tidy && tidy.toLowerCase() !== group.toLowerCase() ? tidy : null;
  return { title, sub };
}

/** One day's events with same merchant group + same direction clubbed into one row (2 or more).
 *  Events with no merchant group are never clubbed. Returns a list of {event} or {club:{...}} in order. */
export function clubDayEvents(dayEvents) {
  const byKey = {};
  dayEvents.forEach((e) => {
    if (!e.merchantGroup) return;
    const k = `${e.merchantGroup.toLowerCase()}|${e.direction}`;
    (byKey[k] = byKey[k] || []).push(e);
  });
  const seen = new Set(); const out = [];
  dayEvents.forEach((e) => {
    const k = e.merchantGroup ? `${e.merchantGroup.toLowerCase()}|${e.direction}` : null;
    const members = k ? byKey[k] : null;
    if (members && members.length > 1) {
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ club: { key: `${e.date}|${k}`, title: e.merchantGroup, direction: e.direction, date: e.date, amount: members.reduce((s, m) => s + m.amount, 0), items: members, status: e.status } });
    } else out.push({ event: e });
  });
  return out;
}

/** In, out and net of a list of events (amounts are always positive on an event). */
export function sumEvents(events) {
  let inflow = 0, outflow = 0;
  events.forEach((e) => { if (e.direction === "inflow") inflow += e.amount; else outflow += e.amount; });
  return { inflow, outflow, net: inflow - outflow };
}

/** The last n calendar months up to and including the current one, oldest first. */
export function trailingMonthKeys(currentMonthKey, n = 6) {
  const [ty, tm] = currentMonthKey.split("-").map(Number);
  const keys = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(ty, tm - 1 - i, 1));
    keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
}

const CATEGORY_ORDER = ["Income", "Expense", "Transfer"];

/** Forecast vs Actual for one month, by category then spending group, from one month of
 *  computeCashFlowPerformance. Totals are the same numbers the Cash Flow Summary table shows. */
export function buildCompare(perfMonth) {
  const fc = perfMonth.projected.byCategory, ac = perfMonth.actual.byCategory;
  const cats = [...new Set([...Object.keys(fc), ...Object.keys(ac)])];
  cats.sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a), ib = CATEGORY_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  const categories = cats.map((category) => {
    const fSub = (fc[category] || { bySub2: {} }).bySub2, aSub = (ac[category] || { bySub2: {} }).bySub2;
    const labels = [...new Set([...Object.keys(fSub), ...Object.keys(aSub)])];
    const rows = labels.map((label) => {
      const forecast = fSub[label] ? fSub[label].total : 0, actual = aSub[label] ? aSub[label].total : 0;
      return { label, forecast, actual, diff: actual - forecast, forecastEvents: fSub[label] ? fSub[label].events : [], actualEvents: aSub[label] ? aSub[label].events : [] };
    }).sort((x, y) => (Math.abs(y.forecast) + Math.abs(y.actual)) - (Math.abs(x.forecast) + Math.abs(x.actual)));
    const forecast = (fc[category] || { total: 0 }).total, actual = (ac[category] || { total: 0 }).total;
    return { category, forecast, actual, diff: actual - forecast, rows };
  });
  const forecast = perfMonth.projected.total, actual = perfMonth.actual.total;
  return { categories, totals: { forecast, actual, diff: actual - forecast } };
}
