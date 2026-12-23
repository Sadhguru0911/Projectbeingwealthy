/**
 * Writing a confirmed loan account summary into the store (V5_SCOPE.md 13 step 5, backlog 701). One call: the document it came from and the anchor
 * (Position and dated terms) are written together, or nothing is. Pure: the clock and the id come in as arguments.
 */
import { addDocument, addLoanAnchor, addLoanAdjustment } from "./store.js";
import { driftReport } from "./loanDrift.js";
import { loanAdjustmentsOf } from "./selectors.js";

/**
 * @param store  the model store
 * @param input  { anchor (anchorInputFromSummary), fileName, documentId, today (YYYY-MM-DD), nowMs }
 * @returns { ok, store, problems, documentId }
 */
export function commitLoanSummary(store, input) {
  const { anchor, fileName, documentId, today, nowMs } = input || {};
  if (!anchor || !anchor.accountId) return { ok: false, store, problems: ["there is no loan to attach this summary to"], documentId: null };
  if (!store.accounts || !store.accounts[anchor.accountId]) return { ok: false, store, problems: ["that loan is not in the app"], documentId: null };
  const id = documentId || "loansummary:" + anchor.accountId + ":" + anchor.asOfDate;
  const doc = { id, accountId: anchor.accountId, kind: "loanSummary", fileName: fileName || undefined, importedAt: today, importedAtMs: nowMs };
  Object.keys(doc).forEach((k) => doc[k] === undefined && delete doc[k]);
  const d = addDocument(store, doc);
  if (d.problems.length) return { ok: false, store, problems: d.problems, documentId: null };
  // What the summary says against the plan from the last one (step 7, backlog 696): worked out on the store as it is NOW, before the anchor goes in.
  const report = driftReport(d.store, anchor.accountId, anchor);
  const a = addLoanAnchor(d.store, anchor, { documentId: id });
  if (a.problems.length) return { ok: false, store, problems: a.problems, documentId: null };
  let st = a.store; const anchorId = a.added[0].id; const problems = []; const confirmed = [], recorded = [];
  // A pending payment the summary agrees with becomes confirmed, by this document (its outstanding wins either way; a different amount stays pending, shown as a difference).
  (report.pendingStatus || []).filter((p) => p.status === "confirmed").forEach((p) => {
    const rec = loanAdjustmentsOf(st, anchor.accountId).find((x) => x.id === p.adjustmentId);
    if (!rec) return;
    const r = addLoanAdjustment(st, { ...rec, state: "confirmed", documentId: id });
    if (r.problems.length) problems.push(...r.problems); else { st = r.store; confirmed.push(p.adjustmentId); }
  });
  // A change the summary shows that nothing else recorded is kept as a derived adjustment, dated to the month it was solved to, or a range of months. Never typed.
  const monthEnd = (ym) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);
  (report.items || []).filter((x) => x.source === "drift" && ["prepayment", "disbursement", "rate", "emi"].includes(x.kind) && x.when).forEach((x) => {
    const when = x.when.solved ? { effectiveDate: x.when.month + "-15" } : { effectiveFrom: x.when.from + "-01", effectiveTo: monthEnd(x.when.to) };
    const body = x.kind === "prepayment" || x.kind === "disbursement" ? { amount: x.amount } : { value: x.to };
    const r = addLoanAdjustment(st, { accountId: anchor.accountId, kind: x.kind, ...body, ...when, state: "derived", source: "drift", sourceRef: anchorId, documentId: id });
    if (r.problems.length) problems.push(...r.problems); else { st = r.store; recorded.push(r.added[0].id); }
  });
  if (problems.length) return { ok: false, store, problems, documentId: null };
  return { ok: true, store: st, problems: [], documentId: id, report, confirmed, recorded };
}
