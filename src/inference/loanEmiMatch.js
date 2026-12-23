/**
 * Which row of a loan's schedule does a bank EMI debit pay? (backlog 679, 3 Dec; reset by 731 steps 3 and 4, decided 8 Dec)
 *
 * ONE rule. A schedule row has one date, its due date (printed; or, when none is printed, the row is a month and the day comes from the person's own debits,
 * inference/loanDue.js). There is no arrears or advance setting. A debit pays the OLDEST row that is still unpaid and near it:
 *   - near: the debit is within 31 days of the row's due date; for a row with no printed due date, in the row's month or the month either side;
 *   - not before: a row of the generated plan (`notBefore`, the summary's as-of date) cannot be paid by a debit on or before that date: it is already in the outstanding;
 *   - unpaid: no debit is already tied to it (yes answers) or matched to it in this run;
 *   - the amount is the row's EMI (or the EMI receivable the row prints) within Rs 5;
 *   - it is not within 20 days of an EMI already paid on the same loan (two instalments are about a month apart; a close second debit is "extra", a part-payment candidate);
 *   - it is not a one-time payment (a lump sum prepays, it is not an instalment).
 * A debit that does not fit is returned with the reason ("one-time", "no row", "amount", "taken"), never matched and never hidden. The oldest-first order is what
 * tells apart a debit that leaves before the due date from one that leaves after it: the plan's first row is the first unpaid EMI by construction.
 *
 * Which debits: the person's own Debt Payment rows, a Transfer linked to a loan account that has a schedule. Nothing else is guessed at here; a payment not
 * linked to a loan is not touched (the linking is the person's, in Review).
 *
 * The person confirms the candidates (a card, one per loan); the answer is written on each debit row as `emiPeriod` (the period key of the row it pays, "YYYY-MM"
 * for yes, "" for no). The debit keeps its own date. Pure. The formatters are passed in.
 */
import { addMonths } from "../intake/loanSchedule.js";
import { DAY_ALLOWANCE, daysBetween, isDay } from "./loanDue.js";

export const EMI_TOLERANCE = 5;
export const WINDOW_DAYS = 31;
export const MIN_GAP_DAYS = 20; // two EMIs of one loan are about a month apart: a debit within this many days of one already paid is not the next instalment
export const EMI_YES = "Yes, tie them to the schedule";
export const EMI_NO = "No, these are not EMIs";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (ym) => { const [y, m] = String(ym).split("-").map(Number); return `${MONTH_NAMES[m - 1]} ${y}`; };
const monthOf = (d) => String(d || "").slice(0, 7);
const inr = (n) => "Rs " + Math.round(n).toLocaleString("en-IN");

/** One loan's schedule rows as { rows: { period: row } } (the newest import wins for a period both cover). */
export function loanSchedule(schedules) {
  const sorted = [...(schedules || [])].sort((a, b) => (a.importedAt || 0) - (b.importedAt || 0));
  const rows = {};
  sorted.forEach((s) => { (s.entries || []).forEach((e) => { if (e && e.period) rows[e.period] = e; }); });
  return { rows };
}

/** Is a debit on this date near this row, and allowed to pay it? */
export function rowTakesDate(row, period, date) {
  if (isDay(row.notBefore) && date <= row.notBefore) return false;
  if (isDay(row.dueDate)) return Math.abs(daysBetween(date, row.dueDate)) <= WINDOW_DAYS;
  const m = monthOf(date);
  return m === period || m === addMonths(period, 1) || m === addMonths(period, -1);
}

/** { matches, unmatched }. A match: { txnId, accountId, date, amount, period, emi, dueDate }. An unmatched debit: { txnId, accountId, date, amount, reason, ... }
 *  where reason is "one-time", "no row", "amount", "taken" (every row near it is already paid) or "extra" (within 20 days of an EMI already paid). A debit the person already answered, yes or no, is left alone. */
export function matchEmiDebits({ transactions, schedules } = {}) {
  const byLoan = {};
  (schedules || []).forEach((s) => { if (s && s.accountId && s.entries && s.entries.length) (byLoan[s.accountId] = byLoan[s.accountId] || []).push(s); });
  const loans = {};
  Object.keys(byLoan).forEach((id) => { loans[id] = loanSchedule(byLoan[id]); });
  const debits = (transactions || [])
    .filter((t) => t && t.category === "Transfer" && t.subCategory === "Debt Payment" && t.linkedAccountId && loans[t.linkedAccountId] && t.direction !== "credit" && t.date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
  const taken = new Set(debits.filter((t) => typeof t.emiPeriod === "string" && t.emiPeriod).map((t) => t.linkedAccountId + "|" + t.emiPeriod));
  const paidDates = {}; // the dates of EMIs already paid on a loan (the person's yes answers, then this run's matches), for the close-second-debit rule
  debits.filter((t) => typeof t.emiPeriod === "string" && t.emiPeriod).forEach((t) => { (paidDates[t.linkedAccountId] = paidDates[t.linkedAccountId] || []).push(t.date); });
  const changedBy = {};
  debits.filter((t) => typeof t.emiPeriod === "string" && t.emiPeriod && !t.adjustmentId).forEach((t) => {
    const row = loans[t.linkedAccountId].rows[t.emiPeriod];
    if (row && typeof row.emi === "number" && Math.abs(row.emi - t.amount) > EMI_TOLERANCE) (changedBy[t.linkedAccountId] = changedBy[t.linkedAccountId] || []).push(t.amount);
  });
  const matches = [], unmatched = [];
  debits.forEach((t) => {
    if (t.emiPeriod !== undefined && t.emiPeriod !== null) return; // answered already, yes or no
    const loan = loans[t.linkedAccountId], base = { txnId: t.id, accountId: t.linkedAccountId, date: t.date, amount: t.amount };
    if (t.frequencyClass === "One-Time") { unmatched.push({ ...base, reason: "one-time" }); return; }
    const paid = paidDates[t.linkedAccountId] || [];
    if (paid.some((d) => d < t.date && daysBetween(d, t.date) < MIN_GAP_DAYS)) { unmatched.push({ ...base, reason: "extra" }); return; }
    const near = Object.keys(loan.rows).sort().filter((p) => rowTakesDate(loan.rows[p], p, t.date));
    if (!near.length) { unmatched.push({ ...base, reason: "no row" }); return; }
    const free = near.filter((p) => !taken.has(t.linkedAccountId + "|" + p));
    if (!free.length) { unmatched.push({ ...base, period: near[0], reason: "taken" }); return; }
    // A debit that falls on a row's due date (within the allowance) pays that row, even when an older unpaid row is also in the window: a 5 Nov debit is the EMI due on 5 Nov,
    // not the one due 31 days before. Otherwise the oldest unpaid row it is near (a late payment, or a month with no due date printed).
    const onDate = free.filter((p) => isDay(loan.rows[p].dueDate) && Math.abs(daysBetween(t.date, loan.rows[p].dueDate)) <= DAY_ALLOWANCE);
    const period = onDate.length ? onDate[0] : free[0], row = loan.rows[period];
    // An EMI the person already confirmed as changed (a tied debit that is not the row's EMI and has no part-payment with it) is expected too: the second month at the new amount is
    // an EMI like any other, and the Debt screen says the plan still shows the summary's EMI until a newer summary arrives.
    const expected = [row.emi, row.emiReceivable, ...(changedBy[t.linkedAccountId] || [])].filter((x) => typeof x === "number" && x > 0);
    if (!expected.some((x) => Math.abs(x - t.amount) <= EMI_TOLERANCE)) { unmatched.push({ ...base, period, reason: "amount", expected: row.emi }); return; }
    taken.add(t.linkedAccountId + "|" + period);
    (paidDates[t.linkedAccountId] = paidDates[t.linkedAccountId] || []).push(t.date);
    matches.push({ ...base, period, emi: row.emi, dueDate: isDay(row.dueDate) ? row.dueDate : null });
  });
  return { matches, unmatched };
}

/** One card per loan with debits that fit, oldest first. deps: { accounts, fmtDate(iso), fmtMoney(n) } */
export function buildLoanEmiCards(transactions, schedules, deps) {
  const d = deps || {}, fmtD = d.fmtDate || ((x) => x), fmtM = d.fmtMoney || inr;
  const { matches } = matchEmiDebits({ transactions, schedules });
  const by = {};
  matches.forEach((m) => { (by[m.accountId] = by[m.accountId] || []).push(m); });
  return Object.keys(by).map((accountId) => {
    const list = by[accountId], account = (d.accounts || []).find((a) => a.id === accountId);
    const name = account ? account.nickname || account.institution || "loan" : "loan";
    return {
      key: "loanemi:" + accountId + ":" + list[0].txnId, loanEmi: true, accountId, name, txnIds: list.map((m) => m.txnId), periods: list.map((m) => m.period),
      ask: list.length === 1 ? `Is this your ${name} EMI?` : `Are these your ${name} EMIs?`,
      why: `Each debit is matched to the oldest EMI on this loan's schedule that is still unpaid and close to the debit's date. If you say yes, each debit is tied to that EMI. Nothing else changes: the debit keeps its own date.`,
      meta: name + " · " + list.length + " payment" + (list.length === 1 ? "" : "s"),
      emiRows: list.map((m) => ({ label: fmtD(m.date) + " · " + fmtM(m.amount), text: (m.dueDate ? "pays the EMI due on " + fmtD(m.dueDate) : "pays for " + monthName(m.period)) + " (the schedule's EMI is " + fmtM(m.emi) + ")" })),
      choices: [EMI_YES, EMI_NO],
    };
  });
}

/** Yes: each debit in the card gets `emiPeriod` (the month it pays for). No: each gets "" (asked, not an EMI), so it is not offered again. Anything else changes nothing.
 *  Returns the transactions: the same array when nothing changes. */
export function answerLoanEmiCard(transactions, card, choice) {
  if (choice !== EMI_YES && choice !== EMI_NO) return transactions;
  const at = new Map(card.txnIds.map((id, i) => [id, card.periods[i]]));
  return (transactions || []).map((t) => (at.has(t.id) ? { ...t, emiPeriod: choice === EMI_YES ? at.get(t.id) : "" } : t));
}
