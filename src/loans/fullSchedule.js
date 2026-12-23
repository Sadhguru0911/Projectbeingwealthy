/**
 * The full schedule of an anchored loan, from its latest loan account summary to the month it ends (backlog 718).
 * Pure: it reads the plan the model already derives (`loanPlan`) and writes nothing. Nothing here is stored.
 *
 * Months up to and including the current month are "worked" (worked out from the summary, since a lender's page for them is not held);
 * later months are "ahead". The totals "still to pay" cover the months after the current month, the same split the Debt screen's next EMI uses.
 *
 * @param lp        a loanPlan(...) result (or null)
 * @param todayStr  YYYY-MM-DD
 * @returns { ok, why, missing, rows, firstPeriod, payoffPeriod, aheadCount, interestToPay, principalToPay, paymentToPay, interestSinceSummary, anchorDate, rate, emi, warnings }
 *   rows: { period, opening, interest, principal, emi, closing, rate, notes, when: "worked" | "ahead" }
 *   missing: the key terms the summary did not give, in words, when no schedule can be worked out
 */
const MISSING = {
  "no-as-of-date": "date it was drawn up",
  "no-outstanding": "outstanding balance",
  "no-rate": "interest rate",
  "no-emi": "EMI",
  "tenure-fixed-needs-months-left": "months left",
};

export function fullScheduleOf(lp, todayStr) {
  const none = (why, missing) => ({ ok: false, why, missing: missing || [], rows: [], firstPeriod: null, payoffPeriod: null, aheadCount: 0, interestToPay: 0, principalToPay: 0, paymentToPay: 0, interestSinceSummary: 0, anchorDate: null, rate: null, emi: null, warnings: [] });
  if (!lp || !lp.plan) return none("no-plan");
  const plan = lp.plan;
  if (plan.error && plan.error !== "emi-below-interest") return none(plan.error, MISSING[plan.error] ? [MISSING[plan.error]] : []);
  const cur = String(todayStr || "").slice(0, 7);
  const rows = (plan.rows || []).map((r) => ({
    period: r.period, opening: r.openingBalance, interest: r.interest, principal: r.principal, emi: r.emi, closing: r.closingBalance, rate: r.rate,
    notes: r.notes || [], when: r.period <= cur ? "worked" : "ahead",
  }));
  const ahead = rows.filter((r) => r.when === "ahead");
  const sum = (list, k) => list.reduce((s, r) => s + (r[k] || 0), 0);
  return {
    ok: rows.length > 0, why: plan.error || null, missing: [], rows,
    firstPeriod: rows.length ? rows[0].period : null, payoffPeriod: plan.endPeriod || null, aheadCount: ahead.length,
    interestToPay: sum(ahead, "interest"), principalToPay: sum(ahead, "principal"), paymentToPay: sum(ahead, "emi"), interestSinceSummary: sum(rows, "interest"),
    anchorDate: lp.anchor ? lp.anchor.asOfDate : null, rate: lp.rate, emi: lp.emi, warnings: plan.warnings || [],
  };
}
