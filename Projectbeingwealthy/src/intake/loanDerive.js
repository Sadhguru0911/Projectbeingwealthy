/**
 * Derive by plain arithmetic only, for a loan account summary that lacks a key term (backlog 719, narrowed by 731 step 1, decided 8 Dec).
 *
 * The person's rule: arithmetic is derived, modelling is asked. What this code fills in:
 *   - the EMI, from the next EMI amount the same page prints (a printed figure, not a calculation);
 *   - the months left, counted from the as-of date to the printed end date (loanCompleteness does that; here it only counts as present).
 * The outstanding that the summary reader works out as the loan amount less the principal recovered counts as present too.
 * What it never does any more: solve the rate, the EMI, the months or the outstanding from the other three with the annuity formula. A small rounding in
 * the printed figures would give a rate or a balance that looks exact and is not, and every later interest figure would follow it. When a required
 * term (outstanding, rate or EMI) is missing the caller asks for the document that prints it and says which figure is missing and why it is not guessed.
 * The formula stays as a check only: when all four terms are present and the outstanding was derived, they must agree (checkAnchorConsistency).
 *
 * Pure: no network, no storage, no React.
 */
import { checkAnchorConsistency, monthsBetween } from "../model/loanPlan.js";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const LABEL = { outstanding: "outstanding principal", rate: "interest rate", emi: "EMI", remainingMonths: "months left" };

/**
 * @param fields  loanSummaryFields(...) output
 * @returns { fields, derived: [{ key, value, how }], cannot: null | { keys, why } }
 *   `fields` is a copy with the derived term filled in, `derivedTerms[key] = { how }`, and a note for the review step; unchanged when nothing is derived.
 */
export function deriveMissingTerms(fields) {
  const f = fields || {};
  const none = (cannot) => ({ fields: f, derived: [], cannot: cannot || null });
  if (!isDay(f.asOfDate)) return none(null); // the date cannot be derived; the review step already says so

  const P = f.outstanding && num(f.outstanding.value) > 0 ? f.outstanding.value : null;
  const rate = num(f.rateAsOfSummary) > 0 ? f.rateAsOfSummary : num(f.currentRate) > 0 ? f.currentRate : null;
  let emi = num(f.emi) > 0 ? f.emi : null;
  let months = num(f.remainingMonths) > 0 ? f.remainingMonths : null;
  if (months === null && isDay(f.endDate)) { const n = monthsBetween(f.asOfDate.slice(0, 7), f.endDate.slice(0, 7)); if (n > 0) months = n; }

  // The one thing taken from the page rather than the EMI line: the next EMI amount it prints.
  let emiFromNext = false;
  if (emi === null && num(f.nextEmiAmount) > 0) { emi = f.nextEmiAmount; emiFromNext = true; }

  // The required terms are the ones the plan cannot do without; months left is not (the plan clears the balance by the EMI).
  const required = { outstanding: P, rate, emi };
  const missing = Object.keys(required).filter((k) => required[k] === null);
  if (missing.length) {
    const lead = missing.length > 1 ? "More than one key term is missing (" + missing.map((k) => LABEL[k]).join(", ") + "). I do not work them out from the other figures, because a small rounding in those would give figures that look exact and are not"
      : "The " + LABEL[missing[0]] + " is not printed on this page. I do not work it out from the other figures, because a small rounding in those would give a figure that looks exact and is not";
    return none({ keys: missing, why: lead });
  }

  // A derived outstanding (loan amount less principal recovered) is cross-checked against the other three when they are all present.
  let out = f;
  if (f.outstanding.state === "derived" && months !== null) {
    const c = checkAnchorConsistency({ outstanding: P, rate, emi, remainingMonths: months });
    if (c.ok === false) {
      const note = "The figures on this page do not agree with one another: the outstanding worked out from the loan amount and the principal repaid would not be cleared by this EMI at this rate in the months left. One figure may be misread; if so, say it is wrong and I will read the page again.";
      out = { ...f, notes: (f.notes || []).concat(note) };
    }
  }
  if (!emiFromNext) return { fields: out, derived: [], cannot: null };
  const how = "taken from the next EMI amount the page prints";
  return {
    fields: { ...out, emi, derivedTerms: { ...(f.derivedTerms || {}), emi: { how } }, notes: (out.notes || []).concat("The page does not print the EMI line. The EMI is " + how + ".") },
    derived: [{ key: "emi", value: emi, how }], cannot: null,
  };
}
