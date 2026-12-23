/**
 * The plain-words reading of a goal (C8; GOALS_AND_PROFILES_DESIGN.md 5.3, G7 to G12, G16). Pure: numbers in, numbers out,
 * so the card and the tests use the same code. The convention is the one decided on 13 Dec (D2): a return is a TRUE
 * yearly rate, money goes in at the END of each month, and a yearly increase raises the monthly amount at each 12th month.
 */

/** What 1 rupee a month (first year's amount) turns into by the date: sum of each month's amount grown to the date. */
export function contributionFactor(returnPct, months, stepUpPct) {
  const n = Math.round(Number(months) || 0);
  if (n <= 0) return 0;
  const m = Math.pow(1 + (Number(returnPct) || 0) / 100, 1 / 12) - 1;
  const step = 1 + (Number(stepUpPct) || 0) / 100;
  let f = 0;
  for (let k = 1; k <= n; k++) f += Math.pow(step, Math.floor((k - 1) / 12)) * Math.pow(1 + m, n - k);
  return f;
}

/** What the money in hand and the monthly amount are expected to be worth on the date. */
export function projectedValue({ current = 0, sipMonthly = 0, stepUpPct = 0, returnPct = 0, months = 0 }) {
  const grown = (Number(current) || 0) * Math.pow(1 + (Number(returnPct) || 0) / 100, Math.max(0, months) / 12);
  return Math.round((grown + (Number(sipMonthly) || 0) * contributionFactor(returnPct, months, stepUpPct)) * 100) / 100;
}

/**
 * Is the goal on track? met: already there. ahead: expected to be 5% or more over. onTrack: expected to reach it (within half a percent).
 * behind: expected to fall short, with the two fixes in plain numbers: put in this much more each month, or move the date by this many months.
 */
export function goalVerdict({ target, current = 0, sipMonthly = 0, stepUpPct = 0, returnPct = 0, months = 0 }) {
  const t = Number(target) || 0;
  const base = { target: t, current: Number(current) || 0 };
  if (t <= 0) return { ...base, status: "met", projected: base.current, shortBy: 0, addMonthly: 0, moveMonths: null };
  if (base.current >= t) return { ...base, status: "met", projected: base.current, shortBy: 0, addMonthly: 0, moveMonths: null };
  const args = { current, sipMonthly, stepUpPct, returnPct };
  const projected = projectedValue({ ...args, months });
  // Within half a percent counts as there: the monthly amount shown to the person is rounded to the rupee.
  if (projected >= t * 0.995) return { ...base, status: projected >= t * 1.05 ? "ahead" : "onTrack", projected, shortBy: 0, addMonthly: 0, moveMonths: null };
  const shortBy = Math.round((t - projected) * 100) / 100;
  const f = contributionFactor(returnPct, months, 0);
  const addMonthly = f > 0 ? Math.ceil(shortBy / f) : null;
  let moveMonths = null;
  for (let extra = 1; extra <= 240; extra++) if (projectedValue({ ...args, months: months + extra }) >= t) { moveMonths = extra; break; }
  return { ...base, status: "behind", projected, shortBy, addMonthly, moveMonths };
}

/** The numbers under the summary: how much of the target is prices rising, and the split of what is put in against what grows. */
export function targetSplit({ costToday, target, sipRequired, months, amountBasis }) {
  const pricesRising = amountBasis === "onDate" ? 0 : Math.max(0, Math.round((target - costToday) * 100) / 100);
  const putIn = Math.min(target, Math.round((sipRequired * Math.max(0, months)) * 100) / 100);
  return { pricesRising, putIn, growth: Math.max(0, Math.round((target - putIn) * 100) / 100) };
}

/** Gentle checks on a goal's numbers (G16): returns a list of plain sentences; empty is fine. Never blocks. */
export function goalChecks({ costToday, returnPct, inflationPct, years, type, targetInPast }) {
  const out = [];
  if (!(Number(costToday) > 0)) out.push("The cost is zero, so there is nothing to save for yet.");
  if (Number(returnPct) > 15) out.push(`Growth of ${returnPct}% a year is more than most investments give over many years. Is that the number you meant?`);
  if (Number(returnPct) > 0 && Number(years) > 0 && Number(years) < 1 && type !== "emergency") out.push("For a goal under a year away, growth is usually not counted on. Setting it to 0 is safer.");
  if (Number(inflationPct) > 20) out.push(`Prices rising ${inflationPct}% a year is very high. Is that the number you meant?`);
  if (targetInPast) out.push("That date has already passed.");
  return out;
}

/** The monthly amount needed for the same goal under different rates, without changing the goal (the what-if on the card). */
export function monthlyUnder({ target, returnPct, months, stepUpPct, current = 0 }) {
  const need = Math.max(0, target - (Number(current) || 0) * Math.pow(1 + (Number(returnPct) || 0) / 100, Math.max(0, months) / 12));
  const f = contributionFactor(returnPct, months, stepUpPct);
  return f > 0 ? Math.round((need / f) * 100) / 100 : need;
}

/** The lumpsum to put in today, on top of what is in hand and the monthly amount, to reach the target on the date (0 when nothing more is needed). */
export function lumpsumUnder({ target, returnPct, months, current = 0, sipMonthly = 0, stepUpPct = 0 }) {
  const have = projectedValue({ current, sipMonthly, stepUpPct, returnPct, months });
  const short = Math.max(0, (Number(target) || 0) - have);
  const g = Math.pow(1 + (Number(returnPct) || 0) / 100, Math.max(0, months) / 12);
  return g > 0 ? Math.round((short / g) * 100) / 100 : short;
}
