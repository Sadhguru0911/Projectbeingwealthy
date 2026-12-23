/**
 * Automatic EMI ties (backlog 749, decided 10 Dec; replaces 726's "once the pattern is learned").
 *
 * Which payment is a loan EMI is part of classification: a debit is a loan payment when the person has classified it Transfer / Debt Payment and linked it to the loan. From there the
 * arithmetic ties it: a debit that matchEmiDebits matches to a schedule row (the EMI within Rs 5, near the row's due date, the oldest unpaid row, not a close second debit, not
 * one-time) is tied to that month at once, marked `emiTieAuto: "auto"`, with no per-debit question. A debit that does not fit is never guessed at: Debt Control lists it with the reason.
 * Debt Control says what was tied, why, and offers an Undo. Linking a debit to a loan is never automatic.
 *
 * Undo marks the debit "not an EMI" (an empty month, so it is not offered again) and `emiTieAuto: "undone"`; one undone tie on a loan turns automatic ties off for that loan,
 * and its fitting debits then wait in Debt Control with Tie and Not an EMI. Pure.
 */
import { EMI_TOLERANCE, matchEmiDebits } from "./loanEmiMatch.js";

const isDebitOf = (t, id) => t && t.linkedAccountId === id && t.category === "Transfer" && t.subCategory === "Debt Payment" && t.direction !== "credit" && t.date;

/** @returns { transactions, tied: [{ txnId, accountId, period, date, amount }] }; the same array when nothing is tied. */
export function autoTieEmis({ transactions, schedules } = {}) {
  const txns = transactions || [];
  const { matches } = matchEmiDebits({ transactions: txns, schedules });
  if (!matches.length) return { transactions, tied: [] };
  const off = new Set(txns.filter((t) => t && t.emiTieAuto === "undone").map((t) => t.linkedAccountId));
  const take = matches.filter((m) => !off.has(m.accountId));
  if (!take.length) return { transactions, tied: [] };
  const by = {}; take.forEach((m) => { by[m.txnId] = m; });
  return { transactions: txns.map((t) => (by[t.id] ? { ...t, emiPeriod: by[t.id].period, emiTieAuto: "auto" } : t)), tied: take.map((m) => ({ txnId: m.txnId, accountId: m.accountId, period: m.period, date: m.date, amount: m.amount })) };
}

/** The debits of a loan that were tied automatically and still are: oldest first. */
export function autoTiedOf(transactions, accountId) {
  return (transactions || []).filter((t) => isDebitOf(t, accountId) && t.emiTieAuto === "auto" && typeof t.emiPeriod === "string" && t.emiPeriod)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
}

/** Undo every automatic tie on a loan (or only `ids`): each becomes "not an EMI" and the loan's automatic ties stop. The same array when there is nothing to undo. */
export function undoAutoTies(transactions, accountId, ids) {
  const want = ids ? new Set(ids) : null;
  const hit = autoTiedOf(transactions, accountId).filter((t) => !want || want.has(t.id));
  if (!hit.length) return transactions;
  const set = new Set(hit.map((t) => t.id));
  return transactions.map((t) => (set.has(t.id) ? { ...t, emiPeriod: "", emiTieAuto: "undone" } : t));
}

/** The words for Debt Control: what was decided, why, and how to change it. null when nothing was tied automatically on the loan. */
export function autoTieWords(transactions, accountId, fmt) {
  const tied = autoTiedOf(transactions, accountId);
  if (!tied.length) return null;
  const f = fmt || { money: (n) => "₹" + Math.round(n).toLocaleString("en-IN"), day: (d) => d };
  const one = tied.length === 1;
  const what = `${tied.length} EMI debit${one ? " was" : "s were"} tied to ${one ? "its" : "their"} month${one ? "" : "s"} automatically (${tied.map((t) => f.day(t.date)).join(", ")}).`;
  const why = ` ${one ? "It is" : "Each is"} linked to this loan as a loan payment, within Rs ${EMI_TOLERANCE} of the EMI in the schedule and close to its due date.`;
  return what + why + " Anything that does not fit is listed below, not guessed at. Undo puts " + (one ? "it" : "them") + " back as not an EMI and stops automatic ties on this loan.";
}
