/** What the Understand page shows, worked out from the app's own figures (backlog 799, "Home redesign"; built from the agreed sketch). Pure: nothing here reads the screen or storage.
 *  Spending is split two ways, each adding up to Spending on See: Necessary / Lifestyle (the necessity on each line) and Recurring / Irregular / One-time (how often it comes).
 *  A line with no necessity, or no "how often", is "Not filed yet" and is shown as its own part, never guessed.
 *  Loan interest counts in Necessary and in Recurring (decided 17 Dec). Investments, transfers and debt principal are never spending.
 *  Named limits: USUAL_CAP (seeTiles.js), MIN_RANGE_MONTHS (seeModel.js), MOSTLY = 0.6 (a split is called "Mostly X" from this share; proposal). */
import { USUAL_CAP, incomeProfile, understandRows } from "./seeTiles.js";
import { placeInRange, inr, monthLong, dayShort, MIN_RANGE_MONTHS } from "./seeModel.js";

export const MOSTLY = 0.6;
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const median = (a) => { const x = a.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((p, q) => p - q), k = x.length; return k ? (k % 2 ? x[(k - 1) / 2] : (x[k / 2 - 1] + x[k / 2]) / 2) : 0; };
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
const monthShort = (k) => MONTH_SHORT[+k.slice(5, 7) - 1];
/** "January to September 2026", or "September 2026" when it is one month. */
const spanText = (first, last) => (first === last ? monthLong(last) : monthLong(first).split(" ")[0] + " to " + monthLong(last));

/** Spending of each complete month in `months` (monthlyFigures) split both ways, and by group. A group is named by groupOf (default: sub-category 2, else sub-category, else Other).
 *  Returns, for each month: { month, spending, necessary, lifestyle, noNecessity, recurring, irregular, oneTime, noFrequency, groups: { name: { total, necessary, lifestyle } } }. */
export function spendParts(transactions, months, { loanInterest = {}, groupOf } = {}) {
  const grp = groupOf || ((t) => t.subCategory2 || t.subCategory || "Other");
  const by = {}; (months || []).forEach((m) => { by[m.month] = { month: m.month, spending: m.spending, necessary: 0, lifestyle: 0, noNecessity: 0, recurring: 0, irregular: 0, oneTime: 0, noFrequency: 0, groups: {} }; });
  (transactions || []).forEach((t) => {
    if (t.category !== "Expense") return;
    const m = by[(t.date || "").slice(0, 7)]; if (!m) return;
    const s = t.direction === "credit" ? -t.amount : t.amount;
    const nec = t.necessity === "Necessary" ? "necessary" : t.necessity === "Lifestyle" ? "lifestyle" : "noNecessity";
    m[nec] += s;
    if (t.frequencyClass === "Recurring") m.recurring += s; else if (t.frequencyClass === "Irregular") m.irregular += s; else if (t.frequencyClass === "One-Time") m.oneTime += s; else m.noFrequency += s;
    const g = grp(t), r = m.groups[g] || (m.groups[g] = { total: 0, necessary: 0, lifestyle: 0 });
    r.total += s; if (nec === "necessary" || nec === "lifestyle") r[nec] += s;
  });
  return (months || []).map((x) => {
    const m = by[x.month], li = loanInterest[x.month] || 0;
    if (li) { m.necessary += li; m.recurring += li; const r = m.groups["Loan interest"] || (m.groups["Loan interest"] = { total: 0, necessary: 0, lifestyle: 0 }); r.total += li; r.necessary += li; }
    return m;
  });
}

const usualOf = (parts, get) => median(parts.slice(-USUAL_CAP).map(get));

/** Period line: the latest complete month, how many months the usual month rests on. */
export function periodLine(months, today) {
  if (!months || !months.length) return null;
  const last = months[months.length - 1].month, [y, m] = last.split("-").map(Number), end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), used = Math.min(months.length, USUAL_CAP);
  return { month: last, through: end, used, usualText: "Your usual month: latest " + plural(used, "complete month", "complete months"), today };
}

/** Cash math: the sum behind "Covers about N months" on See. The cash in the bank plus the emergency money, against essential spending a month (the same sum projection/cover.js makes; the set-aside is not taken out of it). */
export function cashMath({ cashToday, cover, setAside }) {
  if (!cover || !cover.monthly || !cover.cover) return null;
  const c = cover.cover, months = c.months;
  // What the essential spending is made of (backlog 823): each commitment's monthly share, largest first, and the everyday Necessary spending. The rows add up to cover.monthly.
  const items = (cover.items || []).filter((i) => !i.variable).map((i) => ({ name: i.name, monthly: Math.round(i.monthly), frequency: i.frequency || "Monthly" })).sort((a, b) => b.monthly - a.monthly || (a.name < b.name ? -1 : 1));
  return { months, cash: c.cash, emergency: c.emergency, total: c.total, monthly: cover.monthly, count: cover.count, variableMonthly: cover.variableMonthly || 0, setAside: Math.max(0, setAside || 0), cashToday, items };
}

/** Spending structure: the usual month and each part's share of the usual parts. The usual figures are each their own middle value, so the parts need not add up to the usual month. */
export function structure(parts) {
  if (!parts || !parts.length) return null;
  const usual = usualOf(parts, (p) => p.spending);
  const split = (defs) => { const vals = defs.map(([id, label, get]) => ({ id, label, usual: Math.max(0, usualOf(parts, get)) })).filter((v) => v.usual > 0), sum = vals.reduce((a, v) => a + v.usual, 0); return vals.map((v) => ({ ...v, pct: sum ? Math.round((v.usual / sum) * 100) : 0 })); };
  const nec = split([["necessary", "Necessary", (p) => p.necessary], ["lifestyle", "Lifestyle", (p) => p.lifestyle], ["noNecessity", "Not filed yet", (p) => p.noNecessity]]);
  const how = split([["recurring", "Recurring", (p) => p.recurring], ["irregular", "Irregular", (p) => p.irregular], ["oneTime", "One-time", (p) => p.oneTime], ["noFrequency", "Not filed yet", (p) => p.noFrequency]]);
  const n = nec.find((v) => v.id === "necessary"), l = nec.find((v) => v.id === "lifestyle");
  const chip = n && n.pct / 100 >= MOSTLY ? "Mostly Necessary" : l && l.pct / 100 >= MOSTLY ? "Mostly Lifestyle" : "Balanced split";
  return { usual, necessity: nec, how, chip };
}

const WORD = { below: ["Below", "good"], inside: ["Usual", "neutral"], above: ["Above", "attn"], early: ["Too early to say", "neutral"] };
/** Where the money goes in the latest month: each part against its usual month and usual range, and investing shown apart (it is not spending). */
export function whereTheMoneyGoes(parts, months) {
  if (!parts || !parts.length) return null;
  const last = parts[parts.length - 1], recent = parts.slice(-USUAL_CAP);
  const row = (id, label, get) => { const series = recent.map(get), v = get(last), u = median(series), place = placeInRange(v, series), [word, tone] = WORD[place]; return { id, label, now: v, usual: u, place, chip: { label: word, tone } }; };
  const keep = (r) => r.now !== 0 || r.usual !== 0;
  const necessity = [row("necessary", "Necessary", (p) => p.necessary), row("lifestyle", "Lifestyle", (p) => p.lifestyle), row("noNecessity", "Not filed yet", (p) => p.noNecessity)].filter((r) => keep(r) && (r.id !== "noNecessity" || r.now !== 0));
  const how = [row("recurring", "Recurring", (p) => p.recurring), row("irregular", "Irregular", (p) => p.irregular), row("oneTime", "One-time", (p) => p.oneTime), row("noFrequency", "Not filed yet", (p) => p.noFrequency)].filter((r) => keep(r) && (r.id !== "noFrequency" || r.now !== 0));
  const all = [...necessity, ...how].filter((r) => r.id !== "noNecessity" && r.id !== "noFrequency"), month = monthLong(last.month);
  const inv = (months || []).slice(-USUAL_CAP).map((m) => m.invested), invNow = (months || [])[months.length - 1] ? months[months.length - 1].invested : 0;
  const placed = all.filter((r) => r.place !== "early");
  const sentence = !placed.length ? "In " + month + " you spent " + inr(last.spending) + ". There are not enough months yet to say how that compares with your usual range."
    : placed.every((r) => r.place === "below") ? "In " + month + ", every group of spending was below your usual range. Investing is shown apart, because it is not spending."
    : placed.every((r) => r.place === "inside") ? "In " + month + ", every group of spending was inside your usual range. Investing is shown apart, because it is not spending."
    : "In " + month + ", " + [["above", "above your usual range"], ["inside", "inside it"], ["below", "below it"]].map(([k, w]) => [placed.filter((r) => r.place === k).length, w]).filter(([c]) => c > 0).map(([c, w], i) => (i === 0 ? plural(c, "group of spending was", "groups of spending were") : c + (c === 1 ? " was" : " were")) + " " + w).join(", ").replace(/, ([^,]*)$/, " and $1") + ". Investing is shown apart, because it is not spending.";
  return { month, monthKey: last.month, necessity, how, sentence, investing: { now: invNow, usual: median(inv) }, monthsUsed: recent.length, early: recent.length < MIN_RANGE_MONTHS };
}

/** Top merchant groups: where the money went in the calendar year of the latest complete month, up to `limit`, largest first. tone is Necessary when most of the group's filed spending is Necessary. */
export function topGroups(parts, limit = 6) {
  if (!parts || !parts.length) return null;
  const year = parts[parts.length - 1].month.slice(0, 4), inYear = parts.filter((p) => p.month.slice(0, 4) === year), tot = {};
  inYear.forEach((p) => Object.entries(p.groups).forEach(([g, v]) => { const t = tot[g] || (tot[g] = { total: 0, necessary: 0, lifestyle: 0 }); t.total += v.total; t.necessary += v.necessary; t.lifestyle += v.lifestyle; }));
  const rows = Object.entries(tot).filter(([, v]) => v.total > 0).map(([name, v]) => ({ name, total: v.total, kind: v.necessary >= v.lifestyle ? "Necessary" : "Lifestyle" })).sort((a, b) => b.total - a.total).slice(0, limit);
  if (!rows.length) return null;
  const first = inYear[0].month, last = inYear[inYear.length - 1].month, span = spanText(first, last), top3 = rows.slice(0, 3).map((r) => r.name);
  return { rows, max: rows[0].total, span, shortSpan: first === last ? monthShort(last) : monthShort(first) + " to " + monthShort(last),
    sentence: rows.length >= 3 ? top3[0] + ", " + top3[1] + " and " + top3[2] + " are the three largest merchant groups, " + span + "." : rows.map((r) => r.name).join(" and ") + (rows.length === 1 ? " is the largest merchant group, " : " are the largest merchant groups, ") + span + "." };
}

/** What the app is unsure of: each line has a count and where to go. Lines with a count of zero are left out. */
export function unsureLines({ notKnown, incomplete, conflicts, combines }) {
  const out = [];
  if (notKnown && notKnown.length) out.push({ id: "debt", icon: "debt", title: "Not known yet: " + notKnown.map((x) => x.name).join(", "), text: "Payments to " + (notKnown.length === 1 ? "it leave" : "them leave") + " your bank, but there is no loan summary, so what you owe on " + (notKnown.length === 1 ? "it" : "them") + " is left out.", action: "Add it on Debt", go: "debt" });
  if (incomplete > 0) out.push({ id: "incomplete", icon: "sort", title: incomplete + " still incomplete", text: "Transactions that are not filed yet. They are left out of the groups above.", action: "Review", go: "review" });
  if (conflicts > 0 || combines > 0) {
    const bits = []; if (conflicts > 0) bits.push(plural(conflicts, "conflict", "conflicts")); if (combines > 0) bits.push(plural(combines, "merchant", "merchants") + " that may be the same");
    out.push({ id: "conflicts", icon: "repeat", title: bits.join(", "), text: "A merchant filed in more than one way can move money between groups.", action: conflicts > 0 ? "Check conflicts" : "Check merchants", go: conflicts > 0 ? "conflicts" : "deck" });
  }
  return out;
}

/** How sure are we: each account or holding against the rule for how old its figures may be. rows: coverage view rows. */
export function sureness(rows, todayLabel) {
  const list = (rows || []).filter((r) => r.ageDays !== null && r.ageDays !== undefined).map((r) => ({ name: r.nickname, kind: r.group === "statements" ? "Statement" : "Reading", last: r.lastUpdated ? dayShort(r.lastUpdated).replace(/ \d{4}$/, "") : "", days: r.ageDays, limit: r.limitDays, attn: r.status === "gap" || r.status === "unknown" || r.pastLimit }));
  list.sort((a, b) => (b.attn - a.attn) || b.days - a.days);
  if (!list.length) return null;
  const need = list.filter((r) => r.attn).length, oldest = list.reduce((a, r) => (r.days > a.days ? r : a), list[0]);
  const headline = need === 0 ? "Every account and holding is up to date." : "Figures are as at the dates below, not today. The oldest is from " + oldest.last + ", " + oldest.days + " days old.";
  return { rows: list, need, upToDate: list.length - need, oldest, headline, summary: need === 0 ? "All " + list.length + " are up to date." : (need === list.length ? "All " + list.length + " need a newer statement or reading." : need + " of " + list.length + " need a newer statement or reading.") + " The oldest is " + oldest.days + " days old.", max: Math.max(150, ...list.map((r) => r.days), ...list.map((r) => r.limit || 0)) };
}

/** What the forecast assumes: the confirmed bills that repeat and the expected figures for the month (Income, Expense, Debt payment, Total). debtKeys: keys of bills labelled Transfer > Debt Payment. */
export function forecastWorked({ projection, today, patterns, monthsOfHistory, cashBuffer, debtKeys }) {
  const pats = (patterns || []).slice(0, 5).map((p) => ({ name: p.name, text: p.occurrenceCount + "\u00D7", amount: p.lastAmount }));
  let month = null;
  if (projection && projection.dailyStates && projection.dailyStates.length) {
    const days = projection.dailyStates; let key = today.slice(0, 7), win = days.filter((d) => d.date.slice(0, 7) === key);
    const lastOfMonth = win.length ? win[win.length - 1].date : null;
    if (win.length < 2 || (lastOfMonth && today >= lastOfMonth)) { const [y, m] = key.split("-").map(Number); key = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); win = days.filter((d) => d.date.slice(0, 7) === key); }
    if (win.length) {
      const net = Math.round((win[win.length - 1].balance - projection.actualCashState) * 100) / 100, dk = new Set(debtKeys || []);
      let income = 0, debt = 0, largest = null;
      win.forEach((d) => {
        (d.events || []).forEach((e) => { if (e.amount > 0) income += e.amount; else if (e.amount < 0) { if (e.key !== undefined && dk.has(e.key)) debt += e.amount; else if (!largest || e.amount < largest.amount) largest = { name: e.name, amount: e.amount }; } });
        if ((d.plannedDelta || 0) > 0) income += d.plannedDelta;
      });
      income = Math.round(income); debt = Math.round(debt);
      month = { key, partial: key === today.slice(0, 7), label: monthLong(key), income, debt, expense: Math.round(net) - income - debt, total: Math.round(net), largest };
    }
  }
  return { patterns: pats, count: (patterns || []).length, month, monthsOfHistory, cashBuffer: cashBuffer || 0, hasForecast: !!projection && monthsOfHistory >= 3 };
}

/** Why the cash dips (backlog 824): the walk from today's cash to the lowest point of the forecast, in the pieces the projection itself is made of:
 *  income, debt payment and other bills that repeat (the dated events), planned spends (Short-term goals) and the daily allowance for everyday spending.
 *  The rows add up exactly: today's cash plus the rows is the lowest point. The everyday-spending row takes the rounding, so it can differ from the sum of the daily allowance by under a rupee.
 *  Returns null when there is no forecast, or the cash never falls below today's. With a cushion it also says how far under (or above) it the lowest point is.
 *  Returns { start, startDate, low, lowDate, cushion, rows: [{ id, label, amount }], inflow, outflow, change, gap, spare, nextIn, headline, text }. */
export function dipWorked({ projection, cashBuffer, plannedSpends, debtKeys }) {
  const days = projection && projection.dailyStates;
  if (!days || days.length < 2) return null;
  const startDate = days[0].date, lowDate = projection.projectedMinimumCashDate, start = projection.actualCashState, low = projection.projectedMinimumCash;
  if (!lowDate || lowDate <= startDate || !(start > low)) return null;
  const dk = new Set(debtKeys || []), short = (d) => +d.slice(8, 10) + " " + MONTH_SHORT[+d.slice(5, 7) - 1];
  const inc = [], debt = [], bills = []; let planned = 0, nDays = 0, nextIn = null;
  days.forEach((d) => {
    if (d.date > lowDate) { if (!nextIn) (d.events || []).forEach((e) => { if (!nextIn && e.amount > 0) nextIn = { name: e.name, date: d.date }; }); return; }
    (d.events || []).forEach((e) => {
      if (e.amount > 0) inc.push({ name: e.name, amount: e.amount, date: d.date });
      else if (e.amount < 0) (e.key !== undefined && dk.has(e.key) ? debt : bills).push({ name: e.name, amount: e.amount, date: d.date });
    });
    planned += d.plannedDelta || 0;
    if (d.date > startDate) nDays++;
  });
  const sum = (l) => Math.round(l.reduce((t, x) => t + x.amount, 0));
  const biggest = (l) => l.slice().sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))[0];
  const named = (what, l) => { const b = biggest(l); return what + ": " + b.name + " on " + short(b.date) + (l.length > 1 ? " and " + (l.length - 1) + " more" : ""); };
  const plannedList = (plannedSpends || []).filter((p) => p && p.date && p.date >= startDate && p.date <= lowDate && p.name);
  const rows = [];
  if (inc.length) rows.push({ id: "income", label: named("Income", inc), amount: sum(inc) });
  if (debt.length) rows.push({ id: "debt", label: named("Debt payment", debt), amount: sum(debt) });
  if (Math.round(planned) !== 0) rows.push({ id: "planned", label: plannedList.length ? "Planned " + (plannedList.length === 1 ? "spend" : "spends") + ": " + plannedList[0].name + " on " + short(plannedList[0].date) + (plannedList.length > 1 ? " and " + (plannedList.length - 1) + " more" : "") : "Planned spends", amount: Math.round(planned) });
  if (bills.length) rows.push({ id: "bills", label: "Bills that repeat (" + plural(bills.length, "payment", "payments") + ")", amount: sum(bills) });
  const everyday = Math.round(low - start) - rows.reduce((t, r) => t + r.amount, 0);
  if (everyday !== 0) rows.push({ id: "everyday", label: "Your usual everyday spending (" + plural(nDays, "day", "days") + ")", amount: everyday });
  const inflow = rows.filter((r) => r.amount > 0).reduce((t, r) => t + r.amount, 0), outflow = -rows.filter((r) => r.amount < 0).reduce((t, r) => t + r.amount, 0);
  const cushion = cashBuffer > 0 ? cashBuffer : 0, gap = cushion > 0 && low < cushion ? Math.round(cushion - low) : 0, spare = cushion > 0 && low >= cushion ? Math.round(low - cushion) : null;
  const headline = cushion === 0 ? "Your cash is lowest around " + dayShort(lowDate) + ", at " + inr(low) + "."
    : gap > 0 ? "Your cash falls from " + inr(start) + " today to " + inr(low) + " on " + dayShort(lowDate) + ", which is " + inr(gap) + " under your " + inr(cushion) + " cushion."
    : "At its lowest, " + inr(low) + " on " + dayShort(lowDate) + ", your cash is still " + inr(spare) + " above your " + inr(cushion) + " cushion.";
  const text = "Between today and " + dayShort(lowDate) + ", " + (inflow > 0 ? inr(inflow) + " comes in and " : "nothing comes in and ") + inr(outflow) + " goes out, so your cash ends " + inr(start - low) + " lower."
    + (nextIn ? " Your next income, " + nextIn.name + ", comes on " + dayShort(nextIn.date) + ", after the lowest point." : "");
  return { start, startDate, low, lowDate, cushion, rows, inflow, outflow, change: Math.round(low - start), gap, spare, nextIn, headline, text };
}

/** How Savings was worked out for the latest month: income, less Necessary, less Lifestyle (and what is not filed yet), left after spending; investing apart. */
export function savingsWorked(months, parts) {
  if (!months || !months.length || !parts || !parts.length) return null;
  const m = months[months.length - 1], p = parts[parts.length - 1], left = m.savings;
  const lines = [["Income", m.income], ["less Necessary spending", -p.necessary], ["less Lifestyle spending", -p.lifestyle]];
  if (Math.round(p.noNecessity) !== 0) lines.push(["less spending not filed yet", -p.noNecessity]);
  return { month: m.month, monthName: monthLong(m.month).split(" ")[0], lines, left, invested: m.invested,
    sentence: left < 0 ? "You spent " + inr(-left) + " more than came in during " + monthLong(m.month).split(" ")[0] + "." : left === 0 ? "You spent what came in during " + monthLong(m.month).split(" ")[0] + "." : "You kept " + inr(left) + " of what came in during " + monthLong(m.month).split(" ")[0] + "." };
}

/** Income by source for the latest month, and the share of each of the latest months' income that repeats (the income profile's working). */
export function incomeWorked(months) {
  if (!months || !months.length) return null;
  const rows = understandRows(months), prof = incomeProfile(months), last = months[months.length - 1];
  const share = (prof.months || []).map((x) => ({ month: x.month, label: monthShort(x.month), pct: x.base > 0 ? Math.round((x.recurring / x.base) * 100) : null })).filter((x) => x.pct !== null);
  const repeating = last.recurringIncome;
  return { month: last.month, monthName: monthLong(last.month).split(" ")[0], income: last.income, repeating, sources: rows.sources, profile: prof, share,
    sentence: last.income <= 0 ? "No income came in during " + monthLong(last.month).split(" ")[0] + "." : repeating <= 0 ? "None of " + monthLong(last.month).split(" ")[0] + "\u2019s " + inr(last.income) + " came from payments that repeat." : repeating >= last.income ? "All of " + monthLong(last.month).split(" ")[0] + "\u2019s " + inr(last.income) + " came from payments that repeat." : (repeating * 2 <= last.income ? "Only " : "") + inr(repeating) + " of " + monthLong(last.month).split(" ")[0] + "\u2019s " + inr(last.income) + " came from payments that repeat.", noteLine: prof.profile ? prof.working[prof.working.length - 1] : prof.missing };
}

/** Month by month: the months of the latest month's calendar year that have data, one row each for Income, Spending, Savings and Investments, and the usual month. */
export function monthByMonth(months) {
  if (!months || !months.length) return null;
  const year = months[months.length - 1].month.slice(0, 4), inYear = months.filter((m) => m.month.slice(0, 4) === year), recent = months.slice(-USUAL_CAP);
  const row = (id, label, get) => ({ id, label, values: inYear.map(get), usual: median(recent.map(get)) });
  return { year, labels: inYear.map((m) => monthShort(m.month)), rows: [row("income", "Income", (m) => m.income), row("spending", "Spending", (m) => m.spending), row("savings", "Savings", (m) => m.savings), row("investments", "Investments", (m) => m.invested)], used: recent.length,
    span: spanText(inYear[0].month, inYear[inYear.length - 1].month) };
}
