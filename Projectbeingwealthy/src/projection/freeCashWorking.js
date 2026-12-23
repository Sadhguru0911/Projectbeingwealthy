/** The working behind "free to park" (and the Home idle cash card): what is in the next days of the cash projection. Pure.
 *  projection: computeCashProjection() output. commitments: computeRecurringCommitments() output (to match an event to its payments).
 *  pendingRepeatIds: Set of transaction ids of single payments the person has not yet answered "Does this repeat?" for.
 *  Returns { start, end, startBalance, endBalance, outflows, inflows, allowance, planned, pending }.
 *  outflows / inflows: [{ name, amount (signed, summed over the window), dates, pending }] largest first. allowance: the everyday spending the forecast expects (signed).
 *  pending: the items counted in the forecast that the app has seen paid once and the person has not confirmed. */
const addDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);

export function freeCashWorking(projection, today, days = 30, commitments = [], pendingRepeatIds = new Set()) {
  if (!projection || !projection.dailyStates || !projection.dailyStates.length) return null;
  const end = addDays(today, days), win = projection.dailyStates.filter((d) => d.date >= today && d.date <= end);
  if (!win.length) return null;
  const idsByKey = {}; (commitments || []).forEach((c) => { idsByKey[c.key] = c.transactionIds || []; });
  const by = {}; let allowance = 0, planned = 0;
  win.forEach((d) => {
    (d.events || []).forEach((e) => {
      const k = (e.name || e.key) + "|" + (e.amount < 0 ? "out" : "in");
      const x = by[k] || (by[k] = { name: e.name || e.key, amount: 0, dates: [], pending: false, key: e.key });
      x.amount += e.amount; x.dates.push(d.date);
      if ((idsByKey[e.key] || []).some((id) => pendingRepeatIds.has(id))) x.pending = true;
    });
    allowance += d.allowanceApplied || 0; planned += d.plannedDelta || 0;
  });
  const all = Object.values(by), outflows = all.filter((x) => x.amount < 0).sort((a, b) => a.amount - b.amount), inflows = all.filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
  const first = win[0], last = win[win.length - 1];
  return { start: today, end, startBalance: first.balance - (first.committedDelta || 0) - (first.allowanceApplied || 0) - (first.plannedDelta || 0), endBalance: last.balance,
    outflows, inflows, allowance, planned, pending: all.filter((x) => x.pending).map((x) => ({ name: x.name, amount: x.amount, dates: x.dates })) };
}
