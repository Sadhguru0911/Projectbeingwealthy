/** Group E learners: what threatens it, always against the person's own baseline (LEARNER_LAYER.md L40 to L45). Pure.
 *  A trend is called only when it is steady across the months (a Mann-Kendall test on the person's own monthly series, one-sided, at TREND_P), so one odd month
 *  (a trip, a bonus) neither makes nor hides a trend. Nothing here compares with an outside benchmark. Findings state facts and numbers; none says what to do.
 *  TREND_P, MIN_TREND_POINTS, RECENT_MONTHS, ENDED_CYCLES and STEP_REPEATS are proposals for the user to confirm; they are named here so they change in one place. */
export const TREND_P = 0.05;          // the usual one-sided 5% level for "this is a steady trend, not noise"
export const MIN_TREND_POINTS = 6;    // fewest monthly points a trend is called from
export const MIN_BASELINE_MONTHS = 6; // fewest earlier months a usual range is worked out from
export const ROBUST_K = 2;            // how many robust standard deviations above the median counts as above the usual range (a single month is called unusual at 3.5; here three months in a row are needed, so a lower bar is used)
export const BASELINE_CAP = 12;       // the baseline grows until it holds this many earlier months, then rolls
export const MIN_CLEAN_BASELINE = 5;  // fewest baseline months left after one-offs are set aside
export const ONE_OFF_Z = 3.5;         // modified Z above which a baseline month is a one-off (Iglewicz and Hoaglin)
export const MIN_RISE = 0.10;         // the least rise over the baseline a finding is made for (decided by the user)
export const TREND_MIN_MONTHS = 12;   // the steady-climb test starts at this many complete months
export const TREND_WINDOW = 6;        // months Sen's slope is measured over
export const RECENT_MONTHS = 3;       // "latest months" in a comparison, and how recent a new commitment is
export const ENDED_CYCLES = 2;        // a commitment has ended when this many of its own cycles have passed without it
export const STEP_REPEATS = 2;        // a step up is real when the new amount has been paid at least this many times
export const MIN_HISTORY_MONTHS = 6;  // L44 says nothing about new or ended commitments until the history holds this many complete months (decided by the user, 18 Oct)

import { STANCE } from "./lanes.js";
import { resultOf, needsData, plural, BETTER } from "./result.js";
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const median = (a) => { const x = a.slice().sort((p, q) => p - q), k = x.length; return k ? (k % 2 ? x[(k - 1) / 2] : (x[k / 2 - 1] + x[k / 2]) / 2) : null; };
const STEP = { Monthly: 1, Quarterly: 3, "Semi-Annual": 6, Annual: 12 };
const normCdf = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp((-z * z) / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };

/** Mann-Kendall trend of a series of numbers. Returns { n, S, z, pDown, pUp } (one-sided p values; ties corrected) or null when there are too few points. */
export function trend(series) {
  const x = (series || []).filter((v) => typeof v === "number" && Number.isFinite(v)), n = x.length;
  if (n < MIN_TREND_POINTS) return null;
  let S = 0; for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) S += Math.sign(x[j] - x[i]);
  const counts = {}; x.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
  const ties = Object.values(counts).reduce((s, t) => s + (t > 1 ? t * (t - 1) * (2 * t + 5) : 0), 0);
  const varS = (n * (n - 1) * (2 * n + 5) - ties) / 18;
  const z = varS > 0 ? (S === 0 ? 0 : (S - Math.sign(S)) / Math.sqrt(varS)) : 0;
  return { n, S, z, pDown: normCdf(z), pUp: 1 - normCdf(z) };
}

/** Sen's slope: the median of all pairwise slopes of a series (per step). */
export function senSlope(y) { const sl = []; for (let i = 0; i < y.length; i++) for (let j = i + 1; j < y.length; j++) sl.push((y[j] - y[i]) / (j - i)); return sl.length ? median(sl) : 0; }

/** Robust spread of a series: the median absolute deviation (MAD) scaled by 1.4826 so it reads like a standard deviation (Iglewicz and Hoaglin; the usual robust practice).
 *  When more than half the values are equal the MAD is 0; the textbook fallback is 1.2533 times the mean absolute deviation. Returns { median, scale }. */
export function robustSpread(values) {
  const x = values.filter((v) => typeof v === "number" && Number.isFinite(v)); if (!x.length) return null;
  const med = median(x), mad = median(x.map((v) => Math.abs(v - med)));
  const scale = mad > 0 ? 1.4826 * mad : 1.2533 * (x.reduce((sum, v) => sum + Math.abs(v - med), 0) / x.length);
  return { median: med, scale };
}

/** L40 (redefined 16 Oct): everyday spending above the person's own usual range. Two detectors on the same cleaned data; either one fires one card; both must also be at least MIN_RISE above the baseline.
 *  months: [{ month, variable, groups? }] complete months, oldest first. variable = spending that is not a recurring commitment (the part a month's choices change).
 *  groups: { name: amount } for the same spending, used only to say where the rise sits.
 *  Baseline = the months before the latest RECENT_MONTHS, at most BASELINE_CAP of them (it grows until it holds 12, then rolls). Months in it that are one-offs (modified Z above ONE_OFF_Z) are set aside.
 *  The latest months are never cleaned. A one-off month therefore never makes a finding: it needs every one of the latest RECENT_MONTHS above the range.
 *  A (level, from MIN_BASELINE_MONTHS + RECENT_MONTHS months): each of the latest months is above median + ROBUST_K robust standard deviations (MAD), and their typical value is MIN_RISE above the baseline median.
 *  B (steady climb, from TREND_MIN_MONTHS months): Mann-Kendall on the cleaned series is significant (TREND_P) and Sen's slope over the last TREND_WINDOW months, scaled to RECENT_MONTHS months, is MIN_RISE of the baseline median. */
export function findSpendingAboveBaseline(args) { return assessSpendingAboveBaseline(args).finding; }

/** The explicit result for L40: flagged / inPlace / needsData, with the measure (the latest months' typical spending as a percent above the usual month; lower is better) and the working. */
export function assessSpendingAboveBaseline({ months }) {
  const m = (months || []).filter((x) => typeof x.variable === "number"), need = MIN_BASELINE_MONTHS + RECENT_MONTHS;
  const monthsLine = "Everyday spending (not a recurring commitment) by complete month: " + (m.length ? m.map((x) => x.month + " " + inr(x.variable)).join(", ") : "none yet");
  if (m.length < need) return needsData("L40", "Needs " + plural(need - m.length, "more complete month", "more complete months") + ". It compares your latest " + RECENT_MONTHS + " months with at least " + MIN_BASELINE_MONTHS + " earlier months, and you have " + m.length + ".", [monthsLine]);
  const late = m.slice(-RECENT_MONTHS), pre = m.slice(0, -RECENT_MONTHS).slice(-BASELINE_CAP);
  const sp0 = robustSpread(pre.map((x) => x.variable));
  if (!sp0 || !(sp0.scale >= 0)) return needsData("L40", "The earlier months could not be worked out.", [monthsLine]);
  const oneOffs = pre.filter((x) => sp0.scale > 0 && Math.abs(x.variable - sp0.median) / sp0.scale > ONE_OFF_Z);
  const clean = pre.filter((x) => !oneOffs.includes(x));
  const oneOffLine = oneOffs.length ? "Set aside as one-offs when working out your usual month: " + oneOffs.map((x) => x.month + " " + inr(x.variable)).join(", ") : "No earlier month was set aside as a one-off";
  if (clean.length < MIN_CLEAN_BASELINE) return needsData("L40", "Needs at least " + MIN_CLEAN_BASELINE + " earlier months left after one-offs are set aside, and you have " + clean.length + ".", [monthsLine, oneOffLine]);
  const sp = robustSpread(clean.map((x) => x.variable));
  if (!(sp.median > 0)) return needsData("L40", "There was no everyday spending in the earlier months to compare with.", [monthsLine, oneOffLine]);
  const limit = sp.median + ROBUST_K * sp.scale, lateTyp = median(late.map((x) => x.variable)), growth = (lateTyp - sp.median) / sp.median;
  const levelFires = late.every((x) => x.variable > limit) && growth >= MIN_RISE;
  let trendFires = false, tr = null, perMonth = null, rise = null;
  if (m.length >= TREND_MIN_MONTHS) {
    const series = [...clean, ...late].map((x) => x.variable);
    tr = trend(series); perMonth = senSlope(series.slice(-TREND_WINDOW)); rise = (perMonth * RECENT_MONTHS) / sp.median;
    trendFires = !!tr && tr.pUp < TREND_P && rise >= MIN_RISE;
  }
  const pct = (x) => Math.round(Math.abs(x) * 100) + "%";
  const working = [monthsLine, oneOffLine,
    "Your usual month: the middle value of the " + clean.length + " earlier months used = " + inr(sp.median),
    "Your usual range: the usual month (" + inr(sp.median) + ") plus " + ROBUST_K + " robust standard deviations (" + inr(ROBUST_K * sp.scale) + ", from the median absolute deviation) = " + inr(limit),
    "The latest " + RECENT_MONTHS + " months against that range: " + late.map((x) => x.month + " " + inr(x.variable) + (x.variable > limit ? " (above)" : " (not above)")).join(", "),
    "Typical of the latest " + RECENT_MONTHS + " months: " + inr(lateTyp) + ", " + (growth >= 0 ? "up " : "down ") + pct(growth) + " on your usual month; a finding needs at least " + pct(MIN_RISE) + " up"];
  working.push(tr ? "Steady-climb test (Mann-Kendall, one-sided): p = " + (Math.round(tr.pUp * 10000) / 10000) + " (a climb is called below " + TREND_P + "); Sen's slope " + inr(perMonth) + " a month, which is " + pct(rise) + " of your usual month over " + RECENT_MONTHS + " months (needs at least " + pct(MIN_RISE) + ")" : "Steady-climb test: starts from " + TREND_MIN_MONTHS + " complete months, and you have " + m.length);
  const measure = { value: Math.round(growth * 1000) / 10, better: BETTER.LOWER };
  if (!levelFires && !trendFires) return resultOf("L40", STANCE.IN_PLACE, { measure, working });
  let where = "";
  const names = new Set(); m.forEach((x) => Object.keys(x.groups || {}).forEach((g) => names.add(g)));
  const rises = [...names].map((g) => { const base = median(clean.map((x) => (x.groups || {})[g] || 0)), now = median(late.map((x) => (x.groups || {})[g] || 0)); return { g, base, now, up: now - base }; }).filter((r) => r.up > 0).sort((a, b) => b.up - a.up);
  if (rises.length) where = " The largest rise is in " + rises[0].g + ": typically " + inr(rises[0].base) + " a month before, " + inr(rises[0].now) + " in the latest " + RECENT_MONTHS + ".";
  const levelText = "Each of the latest " + RECENT_MONTHS + " months was higher than " + inr(limit) + " (your usual range), typically about " + inr(lateTyp) + ", up " + Math.round(growth * 100) + "%.";
  const trendText = "It has been climbing steadily, by about " + inr(perMonth) + " a month over the last " + TREND_WINDOW + " months.";
  const title = levelFires ? "Your everyday spending has been above its usual range for " + RECENT_MONTHS + " months" : "Your everyday spending has been climbing steadily";
  const evidence = ["Spending that is not a recurring commitment, by month: " + m.map((x) => x.month + " " + inr(x.variable)).join(", ")];
  if (oneOffs.length) evidence.push("Set aside as one-offs when working out your usual month: " + oneOffs.map((x) => x.month + " " + inr(x.variable)).join(", "));
  evidence.push("Usual range: the median of the earlier months (" + inr(sp.median) + ") plus " + ROBUST_K + " robust standard deviations (" + inr(ROBUST_K * sp.scale) + ", from the median absolute deviation) = " + inr(limit));
  if (tr) evidence.push("Steady-climb test (Mann-Kendall, one-sided): p = " + (Math.round(tr.pUp * 10000) / 10000) + "; Sen's slope " + inr(perMonth) + " a month, which is " + Math.round(rise * 100) + "% of your usual month over " + RECENT_MONTHS + " months");
  const finding = { id: "L40", act: "cashflow", title, via: [levelFires && "level", trendFires && "trend"].filter(Boolean),
    body: "Spending that is not a recurring commitment was typically about " + inr(sp.median) + " a month. " + (levelFires ? levelText + (trendFires ? " " + trendText : "") : "In the latest " + RECENT_MONTHS + " months it was typically about " + inr(lateTyp) + ", up " + Math.round(growth * 100) + ". " + trendText) + where,
    evidence,
    numbers: { variableEarly: sp.median, variableLate: lateTyp, variableGrowth: growth, limit, scale: sp.scale, p: tr ? tr.pUp : null, perMonth, where: rises[0] ? rises[0].g : null, oneOffs: oneOffs.length } };
  return resultOf("L40", STANCE.FLAGGED, { finding, measure, working });
}

/** L41. series: [{ date, months }] months of cover at each recent month-end, oldest first. A finding when it has fallen steadily. */
export function findCoverFalling(args) { return assessCoverFalling(args).finding; }

/** The explicit result for L41. Measure: months of cover now (higher is better). */
export function assessCoverFalling({ series }) {
  const s = (series || []).filter((x) => x.months !== null && x.months !== undefined), t = trend(s.map((x) => x.months));
  const line = "Months of cover at each month-end: " + (s.length ? s.map((x) => x.date.slice(0, 7) + " " + x.months).join(", ") : "none known yet");
  if (!t) return needsData("L41", "Needs " + plural(Math.max(1, MIN_TREND_POINTS - s.length), "more month-end", "more month-ends") + " with your cash known. It looks at the last " + MIN_TREND_POINTS + " and you have " + s.length + ".", [line]);
  const working = [line, "Steady-fall test (Mann-Kendall, one-sided): p = " + (Math.round(t.pDown * 10000) / 10000) + "; a steady fall is called when p is below " + TREND_P];
  const measure = { value: s[s.length - 1].months, better: BETTER.HIGHER };
  if (!(t.pDown < TREND_P)) return resultOf("L41", STANCE.IN_PLACE, { measure, working });
  const finding = { id: "L41", act: "goals", title: "Your months of cover have been falling",
    body: "Your cash and emergency money covered about " + s[0].months + " months of your recurring commitments at " + s[0].date.slice(0, 7) + " and about " + s[s.length - 1].months + " now.",
    evidence: [line], numbers: { from: s[0].months, to: s[s.length - 1].months, p: t.pDown } };
  return resultOf("L41", STANCE.FLAGGED, { finding, measure, working });
}

/** L42. series: [{ date, pct, name }] the largest holding's share of the portfolio at each month-end. A finding when the share has risen steadily. */
export function findConcentrationRising(args) { return assessConcentrationRising(args).finding; }

/** The explicit result for L42. Measure: the largest holding's share now (lower is better). */
export function assessConcentrationRising({ series }) {
  const s = (series || []).filter((x) => typeof x.pct === "number"), t = trend(s.map((x) => x.pct));
  const line = "Largest holding's share at each month-end: " + (s.length ? s.map((x) => x.date.slice(0, 7) + " " + x.name + " " + Math.round(x.pct) + "%").join(", ") : "none recorded yet");
  if (!t) return needsData("L42", "Needs holdings recorded at " + plural(Math.max(1, MIN_TREND_POINTS - s.length), "more month-end", "more month-ends") + ". It looks at the last " + MIN_TREND_POINTS + " and you have " + s.length + ".", [line]);
  const first = s[0], last = s[s.length - 1];
  const working = [line, "Steady-rise test (Mann-Kendall, one-sided): p = " + (Math.round(t.pUp * 10000) / 10000) + "; a steady rise is called when p is below " + TREND_P];
  const measure = { value: last.pct, better: BETTER.LOWER };
  if (!(t.pUp < TREND_P)) return resultOf("L42", STANCE.IN_PLACE, { measure, working });
  const finding = { id: "L42", act: "investments", title: "Your largest holding is a growing share of your portfolio",
    body: last.name + " is now about " + Math.round(last.pct) + "% of your portfolio, up from about " + Math.round(first.pct) + "% at " + first.date.slice(0, 7) + ".",
    evidence: ["Largest holding's share at each month-end: " + s.map((x) => x.date.slice(0, 7) + " " + Math.round(x.pct) + "%").join(", ")], numbers: { from: first.pct, to: last.pct, p: t.pUp } };
  return resultOf("L42", STANCE.FLAGGED, { finding, measure, working });
}

const addMonthsIso = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };

/** L44. commitments: computeRecurringCommitments() output; transactions: all rows; today: ISO date. Returns { newOnes, ended, finding } where finding is null when neither exists.
 *  New: recurring, seen at least twice, first seen within the last RECENT_MONTHS months, and not there at the start of the history (one cycle of it would already have shown).
 *  Ended: recurring, and ENDED_CYCLES of its own cycles have passed since it was last seen.
 *  Nothing is said until the history holds MIN_HISTORY_MONTHS complete months (decided 18 Oct): before that new cannot be told from old. */
export function findCommitmentChanges(args) { const r = assessCommitmentChanges(args); return { newOnes: r.detail.newOnes, ended: r.detail.ended, finding: r.finding }; }

/** The explicit result for L44 (an event learner: measure is null). detail carries the new and ended lists. */
export function assessCommitmentChanges({ commitments, transactions, today }) {
  const byId = {}; (transactions || []).forEach((t) => { byId[t.id] = t; });
  const dates = (transactions || []).map((t) => t.date).sort(), start = dates[0];
  const empty = { newOnes: [], ended: [] };
  const histMonths = start ? Math.max(0, (+today.slice(0, 4) * 12 + +today.slice(5, 7)) - (+start.slice(0, 4) * 12 + +start.slice(5, 7))) : 0;
  const histLine = start ? "History: from " + start.slice(0, 7) + " to " + today.slice(0, 7) + " = " + plural(histMonths, "complete month", "complete months") + " (needs " + MIN_HISTORY_MONTHS + ")" : "History: no transactions yet";
  if (histMonths < MIN_HISTORY_MONTHS) return { ...needsData("L44", "Needs " + plural(MIN_HISTORY_MONTHS - histMonths, "more month", "more months") + " of history before new can be told from old. It needs at least " + MIN_HISTORY_MONTHS + " months and you have " + histMonths + ".", [histLine]), detail: empty };
  const newOnes = [], ended = [];
  let checked = 0;
  (commitments || []).forEach((c) => {
    if (!c.pattern || !c.pattern.recurs) return;
    const step = STEP[c.frequency] || 1, ds = (c.transactionIds || []).map((id) => byId[id] && byId[id].date).filter(Boolean).sort();
    if (!ds.length) return;
    checked++;
    const first = ds[0], last = ds[ds.length - 1];
    if (ds.length >= 2 && first.slice(0, 7) >= addMonthsIso(today, -RECENT_MONTHS).slice(0, 7) && first > addMonthsIso(start, step)) newOnes.push({ name: c.name, amount: c.lastAmount, frequency: c.frequency || "Monthly", first, income: c.category === "Income" });
    else if (today > addMonthsIso(last, step * ENDED_CYCLES)) ended.push({ name: c.name, amount: c.lastAmount, frequency: c.frequency || "Monthly", last, income: c.category === "Income" });
  });
  const rule = ["A commitment counts as new when it has been seen at least twice, was first seen in the last " + RECENT_MONTHS + " months and was not there at the start of your history (one cycle of it would have shown by then)", "It counts as ended when " + ENDED_CYCLES + " of its own cycles have passed without it"];
  const working = [histLine, plural(checked, "recurring payment or income", "recurring payments and incomes") + " checked", ...rule];
  if (!newOnes.length && !ended.length) return { ...resultOf("L44", STANCE.IN_PLACE, { working: [...working, "None has started or stopped in the last " + RECENT_MONTHS + " months"] }), detail: { newOnes, ended } };
  const line = (x, kind) => (kind === "new" ? x.name + ", " + inr(x.amount) + " " + x.frequency.toLowerCase() + ", first seen " + x.first.slice(0, 7) : x.name + ", " + inr(x.amount) + " " + x.frequency.toLowerCase() + ", last seen " + x.last.slice(0, 7));
  // Income and spending are kept apart: a new income stream is a gain, a new payment is a cost.
  const parts = [];
  newOnes.filter((x) => x.income).forEach((x) => parts.push("New income: " + line(x, "new")));
  ended.filter((x) => x.income).forEach((x) => parts.push("Income not seen since " + x.last.slice(0, 7) + ": " + x.name + ", " + inr(x.amount) + " " + x.frequency.toLowerCase()));
  newOnes.filter((x) => !x.income).forEach((x) => parts.push("New payment: " + line(x, "new")));
  ended.filter((x) => !x.income).forEach((x) => parts.push("Payment not seen since " + x.last.slice(0, 7) + ": " + x.name + ", " + inr(x.amount) + " " + x.frequency.toLowerCase()));
  const inc = newOnes.concat(ended).some((x) => x.income), out = newOnes.concat(ended).some((x) => !x.income);
  const title = inc && out ? "Your recurring income and payments have changed" : inc ? (newOnes.length && ended.length ? "Your recurring income has changed" : newOnes.length ? "A new regular income has appeared" : "A regular income has stopped appearing") : (newOnes.length && ended.length ? "Your recurring payments have changed" : newOnes.length ? "A new recurring payment has appeared" : "A recurring payment has stopped appearing");
  const finding = { id: "L44", act: "recurring", title, body: parts.join(". ") + ".", evidence: parts };
  return { ...resultOf("L44", STANCE.FLAGGED, { finding, working: [...working, ...parts] }), detail: { newOnes, ended } };
}

/** L45. A fixed commitment (every earlier amount the same) whose amount stepped up and has been paid at that level at least STEP_REPEATS times. */
export function findStepUps(args) { return assessStepUps(args).finding; }

/** The explicit result for L45. Measure: the extra yearly cost of payments that went up (lower is better; an event learner, so the arrow follows the status). It needs a payment paid at least STEP_REPEATS + 1 times. */
export function assessStepUps({ commitments, transactions }) {
  const byId = {}; (transactions || []).forEach((t) => { byId[t.id] = t; });
  const ups = [], checked = [];
  (commitments || []).forEach((c) => {
    if (!c.pattern || !c.pattern.recurs || c.category === "Income") return;
    const rows = (c.transactionIds || []).map((id) => byId[id]).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date)).map((t) => Math.round(Math.abs(t.amount)));
    if (rows.length < STEP_REPEATS + 1) return;
    const paid = c.name + ": paid " + rows.map(inr).join(", ");
    const last = rows[rows.length - 1], atNew = rows.slice().reverse().findIndex((v) => v !== last), n = atNew === -1 ? rows.length : atNew, before = rows.slice(0, rows.length - n);
    if (n < STEP_REPEATS || before.length < 1 || !before.every((v) => v === before[0]) || !(last > before[0])) { checked.push(paid + " (no step up)"); return; }
    const step = STEP[c.frequency] || 1;
    const u = { name: c.name, from: before[0], to: last, pct: (last - before[0]) / before[0], yearly: ((last - before[0]) * 12) / step, frequency: c.frequency || "Monthly" };
    ups.push(u); checked.push(paid + " (stepped up from " + inr(u.from) + " to " + inr(u.to) + ", about " + inr(u.yearly) + " more a year)");
  });
  if (!checked.length) return needsData("L45", "Needs a payment seen at least " + (STEP_REPEATS + 1) + " times (one before a rise and " + STEP_REPEATS + " at the new amount). None has that yet.", ["No recurring payment has been paid " + (STEP_REPEATS + 1) + " times yet"]);
  const working = ["Recurring payments checked (a step up is called when every earlier amount was the same and the new amount has been paid at least " + STEP_REPEATS + " times):", ...checked];
  const measure = { value: Math.round(ups.reduce((sum, u) => sum + u.yearly, 0)), better: BETTER.LOWER };
  if (!ups.length) return resultOf("L45", STANCE.IN_PLACE, { measure, working });
  const parts = ups.map((u) => u.name + " went from " + inr(u.from) + " to " + inr(u.to) + " (" + Math.round(u.pct * 100) + "% more, about " + inr(u.yearly) + " more a year)");
  const finding = { id: "L45", act: "recurring", title: ups.length === 1 ? ups[0].name + " has gone up" : ups.length + " recurring commitments have gone up", body: parts.join(". ") + ".", evidence: parts, ups };
  return resultOf("L45", STANCE.FLAGGED, { finding, measure, working });
}

/** Largest holding's share at each of the given month-ends. snapshots: holding snapshots ({accountId, asOfDate, holdings:[{instrumentKey, name, currentValue}]}). Per account, the latest snapshot on or before the day.
 *  Returns [{ date, pct, name }] (months with no holdings are left out). */
export function topShareSeries(snapshots, dates) {
  const byAcct = {}; (snapshots || []).forEach((s) => { (byAcct[s.accountId] = byAcct[s.accountId] || []).push(s); });
  Object.values(byAcct).forEach((l) => l.sort((a, b) => a.asOfDate.localeCompare(b.asOfDate)));
  const out = [];
  (dates || []).forEach((D) => {
    const per = {}; let total = 0;
    Object.values(byAcct).forEach((l) => { const s = [...l].reverse().find((x) => x.asOfDate <= D); if (!s) return; (s.holdings || []).forEach((h) => { const v = h.currentValue || 0, k = h.instrumentKey || h.instrumentName || h.name; if (!k || v <= 0) return; total += v; per[k] = { v: (per[k] ? per[k].v : 0) + v, name: h.instrumentName || h.name || k }; }); });
    const top = Object.values(per).sort((a, b) => b.v - a.v)[0];
    if (top && total > 0) out.push({ date: D, pct: (top.v / total) * 100, name: top.name });
  });
  return out;
}
