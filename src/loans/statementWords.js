/**
 * What a loan account statement does against the person's own bank debits, in words for the review step (V5_SCOPE.md 13 step 9, backlog 697).
 * Pure: it reads the statement's rows and the person's rows and writes nothing; the host applies the ties after the person confirms.
 */
import { matchStatementLines, statementTies } from "../inference/loanStatementTie.js";
import { monthName } from "../inference/loanEmiMatch.js";
import { sameIdentifier } from "../intake/accountIdentity.js";

const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

/**
 * @param fields  loanStatementFields(...)
 * @param transactions, schedules  the person's rows, and the schedules the ties read (saved ones plus the generated plan)
 * @param heldNumber  the loan account number the loan already holds, if any
 * @returns { words: [{ key, text, tone }], found, tied: [{ txnId, period }], noMonth, already, disagree, unlinked, unmatched, numberNote }
 */
export function statementEvidence({ fields, transactions, schedules, accountId, heldNumber } = {}) {
  const f = fields || {};
  const received = (f.lines || []).filter((l) => !l.bounced);
  const m = matchStatementLines({ lines: f.lines, transactions, accountId });
  const t = statementTies({ matched: m.matched, transactions, schedules, accountId });
  const words = [];
  words.push({ key: "found", text: m.matched.length + " of the " + plural(received.length, "payment", "payments") + " on the statement " + (m.matched.length === 1 ? "is" : "are") + " among your bank debits (same amount, on or within two days of the date it took effect).", tone: "plain" });
  if (t.tied.length) words.push({ key: "tied", text: plural(t.tied.length, "debit is", "debits are") + " tied to " + (t.tied.length === 1 ? "its month" : "their months") + " on confirming: " + t.tied.map((x) => monthName(x.period)).join(", ") + ".", tone: "plain" });
  if (t.already.length) words.push({ key: "already", text: plural(t.already.length, "was", "were") + " already tied.", tone: "plain" });
  if (t.noMonth.length) words.push({ key: "nomonth", text: plural(t.noMonth.length, "debit pays", "debits pay") + " for months before your first loan summary, so there is no month to tie " + (t.noMonth.length === 1 ? "it" : "them") + " to. " + (t.noMonth.length === 1 ? "It stays" : "They stay") + " as " + (t.noMonth.length === 1 ? "it is" : "they are") + ".", tone: "plain" });
  if (t.disagree.length) words.push({ key: "disagree", text: plural(t.disagree.length, "debit", "debits") + " you marked as not an EMI " + (t.disagree.length === 1 ? "is" : "are") + " listed on the statement as " + (t.disagree.length === 1 ? "an EMI the lender received" : "EMIs the lender received") + ". " + (t.disagree.length === 1 ? "It stays" : "They stay") + " as you marked " + (t.disagree.length === 1 ? "it" : "them") + "; you can change " + (t.disagree.length === 1 ? "it" : "them") + " from the debit's details.", tone: "warn" });
  if (m.unlinked.length) words.push({ key: "unlinked", text: plural(m.unlinked.length, "matching debit is", "matching debits are") + " not filed against this loan, so " + (m.unlinked.length === 1 ? "it is" : "they are") + " left as " + (m.unlinked.length === 1 ? "it is" : "they are") + ".", tone: "plain" });
  if (m.unmatched.length) words.push({ key: "unmatched", text: plural(m.unmatched.length, "payment on the statement has", "payments on the statement have") + " no matching debit among your bank statements (they may not cover " + (m.unmatched.length === 1 ? "that date" : "those dates") + ").", tone: "plain" });
  if (typeof f.principalPaid === "number" || typeof f.interestPaid === "number") words.push({ key: "totals", text: "The statement prints " + [typeof f.principalPaid === "number" ? "Rs " + Math.round(f.principalPaid).toLocaleString("en-IN") + " of principal repaid" : null, typeof f.interestPaid === "number" ? "Rs " + Math.round(f.interestPaid).toLocaleString("en-IN") + " of interest paid" : null].filter(Boolean).join(" and ") + ". On confirming they are shown on the Debt screen as the lender's own figures; the plan does not use them.", tone: "plain" });
  let numberNote = null;
  if (heldNumber && f.loanAccountNumber && sameIdentifier(heldNumber, f.loanAccountNumber) === false) numberNote = "This loan holds the number " + heldNumber + " and the statement prints " + f.loanAccountNumber + ". Nothing was changed: if the held number is wrong, correct it on the loan's details.";
  return { words, found: m.matched.length, tied: t.tied, noMonth: t.noMonth, already: t.already, disagree: t.disagree, unlinked: m.unlinked, unmatched: m.unmatched, numberNote };
}
