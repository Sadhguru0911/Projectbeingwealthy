// Free cash for the next 30 days (backlog #206): what could be parked in a liquid fund and still leave the cushion intact.
// free cash on a day = balance - what is set aside for planned spends. Deployable = lowest free cash in the window - cushion.
// "30 days" is the window, a month of the person's usual dated items (salary, rent, EMIs, card bills); the size of an amount worth parking is left to the threshold engine (#217).
export const FREE_CASH_DAYS = 30;

const addDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);

/** Returns { state, ... }.
 *  state "free": amount is free to park, lowDate is the day free cash is lowest. Also: lowFree, reserved, cushion, balance.
 *  state "negative": projected cash goes below zero inside the window (firstNegativeDate).
 *  state "below": cash or free cash is at or under the cushion inside the window (lowDate, shortBy).
 *  state "none": no projection to read. */
export function freeCashNext30(projection, cushion, today, days = FREE_CASH_DAYS) {
  if (!projection || !projection.dailyStates || projection.dailyStates.length === 0) return { state: "none" };
  const c = cushion || 0, end = addDays(today, days);
  const window = projection.dailyStates.filter((d) => d.date >= today && d.date <= end);
  if (window.length === 0) return { state: "none" };
  const neg = window.find((d) => d.balance < 0);
  if (neg) return { state: "negative", firstNegativeDate: neg.date, balance: neg.balance, cushion: c };
  let low = null;
  window.forEach((d) => { const free = d.balance - (d.reserved || 0); if (!low || free < low.free) low = { date: d.date, balance: d.balance, reserved: d.reserved || 0, free }; });
  const amount = Math.floor(low.free - c);
  if (amount <= 0) return { state: "below", lowDate: low.date, lowFree: low.free, reserved: low.reserved, balance: low.balance, cushion: c, shortBy: Math.ceil(c - low.free) };
  return { state: "free", amount, lowDate: low.date, lowFree: low.free, reserved: low.reserved, balance: low.balance, cushion: c, days };
}

/** One month's rest after "Not now" (same fixed length as the stale-account prompt). */
export function snoozedUntil(today, nDays = 30) { return addDays(today, nDays); }
export function isSnoozed(until, today) { return !!until && today < until; }
