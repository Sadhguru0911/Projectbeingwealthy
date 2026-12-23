/** Loan interest for the savings rate (decided 16 Oct). Pure.
 *  Savings rate = income - expense. For a loan the interest part of each payment (from the debt schedule) is expense; the principal part is not.
 *  schedules: the debtSchedules array ({accountId, importedAt, entries:[{period:"YYYY-MM", interest, principal}]}); a period re-imported later replaces the older one.
 *  Returns { byMonth: {"YYYY-MM": interest across all loans} }. */
export function loanInterestByMonth(schedules) {
  const byAcct = {};
  (schedules || []).forEach((s) => { (byAcct[s.accountId] = byAcct[s.accountId] || []).push(s); });
  const byMonth = {};
  Object.values(byAcct).forEach((list) => {
    const merged = {};
    [...list].sort((a, b) => (a.importedAt || 0) - (b.importedAt || 0)).forEach((s) => (s.entries || []).forEach((e) => { merged[e.period] = e; }));
    Object.entries(merged).forEach(([p, e]) => { byMonth[p] = (byMonth[p] || 0) + (e.interest || 0); });
  });
  return byMonth;
}

/** Loans whose payments show in the transactions (Transfer / Debt Payment) but that have no debt schedule: the savings rate may be overstated for them.
 *  Returns the list of account ids. */
export function loansWithoutSchedule(transactions, schedules, accounts) {
  const have = new Set((schedules || []).filter((s) => s.entries && s.entries.length).map((s) => s.accountId));
  const notLoans = new Set((accounts || []).filter((a) => a.type === "creditCard").map((a) => a.id)); // a credit card's bill is not a loan payment: a card has no loan summary to wait for
  const seen = new Set();
  (transactions || []).forEach((t) => { if (t.category === "Transfer" && t.subCategory === "Debt Payment" && t.linkedAccountId && !have.has(t.linkedAccountId) && !notLoans.has(t.linkedAccountId)) seen.add(t.linkedAccountId); });
  return [...seen];
}

export const LOAN_CAVEAT = "Some loan payments show in your transactions but there is no debt schedule for them, so the interest is not counted and your savings rate may be overstated.";
