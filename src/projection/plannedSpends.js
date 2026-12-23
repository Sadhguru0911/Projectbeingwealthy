// Backlog #219: planned spends (Short-term goals) in the cash projection. Pure functions - no React, no storage.
// A planned spend: { goalId, name, date, outflow, inflow, method: "investments" | "reserve" | "account",
//                    spendGroup, payFromAccountId, reserveMonthly, createdAt }

export const FUNDING_METHODS = {
  investments: "From investments",
  reserve: "Set aside from income each month",
  account: "Pay from an account when it is due",
};

const norm = (s) => String(s || "").trim().toLowerCase();

/** What a planned spend takes out of the spending group's own allowance in a month (it stands in for it, never on top). */
export function plannedOffset(planned, group, year, month) {
  if (!group) return 0;
  const ym = `${year}-${String(month).padStart(2, "0")}`;
  return (planned || []).reduce((sum, p) => (p.spendGroup && norm(p.spendGroup) === norm(group) && p.date && p.date.slice(0, 7) === ym ? sum + (p.outflow || 0) : sum), 0);
}

/** Net cash effect of every planned spend that lands on a date (negative = cash leaves). */
export function plannedDeltaOn(planned, dateStr) {
  return (planned || []).reduce((sum, p) => (p.date === dateStr ? sum + (p.inflow || 0) - (p.outflow || 0) : sum), 0);
}

function monthsBetween(aIso, bIso) {
  const [ay, am] = aIso.slice(0, 7).split("-").map(Number);
  const [by, bm] = bIso.slice(0, 7).split("-").map(Number);
  return (by - ay) * 12 + (bm - am);
}

/** Months from today to the farthest planned date, for how long a projection has to run to see them all. */
export function monthsToFarthest(planned, today) {
  const dates = (planned || []).map((p) => p.date).filter((d) => d && d >= today);
  if (dates.length === 0) return 0;
  return monthsBetween(today, dates.sort().pop()) + 1;
}

/** Money set aside for a "set aside each month" goal on a date: what was already in the bank when it started, plus the monthly
 *  amount for every calendar month from the start month to that date (the start month counts as month one), never more than
 *  the cost. Released (zero) once the spend is paid, from its due date on. */
export function reservedOn(p, dateStr) {
  if (!p || p.method !== "reserve") return 0;
  if (p.date && dateStr >= p.date) return 0;
  const started = new Date(p.createdAt || Date.now()).toISOString().slice(0, 10);
  if (dateStr < started) return 0;
  const months = monthsBetween(started, dateStr) + 1;
  return Math.min(p.outflow || 0, (p.reserveAlready || 0) + (p.reserveMonthly || 0) * months);
}

/** The same figure for today, on a goal that is not yet due (so it is never "released" before its date). */
export function reservedSoFar(p, today) {
  if (!p || p.method !== "reserve") return 0;
  return reservedOn({ ...p, date: p.date && p.date > today ? p.date : "9999-12-31" }, today);
}

/** Total set aside across every planned spend on a date. */
export function reservedTotalOn(planned, dateStr) {
  return (planned || []).reduce((sum, p) => sum + reservedOn(p, dateStr), 0);
}

/** The first time free cash (balance minus reserved) is under the person's cushion because of money set aside, or null.
 *  Only reported when the plain balance would still be at or above the cushion that day - otherwise it is an ordinary cash dip. */
export function reserveSqueeze(projection, cushion) {
  if (!projection || !projection.dailyStates) return null;
  const c = cushion || 0;
  let worst = null;
  projection.dailyStates.forEach((d) => {
    if (!(d.reserved > 0)) return;
    const free = d.balance - d.reserved;
    if (free < c && d.balance >= c && (!worst || free < worst.free)) worst = { date: d.date, balance: d.balance, reserved: d.reserved, free, shortBy: c - free };
  });
  return worst;
}

/** For each planned spend that takes cash out, the projected balance on the day it leaves (the projection already includes it).
 *  level "cannot": below zero. level "below": under the person's cushion. Otherwise nothing to report. */
export function plannedShortfalls(projection, planned, cashBuffer, today) {
  const out = [];
  if (!projection || !projection.dailyStates) return out;
  (planned || []).forEach((p) => {
    if (!p.date || p.date < today) return;
    if ((p.outflow || 0) - (p.inflow || 0) <= 0) return; // fully covered by the investments sold for it
    const day = projection.dailyStates.find((d) => d.date === p.date);
    if (!day) return; // beyond the projection's end
    const bal = day.balance, cushion = cashBuffer || 0;
    const level = bal < 0 ? "cannot" : bal < cushion ? "below" : null;
    if (!level) return;
    const shortBy = Math.max(0, cushion - bal);
    const months = Math.max(1, monthsBetween(today, p.date));
    // Was cash already short before this spend left? Then the spend is not what causes the dip, and "set aside X a month for it" would be wrong.
    const without = bal + ((p.outflow || 0) - (p.inflow || 0));
    const alreadyShort = without < (level === "cannot" ? 0 : cushion);
    out.push({ goalId: p.goalId, name: p.name, date: p.date, amount: p.outflow, balance: bal, cushion, level, shortBy, alreadyShort, balanceWithout: without, suggestedMonthly: alreadyShort ? null : Math.ceil(shortBy / months), method: p.method });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
