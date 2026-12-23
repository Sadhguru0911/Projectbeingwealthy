/**
 * The dates Asha's demo is built on (backlog 808/832, decision D2: "move the dates to today").
 *
 * The demo is the real app running on a sample person's data, so the data has to look like it was
 * saved a few days ago, not months ago: the latest statement ends 3 days before TODAY and the history
 * is the 12 calendar months that end with that day. Everything that is "coming up" (the Goa trip, the
 * three policy renewals, the fixed deposit's maturity, the goals' target dates) is placed relative to
 * the same day, so the story reads the same whenever it is opened.
 *
 * TODAY is the real date. A test can pin it by setting `globalThis.__DEMO_TODAY__ = "2026-12-18"`
 * BEFORE this module is first loaded; nothing else reads the clock, so with it pinned the data is the same on every run.
 * Pure otherwise: no randomness.
 */
export function demoToday() {
  const pinned = typeof globalThis !== "undefined" ? globalThis.__DEMO_TODAY__ : null;
  return pinned || new Date().toISOString().slice(0, 10);
}

/** "2026-12-18" plus n days (n may be negative), as an ISO date. */
export function addDaysIso(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The first of the month `n` months after the month of `iso`, as "YYYY-MM" (n may be negative). */
export function addMonthsKey(iso, n) {
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** A date in the month `n` months after `iso`'s month, on `day` (kept to the month's last day when it is shorter). */
export function dateInMonth(iso, n, day) {
  const key = addMonthsKey(iso, n);
  const [y, m] = key.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return key + "-" + String(Math.min(day, last)).padStart(2, "0");
}

/** The next time a yearly date (month 1-12, day) falls after `iso`. */
export function nextYearly(iso, month, day) {
  const y = Number(iso.slice(0, 4));
  const thisYear = `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return thisYear > iso ? thisYear : `${y + 1}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const DEMO_TODAY = demoToday();
/** The last day of Asha's latest statement: three days before today. */
export const DEMO_HISTORY_END = addDaysIso(DEMO_TODAY, -3);
/** The 12 months of her history, oldest first, ending with the month of the latest statement ("YYYY-MM"). */
export const DEMO_MONTHS = Array.from({ length: 12 }, (_, k) => addMonthsKey(DEMO_HISTORY_END, k - 11));
