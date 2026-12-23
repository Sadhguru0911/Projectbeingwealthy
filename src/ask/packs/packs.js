/**
 * Component packs for Ask (backlog #176, step 1). Pure: no network, no React.
 * A pack is the small, fixed bundle of aggregates for one component, one scope and one period, built on the device from the same `facts`
 * object Ask already uses. It carries coverage (which months really have data), freshness, and a plain definition of each field.
 * Tier 1 = totals, series, percentages. Tier 2 = also names (merchants, events): only when the scope asks for them.
 * Rows are never part of a pack.
 */
import { isCountedSpend, spendAmt, expenseByMonth, moneyOut } from "../spendRule.js";
import { resolvePeriod, coverage } from "./periods.js";

const r0 = (n) => Math.round(n);
const r1 = (n) => Math.round(n * 10) / 10;
const pct = (a, b) => (b ? r1((a / b) * 100) : null);
const mKey = (t) => t.date.slice(0, 7);
const label = (t) => (t.subCategory && String(t.subCategory).trim()) || "Other";
/** What spending is split by in Ask: Necessary or Lifestyle (V5.3e step 5d, backlog 584). The old Household / Personal tag is no longer read here; a row with no necessity yet is "Not set". */
export const spendLabel = (t) => (t.necessity === "Necessary" || t.necessity === "Lifestyle" ? t.necessity : "Not set");
const inRange = (t, p) => t.date >= p.from && t.date <= p.to;
const monthsWithData = (f) => new Set(f.transactions.map(mKey));
const firstMonth = (f) => f.transactions.map(mKey).sort()[0];
const ageDays = (f) => (f.lastTxnDate ? Math.max(0, Math.round((new Date(f.asOf) - new Date(f.lastTxnDate)) / 86400000)) : null);

function frame(component, f, p, scope, definitions, data, extra) {
  return { component, scope: scope || null, period: { id: p.id, label: p.label, from: p.from, to: p.to, partial: !!p.partial },
    coverage: coverage(p, monthsWithData(f)), freshness_days: ageDays(f), as_of: f.asOf, definitions, data, ...(extra || {}) };
}
function series(f, p, pick) {
  const have = monthsWithData(f);
  return p.months.map((month) => ({ month, has_data: have.has(month), total: have.has(month) ? r0(pick(month)) : null }));
}
function stats(rows) {
  const v = rows.filter((x) => x.has_data);
  if (!v.length) return { average_per_month: null, highest_month: null, lowest_month: null, latest_vs_average_pct: null };
  const avg = v.reduce((s, x) => s + x.total, 0) / v.length, hi = v.reduce((a, b) => (b.total > a.total ? b : a)), lo = v.reduce((a, b) => (b.total < a.total ? b : a));
  const last = v[v.length - 1], others = v.slice(0, -1), oa = others.length ? others.reduce((s, x) => s + x.total, 0) / others.length : null;
  return { average_per_month: r0(avg), highest_month: { month: hi.month, total: hi.total }, lowest_month: { month: lo.month, total: lo.total },
    latest_vs_average_pct: oa ? r1(((last.total - oa) / oa) * 100) : null, latest_month: last.month };
}

/** A breakdown of `rows` by one field of the transaction (control, frequency class, cadence, tag, purpose). Unset values are shown as "Not set", never dropped. */
function cut(rows, pick) {
  const by = {}, total = rows.reduce((s, t) => s + spendAmt(t), 0);
  rows.forEach((t) => { const k = pick(t) || "Not set"; by[k] = (by[k] || 0) + spendAmt(t); });
  return Object.entries(by).sort((a, b) => b[1] - a[1]).map(([value, tot]) => ({ value, total: r0(tot), share_pct: pct(tot, total) }));
}

/** Where the money left from: a credit card, cash taken out at an ATM, or the bank (UPI, transfers, debit card, auto-debit). */
export function sourceOf(t, f) {
  const a = (f.accounts || []).find((x) => x.id === t.accountId);
  if (a && a.type === "creditCard") return "Credit card";
  if (channelOf(t, f) === "ATM cash") return "Cash withdrawn";
  return "Bank";
}
/** The merchant group (Sub Category 2, e.g. Eating Out) a row belongs to, or null. Groups are keyed by the exact merchant text. */
function groupOf(t, f) { return (f.aliases || []).find((g) => (g.variants || []).includes(t.merchant)) || null; }
const sameText = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

/** Card statements and payments: the statement period and cycle day come from the statements the person imported;
 *  the due date is not stored by the app, so the pack says so rather than guessing. */
function cardCycle(f, p, cardScope) {
  const cards = (f.accounts || []).filter((a) => a.type === "creditCard" && (!cardScope || sameText(a.nickname || a.id, cardScope) || a.id === cardScope));
  return cards.map((c) => {
    const hist = (c.uploadHistory || []).map((h) => ({ start: h.extractedPeriodStart || h.periodStart, end: h.extractedPeriodEnd || h.periodEnd, date: h.statementDate || null, h })).filter((x) => x.start && x.end).sort((a, b) => a.end.localeCompare(b.end));
    const statements = hist.filter((x) => x.end >= p.from && x.start <= p.to).slice(-12).map((x) => ({ period_start: x.start, period_end: x.end, statement_date: x.date,
      charges: r0(f.transactions.filter((t) => t.accountId === c.id && isCountedSpend(f, t) && t.date >= (x.h.periodStart || x.start) && t.date <= (x.h.periodEnd || x.end)).reduce((s, t) => s + spendAmt(t), 0)) }));
    const days = hist.map((x) => parseInt(x.end.slice(8, 10), 10)), freq = {}; days.forEach((d) => { freq[d] = (freq[d] || 0) + 1; });
    const top = Object.entries(freq).sort((a, b) => b[1] - a[1])[0];
    const payments = f.transactions.filter((t) => t.category === "Transfer" && t.linkedAccountId === c.id && t.direction === "debit" && inRange(t, p)).map((t) => ({ date: t.date, amount: r0(Math.abs(t.amount)) })).sort((a, b) => a.date.localeCompare(b.date));
    return { card: c.nickname || c.id, statements_imported: hist.length, statements, statement_day_of_month: top && hist.length >= 2 ? Number(top[0]) : null,
      payments_from_bank: payments, payment_due_date: "not recorded by the app" };
  });
}

/** Spending: counted spend only (card bills paid from the bank are not a second expense). scope: { category?, merchants? } */
export function spendingPack(f, periodId, scope) {
  const p = resolvePeriod(periodId, f.asOf, firstMonth(f)), sc = scope || {};
  const all = f.transactions.filter((t) => isCountedSpend(f, t) && inRange(t, p));
  let rows = sc.category ? all.filter((t) => sameText(spendLabel(t), sc.category)) : all;
  if (sc.group) rows = rows.filter((t) => { const g = groupOf(t, f); return g && sameText(g.canonical, sc.group); });
  if (sc.source) rows = rows.filter((t) => sameText(sourceOf(t, f), sc.source));
  const total = rows.reduce((s, t) => s + spendAmt(t), 0), grand = all.reduce((s, t) => s + spendAmt(t), 0);
  const ser = series(f, p, (k) => rows.filter((t) => mKey(t) === k).reduce((s, t) => s + spendAmt(t), 0));
  const byCat = {}; all.forEach((t) => { byCat[spendLabel(t)] = (byCat[spendLabel(t)] || 0) + spendAmt(t); });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([category, tot]) => ({ category, total: r0(tot), share_pct: pct(tot, grand) }));
  const data = { total: r0(total), share_of_all_spending_pct: sc.category ? pct(total, grand) : null, monthly: ser, ...stats(ser), by_category: sc.category ? undefined : cats,
    by_control: cut(rows, (t) => t.control), by_frequency_class: cut(rows, (t) => t.frequencyClass), by_cadence: cut(rows, (t) => t.frequency), by_purpose: cut(rows, (t) => t.purpose) };
  const bySrc = {}; rows.forEach((t) => { const k = sourceOf(t, f), a = (f.accounts || []).find((x) => x.id === t.accountId), key = k + "|" + (a ? a.nickname || a.id : ""); bySrc[key] = bySrc[key] || { source: k, account: a ? a.nickname || a.id : null, total: 0, transactions: 0 }; bySrc[key].total += spendAmt(t); bySrc[key].transactions++; });
  data.by_source = Object.values(bySrc).sort((a, b) => b.total - a.total).map((x) => ({ ...x, total: r0(x.total), share_pct: pct(x.total, total) }));
  const grp = {}; let ungrouped = 0; rows.forEach((t) => { const g = groupOf(t, f); if (!g) { ungrouped += spendAmt(t); return; } grp[g.canonical] = grp[g.canonical] || { group: g.canonical, type: g.type || null, total: 0, transactions: 0 }; grp[g.canonical].total += spendAmt(t); grp[g.canonical].transactions++; });
  const grpAll = Object.values(grp).sort((a, b) => b.total - a.total), grpTop = grpAll.slice(0, 12), grpRest = grpAll.slice(12).reduce((x, g) => x + g.total, 0);
  data.by_group = grpTop.map((x) => ({ ...x, total: r0(x.total), share_pct: pct(x.total, total) }));
  if (grpRest > 0) data.by_group_other = { groups: grpAll.length - 12, total: r0(grpRest), share_pct: pct(grpRest, total) };
  data.not_in_any_group = { total: r0(ungrouped), share_pct: pct(ungrouped, total) };
  data.ungrouped_share_pct = pct(ungrouped, total);
  // Control totals (backlog #180): the parts must add up to the whole, and the whole must equal a plain re-sum of the rows.
  const checks = [], chk = (name, expected, actual) => checks.push({ name, ok: Math.abs(expected - actual) <= Math.max(1, p.months.length), expected: r0(expected), actual: r0(actual) });
  chk("months add up to the total", total, ser.reduce((x, m) => x + (m.total || 0), 0));
  if (!sc.category) chk("categories add up to the total", total, cats.reduce((x, c) => x + c.total, 0));
  chk("groups plus not-in-a-group add up to the total", total, grpAll.reduce((x, g) => x + g.total, 0) + ungrouped);
  const plain = expenseByMonth(f.transactions);
  chk("each month equals a plain re-sum of the expense rows (the Cash Flow screen's rule)", p.months.reduce((x, m) => x + (plain[m] || 0), 0), all.reduce((x, t) => x + spendAmt(t), 0));
  const mo = moneyOut(f.transactions, p.from, p.to);
  chk("what left the accounts is fully accounted for", mo.all_debits, mo.all_debits - mo.unaccounted);
  chk("spending equals purchases minus refunds", mo.spending_purchases - mo.refunds_reducing_spending, all.reduce((x, t) => x + spendAmt(t), 0));
  data.not_counted_as_spending = { all_debits_in_period: r0(mo.all_debits), spending_purchases: r0(mo.spending_purchases), refunds_reducing_spending: r0(mo.refunds_reducing_spending), investments: r0(mo.investments), debt_payments: r0(mo.debt_payments), card_bills_paid_from_bank: r0(mo.card_bills_paid_from_bank), transfers_to_yourself: r0(mo.transfers_to_yourself), transfers_to_others: r0(mo.transfers_to_others), other: r0(mo.other) };
  const control = { ok: checks.every((c) => c.ok), checks };
  if ((f.accounts || []).some((a) => a.type === "creditCard") && (!sc.source || sameText(sc.source, "Credit card"))) data.cards = cardCycle(f, p, sc.card);
  let tier = 1;
  if (sc.merchants) { tier = 2; const by = {}; rows.forEach((t) => { const k = t.merchant || t.description || "Unknown"; by[k] = (by[k] || 0) + spendAmt(t); });
    data.top_merchants = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([merchant, tot]) => ({ merchant, total: r0(tot), share_pct: pct(tot, total) })); }
  return frame("spending", f, p, (sc.category || sc.group || sc.source) ? { ...(sc.category ? { category: sc.category } : {}), ...(sc.group ? { group: sc.group } : {}), ...(sc.source ? { source: sc.source } : {}) } : null, {
    by_source: "Where the money left from: Credit card (per card), Cash withdrawn (ATM withdrawals; what was bought with the cash is not known), or Bank (UPI, transfers, debit card, auto-debit).",
    by_group: "The person's own merchant groups (for example Eating Out); ungrouped_share_pct is the part not in any group.",
    cards: "Per credit card: the statement periods imported (the printed period when there is one), charges in each statement, the day of the month statements end, and payments made from the bank. The due date is not recorded by the app.",
    total: "Spending in the period: rows categorised as Expense only, with refunds subtracted. Transfers (to yourself, to others, debt payments, card bills paid from the bank) and investments are not spending.",
    monthly: "Spending per month; a month with no transactions at all is has_data false, not zero.",
    by_control: "Committed = a commitment the person keeps; Flexible = something they could cut back; Not set = not yet worked out.",
    by_frequency_class: "Recurring = happens regularly; Irregular = now and then; One-Time = happened once so far.",
    by_cadence: "How often a recurring item repeats (Monthly, Quarterly, Semi-Annual, Annual); Not set for items that do not repeat.",
    by_purpose: "Personal or Business.",
    latest_vs_average_pct: "How far the latest month is from the average of the earlier months in the period.",
    by_category: "Spending split into Necessary (you cannot reasonably skip it) and Lifestyle (you could cut it); Not set = not yet worked out. Merchant groups (by_group) are the finer breakdown people usually mean.",
    not_in_any_group: "Spending whose merchant is not in any of the person's merchant groups.",
    not_counted_as_spending: "Money that left the accounts in the period but is NOT spending: investments, debt payments, card bills paid from the bank (the card purchases are the spending), transfers to yourself or to others. refunds_reducing_spending is already subtracted from spending." }, data, { tier, control });
}

/** Income: credits categorised as Income. */
export function incomePack(f, periodId) {
  const p = resolvePeriod(periodId, f.asOf, firstMonth(f));
  const rows = f.transactions.filter((t) => t.category === "Income" && t.direction === "credit" && inRange(t, p));
  const ser = series(f, p, (k) => rows.filter((t) => mKey(t) === k).reduce((s, t) => s + t.amount, 0));
  const total = rows.reduce((s, t) => s + t.amount, 0), by = {}; rows.forEach((t) => { by[label(t)] = (by[label(t)] || 0) + t.amount; });
  const v = ser.filter((x) => x.has_data && x.total > 0), steadiness = v.length > 1 ? r1((Math.min(...v.map((x) => x.total)) / Math.max(...v.map((x) => x.total))) * 100) : null;
  return frame("income", f, p, null, { total: "Money in categorised as income in the period.", steadiness_pct: "Lowest month as a percent of the highest month: 100 means identical every month." },
    { total: r0(total), monthly: ser, ...stats(ser), steadiness_pct: steadiness, by_source: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([source, tot]) => ({ source, total: r0(tot), share_pct: pct(tot, total) })) }, { tier: 1 });
}

/** Savings: income minus counted spending, per month. */
export function savingsPack(f, periodId) {
  const p = resolvePeriod(periodId, f.asOf, firstMonth(f)), have = monthsWithData(f);
  const months = p.months.map((month) => {
    if (!have.has(month)) return { month, has_data: false, income: null, spending: null, left: null, savings_rate_pct: null };
    const inc = f.transactions.filter((t) => mKey(t) === month && t.category === "Income" && t.direction === "credit").reduce((s, t) => s + t.amount, 0);
    const sp = f.transactions.filter((t) => mKey(t) === month && isCountedSpend(f, t)).reduce((s, t) => s + spendAmt(t), 0) + ((f.loanInterest || {})[month] || 0); // loan interest from the debt schedules counts as spending
    return { month, has_data: true, income: r0(inc), spending: r0(sp), left: r0(inc - sp), savings_rate_pct: pct(inc - sp, inc) };
  });
  const v = months.filter((x) => x.has_data && x.savings_rate_pct !== null);
  const avg = v.length ? r1(v.reduce((s, x) => s + x.savings_rate_pct, 0) / v.length) : null;
  const best = v.length ? v.reduce((a, b) => (b.savings_rate_pct > a.savings_rate_pct ? b : a)).month : null, worst = v.length ? v.reduce((a, b) => (b.savings_rate_pct < a.savings_rate_pct ? b : a)).month : null;
  return frame("savings", f, p, null, { savings_rate_pct: "Income minus counted spending, as a percent of income, per month.", left: "Income minus counted spending." },
    { monthly: months, average_savings_rate_pct: avg, best_month: best, worst_month: worst, ...((f.loansNoSchedule || []).length ? { caveat: "Some loan payments have no debt schedule, so their interest is not counted and the savings rate may be overstated." } : {}) }, { tier: 1 });
}

/** Cash today. */
export function cashPack(f) {
  const p = { id: "today", label: "Today", from: f.asOf, to: f.asOf, months: [] };
  return frame("cash", f, p, null, { cash_today: "Money in the person's bank accounts today, from verified balances.", cushion: "The lowest cash level the person said they are comfortable with." },
    { cash_today: f.cash === undefined || f.cash === null ? null : r0(f.cash), cushion: f.cushion > 0 ? r0(f.cushion) : null, above_cushion: f.cushion > 0 && Number.isFinite(f.cash) ? r0(f.cash - f.cushion) : null,
      latest_transaction: f.lastTxnDate || null, months_of_history: f.months }, { tier: 1 });
}

/** Forecast window from the projection. Event names are Tier 2 (shown as they are). */
export function forecastPack(f, periodId) {
  const p = resolvePeriod(periodId === "next_30_days" ? "next_30_days" : "next_90_days", f.asOf);
  const pr = f.projection;
  if (!pr || !pr.dailyStates || !pr.dailyStates.length || f.months < 3) return frame("forecast", f, p, null, { forecast: "Projected daily cash balance." }, null, { tier: 2, unavailable: f.months < 3 ? "needs 3 months of history" : "no forecast could be built" });
  const days = pr.dailyStates.filter((d) => d.date >= p.from && d.date <= p.to);
  const low = days.length ? days.reduce((a, b) => (b.balance < a.balance ? b : a)) : null, hi = days.length ? days.reduce((a, b) => (b.balance > a.balance ? b : a)) : null;
  const ev = (pr.events || []).filter((e) => e.date && e.date >= p.from && e.date <= p.to);
  const out = ev.filter((e) => e.amount < 0).sort((a, b) => a.amount - b.amount).slice(0, 8).map((e) => ({ date: e.date, name: e.name || e.label || "Payment", amount: r0(Math.abs(e.amount)) }));
  const inn = ev.filter((e) => e.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 5).map((e) => ({ date: e.date, name: e.name || e.label || "Income", amount: r0(e.amount) }));
  const cushion = f.cushion > 0 ? r0(f.cushion) : null;
  return frame("forecast", f, p, null, { lowest: "The lowest projected daily cash balance in the window.", assumptions: "The forecast assumes the bills that repeat and the person's usual spending; it is not a prediction of one-off events." },
    { days_in_window: days.length, lowest_point: low ? { date: low.date, balance: r0(low.balance) } : null, highest_point: hi ? { date: hi.date, balance: r0(hi.balance) } : null,
      end_balance: days.length ? r0(days[days.length - 1].balance) : null, cushion, below_cushion: cushion && low ? low.balance < cushion : null,
      biggest_outflows: out, biggest_inflows: inn, assumptions: "Repeating bills and usual spending; no one-off events." }, { tier: 2 });
}

/** Accounts: money in and out per account in the period. scope: { account? } by id or nickname. */
export function accountsPack(f, periodId, scope) {
  const p = resolvePeriod(periodId, f.asOf, firstMonth(f)), sc = scope || {};
  let list = f.accounts || [];
  if (sc.account) list = list.filter((a) => a.id === sc.account || String(a.nickname || "").toLowerCase() === String(sc.account).toLowerCase());
  const rows = list.map((a) => {
    const tx = f.transactions.filter((t) => t.accountId === a.id), inP = tx.filter((t) => inRange(t, p));
    const dates = tx.map((t) => t.date).sort();
    return { account: a.nickname || a.id, type: a.type, money_in: r0(inP.filter((t) => t.direction === "credit").reduce((s, t) => s + t.amount, 0)), money_out: r0(inP.filter((t) => t.direction === "debit").reduce((s, t) => s + Math.abs(t.amount), 0)),
      transactions_in_period: inP.length, first_transaction: dates[0] || null, last_transaction: dates[dates.length - 1] || null, months_with_data: new Set(tx.map(mKey)).size };
  });
  return frame("accounts", f, p, sc.account ? { account: sc.account } : null, { money_in: "All credits in the period, including transfers between the person's own accounts.", money_out: "All debits in the period, including transfers and card bill payments." },
    { accounts: rows, account_count: rows.length }, { tier: 2 });
}

/** Payment channel, worked out from the description text. The share that could not be classified is reported. */
export function channelOf(t, f) {
  const a = (f.accounts || []).find((x) => x.id === t.accountId);
  if (a && a.type === "creditCard") return "Card";
  const d = String(t.description || "").toUpperCase();
  if (/^UPI|\bUPI\b/.test(d)) return "UPI";
  if (/NACH|\bECS\b|AUTO.?DEBIT|MANDATE|\bSI\b/.test(d)) return "Auto-debit";
  if (/\bATM\b|CASH WDL|NFS|CASH WITHDRAWAL/.test(d)) return "ATM cash";
  if (/\bPOS\b|DEBIT CARD|\bDC\b/.test(d)) return "Card";
  if (/NEFT|IMPS|RTGS|IB FUND|FUND TRANSFER/.test(d)) return "Bank transfer";
  if (/CHQ|CHEQUE/.test(d)) return "Cheque";
  return "Other";
}
export function channelsPack(f, periodId) {
  const p = resolvePeriod(periodId, f.asOf, firstMonth(f));
  const rows = f.transactions.filter((t) => isCountedSpend(f, t) && inRange(t, p));
  const total = rows.reduce((s, t) => s + spendAmt(t), 0), by = {};
  rows.forEach((t) => { const c = channelOf(t, f); by[c] = by[c] || { total: 0, count: 0 }; by[c].total += spendAmt(t); by[c].count++; });
  const list = Object.entries(by).sort((a, b) => b[1].total - a[1].total).map(([channel, v]) => ({ channel, total: r0(v.total), transactions: v.count, share_pct: pct(v.total, total) }));
  return frame("channels", f, p, null, { channel: "How the money moved, worked out from the description text (UPI, card, auto-debit, ATM cash, bank transfer, cheque).", unclassified_share_pct: "Share of spending whose description did not show a channel; it is listed as Other." },
    { total: r0(total), by_channel: list, unclassified_share_pct: by.Other ? pct(by.Other.total, total) : 0 }, { tier: 1 });
}

export const PACK_BUILDERS = { spending: spendingPack, income: incomePack, savings: savingsPack, cash: cashPack, forecast: forecastPack, accounts: accountsPack, channels: channelsPack };
export function buildPack(component, f, periodId, scope) { const b = PACK_BUILDERS[component]; return b ? b(f, periodId, scope) : null; }
