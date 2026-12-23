/**
 * The loan account statement reader (V5_SCOPE.md 13 step 9, backlog 697; design 693, DATA_MODEL.md 3.9).
 *
 * A loan account statement is the lender's record of what it received on one loan over a period: the EMIs (and any other receipts) with the date each
 * was accounted, the date it took effect (the day the money left the bank), a document number and the pay mode. It is OPTIONAL evidence and never an anchor:
 * a statement of this kind prints no outstanding, no running balance and no principal and interest split. What it gives that the summary does not:
 *   - the loan account number and every borrower, once;
 *   - the span it covers (a real span, so it is coverage);
 *   - which debits the lender received, to tie them to the person's own bank debits.
 * The checks that remain are arithmetic on the page: the lines add up to "received", and "receivable" is a whole number of EMIs.
 *
 * Any lender: nothing here knows a lender's name or layout. The postal address, email and mobile number are not asked for and never kept.
 * Pure: no network, no storage, no React. Nothing is saved here; the person checks what was read first.
 */

import { parseLoanDate } from "./loanSchedule.js";

const NULLABLE_STRING = { type: "STRING", nullable: true };
const NULLABLE_NUMBER = { type: "NUMBER", nullable: true };

export const LOAN_STATEMENT_SCHEMA = {
  type: "OBJECT",
  properties: {
    lender: { ...NULLABLE_STRING, description: "The bank or lender, as printed. Null if not printed." },
    loanType: { ...NULLABLE_STRING, description: "The loan type as printed (for example Resident Plot Purchase Loan, Home Loan). Null if not printed." },
    loanAccountNumber: { ...NULLABLE_STRING, description: "The loan account number exactly as printed, masked or not. Null if not printed; never made up." },
    borrowers: { type: "ARRAY", items: { type: "STRING" }, description: "Every borrower name as printed under the borrowers heading, co-borrowers included, without any identification number. Empty if none printed." },
    statementDate: { ...NULLABLE_STRING, description: "The date the statement was produced, from the top of the page. YYYY-MM-DD. Null if not printed; never today's date." },
    periodFrom: { ...NULLABLE_STRING, description: "The first day of the period the statement covers, from a heading such as 'for the period 01-APR-26 to 05-DEC-26'. YYYY-MM-DD. Null if not printed." },
    periodTo: { ...NULLABLE_STRING, description: "The last day of that period. YYYY-MM-DD. Null if not printed." },
    loanAmount: { ...NULLABLE_NUMBER, description: "The loan amount as printed. Null if not printed." },
    disbursedToDate: { ...NULLABLE_NUMBER, description: "The disbursement up to date, as printed. Null if not printed." },
    ratePercent: { ...NULLABLE_NUMBER, description: "The rate of interest per year as printed (7.65 for 07.65 per cent). Null if not printed." },
    emiAmount: { ...NULLABLE_NUMBER, description: "The current EMI amount as printed. Null if not printed." },
    openingEmi: { ...NULLABLE_NUMBER, description: "The opening balance in the EMI column of the table 'During the year'. Amounts in brackets are negative (an advance paid): return (157269) as -157269. Null if not printed." },
    receivableEmi: { ...NULLABLE_NUMBER, description: "The Receivable figure in the EMI column of that table. Null if not printed." },
    receivedEmi: { ...NULLABLE_NUMBER, description: "The Received figure in the EMI column of that table. Null if not printed." },
    otherReceived: { ...NULLABLE_NUMBER, description: "The total of 'receipts other than EMI and PMI' for the year, as printed (0 if printed as 0). Null if not printed." },
    principalPaid: { ...NULLABLE_NUMBER, description: "The total PRINCIPAL repaid so far or for the period, only if the statement prints it as a figure (for example 'principal repaid' or 'principal paid'). Null if not printed; never added up from the rows." },
    interestPaid: { ...NULLABLE_NUMBER, description: "The total INTEREST paid so far or for the period, only if the statement prints it as a figure (for example 'interest paid' or 'interest charged and received'). Null if not printed; never added up from the rows." },
    totalsFrom: { ...NULLABLE_STRING, description: "The first day that the printed principal and interest paid totals cover, YYYY-MM-DD. Null if the statement does not say (then they are taken as covering the statement's own period)." },
    totalsTo: { ...NULLABLE_STRING, description: "The last day those totals cover, YYYY-MM-DD. Null if not stated." },
    lines: {
      type: "ARRAY",
      description: "Every row of the transactions table, in the order printed, none left out and none added.",
      items: {
        type: "OBJECT",
        properties: {
          accountedOn: { ...NULLABLE_STRING, description: "The accounting date of the row ('Acc Dt'). YYYY-MM-DD." },
          effectiveOn: { ...NULLABLE_STRING, description: "The effective date of the row ('Eff Dt'), the day the payment took effect. YYYY-MM-DD." },
          docNo: { ...NULLABLE_STRING, description: "The document or receipt number, as printed." },
          mode: { ...NULLABLE_STRING, description: "The pay mode code as printed (for example A for ACH mandate)." },
          description: { ...NULLABLE_STRING, description: "The description as printed (for example E M I)." },
          amount: { ...NULLABLE_NUMBER, description: "The amount of the row." },
          bounceReason: { ...NULLABLE_STRING, description: "The bounce reason if one is printed on the row, else null." },
        },
      },
    },
    currency: { ...NULLABLE_STRING, description: "The currency exactly as printed ('All amounts in Rupees' is INR). Do not convert. Null if not printed." },
    evidence: { type: "STRING", description: "One short sentence naming the words on the page that tell you what this is." },
  },
  required: ["evidence", "lines"],
};

export const LOAN_STATEMENT_PROMPT = [
  "You are looking at a loan account statement: a lender's statement of account for one loan over a period, listing the payments (EMIs and others) it received.",
  "Find: the lender; the loan type; the loan account number; every borrower name (co-borrowers too, without any identification number); the date the statement is produced;",
  "the period it covers; the loan amount; the disbursement up to date; the rate of interest; the current EMI; the opening balance, receivable and received in the EMI column of the table 'During the year';",
  "the total of receipts other than EMI; the principal repaid and the interest paid if the statement prints them as totals, with the dates they cover; and every row of the transactions table with its accounting date, effective date, document number, pay mode, description and amount.",
  "Rules: read only what is printed. Never compute, estimate or fill in a figure or a row, and never add a row that is not printed. Amounts in brackets are negative.",
  "Dates as YYYY-MM-DD as printed, never today's date; a two-digit year such as 26 is 2026. Amounts as plain numbers with no currency symbol or separators (1,57,269 is 157269).",
  "Do not return a postal address, an email address, a mobile number or an identification number. Say in one short sentence which words on the page decided what this is.",
].join("\n");

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const pos = (v) => (num(v) !== null && v > 0 ? v : null);
const nonNeg = (v) => (num(v) !== null && v >= 0 ? v : null); // a printed total of 0 is a real figure
const day = (v) => parseLoanDate(v) || null;
const clean = (s) => (typeof s === "string" && s.trim() ? s.trim() : null);
const isRupee = (c) => !c || /^(inr|rs\.?|rupees?|₹)$/i.test(String(c).trim());
const money = (n) => "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));

/** What a row is, from its words: "emi" (E M I, EMI, instalment), "pemi" (pre-EMI), or "other" (any other receipt, which may be a part-payment or a charge). */
export function lineKind(description) {
  const s = String(description || "").toUpperCase().replace(/[\s.\-_]/g, "");
  if (/PRE?EMI|PEMI|PMI/.test(s)) return "pemi";
  if (/EMI|INSTAL|INSTALL|EQUATED/.test(s)) return "emi";
  return "other";
}

/**
 * @param raw  what the model returned (LOAN_STATEMENT_SCHEMA)
 * @returns the statement's fields, the cleaned rows, the checks and the notes the person must see.
 *   lines: [{ index, accountedOn, effectiveOn, docNo, mode, description, kind, amount, bounced }] in the order printed (rows with no usable amount or date are left out and counted in `dropped`)
 *   checks: { emiLinesTotal, receivedMatches (true/false/null), receivableEmis (a whole number of EMIs, or null), receivableWhole (true/false/null) }
 */
export function loanStatementFields(raw) {
  const r = raw || {};
  const foreign = !isRupee(r.currency);
  const notes = [];
  if (foreign) notes.push("This statement is in " + String(r.currency).trim() + ". No amount was used.");
  const periodFrom = day(r.periodFrom), periodTo = day(r.periodTo), statementDate = day(r.statementDate);
  let dropped = 0;
  const lines = [];
  (Array.isArray(r.lines) ? r.lines : []).forEach((l) => {
    const amount = foreign ? null : pos(l && l.amount), effectiveOn = day(l && l.effectiveOn), accountedOn = day(l && l.accountedOn);
    if (amount === null || (!effectiveOn && !accountedOn)) { dropped++; return; }
    lines.push({ index: lines.length, accountedOn, effectiveOn: effectiveOn || accountedOn, docNo: clean(l.docNo), mode: clean(l.mode), description: clean(l.description), kind: lineKind(l.description), amount, bounced: !!clean(l.bounceReason) });
  });
  if (dropped) notes.push(dropped + " row" + (dropped === 1 ? "" : "s") + " of the table could not be read (no amount or no date) and " + (dropped === 1 ? "was" : "were") + " left out.");
  const bounced = lines.filter((l) => l.bounced);
  if (bounced.length) notes.push(bounced.length + " row" + (bounced.length === 1 ? " shows" : "s show") + " a bounce reason: " + (bounced.length === 1 ? "that payment was" : "those payments were") + " not received and " + (bounced.length === 1 ? "is" : "are") + " not used to tie a debit.");
  if (!periodFrom || !periodTo) notes.push("The period this statement covers was not read, so it cannot be recorded as coverage.");
  else if (periodTo < periodFrom) notes.push("The period read ends before it starts, so it cannot be recorded as coverage.");

  const received = lines.filter((l) => !l.bounced && l.kind !== "other");
  const emiLinesTotal = Math.round(received.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  const receivedEmi = foreign ? null : num(r.receivedEmi), receivableEmi = foreign ? null : num(r.receivableEmi), emi = foreign ? null : pos(r.emiAmount);
  const receivedMatches = receivedEmi === null ? null : Math.abs(receivedEmi - emiLinesTotal) <= 1;
  if (receivedMatches === false) notes.push("The rows add up to " + money(emiLinesTotal) + " but the statement says " + money(receivedEmi) + " was received: a row may be missing, or the page may be cut off.");
  const receivableEmis = receivableEmi !== null && emi !== null && receivableEmi > 0 ? Math.round((receivableEmi / emi) * 1000) / 1000 : null;
  const receivableWhole = receivableEmis === null ? null : Math.abs(receivableEmis - Math.round(receivableEmis)) < 0.01;
  const others = lines.filter((l) => l.kind === "other" && !l.bounced);
  if (others.length) notes.push(others.length + " receipt" + (others.length === 1 ? "" : "s") + " other than an EMI (" + others.map((l) => money(l.amount) + " on " + l.effectiveOn).join(", ") + ") " + (others.length === 1 ? "is" : "are") + " on this statement: kept with it, not used to change the plan.");

  return {
    lender: clean(r.lender), loanType: clean(r.loanType), loanAccountNumber: clean(r.loanAccountNumber),
    borrowers: Array.isArray(r.borrowers) ? r.borrowers.map(clean).filter(Boolean) : [],
    statementDate, periodFrom: periodFrom && periodTo && periodTo >= periodFrom ? periodFrom : null, periodTo: periodFrom && periodTo && periodTo >= periodFrom ? periodTo : null,
    loanAmount: foreign ? null : pos(r.loanAmount), disbursedToDate: foreign ? null : pos(r.disbursedToDate),
    ratePercent: num(r.ratePercent) !== null && r.ratePercent > 0 && r.ratePercent <= 100 ? r.ratePercent : null,
    emi, openingEmi: foreign ? null : num(r.openingEmi), receivableEmi, receivedEmi, otherReceived: foreign ? null : num(r.otherReceived),
    // 721 (9 Dec, decided): the lender's own printed totals of principal repaid and interest paid, kept as printed and never worked out from the rows. The dates they cover are only kept when both are read.
    principalPaid: foreign ? null : nonNeg(r.principalPaid), interestPaid: foreign ? null : nonNeg(r.interestPaid),
    totalsFrom: day(r.totalsFrom) && day(r.totalsTo) && day(r.totalsTo) >= day(r.totalsFrom) ? day(r.totalsFrom) : null, totalsTo: day(r.totalsFrom) && day(r.totalsTo) && day(r.totalsTo) >= day(r.totalsFrom) ? day(r.totalsTo) : null,
    lines, dropped,
    checks: { emiLinesTotal, receivedMatches, receivableEmis, receivableWhole },
    notes,
  };
}
