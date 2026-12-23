/**
 * The principal and interest repaid before a loan summary, when the summary does not print them (backlog 720; the person's rule of 6 Dec: derive
 * first, ask only when it cannot be derived with confidence).
 *
 *  - Principal repaid = the loan amount less the outstanding at the summary date. Used only when the loan was fully disbursed and in its EMI phase
 *    (no pre-EMI amount due and the first EMI date is on or before the summary date); with staged disbursement the loan amount overstates what was paid.
 *  - Interest paid = only what the lender printed. The estimate from the bank debits was removed (731 step 7, 8 Dec): it assumed every payment came from this bank and
 *    none was a part-payment, which the app cannot know.
 *
 * The principal is a labelled fallback; a figure the summary printed is never replaced. Pure: it reads and writes nothing.
 *
 * @param anchor        loanAnchor(...) of the loan: { asOfDate, outstanding, principalRecovered, interestRecovered, terms }
 * @param transactions  the person's rows
 * @param accountId     the loan
 * @returns { needed, principal: { value, how } | null, interest: { value, how } | null, why: { principal, interest }, add: { principal, interest } }
 *   add: what to put on top of the plan's own totals (0 where the summary printed the figure or nothing could be derived)
 */
const monthOf = (d) => String(d).slice(0, 7);
const monthIndex = (ym) => { const [y, m] = ym.split("-").map(Number); return y * 12 + m - 1; };
const day = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export function pastFiguresOf({ anchor, transactions, accountId } = {}) {
  const none = { needed: false, principal: null, interest: null, why: {}, add: { principal: 0, interest: 0 } };
  if (!anchor || !day(anchor.asOfDate)) return none;
  const printedP = typeof anchor.principalRecovered === "number", printedI = typeof anchor.interestRecovered === "number";
  if (printedP && printedI) return none;
  const t = anchor.terms || {};
  const out = { needed: true, principal: null, interest: null, why: {}, add: { principal: 0, interest: 0 } };

  // Principal
  let principal = printedP ? anchor.principalRecovered : null;
  if (!printedP) {
    const amt = typeof t.sanctionedAmount === "number" ? t.sanctionedAmount : null;
    const first = day(t.firstEmiDate);
    if (!(amt > 0) || !(anchor.outstanding >= 0)) out.why.principal = "the summary does not print the loan amount";
    else if (amt <= anchor.outstanding) out.why.principal = "the loan amount is not above the outstanding";
    else if (typeof t.preEmiDue === "number" && t.preEmiDue > 0) out.why.principal = "the loan was still in its pre-EMI stage, so the loan amount may not all have been paid out";
    else if (!first || first > anchor.asOfDate) out.why.principal = "the first EMI date is not known to be before the summary";
    else {
      principal = Math.round((amt - anchor.outstanding) * 100) / 100;
      out.principal = { value: principal, how: "the loan amount less the outstanding at the summary date (the total repaid to date, used because the summary does not print the principal repaid)" };
      out.add.principal = principal;
    }
  }

  // Interest: only what the lender printed. It is never estimated from the bank debits (731 step 7, 8 Dec: a debit total less the principal rests on every payment having
  // been made from this bank and none of it a part-payment, which the app cannot know).
  if (!printedI) out.why.interest = "your lender's loan summary does not print the interest paid, and it is not estimated from your bank debits";
  return out;
}

/** The note under a loan's stats, in words. Null when the summary printed both figures. */
export function pastFiguresNote(past, asOfDateWords) {
  if (!past || !past.needed) return null;
  const parts = [];
  if (past.principal) parts.push("principal repaid as " + past.principal.how);
  if (past.interest) parts.push("interest paid as " + past.interest.how);
  const missing = [past.why && past.why.principal && !past.principal ? "principal repaid" : null, past.why && past.why.interest && !past.interest ? "interest paid" : null].filter(Boolean);
  let text = "";
  if (parts.length) text += "Before the summary of " + asOfDateWords + ", " + parts.join("; ") + ". This is worked out, not printed by your lender. ";
  if (missing.length) {
    const reasons = [past.why.principal && !past.principal ? past.why.principal : null, past.why.interest && !past.interest ? past.why.interest : null].filter(Boolean);
    text += "The " + missing.join(" and ") + " before that date " + (missing.length === 1 ? "is" : "are") + " not counted: " + reasons.join("; ") + ". If your lender's loan account summary prints them, share the latest one above and the totals will be exact.";
  }
  return text.trim();
}
