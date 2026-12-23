/**
 * The generated plan as a schedule the EMI ties can read (backlog 698, V5.5 step 8; reset by 731 steps 2 and 3, decided 8 Dec).
 *
 * A loan known from a loan account summary has a forward plan (model/loanPlan.js), not a saved schedule. The ties (a debit tied to the row it pays, the Home
 * EMI card, the Debt screen's month list, the audit drawer) read schedules, so each anchored loan's plan is offered to them as one more schedule: the generated
 * EMIs, oldest import (importedAt 0), so a saved schedule that covers a month always wins it.
 *
 * ONE rule for dates (the person's decision, 8 Dec): a row has one date, the due date. When the summary prints the next EMI due date, the first row is due then (or, when
 * that date is not the first EMI after the as-of date, on the next such day after it) and each later row on the same day of the following months, a 29 to 31 clamped to the month end. When it prints none, the rows carry NO date (never a default
 * day): the debits the person's bank shows give the day (inference/loanDue.js). There is no arrears or advance setting. Each row also carries `notBefore`, the
 * summary's as-of date: a debit on or before it is already in the summary's outstanding and cannot pay a plan row.
 *
 * Only the months up to next month are offered, so the Debt screen's list is not a hundred and twenty rows. Pure; never stored.
 */
import { loanAnchor, loanPlan, loansWithAnchor } from "../model/selectors.js";
import { dueDatesFrom, firstDueAfter } from "./loanDue.js";

const addMonths = (ym, n) => { const t = (+ym.slice(0, 4)) * 12 + (+ym.slice(5, 7) - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

/** @returns schedule-shaped objects: { id, accountId, importedAt: 0, generated: true, entries: [{ period, dueDate (YYYY-MM-DD or null), notBefore, openingBalance, interest, principal, emi, closingBalance }] } */
export function planSchedulesOf(store, today) {
  const out = [];
  const limit = addMonths(String(today).slice(0, 7), 1);
  [...loansWithAnchor(store)].forEach((accountId) => {
    if (!loanAnchor(store, accountId, today)) return;
    const lp = loanPlan(store, accountId, { onOrBefore: today });
    if (!lp || !lp.plan || lp.plan.error) return;
    const asOf = lp.anchor.asOfDate;
    const printed = lp.anchor.terms && lp.anchor.terms.nextEmiDueDate;
    const rows = lp.plan.rows.filter((r) => r.period <= limit && r.emi > 0);
    // The first row is due on the printed next due date when that is the first EMI after the as-of date; a date far from it is not (the summary was printed later), so only
    // its day is used and the first row is the next such day after the as-of date. The Debt screen says so (loanDue.js, due-aligned).
    const fd = firstDueAfter(asOf, printed);
    const dues = fd ? dueDatesFrom(fd.date, rows.length) : [];
    const entries = rows.map((r, i) => ({ period: r.period, dueDate: dues[i] || null, notBefore: asOf, openingBalance: r.openingBalance, interest: r.interest, principal: r.principal, emi: r.emi, closingBalance: r.closingBalance }));
    if (entries.length) out.push({ id: "plan:" + accountId, accountId, importedAt: 0, generated: true, entries });
  });
  return out;
}
