/**
 * The loan account summary reader (V5_SCOPE.md 13 step 1, backlog 693, 694; DATA_MODEL.md 3.9, design 5 Dec).
 *
 * A loan account summary is the lender's own page: the loan's terms and totals as of a date. It is the main loan document, and each
 * one is an anchor. The prompt and the schema are here, and `loanSummaryFields` turns what the model returned into the anchor's fields.
 * The model reads only what is printed. The one figure worked out here is the outstanding, when the page prints none: the amount
 * disbursed less the principal recovered, marked derived, until the person confirms or types it.
 *
 * Any lender: nothing here knows a lender's name or layout. Two rates are kept apart (the current rate at the top of a page and
 * the rate as of the summary date differ after a reset), and the annualised percentage rate (which carries charges) is kept apart
 * from both and never used in a schedule. Email, mobile and postal address are not asked for and never kept.
 *
 * Pure: no network, no storage, no React. Nothing is saved here; the person checks the fields on the review step first.
 */

import { parseLoanDate } from "./loanSchedule.js";

export const LOAN_SUMMARY_RATE_TYPES = ["fixed", "floating"];

const NULLABLE_STRING = { type: "STRING", nullable: true };
const NULLABLE_NUMBER = { type: "NUMBER", nullable: true };

export const LOAN_SUMMARY_SCHEMA = {
  type: "OBJECT",
  properties: {
    lender: { ...NULLABLE_STRING, description: "The bank or lender, as printed. Null if not printed." },
    loanType: { ...NULLABLE_STRING, description: "The loan type as printed (for example Home Loan, Plot Purchase Loan, Personal Loan). Null if not printed." },
    loanAccountNumber: { ...NULLABLE_STRING, description: "The loan account number exactly as printed, masked or not. Null if the page does not print one; never made up." },
    borrowers: { type: "ARRAY", items: { type: "STRING" }, description: "Every borrower name as printed, with co-borrowers. Empty if none printed." },
    asOfDate: { ...NULLABLE_STRING, description: "The date the summary is as of, from a heading such as 'Loan Summary (as of 30-SEP-2026)'. YYYY-MM-DD. Null if not printed; never today's date." },
    loanAmount: { ...NULLABLE_NUMBER, description: "The loan amount as printed (sanctioned or disbursed, whichever the page calls the loan amount). Null if not printed." },
    outstandingPrincipal: { ...NULLABLE_NUMBER, description: "The outstanding principal or balance as printed. Null if the page prints none; never worked out from other figures." },
    principalRecovered: { ...NULLABLE_NUMBER, description: "The principal amount recovered (repaid) so far, as printed. Null if not printed." },
    interestRecovered: { ...NULLABLE_NUMBER, description: "The interest amount recovered (paid) so far, as printed. Null if not printed." },
    currentRatePercent: { ...NULLABLE_NUMBER, description: "The 'current rate of interest' per year, where the page shows one near the top (7.65 for 7.65 per cent). Null if not printed." },
    rateAsOfSummaryPercent: { ...NULLABLE_NUMBER, description: "The interest rate per year shown inside the loan summary block as of its date, where that is a separate figure from the current rate. Null if there is only one rate." },
    aprPercent: { ...NULLABLE_NUMBER, description: "The annualised percentage rate (APR), which includes charges, if printed. Not an interest rate; report it separately. Null if not printed." },
    rateType: { type: "STRING", nullable: true, enum: LOAN_SUMMARY_RATE_TYPES, description: "'floating' or 'fixed' as printed. Null if not printed." },
    emiAmount: { ...NULLABLE_NUMBER, description: "The current EMI amount as printed. Null if not printed." },
    nextEmiAmount: { ...NULLABLE_NUMBER, description: "The amount of the next EMI due, where printed separately. Null if not printed." },
    nextEmiDueDate: { ...NULLABLE_STRING, description: "The date the next EMI is due, YYYY-MM-DD. Null if not printed." },
    preEmiDue: { ...NULLABLE_NUMBER, description: "Pre-EMI or EMI amount due now, if printed (0 if printed as 0). Null if not printed." },
    originalTermMonths: { ...NULLABLE_NUMBER, description: "The original loan tenure in months, as printed. Null if not printed." },
    remainingMonths: { ...NULLABLE_NUMBER, description: "The balance tenure: the number of EMIs or months left, as printed. Null if not printed." },
    endDate: { ...NULLABLE_STRING, description: "The installment end date or loan end date, YYYY-MM-DD, as printed. Null if not printed." },
    firstDisbursementDate: { ...NULLABLE_STRING, description: "The first disbursement date, YYYY-MM-DD. Null if not printed." },
    firstEmiDate: { ...NULLABLE_STRING, description: "The installment start date or first EMI date, YYYY-MM-DD. Null if not printed." },
    currency: { ...NULLABLE_STRING, description: "The currency exactly as printed (INR, a symbol). Do not convert. Null if not printed." },
    evidence: { type: "STRING", description: "One short sentence naming the words on the page that tell you what this is." },
  },
  required: ["evidence"],
};

export const LOAN_SUMMARY_PROMPT = [
  "You are looking at a loan account summary: a lender's page (a portal screen, a photo or a screenshot) that shows one loan's terms and totals as of a date.",
  "Find: the lender; the loan type; the loan account number if the page prints one; every borrower name; the date the summary is as of (from a heading like 'Loan Summary (as of ...)');",
  "the loan amount; the outstanding principal if printed; the principal amount recovered and the interest amount recovered; the current rate of interest and, separately, the interest rate shown in the summary block as of its date;",
  "the annualised percentage rate (APR) if printed; the interest rate type (fixed or floating); the current EMI amount; the next EMI due and its date; any pre-EMI or EMI amount due;",
  "the original tenure in months; the balance tenure (months or EMIs left); the installment end date; the first disbursement date; and the installment start date.",
  "Rules: read only what is printed. Never compute, estimate or fill in a figure, even when two figures would let you work out a third. If the outstanding principal is not printed, return null for it.",
  "Two different rates can appear on one page; return each in its own field and never merge them. The APR is not an interest rate: return it only in its own field.",
  "Dates as YYYY-MM-DD as printed, never today's date. Amounts as plain numbers with no currency symbol or separators (1,57,269 is 157269). Give the currency exactly as printed and do not convert it.",
  "Do not return an email address, a mobile number or a postal address. Say in one short sentence which words on the page decided what this is.",
].join("\n");

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const pos = (v) => (num(v) !== null && v > 0 ? v : null);
const rate = (v) => (num(v) !== null && v > 0 && v <= 100 ? v : null);
const whole = (v) => (num(v) !== null && v > 0 && Number.isInteger(v) ? v : null);
const day = (v) => parseLoanDate(v) || null;
const isRupee = (c) => !c || /^(inr|rs\.?|rupees?|₹)$/i.test(String(c).trim());
const clean = (s) => (typeof s === "string" && s.trim() ? s.trim() : null);

/**
 * @param raw  what the model returned (LOAN_SUMMARY_SCHEMA)
 * @returns the anchor's fields. `outstanding` is `{ value, state }` where state is "printed" or "derived" and is null when it cannot be known;
 *          `notes` lists anything the person must see on the review step (a derived outstanding, two rates that differ, an amount in another currency).
 */
export function loanSummaryFields(raw) {
  const r = raw || {};
  const foreign = !isRupee(r.currency);
  const money = (v) => (foreign ? null : pos(v));
  const notes = [];
  if (foreign) notes.push("This summary is in " + String(r.currency).trim() + ". No amount was entered; give the figures in rupees yourself.");

  const loanAmount = money(r.loanAmount);
  const principalRecovered = foreign ? null : num(r.principalRecovered) !== null && r.principalRecovered >= 0 ? r.principalRecovered : null;
  const interestRecovered = foreign ? null : num(r.interestRecovered) !== null && r.interestRecovered >= 0 ? r.interestRecovered : null;
  const printed = money(r.outstandingPrincipal);

  // The outstanding: the printed figure, else the loan amount less the principal recovered, marked derived. Never worked out when the
  // recovered figure is missing or larger than the loan amount.
  let outstanding = { value: null, state: null };
  if (printed !== null) outstanding = { value: printed, state: "printed" };
  else if (loanAmount !== null && principalRecovered !== null && principalRecovered < loanAmount) {
    outstanding = { value: Math.round((loanAmount - principalRecovered) * 100) / 100, state: "derived" };
    notes.push("The page prints no outstanding. It is worked out as the loan amount less the principal recovered, so confirm it or type the figure on your lender's page.");
  }

  const currentRate = rate(r.currentRatePercent);
  const rateAsOfSummary = rate(r.rateAsOfSummaryPercent);
  if (currentRate !== null && rateAsOfSummary !== null && currentRate !== rateAsOfSummary) {
    notes.push("Two rates are printed: " + currentRate + "% now and " + rateAsOfSummary + "% in the summary as of its date. The rate may have changed after that date.");
  }

  const asOfDate = day(r.asOfDate);
  if (!asOfDate) notes.push("The date this summary is as of was not read. Enter it; the figures cannot be placed in time without it.");

  return {
    lender: clean(r.lender),
    loanType: clean(r.loanType),
    loanAccountNumber: clean(r.loanAccountNumber),
    borrowers: Array.isArray(r.borrowers) ? r.borrowers.map(clean).filter(Boolean) : [],
    asOfDate,
    loanAmount,
    outstanding,
    principalRecovered, interestRecovered,
    currentRate, rateAsOfSummary,
    apr: rate(r.aprPercent), // a cost figure with charges in it: shown, never used in a plan
    rateType: LOAN_SUMMARY_RATE_TYPES.includes(r.rateType) ? r.rateType : null,
    emi: money(r.emiAmount),
    nextEmiAmount: money(r.nextEmiAmount), nextEmiDueDate: day(r.nextEmiDueDate),
    preEmiDue: foreign ? null : num(r.preEmiDue) !== null && r.preEmiDue >= 0 ? r.preEmiDue : null,
    originalTermMonths: whole(r.originalTermMonths), remainingMonths: whole(r.remainingMonths),
    endDate: day(r.endDate), firstDisbursementDate: day(r.firstDisbursementDate), firstEmiDate: day(r.firstEmiDate),
    notes,
  };
}
