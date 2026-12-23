/**
 * Debt Control's reconciliation of one loan (backlog 682, decided 9 Dec; built 10 Dec as step 5 of 750).
 *
 * Two sides: the loan's schedule months (the Debt screen's entries) and the bank debits linked to the loan. Each schedule month is paired with the debit tied to it, and every
 * difference is named, never hidden and never guessed at:
 *   - a month with no debit            ("missing": a statement covers the month and no debit pays it)
 *   - a debit with another amount      ("differs": tied, but not the row's EMI)
 *   - a debit that fits and is not tied ("pending": only on a loan whose automatic ties were undone; the person ties it or says it is not an EMI)
 *   - a month nobody can check yet     ("unchecked": no statement covers it, or no debit is linked to the loan)
 * and the debits that fit no month (`extras`), each with the reason in words: one-time, no month near it, another amount, every month near it already paid, or a second debit
 * close to an EMI already paid. A debit the person marked "not an EMI" is listed apart. A Debt Payment not linked to any loan whose amount is within Rs 5 of exactly one loan's EMI
 * is offered as a suggestion only (`unlinkedLoanDebits`): linking is the person's, never silent.
 *
 * Pure: the screen only draws what this returns. The month list comes from buildLoanScheduleList.
 */
import { EMI_TOLERANCE, matchEmiDebits } from "./loanEmiMatch.js";

const isLoanDebit = (t, id) => t && t.linkedAccountId === id && t.category === "Transfer" && t.subCategory === "Debt Payment" && t.direction !== "credit" && t.date;
const rs = (n) => "Rs " + Math.round(n).toLocaleString("en-IN");

/** The reason an untied debit does not fit, in words. u: an unmatched entry from matchEmiDebits; f: { money, day, month } formatters. */
export function reasonWords(u, f) {
  const fm = f || {}, money = fm.money || rs, month = fm.month || ((p) => p);
  switch (u.reason) {
    case "one-time": return "marked as a one-time payment, so it is kept out of the EMIs (a part-payment is asked about on Home)";
    case "no row": return "no schedule month is near this date";
    case "amount": return typeof u.expected === "number" ? `${money(u.amount)} is not the ${month(u.period)} EMI of ${money(u.expected)}` : "its amount is not the EMI of the month it is near";
    case "taken": return `every month near it already has a debit tied${u.period ? " (" + month(u.period) + ")" : ""}`;
    case "extra": return "it comes within 20 days of an EMI already paid, so it is an extra payment, not the next EMI (a part-payment is asked about on Home)";
    default: return "it does not fit a schedule month";
  }
}

/**
 * @param a { months, transactions, schedules, accountId, fmt }
 *   months: buildLoanScheduleList(...).months for the loan (oldest first), each with period, label, dueDate, emi, status, txn
 *   schedules: the schedules matchEmiDebits reads (the loan's saved ones and its plan)
 *   fmt: { money(n), day(iso), month("YYYY-MM") } formatters
 *   beforeDate: the date of the loan's first summary; a linked debit before it that fits no month is `before`, not an extra (757)
 * @returns { rows, extras, notEmi, before, counts, ok }
 *   rows:   [{ period, label, dueDate, emi, status, debit: {id,date,amount}|null, diff: number|null, flag: null|"missing"|"differs"|"pending"|"unchecked", words }]
 *   extras: [{ txnId, date, amount, reason, period, words, canTie }]   canTie: the month it could be tied to (reason "amount" only), else null
 *   notEmi: [{ txnId, date, amount }]   debits the person (or an Undo) marked not an EMI
 *   before: [{ txnId, date, amount }]   linked debits that come before the first summary: nothing to check them against, and nothing wrong with them
 *   counts: { tied, missing, differs, pending, unchecked, extras, notEmi, before }; ok: nothing is missing, differing, pending or left over
 */
export function reconcileLoan(a) {
  const x = a || {}, months = Array.isArray(x.months) ? x.months : [], f = x.fmt || {};
  const money = f.money || rs, day = f.day || ((d) => d), month = f.month || ((p) => p);
  const rows = months.map((m) => {
    const debit = m.txn ? { id: m.txn.id, date: m.txn.date, amount: m.txn.amount } : null;
    const diff = debit && typeof m.emi === "number" ? Math.round((debit.amount - m.emi) * 100) / 100 : null;
    let flag = null, words = "";
    if (m.status === "paid") {
      if (diff !== null && Math.abs(diff) > EMI_TOLERANCE) { flag = "differs"; words = `${money(debit.amount)} was taken on ${day(debit.date)}, ${money(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than the ${money(m.emi)} EMI`; }
      else words = `${money(debit.amount)} on ${day(debit.date)}`;
    } else if (m.status === "to confirm") { flag = "pending"; words = `${money(debit.amount)} on ${day(debit.date)} fits this month; it is not tied yet`; }
    else if (m.status === "no debit") { flag = "missing"; words = "no debit pays this month, and your statements cover it"; }
    else if (m.status === "not checked") { flag = "unchecked"; words = m.why ? "cannot be checked: " + m.why : "cannot be checked yet"; }
    else if (m.status === "due") words = "due now";
    else words = "upcoming";
    return { period: m.period, label: m.label || month(m.period), dueDate: m.dueDate || null, emi: m.emi, status: m.status, debit, diff, flag, words };
  });

  const id = x.accountId;
  const { unmatched } = matchEmiDebits({ transactions: x.transactions, schedules: x.schedules });
  // 757: a debit that comes before the loan's first summary has no schedule month to be checked against (the plan runs forward from the summary), so it is set apart quietly, not flagged.
  const early = (u) => typeof x.beforeDate === "string" && x.beforeDate && u.reason === "no row" && String(u.date) < x.beforeDate;
  const mine = unmatched.filter((u) => u.accountId === id);
  const before = mine.filter(early).map((u) => ({ txnId: u.txnId, date: u.date, amount: u.amount }))
    .sort((p, q) => String(p.date).localeCompare(String(q.date)) || String(p.txnId).localeCompare(String(q.txnId)));
  const extras = mine.filter((u) => !early(u)).map((u) => ({
    txnId: u.txnId, date: u.date, amount: u.amount, reason: u.reason, period: u.period || null, words: reasonWords(u, { money, month }),
    canTie: u.reason === "amount" && u.period ? u.period : null,
  }));
  const notEmi = (x.transactions || []).filter((t) => isLoanDebit(t, id) && t.emiPeriod === "").sort((p, q) => String(p.date).localeCompare(String(q.date)) || String(p.id).localeCompare(String(q.id)))
    .map((t) => ({ txnId: t.id, date: t.date, amount: t.amount }));

  const n = (flag) => rows.filter((r) => r.flag === flag).length;
  const counts = { tied: rows.filter((r) => r.status === "paid").length, missing: n("missing"), differs: n("differs"), pending: n("pending"), unchecked: n("unchecked"), extras: extras.length, notEmi: notEmi.length, before: before.length };
  return { rows, extras, notEmi, before, counts, ok: counts.missing + counts.differs + counts.pending + counts.extras === 0 };
}

/**
 * Debt Payments not linked to any loan whose amount is within Rs 5 of exactly one loan's EMI: a suggestion for the person, never a link.
 * @param a { transactions, loans: [{ id, name, emi }] }
 * @returns [{ txnId, date, amount, loanId, loanName }]   a debit near two loans' EMIs is not suggested (it would be a guess)
 */
export function unlinkedLoanDebits(a) {
  const x = a || {}, loans = (x.loans || []).filter((l) => l && typeof l.emi === "number" && l.emi > 0);
  return (x.transactions || []).filter((t) => t && t.category === "Transfer" && t.subCategory === "Debt Payment" && !t.linkedAccountId && t.direction !== "credit" && t.date)
    .map((t) => ({ t, hit: loans.filter((l) => Math.abs(l.emi - t.amount) <= EMI_TOLERANCE) }))
    .filter((r) => r.hit.length === 1)
    .map((r) => ({ txnId: r.t.id, date: r.t.date, amount: r.t.amount, loanId: r.hit[0].id, loanName: r.hit[0].name }))
    .sort((p, q) => String(p.date).localeCompare(String(q.date)) || String(p.txnId).localeCompare(String(q.txnId)));
}


/**
 * 757: Debt Payments linked to no account whose amount is within Rs 5 of a loan's EMI (the EMI printed on a summary just read). Offered when the summary is reviewed:
 * the person is told how many, how much and when, and can leave them. Pure; nothing is linked here.
 * @param a { transactions, emi }
 * @returns { items: [{ txnId, date, amount }], count, total, firstDate, lastDate }; count 0 when there is nothing to offer
 */
export function matchingUnlinkedDebits(a) {
  const x = a || {}, emi = x.emi;
  const none = { items: [], count: 0, total: 0, firstDate: null, lastDate: null };
  if (typeof emi !== "number" || !(emi > 0)) return none;
  const items = (x.transactions || []).filter((t) => t && t.category === "Transfer" && t.subCategory === "Debt Payment" && !t.linkedAccountId && t.direction !== "credit" && t.date && typeof t.amount === "number" && Math.abs(t.amount - emi) <= EMI_TOLERANCE)
    .map((t) => ({ txnId: t.id, date: t.date, amount: t.amount }))
    .sort((p, q) => String(p.date).localeCompare(String(q.date)) || String(p.txnId).localeCompare(String(q.txnId)));
  if (!items.length) return none;
  return { items, count: items.length, total: items.reduce((n, i) => n + i.amount, 0), firstDate: items[0].date, lastDate: items[items.length - 1].date };
}
