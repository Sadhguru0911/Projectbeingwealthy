/**
 * Changing the row a debit pays for, after import (backlog 681, 4 Dec; the timing setting and its control were retired by 731 step 3, 8 Dec).
 *
 * There is no payment-timing setting any more: every row has one date, the due date, and a debit pays the oldest unpaid row near it (inference/loanEmiMatch.js).
 * A tie (`emiPeriod` on the bank debit) is the period key of the schedule row that debit pays for. What stays here is the person's way to move one tie to another
 * row or to say a debit is not an EMI.
 *
 * Pure. Nothing here reads the screen; the app passes its own arrays and takes new ones back (the same array when nothing changes).
 */
import { loanSchedule, monthName } from "./loanEmiMatch.js";

/** The rows a debit can be tied to: the loan's schedule rows, each with its EMI and due date, and the debit already paying for it when it is not this one.
 *  [{ period, label, dueDate, emi, takenBy (a transaction id or null), isCurrent }] oldest first. Empty when the debit is not linked to a loan with a schedule. */
export function tieChoices({ schedules, transactions, txn } = {}) {
  if (!txn || !txn.linkedAccountId) return [];
  const mine = (schedules || []).filter((s) => s && s.accountId === txn.linkedAccountId && s.entries && s.entries.length);
  if (!mine.length) return [];
  const { rows } = loanSchedule(mine);
  const holder = {};
  (transactions || []).forEach((t) => { if (t && t.id !== txn.id && t.linkedAccountId === txn.linkedAccountId && typeof t.emiPeriod === "string" && t.emiPeriod) holder[t.emiPeriod] = t.id; });
  return Object.keys(rows).sort().map((period) => ({ period, label: monthName(period), dueDate: rows[period].dueDate || null, emi: rows[period].emi, takenBy: holder[period] || null, isCurrent: txn.emiPeriod === period }));
}

/** Change what one debit pays for: a row ("YYYY-MM") or "" (not an EMI). Refused (the same array) for a row another debit already pays for, a row the
 *  loan's schedule does not have, a row that is not a debit on a loan, or when nothing changes. */
export function retieDebit(transactions, schedules, txnId, period) {
  const txn = (transactions || []).find((t) => t && t.id === txnId);
  if (!txn || typeof period !== "string") return transactions;
  if (!(txn.category === "Transfer" && txn.subCategory === "Debt Payment" && txn.linkedAccountId)) return transactions;
  if (txn.emiPeriod === period) return transactions;
  if (period) {
    const choice = tieChoices({ schedules, transactions, txn }).find((c) => c.period === period);
    if (!choice || choice.takenBy) return transactions;
  }
  return transactions.map((t) => (t.id === txnId ? { ...t, emiPeriod: period } : t));
}
