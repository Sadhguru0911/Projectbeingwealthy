/**
 * When the app asks for a newer loan summary (731 step 6, 8 Dec). The loan summary is the only thing that sets a loan's rate, EMI, tenure and interest, so whenever something
 * else disagrees with it, the app does not change the plan: it says what disagrees and asks for a newer summary. Derived on read, never stored.
 *
 * The reasons: (1) the bank debits leave on another day than the summary's due date (loanDue.js); (2) the EMI debits are not the summary's EMI (loanDue.js emiChangeOf);
 * (3) a lender's statement printed after the summary shows another rate or EMI (laterDocDisagrees, below); (4) a part-payment is counted provisionally.
 *
 * Pure: the model store, the transactions and the schedules come in as arguments.
 */
import { loanAnchor, loansWithAnchor } from "../model/selectors.js";
import { loanStatementsOf } from "../model/loanStatementCommit.js";
import { dueInfo } from "./loanDue.js";
import { loanSchedule } from "./loanEmiMatch.js";

export const RATE_TOLERANCE = 0.005; // percentage points, the drift check's own
export const EMI_TOLERANCE = 5;

/** The newest lender statement printed after the loan's summary whose rate or EMI differs from the summary's: { docDate, asOfDate, rateDiffers: {stated, summary}|null, emiDiffers: {stated, summary}|null } or null. */
export function laterDocDisagrees(store, accountId) {
  const an = loanAnchor(store, accountId);
  if (!an) return null;
  const t = an.terms || {};
  const docs = loanStatementsOf(store, accountId).filter((d) => (d.statementDate || d.periodTo || "") > an.asOfDate && (typeof d.ratePercent === "number" || typeof d.emi === "number"));
  const d = docs[0];
  if (!d) return null;
  const rateDiffers = typeof d.ratePercent === "number" && typeof t.currentRate === "number" && Math.abs(d.ratePercent - t.currentRate) > RATE_TOLERANCE ? { stated: d.ratePercent, summary: t.currentRate } : null;
  const emiDiffers = typeof d.emi === "number" && typeof t.currentEmi === "number" && Math.abs(d.emi - t.currentEmi) > EMI_TOLERANCE ? { stated: d.emi, summary: t.currentEmi } : null;
  if (!rateDiffers && !emiDiffers) return null;
  return { docDate: d.statementDate || d.periodTo, asOfDate: an.asOfDate, rateDiffers, emiDiffers };
}

const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");

/** The sentence for a disagreeing statement, for the Debt screen. */
export function laterDocWords(x) {
  if (!x) return "";
  const bits = [];
  if (x.rateDiffers) bits.push(`a rate of ${x.rateDiffers.stated}%, the loan summary of ${x.asOfDate} showed ${x.rateDiffers.summary}%`);
  if (x.emiDiffers) bits.push(`an EMI of ${inr(x.emiDiffers.stated)}, the loan summary showed ${inr(x.emiDiffers.summary)}`);
  const keep = [x.rateDiffers ? `${x.rateDiffers.summary}%` : null, x.emiDiffers ? inr(x.emiDiffers.summary) : null].filter(Boolean).join(" and ");
  return `Your lender's statement of ${x.docDate} shows ${bits.join("; ")}. A statement does not change your plan, so the plan keeps ${keep} until a newer loan summary arrives. Please share one: it is the only document that sets the rate and the EMI.`;
}

/**
 * The loans that need a newer loan summary, with why: [{ accountId, reasons: [{ id, text }] }], each reason a short phrase for Home's one line.
 * deps: { store, transactions, schedules (the tie schedules), today }
 */
export function newerSummaryAsks({ store, transactions, schedules, today } = {}) {
  const out = [];
  [...loansWithAnchor(store)].sort().forEach((accountId) => {
    const an = loanAnchor(store, accountId, today);
    if (!an) return;
    const reasons = [];
    const mine = (schedules || []).filter((s) => s && s.accountId === accountId);
    const rows = mine.length ? Object.values(loanSchedule(mine).rows) : [];
    const info = dueInfo({ rows, transactions, accountId, anchor: an });
    if (info.askNewerSummary) reasons.push({ id: "due-day", text: "the EMI leaves on a different day than the summary's due date" });
    if (info.emiChange) reasons.push({ id: "emi", text: "the EMI debits are not the summary's EMI" });
    const doc = laterDocDisagrees(store, accountId);
    if (doc) reasons.push({ id: "statement", text: "a lender's statement shows another " + [doc.rateDiffers ? "rate" : null, doc.emiDiffers ? "EMI" : null].filter(Boolean).join(" and ") });
    if (reasons.length) out.push({ accountId, reasons });
  });
  return out;
}
