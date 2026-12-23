/**
 * Periods for Ask packs (backlog #176). Pure. The app works out every period; the AI never does.
 * A period gives the months it covers; coverage() says how many of them the person's data really has,
 * so a missing month is reported as missing and never read as "spent nothing".
 */
const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");
const mk = (y, m) => y + "-" + pad(m);
const addM = (y, m, d) => { const t = y * 12 + (m - 1) + d; return [Math.floor(t / 12), (t % 12) + 1]; };
const range = (a, b) => { const out = []; let [y, m] = a; while (y * 12 + m <= b[0] * 12 + b[1]) { out.push(mk(y, m)); [y, m] = addM(y, m, 1); } return out; };
const lastDay = (key) => { const [y, m] = key.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monthName = (key) => MN[parseInt(key.slice(5, 7), 10) - 1] + " " + key.slice(0, 4);
function label(months) {
  if (months.length === 1) return monthName(months[0]);
  const a = months[0], b = months[months.length - 1];
  return (a.slice(0, 4) === b.slice(0, 4) ? MN[parseInt(a.slice(5, 7), 10) - 1] : monthName(a)) + "–" + monthName(b);
}

export const PERIOD_IDS = ["this_month", "last_month", "last_3_months", "last_6_months", "last_12_months", "this_fy", "last_fy", "since_start", "next_30_days", "next_90_days"];

/** @param firstMonth earliest month with data, "YYYY-MM" (for since_start). */
export function resolvePeriod(id, asOf, firstMonth) {
  const y = parseInt(asOf.slice(0, 4), 10), m = parseInt(asOf.slice(5, 7), 10), cur = [y, m], prev = addM(y, m, -1);
  const done = (n) => range(addM(y, m, -n), prev); // the n complete months before this one
  if (id === "this_month") return { id, label: monthName(mk(y, m)) + " so far", from: mk(y, m) + "-01", to: asOf, months: [mk(y, m)], partial: true };
  if (id === "last_month") return { id, label: monthName(mk(prev[0], prev[1])), from: mk(prev[0], prev[1]) + "-01", to: mk(prev[0], prev[1]) + "-" + lastDay(mk(prev[0], prev[1])), months: [mk(prev[0], prev[1])] };
  const n = { last_3_months: 3, last_6_months: 6, last_12_months: 12 }[id];
  if (n) { const ms = done(n); return { id, label: "Last " + n + " months (" + label(ms) + ")", from: ms[0] + "-01", to: ms[ms.length - 1] + "-" + lastDay(ms[ms.length - 1]), months: ms }; }
  if (id === "this_fy" || id === "last_fy") { // Indian financial year: April to March
    const fy0 = m >= 4 ? y : y - 1, start = id === "this_fy" ? fy0 : fy0 - 1;
    const ms = id === "this_fy" ? range([start, 4], cur) : range([start, 4], [start + 1, 3]);
    return { id, label: "FY " + start + "-" + String(start + 1).slice(2) + (id === "this_fy" ? " so far" : ""), from: ms[0] + "-01", to: id === "this_fy" ? asOf : ms[ms.length - 1] + "-" + lastDay(ms[ms.length - 1]), months: ms, partial: id === "this_fy" };
  }
  if (id === "since_start") { const fm = firstMonth || mk(y, m), ms = range([parseInt(fm.slice(0, 4), 10), parseInt(fm.slice(5, 7), 10)], cur); return { id, label: "Since " + monthName(fm), from: fm + "-01", to: asOf, months: ms, partial: true }; }
  if (id === "next_30_days" || id === "next_90_days") { const d = id === "next_30_days" ? 30 : 90; return { id, label: "Next " + d + " days", from: asOf, to: addDays(asOf, d), months: [], forward: true }; }
  return null;
}

/** How much of the period the data covers. A month counts only if it has at least one transaction. */
export function coverage(period, monthsWithData) {
  if (!period || period.forward) return { requested_months: 0, months_with_data: 0, missing_months: [] };
  const have = period.months.filter((k) => monthsWithData.has(k));
  return { requested_months: period.months.length, months_with_data: have.length, missing_months: period.months.filter((k) => !monthsWithData.has(k)), partial_period: !!period.partial };
}
