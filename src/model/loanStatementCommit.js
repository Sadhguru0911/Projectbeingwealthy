/**
 * Writing a confirmed loan account statement into the store (V5_SCOPE.md 13 step 9, backlog 697). One call: the document it came from and the span it covers are
 * written together, or nothing is. A statement is evidence, not an anchor: it changes no outstanding, no plan and no adjustment.
 * Pure: the clock and the id come in as arguments.
 */
import { addDocument, addCoverage } from "./store.js";

/** The statement documents of one loan, newest period first. */
export function loanStatementsOf(store, accountId) {
  return Object.values((store && store.documents) || {}).filter((d) => d && d.kind === "loanStatement" && d.accountId === accountId)
    .sort((a, b) => String(b.periodTo || "").localeCompare(String(a.periodTo || "")) || String(b.importedAtMs || "").localeCompare(String(a.importedAtMs || "")));
}

/**
 * @param store  the model store
 * @param input  { accountId, fields (loanStatementFields), fileName, documentId, today, nowMs, ties: { tied, noMonth, ... } }
 * @returns { ok, store, problems, documentId, coverage: boolean }
 */
export function commitLoanStatement(store, input) {
  const { accountId, fields, fileName, documentId, today, nowMs, matchedCount } = input || {};
  if (!accountId || !store.accounts || !store.accounts[accountId]) return { ok: false, store, problems: ["that loan is not in the app"], documentId: null };
  if (!fields) return { ok: false, store, problems: ["there is no statement to save"], documentId: null };
  const id = documentId || "loanstatement:" + accountId + ":" + (fields.periodTo || today);
  const doc = {
    id, accountId, kind: "loanStatement", fileName: fileName || undefined, importedAt: today, importedAtMs: nowMs,
    periodFrom: fields.periodFrom || undefined, periodTo: fields.periodTo || undefined, statementDate: fields.statementDate || undefined,
    borrowers: fields.borrowers && fields.borrowers.length ? fields.borrowers : undefined, loanAccountNumber: fields.loanAccountNumber || undefined,
    ratePercent: typeof fields.ratePercent === "number" ? fields.ratePercent : undefined, emi: typeof fields.emi === "number" ? fields.emi : undefined, // kept so a later disagreement with the summary can be shown (731 step 6); changes no plan
    principalPaid: typeof fields.principalPaid === "number" ? fields.principalPaid : undefined, interestPaid: typeof fields.interestPaid === "number" ? fields.interestPaid : undefined, // the lender's own printed totals (721), shown on the Debt screen; they feed no plan
    totalsFrom: fields.totalsFrom || undefined, totalsTo: fields.totalsTo || undefined,
    receiptCount: fields.lines ? fields.lines.filter((l) => !l.bounced).length : undefined, matchedCount: Number.isInteger(matchedCount) ? matchedCount : undefined,
  };
  Object.keys(doc).forEach((k) => doc[k] === undefined && delete doc[k]);
  const d = addDocument(store, doc);
  if (d.problems.length) return { ok: false, store, problems: d.problems, documentId: null };
  let st = d.store, coverage = false;
  // The span it covers is coverage: the lender's own record of what it received between those two days.
  if (fields.periodFrom && fields.periodTo) {
    const c = addCoverage(st, { accountId, basis: "observed", claimedFrom: fields.periodFrom, claimedTo: fields.periodTo, statementDate: fields.statementDate || undefined, spanSource: "claimed" }, { documentId: id });
    if (c.problems.length) return { ok: false, store, problems: c.problems, documentId: null };
    st = c.store; coverage = true;
  }
  return { ok: true, store: st, problems: [], documentId: id, coverage };
}

/** The newest lender statement of a loan that printed its own principal repaid and/or interest paid totals (721): { principalPaid, interestPaid, from, to, docDate } or null.
 *  `from` and `to` are the days the printed totals cover; when the statement did not say, its own period. Nothing is computed. */
export function printedTotalsOf(store, accountId) {
  const d = loanStatementsOf(store, accountId).find((x) => typeof x.principalPaid === "number" || typeof x.interestPaid === "number");
  if (!d) return null;
  return { principalPaid: typeof d.principalPaid === "number" ? d.principalPaid : null, interestPaid: typeof d.interestPaid === "number" ? d.interestPaid : null,
    from: d.totalsFrom || d.periodFrom || null, to: d.totalsTo || d.periodTo || d.statementDate || null, docDate: d.statementDate || d.periodTo || null };
}

/** The Debt screen sentence for those totals. `money` and `day` format an amount and an ISO day. */
export function printedTotalsWords(t, { money, day } = {}) {
  if (!t) return "";
  const m = money || ((n) => "₹" + Math.round(n).toLocaleString("en-IN")), dy = day || ((x) => x);
  const parts = [typeof t.principalPaid === "number" ? `${m(t.principalPaid)} of principal repaid` : null, typeof t.interestPaid === "number" ? `${m(t.interestPaid)} of interest paid` : null].filter(Boolean);
  const span = t.from && t.to ? `from ${dy(t.from)} to ${dy(t.to)}` : t.to ? `up to ${dy(t.to)}` : "";
  return `Your lender's statement prints ${parts.join(" and ")}${span ? " " + span : ""}. These are the lender's own figures, shown as printed; the plan going forward does not use them.`;
}
