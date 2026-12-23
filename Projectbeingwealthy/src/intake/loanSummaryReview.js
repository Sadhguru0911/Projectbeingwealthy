/**
 * The review step for a loan account summary (V5_SCOPE.md 13 step 5, backlog 701, 705; decided 5 Dec by the person).
 *
 * Nothing about a loan is typed or edited. The reader returns what the page printed; the person confirms it, or rejects it with a reason. A reject
 * saves nothing. A rejected figure is read again (at most twice); after that, or at once where the same page cannot give what is wrong with it,
 * another version of the document is asked for, with the reason in plain words. The only thing the person picks is which loan the page belongs to.
 *
 * Pure: no network, no storage, no React.
 */

import { cleanIdentifier, sameIdentifier } from "./accountIdentity.js";

export const MAX_REREADS = 2;

/** The reasons a person can give for rejecting what was read. */
export const REJECT_REASONS = [
  { key: "figureWrong", label: "A figure is wrong" },
  { key: "wrongLoan", label: "This is a different loan" },
  { key: "cutOff", label: "The page is cut off" },
  { key: "old", label: "This page is old" },
];

const reasonOf = (key) => REJECT_REASONS.find((r) => r.key === key) || null;

/**
 * What to do after a reject.
 *  - figureWrong: read the page again, until it has been read again MAX_REREADS times; then ask for another version.
 *  - wrongLoan: nothing is read again (the figures are right, the loan is not); the person picks the loan again.
 *  - cutOff, old: the same page cannot give what it does not show, so another version is asked for at once.
 * @param reason  a key of REJECT_REASONS
 * @param rereads how many times the page has already been read again
 * @returns { action: "reread" | "pickLoan" | "anotherVersion", rereadsLeft?, words? }
 */
export function afterReject(reason, rereads) {
  const n = Number.isInteger(rereads) && rereads > 0 ? rereads : 0;
  if (reason === "wrongLoan") return { action: "pickLoan" };
  if (reason === "figureWrong") {
    if (n < MAX_REREADS) return { action: "reread", rereadsLeft: MAX_REREADS - n - 1 };
    return { action: "anotherVersion", words: anotherVersionWords(reason, n) };
  }
  if (reasonOf(reason)) return { action: "anotherVersion", words: anotherVersionWords(reason, n) };
  return { action: "anotherVersion", words: anotherVersionWords("figureWrong", n) };
}

/** The note added to the reader's prompt when a page is read again, so it looks at what the person said was wrong. */
export function rereadNote(reason) {
  if (reason === "figureWrong") return "A person checked your previous answer against the page and said at least one figure was wrong. Read the whole page again, digit by digit, in the column or box each figure sits in. Where you are not sure of a figure, return null for it instead of a guess.";
  return "";
}

/** What to ask the person for next, in plain words, with the reason they gave. */
export function anotherVersionWords(reason, rereads) {
  if (reason === "cutOff") return "You said the page is cut off. Please share the whole page, from its heading to its last line: the PDF downloaded from your lender's portal, or a screenshot of the full page.";
  if (reason === "old") return "You said this page is old. Please share the latest loan account summary from your lender's portal, with today's date or the most recent date it shows.";
  const times = Number.isInteger(rereads) && rereads > 0 ? "I read this page " + (rereads + 1) + " times and " : "";
  return times + "a figure still looks wrong to you. Please share another copy of the page: the PDF downloaded from your lender's portal reads more reliably than a photo or a screenshot.";
}

/**
 * Which loan does this summary belong to? Matched, never guessed:
 *  1. the loan account number it prints, against the number each loan holds (a masked number is compared by what it shows);
 *  2. else, where it prints no number, the loan type, a borrower and the loan amount against what an earlier summary of a loan gave, when exactly one loan fits.
 * Anything else is left to the person's pick, asked once.
 *
 * @param fields  the reader's fields (`loanSummaryFields`)
 * @param loans   [{ id, loanAccountNumber?, loanType?, borrowers?, sanctionedAmount? }]
 * @returns { accountId: string | null, how: "number" | "details" | null, candidates: string[] }
 */
export function matchLoanForSummary(fields, loans) {
  const list = Array.isArray(loans) ? loans : [];
  const f = fields || {};
  const printed = cleanIdentifier(f.loanAccountNumber);
  if (printed) {
    const hits = list.filter((l) => sameIdentifier(l.loanAccountNumber, printed) === true);
    if (hits.length === 1) return { accountId: hits[0].id, how: "number", candidates: [hits[0].id] };
    if (hits.length > 1) return { accountId: null, how: null, candidates: hits.map((l) => l.id) };
    // A printed number that matches no loan, where another loan holds a different number: it is another loan.
    const unnumbered = list.filter((l) => !cleanIdentifier(l.loanAccountNumber));
    return { accountId: null, how: null, candidates: unnumbered.map((l) => l.id) };
  }
  const norm = (s) => String(s || "").trim().toLowerCase();
  const nameKey = (s) => norm(s).replace(/^(mr|mrs|ms|dr|shri|smt)\.?\s+/, "").replace(/\s+/g, " ");
  const fb = (Array.isArray(f.borrowers) ? f.borrowers : []).map(nameKey).filter(Boolean);
  const fits = list.filter((l) => {
    if (!f.loanType || !f.loanAmount || !l.loanType || !l.sanctionedAmount) return false;
    if (norm(l.loanType) !== norm(f.loanType) || Number(l.sanctionedAmount) !== Number(f.loanAmount)) return false;
    const lb = (Array.isArray(l.borrowers) ? l.borrowers : []).map(nameKey).filter(Boolean);
    return fb.length > 0 && lb.length > 0 && fb.some((n) => lb.includes(n));
  });
  if (fits.length === 1) return { accountId: fits[0].id, how: "details", candidates: [fits[0].id] };
  return { accountId: null, how: null, candidates: list.map((l) => l.id) };
}

/**
 * What the review step commits once the person confirms: the anchor input of `addLoanAnchor`, from the reader's fields. Nothing is changed on the way:
 * a printed outstanding stays printed, a derived one the person confirmed becomes confirmed. Returns null when the page cannot anchor a loan.
 */
export function anchorInputFromSummary(fields, accountId) {
  const f = fields || {};
  if (!accountId || !f.asOfDate || !f.outstanding || f.outstanding.value == null || f.outstanding.state == null) return null;
  const terms = {
    sanctionedAmount: f.loanAmount, currentRate: f.currentRate, rateAsOfSummary: f.rateAsOfSummary, apr: f.apr, rateType: f.rateType || undefined,
    currentEmi: f.emi, nextEmiAmount: f.nextEmiAmount, nextEmiDueDate: f.nextEmiDueDate, preEmiDue: f.preEmiDue,
    originalTermMonths: f.originalTermMonths, remainingMonths: f.remainingMonths, endDate: f.endDate,
    firstDisbursementDate: f.firstDisbursementDate, firstEmiDate: f.firstEmiDate, loanType: f.loanType,
    borrowers: Array.isArray(f.borrowers) && f.borrowers.length ? f.borrowers : undefined, loanAccountNumber: cleanIdentifier(f.loanAccountNumber) || undefined,
  };
  Object.keys(terms).forEach((k) => { if (terms[k] === null || terms[k] === undefined) delete terms[k]; });
  return {
    accountId, asOfDate: f.asOfDate, outstanding: f.outstanding.value,
    state: f.outstanding.state === "derived" || (f.derivedTerms && Object.keys(f.derivedTerms).length) ? "confirmed" : "printed", // backlog 719: a term worked out from the others, once confirmed
    principalRecovered: f.principalRecovered, interestRecovered: f.interestRecovered, terms,
  };
}
