/** Groups B and C learners that state facts about the person's own money (LEARNER_LAYER.md L10/L11, L13, L15, L17, L18, L22, L23, L25). Pure.
 *  Each returns null when it has nothing true to say, else { id, title, answer, because, evidence }. Facts and numbers only: no advice, no outside benchmark, no assumed rate.
 *  MIN_MONTHS is the fewest complete months a figure is stated from; MIN_AROUND the months needed on each side of a raise. Both are proposals for the user to confirm. */
export const MIN_MONTHS = 6;
export const MIN_AROUND = 3;
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const median = (a) => { const x = a.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((p, q) => p - q), k = x.length; return k ? (k % 2 ? x[(k - 1) / 2] : (x[k / 2 - 1] + x[k / 2]) / 2) : null; };
const STEP = { Monthly: 1, Quarterly: 3, "Semi-Annual": 6, Annual: 12 };

/** Per complete month (before todayKey): income, spending that is not a recurring commitment (variable), net invested, debt payments. */
export function monthlyTotals(transactions, todayKey) {
  const by = {};
  (transactions || []).forEach((t) => {
    const k = t.date.slice(0, 7); if (k >= todayKey) return;
    const m = by[k] || (by[k] = { month: k, income: 0, variable: 0, invested: 0, debtPayments: 0 });
    if (t.category === "Income" && t.direction === "credit") m.income += t.amount;
    else if (t.category === "Expense" && t.frequencyClass !== "Recurring") m.variable += t.direction === "credit" ? -t.amount : t.amount;
    else if (t.category === "Investment") m.invested += t.direction === "debit" ? t.amount : -t.amount;
    else if (t.category === "Transfer" && t.subCategory === "Debt Payment" && t.direction === "debit") m.debtPayments += t.amount;
  });
  return Object.keys(by).sort().map((k) => by[k]);
}

/** L10 + L11: where income comes from, and how steady it is. Steady = income streams that recur every month (Income commitments); the rest varies. */
export function findIncomePicture({ months, commitments }) {
  const m = (months || []).filter((x) => x.income !== undefined);
  if (m.length < MIN_MONTHS) return null;
  const typical = median(m.map((x) => x.income)), low = m.reduce((a, b) => (b.income < a.income ? b : a));
  if (!(typical > 0) || !(low.income < typical)) return null; // every month at least the typical one: nothing uneven to say
  const steady = (commitments || []).filter((c) => c.category === "Income" && c.pattern && c.pattern.recurs && (c.frequency || "Monthly") === "Monthly");
  const steadyAmt = steady.reduce((s, c) => s + (c.lastAmount || 0), 0), empty = m.filter((x) => x.income <= steadyAmt + 0.5).length;
  return { id: "L11", section: "about", title: "How steady your income is",
    answer: "Typically " + inr(typical) + " a month; the lowest month was " + inr(low.income) + " (" + Math.round((low.income / typical) * 100) + "% of typical)",
    because: (steady.length ? inr(steadyAmt) + " a month is steady (" + steady.map((c) => c.name).join(", ") + "); " : "No income arrives every month; ") + "the rest comes from sources that vary. Over " + m.length + " months, " + empty + (empty === 1 ? " month brought" : " months brought") + " in only the steady part.",
    evidence: ["Income by month: " + m.map((x) => x.month + " " + inr(x.income)).join(", ")], numbers: { typical, lowest: low.income, steady: steadyAmt } };
}

/** L13: the share of income that goes into investments in a typical month (net of money taken out). */
export function findInvestedShare({ months }) {
  const m = (months || []).filter((x) => x.income > 0);
  if (m.length < MIN_MONTHS) return null;
  const inv = median(m.map((x) => x.invested)), inc = median(m.map((x) => x.income));
  if (!(inv > 0) || !(inc > 0)) return null;
  return { id: "L13", section: "assets", title: "How much of your income goes into investments",
    answer: "About " + Math.round((inv / inc) * 100) + "% in a typical month", because: inr(inv) + " invested against " + inr(inc) + " of income, typical months over the last " + m.length + " (money taken out of investments is netted off).", evidence: [], numbers: { invested: inv, income: inc } };
}

/** L15: what loans cost. schedules: debtSchedules; today: ISO date; investPct: the person's own investment return (or null). */
export function findDebtDrag({ schedules, today, investPct }) {
  const byAcct = {}; (schedules || []).forEach((s) => { (byAcct[s.accountId] = byAcct[s.accountId] || []).push(s); });
  const key = today.slice(0, 7); let interest12 = 0, openingSum = 0, intNow = 0, loans = 0;
  Object.values(byAcct).forEach((list) => {
    const merged = {}; [...list].sort((a, b) => (a.importedAt || 0) - (b.importedAt || 0)).forEach((s) => (s.entries || []).forEach((e) => { merged[e.period] = e; }));
    const periods = Object.keys(merged).sort().filter((p) => p <= key); if (!periods.length) return;
    const cur = merged[periods[periods.length - 1]], opening = cur.closingBalance + cur.principal;
    if (!(opening > 0)) return;
    loans++; openingSum += opening; intNow += cur.interest;
    periods.slice(-12).forEach((p) => { interest12 += merged[p].interest || 0; });
  });
  if (!loans || !(openingSum > 0)) return null;
  const rate = ((intNow * 12) / openingSum) * 100;
  return { id: "L15", section: "debt", title: "What your loans cost",
    answer: "About " + inr(interest12) + " in interest over the last 12 months, at about " + (Math.round(rate * 10) / 10) + "% a year",
    because: loans + (loans === 1 ? " loan" : " loans") + ", from your loan schedules (the interest part of each payment; the principal part is not a cost)." + (typeof investPct === "number" ? " For comparison, your investments returned about " + (Math.round(investPct * 10) / 10) + "% a year." : " Your investment return cannot be worked out yet."),
    evidence: [], numbers: { interest12, ratePct: rate } };
}

/** L25: loan payments against income in a typical month. */
export function findDebtToIncome({ months }) {
  const m = (months || []).filter((x) => x.income > 0);
  if (m.length < MIN_MONTHS) return null;
  const d = median(m.map((x) => x.debtPayments)), inc = median(m.map((x) => x.income));
  if (!(d > 0) || !(inc > 0)) return null;
  return { id: "L25", section: "debt", title: "How much of your income goes to loan payments",
    answer: "About " + Math.round((d / inc) * 100) + "% in a typical month", because: inr(d) + " of loan payments (EMIs; the principal and the interest together) against " + inr(inc) + " of income, typical months over the last " + m.length + ".", evidence: [], numbers: { debt: d, income: inc } };
}

/** L17: small recurring payments that add up. Recurring expenses the person marks (or the app marked) as flexible, each below the middle of all their recurring payments. */
export function findSmallRecurring({ commitments, transactions }) {
  const byId = {}; (transactions || []).forEach((t) => { byId[t.id] = t; });
  const share = (c) => (c.lastAmount || 0) / (STEP[c.frequency] || 1);
  const rec = (commitments || []).filter((c) => c.pattern && c.pattern.recurs && c.category === "Expense" && share(c) > 0);
  if (rec.length < 3) return null;
  const mid = median(rec.map(share));
  const small = rec.filter((c) => { const ids = c.transactionIds || [], last = byId[ids[ids.length - 1]]; return last && last.control === "Flexible" && share(c) < mid; });
  if (small.length < 2) return null;
  const monthly = small.reduce((s, c) => s + share(c), 0);
  return { id: "L17", act: "recurring", title: small.length + " small recurring payments add up to " + inr(monthly) + " a month",
    body: small.map((c) => c.name + " " + inr(c.lastAmount)).join(", ") + ". Together about " + inr(monthly * 12) + " a year.", evidence: small.map((c) => c.name + ": " + inr(c.lastAmount) + " " + (c.frequency || "Monthly").toLowerCase()), numbers: { monthly, count: small.length } };
}

/** L18: spending after a raise. A steady income stream that stepped up (every earlier payment the same, the new amount paid at least twice), then the typical everyday spending
 *  in the complete months before and since. */
export function findRaiseAndSpending({ commitments, transactions, todayKey }) {
  const byId = {}; (transactions || []).forEach((t) => { byId[t.id] = t; });
  const months = monthlyTotals(transactions, todayKey);
  let best = null;
  (commitments || []).forEach((c) => {
    if (c.category !== "Income" || !c.pattern || !c.pattern.recurs || (c.frequency || "Monthly") !== "Monthly") return;
    const rows = (c.transactionIds || []).map((id) => byId[id]).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
    const amts = rows.map((t) => Math.round(t.amount)), last = amts[amts.length - 1];
    let n = 0; for (let i = amts.length - 1; i >= 0 && amts[i] === last; i--) n++;
    const before = amts.slice(0, amts.length - n);
    if (n < 2 || before.length < 1 || !before.every((v) => v === before[0]) || !(last > before[0])) return;
    const from = rows[rows.length - n].date.slice(0, 7), g = (last - before[0]) / before[0];
    if (!best || g > best.g) best = { name: c.name, from, g, oldAmt: before[0], newAmt: last };
  });
  if (!best) return null;
  const pre = months.filter((x) => x.month < best.from), post = months.filter((x) => x.month >= best.from);
  if (pre.length < MIN_AROUND || post.length < MIN_AROUND) return null;
  const vPre = median(pre.map((x) => x.variable)), vPost = median(post.map((x) => x.variable));
  if (!(vPre > 0)) return null;
  const vg = (vPost - vPre) / vPre, pc = (x) => Math.round(Math.abs(x) * 100) + "%";
  return { id: "L18", act: "cashflow", title: "Your " + best.name.toLowerCase() + " went up from " + best.from + ": what happened to spending",
    body: "Your " + best.name.toLowerCase() + " rose " + pc(best.g) + " (" + inr(best.oldAmt) + " to " + inr(best.newAmt) + "). Everyday spending was typically about " + inr(vPre) + " a month before and about " + inr(vPost) + " since, " + (vg >= 0 ? "up " : "down ") + pc(vg) + ".",
    evidence: ["Complete months before: " + pre.length + ", since: " + post.length], numbers: { raise: best.g, before: vPre, since: vPost, spendingChange: vg, from: best.from } };
}

/** L22: if income can dip below the essential spend, how far cash and emergency money go. months: monthlyTotals; essential: essential monthly spend; coverTotal: cash + emergency money now. */
export function findIncomeCoverGap({ months, essential, coverTotal }) {
  const m = (months || []).filter((x) => x.income !== undefined);
  if (m.length < MIN_MONTHS || !(essential > 0)) return null;
  const low = m.reduce((a, b) => (b.income < a.income ? b : a));
  if (!(low.income < essential)) return null; // income never fell below the essential spend: no gap to cover
  const gap = essential - low.income;
  return { id: "L22", section: "risk", title: "Your leanest month against your essential spending",
    answer: "Income of " + inr(low.income) + " in " + low.month + " against " + inr(essential) + " of essential spending: a gap of " + inr(gap),
    because: "At a gap that size, your cash and emergency money (" + inr(coverTotal) + ") would last about " + (Math.round((coverTotal / gap) * 10) / 10) + " months.", evidence: [], numbers: { gap, lowest: low.income, lastsMonths: coverTotal / gap } };
}

/** L23: the cover the policies state, beside who depends on the person and their yearly income. Facts only: there is no outside benchmark for "enough". */
export function findCoverFacts({ accounts, dependants, yearlyIncome }) {
  const pols = (accounts || []).filter((a) => a && a.type === "insurance" && a.policy && a.policy.fields).map((a) => { const f = a.policy.fields; return { type: (f.type && f.type.value) || "", insurer: (f.insurer && f.insurer.value) || a.nickname || "A policy", sum: f.sumInsured && f.sumInsured.value }; }).filter((p) => typeof p.sum === "number" && p.sum > 0);
  if (!pols.length) return null;
  const life = pols.filter((p) => /term|life/i.test(p.type)), lifeSum = life.reduce((s, p) => s + p.sum, 0);
  const parts = pols.map((p) => p.insurer + (p.type ? " (" + p.type + ")" : "") + ": " + inr(p.sum));
  return { id: "L23", section: "debt", title: "The cover your policies state",
    answer: parts.join("; "),
    because: (dependants && dependants.length ? "You told us " + dependants.join(", ").toLowerCase() + " depend on your money. " : "You have not told us who depends on your money. ") + (lifeSum > 0 && yearlyIncome > 0 ? "Life or term cover stated: " + inr(lifeSum) + ", about " + (Math.round((lifeSum / yearlyIncome) * 10) / 10) + " times your yearly income of " + inr(yearlyIncome) + ". " : "") + "There is no outside figure here for what is enough.", evidence: [], numbers: { lifeSum, yearlyIncome } };
}
