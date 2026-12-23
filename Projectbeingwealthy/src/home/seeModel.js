/** What the See page shows, worked out from the app's own figures (backlog 795, "Home redesign"; built from the agreed sketch). Pure: nothing here reads the screen or storage.
 *  Named limits (each decided with the person on 17 Dec unless marked proposal):
 *    USUAL_CAP         the usual month is the middle value of the latest complete months, at most this many (seeTiles.js).
 *    MIN_RANGE_MONTHS  fewest complete months before "below, inside or above your usual range" is said. It is PROFILE_MONTHS (6), so no new number (proposal).
 *    The usual range is the middle half of those months: from the 25th to the 75th percentile (decided 17 Dec).
 *  A month compared with your usual month, never with last month, on the four monthly cards (decided 17 Dec). */
import { PROFILE_MONTHS, USUAL_CAP, incomeProfile } from "./seeTiles.js";

export const MIN_RANGE_MONTHS = PROFILE_MONTHS;

const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const inr = (n) => (n < 0 ? "-" : "") + "\u20B9" + Math.abs(Math.round(n)).toLocaleString("en-IN");
const inrAbs = (n) => "\u20B9" + Math.abs(Math.round(n)).toLocaleString("en-IN");
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
export const monthLong = (k) => MONTH_LONG[+k.slice(5, 7) - 1] + " " + k.slice(0, 4);
export const dayShort = (d) => +d.slice(8, 10) + " " + MONTH_SHORT[+d.slice(5, 7) - 1] + " " + d.slice(0, 4);
const median = (a) => { const x = a.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((p, q) => p - q), k = x.length; return k ? (k % 2 ? x[(k - 1) / 2] : (x[k / 2 - 1] + x[k / 2]) / 2) : null; };

/** The 25th and 75th percentile of the values (linear between neighbours). Null when there are none. */
export function usualRange(values) {
  const s = (values || []).filter((v) => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
  if (!s.length) return null;
  const q = (p) => { const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.min(lo + 1, s.length - 1); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
  return { low: q(0.25), high: q(0.75) };
}

/** Where a value sits against the usual range: "below", "inside", "above", or "early" when there are too few months to say. */
export function placeInRange(value, values) {
  if ((values || []).length < MIN_RANGE_MONTHS) return "early";
  const r = usualRange(values);
  return value < r.low ? "below" : value > r.high ? "above" : "inside";
}

const CARDS = [
  ["income", "Income", (x) => x.income, "income"],
  ["spending", "Spending", (x) => x.spending, "spending"],
  ["savings", "Savings", (x) => x.savings, "savings"],
  ["investments", "Investments", (x) => x.invested, "invest"],
];

function diffWords(id, value, usual) {
  const d = value - usual, a = inrAbs(d);
  if (Math.round(d) === 0) return "The same as your usual month";
  if (id === "savings") return a + (d > 0 ? " better" : " worse");
  if (id === "investments") return a + (d > 0 ? " more" : " less");
  return a + (d > 0 ? " above" : " below");
}

/** "about half of your usual month" or "about 70% of your usual month". */
const ratioPhrase = (r) => "about " + (r >= 0.4 && r <= 0.6 ? "half" : Math.round(r * 100) + "%") + " of your usual month";

/** The four monthly cards (Income, Spending, Savings, Investments): the latest complete month against the usual month, the chips and the calendar-year trend.
 *  months: monthlyFigures(...) (complete months, oldest first). Returns [] with no complete month.
 *  trend: the 12 months of the latest month's calendar year; a month with no data is null (left out of the line, never drawn as zero), plus the usual month and the usual range. */
export function monthCards(months) {
  const m = months || []; if (!m.length) return [];
  const last = m[m.length - 1], recent = m.slice(-USUAL_CAP), year = last.month.slice(0, 4), prof = incomeProfile(m);
  return CARDS.map(([id, title, get, icon]) => {
    const value = get(last), series = recent.map(get), usual = median(series), place = placeInRange(value, series), range = series.length >= MIN_RANGE_MONTHS ? usualRange(series) : null;
    const byMonth = {}; m.forEach((x) => { byMonth[x.month] = get(x); });
    const trend = { year, points: MONTH_SHORT.map((lab, i) => { const k = year + "-" + String(i + 1).padStart(2, "0"); return { month: k, label: lab, value: k in byMonth ? byMonth[k] : null }; }), usual, range };
    let sub = monthLong(last.month), chip, sentence, tone = "green";
    if (id === "income") {
      chip = { label: "Income profile: " + (prof.label ? prof.label.split(",")[0] : "not yet known"), tone: "neutral" };
      sentence = prof.profile === "recurring" ? "Your income arrives much the same way each month (Recurring)." : prof.profile === "mixed" ? "Your income swings a lot from month to month (Mixed)." : prof.profile === "variable" ? "Your income swings a lot from month to month (Variable)." : "More complete months are needed to tell how your income arrives.";
    } else if (id === "spending") {
      chip = place === "below" ? { label: "Below your usual month", tone: "good" } : place === "above" ? { label: "Above your usual month", tone: "attn" } : place === "inside" ? { label: "About your usual month", tone: "neutral" } : { label: "Too early to compare", tone: "neutral" };
      sentence = usual > 0 && place !== "inside" && place !== "early" ? "You spent " + ratioPhrase(value / usual) + "." : place === "inside" ? "You spent about as much as your usual month." : "More complete months are needed to compare.";
      if (place === "above") tone = "ochre";
    } else if (id === "savings") {
      sub += value < 0 ? " \u00B7 spent more than came in" : "";
      chip = { label: "Investing is not spending", tone: "info" };
      sentence = "Investing is not counted as spending, so it is not in this figure.";
      if (value < 0) tone = "ochre";
    } else {
      sub += " \u00B7 " + (value >= 0 ? "put in, after money taken out" : "taken out, after money put in");
      chip = place === "above" ? { label: "More than your usual month", tone: "info" } : place === "below" ? { label: "Less than your usual month", tone: "info" } : place === "inside" ? { label: "About your usual month", tone: "neutral" } : { label: "Too early to compare", tone: "neutral" };
      sentence = value >= 0 ? "You put " + inrAbs(value) + " in, after money taken out." : "You took out " + inrAbs(value) + ", after money put in.";
    }
    return { id, title, icon, month: last.month, note: id === "income" && !prof.profile ? prof.missing : null, big: inr(value), sub, usual: inr(usual), diff: diffWords(id, value, usual), chip, sentence, tone, place, trend, value, usualValue: usual, range };
  });
}

/** What the Your money card shows: free to use = cash in the bank less what is set aside (nothing below zero). Null when the bank cash is not known. */
export function yourMoney({ cashToday, reserved, cashBuffer, cover }) {
  if (cashToday === null || cashToday === undefined) return null;
  const setAside = Math.max(0, reserved || 0), free = Math.max(0, cashToday - setAside);
  return { free, cash: cashToday, setAside, cushion: cashBuffer || 0, months: cover && cover.cover ? cover.cover.months : null, emergency: cover && cover.cover ? cover.cover.emergency || 0 : 0, monthly: cover && cover.monthly ? cover.monthly : null, count: cover ? cover.count : 0, variableMonthly: cover ? cover.variableMonthly || 0 : 0 };
}

/** The Money insights card: up to four plain statements, each with a chip and one button. Which statement shows is decided here and nowhere else:
 *   1 cash cushion (from the forecast), 2 investing kept apart from spending (only when the latest month had investing), 3 spending against the usual range (only with enough months),
 *   4 how old the data is (always: either "worth updating" or "up to date").
 *  inputs: { projection, cashBuffer, monthsOfHistory, money (yourMoney), cards (monthCards), cards figures, coverageSummary, freshnessDays, plannedSpends, actCount }
 *  Returns { headline, watchCount, rightChip, statements: [{ id, icon, tone, title, text, chip: {label, tone}, action: {label, to} }], actCount }. */
export function moneyInsights({ projection, cashBuffer, monthsOfHistory, money, cards, coverageSummary, freshnessDays, plannedSpends, actCount }) {
  const out = [];
  // 1. the cushion
  if (!projection || monthsOfHistory < 3) {
    out.push({ id: "cushion", icon: "cash", tone: "slate", title: "Your cash forecast unlocks with 3 months of history.", text: "With fewer months the app cannot tell when your cash is lowest.", chip: { label: "Early", tone: "neutral" }, action: { label: "Open Cash Flow", to: "cashflow" } });
  } else if (!(cashBuffer > 0)) {
    out.push({ id: "cushion", icon: "cash", tone: "slate", title: "You have not set a cushion yet.", text: "Your cushion is the least cash you want to keep in your bank. Without one the app cannot say when a dip is a problem.", chip: { label: "Not set", tone: "neutral" }, action: { label: "Open Cash Flow", to: "cashflow" } });
  } else {
    const low = projection.projectedMinimumCash, date = projection.projectedMinimumCashDate;
    if (low < cashBuffer) {
      // Any shortfall below the cushion is said, with its size, and a planned spend that causes it is named (backlog 821).
      const todayOk = money ? money.free >= cashBuffer : true;
      const start = projection.dailyStates && projection.dailyStates[0] ? projection.dailyStates[0].date : null;
      const planned = (plannedSpends || []).filter((p) => p && p.date && p.date <= date && (!start || p.date >= start) && (p.outflow || 0) > 0);
      const plannedSum = Math.round(planned.reduce((t, p) => t + p.outflow, 0));
      const named = planned.slice(0, 2).map((p) => p.name || "a planned spend").join(" and ") + (planned.length > 2 ? " and " + (planned.length - 2) + " more" : "");
      const todayWords = money && todayOk ? "Today you are comfortable" + (money.months ? ": your free cash covers about " + plural(money.months, "month", "months") + " of essential spending." : ".")
        : money ? "Today your free cash is " + inr(cashBuffer - money.free) + " below your cushion" + (money.setAside > 0 && money.cash >= cashBuffer ? ", because " + inr(money.setAside) + " of your " + inr(money.cash) + " in the bank is set aside for planned spends." : ".") : "";
      const dipWords = "At its lowest, " + inr(low) + " around " + dayShort(date) + ", you are " + inr(cashBuffer - low) + " below your cushion."
        + (plannedSum > 0 && low + plannedSum >= cashBuffer ? (planned.length === 1 ? " The planned spend " + named + " (" + inr(plannedSum) + ") is what takes you under: without it you would stay above your cushion." : " The planned spends " + named + " (" + inr(plannedSum) + ") are what take you under: without them you would stay above your cushion.")
          : plannedSum > 0 ? " Planned spends (" + named + ", " + inr(plannedSum) + ") are part of it." : "");
      const words = (todayWords ? todayWords + " " : "") + dipWords;
      out.push({ id: "cushion", icon: "cash", tone: "ochre", title: "Your cash dips below your cushion around " + dayShort(date) + ".", text: words, chip: { label: "To watch", tone: "attn" }, action: { label: "See what to do", to: "act" } });
    } else {
      out.push({ id: "cushion", icon: "cash", tone: "green", title: "Your cash stays above your cushion for the next 3 months.", text: "At its lowest, around " + dayShort(date) + ", you still have " + inr(low - cashBuffer) + " to spare.", chip: { label: "Comfortable", tone: "good" }, action: { label: "Open Cash Flow", to: "cashflow" } });
    }
  }
  const byId = {}; (cards || []).forEach((c) => { byId[c.id] = c; });
  // 2. investing kept apart
  const inv = byId.investments;
  if (inv && Math.round(inv.value) !== 0) {
    out.push({ id: "investing", icon: "invest", tone: "slate", title: "Money you put into investments is kept apart from spending.", text: "In " + monthLong(inv.month).split(" ")[0] + " you " + (inv.value > 0 ? "put in " : "took out ") + inrAbs(inv.value) + ". Your Savings figure only counts income less spending, so it is not changed by that.", chip: { label: "For your information", tone: "info" }, action: { label: "How Savings is worked out", to: "understand" } });
  }
  // 3. spending against the usual range
  const sp = byId.spending;
  if (sp && sp.place !== "early" && sp.usualValue > 0) {
    const lastMonths = sp.trend.points.filter((p) => p.value !== null).length; // months drawn
    const series = sp.trend.points.filter((p) => p.value !== null).map((p) => p.value);
    const extreme = series.length >= MIN_RANGE_MONTHS ? (sp.value <= Math.min(...series) ? "the lowest" : sp.value >= Math.max(...series) ? "the highest" : null) : null;
    const ratio = sp.value / sp.usualValue;
    if (sp.place === "below") out.push({ id: "spending", icon: "spending", tone: "green", title: "You are spending below your usual range.", text: monthLong(sp.month).split(" ")[0] + " (" + inr(sp.value) + ")" + (extreme ? " was " + extreme + " of your last " + lastMonths + " months, and" : " was") + " " + ratioPhrase(ratio) + ".", chip: { label: "Below usual", tone: "good" }, action: { label: "See where it went", to: "understand" } });
    else if (sp.place === "above") out.push({ id: "spending", icon: "spending", tone: "ochre", title: "You are spending above your usual range.", text: monthLong(sp.month).split(" ")[0] + " (" + inr(sp.value) + ")" + (extreme ? " was " + extreme + " of your last " + lastMonths + " months, and" : " was") + " " + ratioPhrase(ratio) + ".", chip: { label: "Above usual", tone: "attn" }, action: { label: "See where it went", to: "understand" } });
    else out.push({ id: "spending", icon: "spending", tone: "slate", title: "Your spending is inside your usual range.", text: monthLong(sp.month).split(" ")[0] + " (" + inr(sp.value) + ") is close to your usual month of " + sp.usual + ".", chip: { label: "About usual", tone: "neutral" }, action: { label: "See where it went", to: "understand" } });
  }
  // 4. how old the data is
  const cs = coverageSummary || { total: 0, gaps: 0, unknown: 0 }, need = (cs.gaps || 0) + (cs.unknown || 0);
  if (cs.total > 0 && (need > 0 || (freshnessDays !== null && freshnessDays > 35))) {
    out.push({ id: "fresh", icon: "see", tone: "ochre", title: "A few figures may look off, because some statements are old.", text: need + " of " + cs.total + " accounts need a newer statement or reading. Cash and net worth are as at those dates" + (freshnessDays !== null ? ", and the latest data is " + plural(freshnessDays, "day", "days") + " old." : "."), chip: { label: "Worth updating", tone: "neutral" }, action: { label: "Open Coverage", to: "coverage" } });
  } else if (cs.total > 0) {
    out.push({ id: "fresh", icon: "see", tone: "green", title: "Your accounts are up to date.", text: "Every account has a recent statement or reading, so the figures on this page are current.", chip: { label: "Up to date", tone: "good" }, action: { label: "Open Coverage", to: "coverage" } });
  }
  const watch = out.filter((s) => s.chip.tone === "attn").length, rest = out.length - watch;
  const word = (n) => ["no", "one", "two", "three", "four"][n] || String(n);
  const things = word(rest) + (rest === 1 ? " thing" : " things");
  const headline = watch === 0 ? "Nothing needs watching right now, and " + things + (rest === 1 ? " is" : " are") + " worth knowing." : (watch === 1 ? "One thing" : cap(word(watch)) + " things") + " to watch, and " + things + " worth knowing.";
  return { headline, watchCount: watch, rightChip: watch === 0 ? { label: "Nothing to watch", tone: "good" } : { label: watch + " to watch", tone: "attn" }, statements: out, actCount };
}

const cap = (t) => t[0].toUpperCase() + t.slice(1);

/** The Net worth card's picture and its one sentence. Two limits (proposal): "almost all" means at least ALMOST_ALL of what you own is in the one or two largest accounts.
 *  netWorth: computeNetWorthSummary's answer. assets: [{ name, value }] one per account that holds something you own. Segments with nothing in them are left out. */
export const ALMOST_ALL = 0.9;
export function netWorthCard({ netWorth, assets }) {
  const nw = netWorth || {}, segs = [["Market-tracked investments", nw.marketTrackedValue, "#2E6659"], ["Bank balances", nw.bankTotal, "#7FA99D"], ["Other investments", nw.otherInvestmentsValue, "#B9A77C"]]
    .filter((x) => x[1] > 0).map(([label, value, color]) => ({ label, value, color }));
  const list = (assets || []).filter((a) => a.value > 0).sort((a, b) => b.value - a.value), total = list.reduce((x, a) => x + a.value, 0);
  let sentence = null;
  if (total > 0 && list.length >= 1) {
    if (list[0].value / total >= ALMOST_ALL) sentence = list.length === 1 ? "All of what you own is in " + list[0].name + "." : "Almost all of what you own is in " + list[0].name + ".";
    else if (list.length >= 3 && (list[0].value + list[1].value) / total >= ALMOST_ALL) sentence = "Almost all of what you own is in two accounts, " + list[0].name + " and " + list[1].name + ".";
  }
  return { segments: segs, sentence };
}

/** "What the app worked out for you": the figures the app chose itself, each with how. months: complete months behind the usual month (first and last "YYYY-MM"). */
export function workedOut({ cashBuffer, months, cover }) {
  const rows = [];
  if (cashBuffer > 0) rows.push({ id: "cushion", title: "Your cushion \u00B7 " + inr(cashBuffer), text: "The least cash you want to keep in your bank. A dip is when your forecast cash falls below it.", go: "cashflow", action: "Change" });
  if (months && months.count > 0) rows.push({ id: "usual", title: "Your usual month", text: "The middle value of your latest " + plural(months.count, "complete month", "complete months") + (months.count > 1 ? " (" + monthLong(months.first).split(" ")[0].slice(0, 3) + " to " + monthLong(months.last).slice(0, 3) + " " + months.last.slice(0, 4) + ")" : "") + ". It ignores one-off spikes.", go: "understand", action: "See how" });
  if (cover && cover.monthly) rows.push({ id: "essential", title: "Essential spending \u00B7 " + inr(cover.monthly) + " a month", text: "Your " + plural(cover.count, "commitment", "commitments") + ", such as rent" + (cover.variableMonthly > 0 ? ", plus " + inr(cover.variableMonthly) + " a month of spending filed as Necessary." : "."), go: "understand", action: "See how" });
  rows.push({ id: "future", title: "Your future \u00B7 next 3 months", text: "Starts from today\u2019s cash, then adds your bills that repeat and your usual spending.", go: "cashflow", action: "See how" });
  return rows;
}
