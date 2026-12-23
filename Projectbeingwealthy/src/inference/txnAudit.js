/**
 * The audit drawer's content, and the Debt screen's month-by-month list for a loan (backlog 686, 4 Dec; absorbs 684).
 *
 * Two pure builders. Neither writes anything and neither reads the clock or the store: the date and the month-coverage question are passed in.
 *
 * buildTxnAudit(txn, ctx): everything the app holds about ONE bank transaction, in the order a person checks it: what the bank printed, who it was read
 * as, how it was filed, where it came from, and, for a debit tied to a loan's EMI (backlog 679), the schedule month it pays for with that month's split.
 *
 * buildLoanScheduleList({...}): one loan's schedule rows, each with a status (the date of a row is its due date, backlog 731):
 *   paid         a debit the person tied to that month (`emiPeriod`)
 *   to confirm   a debit that fits the month but has not been confirmed yet (the Home card is waiting)
 *   due          the month's EMI has not had its time to leave the bank yet
 *   no debit     the month has passed, the bank account's statements cover the month the debit would be in, and no debit pays for it
 *   not checked  the month has passed but no statement covers the month the debit would be in, or no bank debit is linked to the loan at all (a missing statement is
 *                never a missed payment, DATA_MODEL 3.11); `why` says which
 *   future       the period itself has not started
 * The tie is read from `emiPeriod` and the loan account; no schedule row id is stored on the debit (the id can move when a schedule is imported again).
 */
import { addMonths } from "../intake/loanSchedule.js";
import { loanSchedule, matchEmiDebits, monthName } from "./loanEmiMatch.js";
import { dueInfo, expectedDebitDate, monthShiftOf, isDay } from "./loanDue.js";
import { historyOf } from "../model/changeLog.js";
import { isHandEdited } from "./healRows.js";

const monthOf = (d) => String(d || "").slice(0, 7);
const tied = (t) => typeof t.emiPeriod === "string" && t.emiPeriod !== "";

/** The schedule documents saved for one loan. */
const schedulesOf = (schedules, accountId) => (schedules || []).filter((s) => s && s.accountId === accountId && s.entries && s.entries.length);

/** The row of a loan's merged schedule for a period. null when the loan has no schedule; { row: null } when it has none for that period. */
function rowFor(schedules, accountId, period) {
  const own = schedulesOf(schedules, accountId);
  if (!own.length) return null;
  const row = loanSchedule(own).rows[period];
  return { row: row || null };
}

const ruleName = (rules, id) => { const r = (rules || []).find((x) => x && x.id === id); return r ? r.pattern : null; };
const accountName = (accounts, id) => { const a = (accounts || []).find((x) => x && x.id === id); return a ? a.nickname || a.institution || id : id; };

/** Who gave the row its label, in words a person can act on: from the row itself, so it also holds for rows filed before the change log existed. */
export function howFiled(t, rules) {
  if (!t.category) return { by: "none", text: "Not filed yet", detail: "Nobody has filed this yet. Review shows it until you do." };
  if (isHandEdited(t)) return { by: "you", text: "You filed it", detail: "You chose this label in Review, directly or by saving a rule. To change it, file it again in Review." };
  if (t.matchedRuleId) { const n = ruleName(rules, t.matchedRuleId); return n ? { by: "rule", text: "Your rule \u201C" + n + "\u201D", detail: "A rule you saved filed it. Change the rule in Rules, or file this one by hand in Review." } : { by: "rule", text: "A rule that no longer exists", detail: "A rule filed it and has since been deleted. The label stays until you change it." }; }
  return { by: "engine", text: "The app's own reading", detail: "The app worked this out from the name. File it by hand in Review if it is wrong." };
}

/** ctx: { accounts, schedules, matchKeys, rules, changes, groupOf(txn) } (a row's spending group is not stored on it, the app reads it from its group map) */
export function buildTxnAudit(txn, ctx) {
  const c = ctx || {}, t = txn || {};
  const acct = (id) => (c.accounts || []).find((a) => a.id === id) || null;
  const own = acct(t.accountId), loan = t.linkedAccountId ? acct(t.linkedAccountId) : null;
  const key = t.matchKeyId && c.matchKeys && c.matchKeys[t.matchKeyId] ? c.matchKeys[t.matchKeyId].text : null;
  const batch = own && Array.isArray(own.uploadHistory) ? own.uploadHistory.find((h) => h && h.batchId && h.batchId === t.importBatchId) : null;

  let emi = null;
  if (typeof t.emiPeriod === "string") {
    if (t.emiPeriod === "") emi = { answered: "not an EMI" };
    else {
      const r = rowFor(c.schedules, t.linkedAccountId, t.emiPeriod);
      emi = { answered: "tied", period: t.emiPeriod, label: monthName(t.emiPeriod), row: r && r.row
        ? { emi: r.row.emi, principal: r.row.principal, interest: r.row.interest, openingBalance: r.row.openingBalance, closingBalance: r.row.closingBalance, dueDate: r.row.dueDate || null }
        : null };
    }
  }
  return {
    id: t.id, date: t.date, amount: t.amount, direction: t.direction,
    account: own ? own.nickname || own.institution || "" : "",
    printed: t.description || "",
    readAs: t.aiMerchant || t.merchant || "", counterpartyType: t.counterpartyType || null,
    remark: t.parts && t.parts.remark ? t.parts.remark : null, matchKey: key,
    filed: { category: t.category || null, subCategory: t.subCategory || null, necessity: t.necessity || null, frequencyClass: t.frequencyClass || null, group: typeof c.groupOf === "function" ? (c.groupOf(t) || null) : null },
    how: howFiled(t, c.rules), history: historyOf(c.changes, t.id).map((h) => ({ ...h, ruleName: h.ruleId ? ruleName(c.rules, h.ruleId) : null, lines: h.lines.map((l) => l.field === "linkedAccountId" ? { ...l, from: l.from ? accountName(c.accounts, l.from) : null, to: l.to ? accountName(c.accounts, l.to) : null } : l) })),
    loan: loan ? { id: loan.id, name: loan.nickname || loan.institution || "loan" } : null,
    emi,
    source: batch ? { fileName: batch.fileName || null, importedAt: batch.importedAt || null, periodStart: batch.periodStart || null, periodEnd: batch.periodEnd || null } : (t.importBatchId ? { fileName: null, importedAt: null, periodStart: null, periodEnd: null } : null),
  };
}

/** One loan's months. args: { schedules, transactions, accountId, today (YYYY-MM-DD), coverageOf(bankAccountId, "YYYY-MM") -> "covered"|"partial"|"none"|"unknown" } */
export function buildLoanScheduleList(args) {
  const a = args || {}, today = String(a.today || "");
  const own = schedulesOf(a.schedules, a.accountId);
  if (!own.length) return null;
  const ls = loanSchedule(own), thisMonth = monthOf(today);
  const info = dueInfo({ rows: ls.rows, transactions: a.transactions, accountId: a.accountId, anchor: a.anchor || null });
  const shift = monthShiftOf(a.transactions, a.accountId);
  const txns = (a.transactions || []).filter((t) => t && t.linkedAccountId === a.accountId && t.category === "Transfer" && t.subCategory === "Debt Payment" && t.direction !== "credit" && t.date);
  const payers = [...new Set(txns.map((t) => t.accountId).filter(Boolean))];
  const pending = {};
  matchEmiDebits({ transactions: a.transactions, schedules: own }).matches.forEach((m) => { if (m.accountId === a.accountId && !pending[m.period]) pending[m.period] = m; });
  const earliestTied = {};
  txns.filter(tied).sort((x, y) => String(x.date).localeCompare(String(y.date)) || String(x.id).localeCompare(String(y.id))).forEach((t) => { if (!earliestTied[t.emiPeriod]) earliestTied[t.emiPeriod] = t; });

  const months = Object.keys(ls.rows).sort().map((period) => {
    const r = ls.rows[period];
    // The month the debit is expected in: from the row's due date moved by the pattern the debits show; with no printed date, the row's month moved by what the ties show,
    // and until two ties show it the month after, so a missing debit is never flagged before the whole window has passed.
    const expected = expectedDebitDate(r, info);
    const debitMonth = expected ? monthOf(expected) : addMonths(period, shift === null ? 1 : shift);
    const base = { period, label: monthName(period), dueDate: isDay(r.dueDate) ? r.dueDate : null, emi: r.emi, principal: r.principal, interest: r.interest, closingBalance: r.closingBalance, debitMonth };
    const hit = earliestTied[period];
    if (hit) return { ...base, status: "paid", txn: { id: hit.id, date: hit.date, amount: hit.amount } };
    if (pending[period]) return { ...base, status: "to confirm", txn: { id: pending[period].txnId, date: pending[period].date, amount: pending[period].amount } };
    if (period > thisMonth) return { ...base, status: "future", txn: null };
    if (debitMonth >= thisMonth) return { ...base, status: "due", txn: null };
    const known = payers.length > 0 && typeof a.coverageOf === "function";
    const covered = known && payers.every((id) => a.coverageOf(id, debitMonth) === "covered");
    return covered ? { ...base, status: "no debit", txn: null } : { ...base, status: "not checked", why: payers.length ? "no statement covers " + debitMonth : "no bank debit is linked to this loan", txn: null };
  });
  return { accountId: a.accountId, due: info, months };
}
