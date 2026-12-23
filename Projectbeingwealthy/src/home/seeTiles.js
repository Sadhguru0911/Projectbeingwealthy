/** The See tiles and the income profile (backlog 312, 313; LEARNER_LAYER.md 13.7 and 15.3). Pure: nothing here reads the screen or storage.
 *  Every figure comes from the person's own complete months. The app works out no growth percentage and no return: Investments is rupees only.
 *  Named limits (each a proposal for the user to confirm unless marked decided):
 *    PROFILE_MONTHS  complete months the income profile needs, and looks at (6, decided by the user 21 Oct).
 *    SWING_K         a change from last month is "about the same" when it is within this many usual month-to-month swings (the user decided 17 Oct that the change must exceed the measure's own swing).
 *    MIN_SWING_DIFFS fewest earlier month-to-month changes needed before the swing means anything; below that the plain change is shown and marked early.
 *    USUAL_CAP       the usual month is the middle value of the latest complete months, at most this many.
 *  The income profile uses only a majority and "all, none or some" of the months, so it adds no cut-off number of its own. */
import { robustSpread, ONE_OFF_Z } from "../learners/threats.js";

export const PROFILE_MONTHS = 6;
export const SWING_K = 1;
export const MIN_SWING_DIFFS = 3;
export const USUAL_CAP = 12;
export const SPARK_MONTHS = 6;

const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const median = (a) => { const x = a.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((p, q) => p - q), k = x.length; return k ? (k % 2 ? x[(k - 1) / 2] : (x[k / 2 - 1] + x[k / 2]) / 2) : null; };
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
const monthName = (k) => { const [y, m] = k.split("-").map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }); };

/** Per complete month (before todayKey, "YYYY-MM"): income (all), income from recurring streams of any cycle, one-time income, spending (Expense plus loan interest), net invested, spending by group.
 *  groupOf(t) names a spending group; the default is sub-category 2, else sub-category, else Other (the field the L40 learner reads; to be checked on real data, backlog 313).
 *  Months with no transaction at all are not listed, so a missing statement month is not counted as a zero month. */
export function monthlyFigures(transactions, { loanInterest = {}, todayKey, groupOf } = {}) {
  const grp = groupOf || ((t) => t.subCategory2 || t.subCategory || "Other");
  const by = {};
  (transactions || []).forEach((t) => {
    const k = (t.date || "").slice(0, 7); if (!k || (todayKey && k >= todayKey)) return;
    const m = by[k] || (by[k] = { month: k, income: 0, recurringIncome: 0, oneTimeIncome: 0, spending: 0, invested: 0, groups: {}, incomeBySource: {} });
    if (t.category === "Income" && t.direction === "credit") {
      m.income += t.amount;
      if (t.frequencyClass === "Recurring") m.recurringIncome += t.amount;
      else if (t.frequencyClass === "One-Time") m.oneTimeIncome += t.amount;
      const src = t.frequencyClass === "One-Time" ? "One-time" : t.frequencyClass === "Recurring" ? "Recurring" : "Other, not repeating";
      m.incomeBySource[src] = (m.incomeBySource[src] || 0) + t.amount;
    } else if (t.category === "Expense") {
      const s = t.direction === "credit" ? -t.amount : t.amount;
      m.spending += s; const g = grp(t); m.groups[g] = (m.groups[g] || 0) + s;
    } else if (t.category === "Investment") m.invested += t.direction === "debit" ? t.amount : -t.amount;
  });
  const out = Object.keys(by).sort().map((k) => by[k]);
  out.forEach((m) => { const li = loanInterest[m.month] || 0; if (li) { m.spending += li; m.groups["Loan interest"] = (m.groups["Loan interest"] || 0) + li; } m.savings = m.income - m.spending; });
  return out;
}

/** How a figure compares with last month, in words (LEARNER_LAYER.md 13.4). values: complete months oldest to newest. better: "higher" or "lower".
 *  Returns { kind: "better"|"worse"|"same"|"none", early, text }. "Same" means the change is within SWING_K usual month-to-month swings (the spread of the earlier changes). */
export function compareWithLastMonth(values, better, fmt = inr) {
  const v = (values || []).filter((x) => typeof x === "number" && Number.isFinite(x));
  if (v.length < 2) return { kind: "none", early: false, text: "No comparison with last month yet." };
  const now = v[v.length - 1], prev = v[v.length - 2], d = now - prev;
  const earlier = []; for (let i = 1; i < v.length - 1; i++) earlier.push(v[i] - v[i - 1]);
  const enough = earlier.length >= MIN_SWING_DIFFS, swing = enough ? robustSpread(earlier).scale : null;
  const same = d === 0 || (enough && Math.abs(d) <= SWING_K * swing);
  if (same) return { kind: "same", early: !enough, text: "About the same as last month" + (d === 0 ? "." : ": " + fmt(prev) + ", now " + fmt(now) + (enough ? "." : " (early: too few months to know your usual month-to-month swing).")) };
  const good = better === "higher" ? d > 0 : d < 0, kind = good ? "better" : "worse";
  return { kind, early: !enough, text: (good ? "Better" : "Worse") + " than last month: " + fmt(prev) + ", now " + fmt(now) + (enough ? "." : " (early: too few months to know your usual month-to-month swing).") };
}

/** Income profile (proposal, 21 Oct): Recurring, Mixed or Variable, from the latest PROFILE_MONTHS complete months.
 *  One-time credits (refunds, reimbursements, sale proceeds) are left out. For each month: is more than half of that month's income from recurring streams (any cycle: monthly, quarterly, half-yearly, yearly)?
 *  All months: Recurring. None: Variable (and any month far above usual, by the L40 one-off rule, is listed as a surge). Some: Mixed. Needs PROFILE_MONTHS complete months with income.
 *  Returns { profile, label, months, surges, missing, working }. profile is "recurring", "mixed", "variable" or null (missing says why). */
export function incomeProfile(months) {
  const all = months || [];
  if (all.length < PROFILE_MONTHS) return { profile: null, label: null, months: [], surges: [], missing: "Needs " + plural(PROFILE_MONTHS - all.length, "more complete month", "more complete months") + " to tell how your income arrives. It looks at the latest " + PROFILE_MONTHS + " and you have " + all.length + ".", working: ["Complete months of your data: " + all.length] };
  const win = all.slice(-PROFILE_MONTHS).map((m) => { const base = m.income - m.oneTimeIncome; return { month: m.month, base, recurring: m.recurringIncome, oneTime: m.oneTimeIncome, majority: base > 0 && m.recurringIncome / base > 0.5 }; });
  if (!win.some((m) => m.base > 0)) return { profile: null, label: null, months: win, surges: [], missing: "No income (other than one-time credits) in the latest " + PROFILE_MONTHS + " complete months.", working: win.map((m) => monthName(m.month) + ": no regular income") };
  const active = win.filter((m) => m.base > 0), n = active.filter((m) => m.majority).length; // a month with no regular income at all is not counted: income that repeats quarterly or yearly leaves quiet months
  const profile = n === active.length ? "recurring" : n === 0 ? "variable" : "mixed";
  let surges = [];
  if (profile === "variable") {
    const series = all.slice(-USUAL_CAP).map((m) => ({ month: m.month, base: m.income - m.oneTimeIncome })), sp = robustSpread(series.map((x) => x.base));
    if (sp && sp.scale > 0) surges = series.filter((x) => (x.base - sp.median) / sp.scale > ONE_OFF_Z).map((x) => x.month);
  }
  const label = profile === "recurring" ? "Recurring" : profile === "mixed" ? "Mixed" : "Variable" + (surges.length ? ", with surges in " + surges.map(monthName).join(", ") : "");
  const working = ["How it was worked out: for each of the latest " + PROFILE_MONTHS + " complete months, is more than half of that month's income (one-time credits left out) from payments that repeat, on any cycle?",
    ...win.map((m) => monthName(m.month) + ": income " + inr(m.base) + ", of which repeating " + inr(m.recurring) + (m.oneTime ? " (one-time credits of " + inr(m.oneTime) + " left out)" : "") + " = " + (m.base > 0 ? Math.round((m.recurring / m.base) * 100) + "%" : "no income") + (m.majority ? ", more than half" : ", not more than half")),
    "More than half in " + n + " of the " + active.length + " months that had regular income (months with none are not counted): " + (profile === "recurring" ? "all of them, so Recurring" : profile === "variable" ? "none of them, so Variable" : "some of them, so Mixed")];
  if (profile === "variable") working.push(surges.length ? "Months far above your usual month (the same one-off rule as everyday spending, modified Z above " + ONE_OFF_Z + "): " + surges.map(monthName).join(", ") : "No month stands out far above your usual month");
  return { profile, label, months: win, surges, missing: null, working };
}

/** The tiles: Income, Spending, Savings, Investments. Each has the latest complete month, the usual month (middle value of up to USUAL_CAP months), the last SPARK_MONTHS values, the comparison and the working lines for Understand.
 *  months: monthlyFigures(...). Returns [] when there is no complete month. */
export function seeTiles(months) {
  const m = months || []; if (!m.length) return [];
  const last = m[m.length - 1], recent = m.slice(-USUAL_CAP);
  const def = [
    ["income", "Income", (x) => x.income, "higher", "What came in"],
    ["spending", "Spending", (x) => x.spending, "lower", "What went out on spending"],
    ["savings", "Savings", (x) => x.savings, "higher", "Income less spending (investing is not spending)"],
    ["investments", "Investments", (x) => x.invested, "higher", "Put into investments, after money taken out"],
  ];
  return def.map(([id, title, get, better, what]) => {
    const vals = m.map(get), usual = median(recent.map(get)), cmp = compareWithLastMonth(vals, better);
    return { id, title, what, month: last.month, value: get(last), usual, spark: vals.slice(-SPARK_MONTHS), compare: cmp, months: m.length,
      working: [what + ", month by month: " + m.slice(-SPARK_MONTHS).map((x) => monthName(x.month) + " " + inr(get(x))).join(", "), "Your usual month = the middle value of the latest " + plural(recent.length, "complete month", "complete months") + ": " + inr(usual)] };
  });
}

/** The Understand workings for the latest complete month (backlog 313): spending by group (this month, usual month, how it compares with last month), savings as income less each group, income by source.
 *  Groups come from monthlyFigures (default: sub-category 2, else sub-category, else Other). Rows with nothing this month and nothing usual are left out. Largest this month first. */
export function understandRows(months) {
  const m = months || []; if (!m.length) return null;
  const last = m[m.length - 1], recent = m.slice(-USUAL_CAP), names = new Set();
  recent.forEach((x) => Object.keys(x.groups).forEach((g) => names.add(g)));
  const groups = [...names].map((g) => { const series = m.map((x) => x.groups[g] || 0), usual = median(recent.map((x) => x.groups[g] || 0)); return { group: g, now: last.groups[g] || 0, usual, compare: compareWithLastMonth(series, "lower") }; })
    .filter((r) => r.now !== 0 || r.usual !== 0).sort((a, b) => b.now - a.now);
  const sources = Object.entries(last.incomeBySource).map(([source, amount]) => ({ source, amount })).sort((a, b) => b.amount - a.amount);
  const savingsLines = ["Income " + inr(last.income), ...groups.filter((r) => r.now !== 0).map((r) => "less " + r.group + " " + inr(r.now)), "= left after spending " + inr(last.savings), "Put into investments (after money taken out) " + inr(last.invested) + ": investing is not counted as spending"];
  return { month: last.month, groups, sources, savingsLines };
}
