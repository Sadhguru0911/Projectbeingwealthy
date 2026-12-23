/**
 * The completeness check for a loan (V5_SCOPE.md 13 step 4, backlog 700; DATA_MODEL.md 3.9, design 5 Dec).
 *
 * What the app needs to hold a loan is a fixed list in two parts: the anchor (the as-of date, the outstanding, the rate, the EMI, the next due date and
 * the months left) and the identity (the loan account number, the borrowers and the loan type). Each item is found (a document printed it), derived (worked
 * out from what was printed, and the person confirms it) or missing, and a missing item names the document that would supply it. The lender's own loan
 * account summary comes first because it is the easy document; the loan account statement is the one that prints the account number and the borrowers.
 *
 * Any lender: nothing here knows a lender's name. The sources are plain objects with the reader's field names, so the same check runs for the summary
 * alone, for the summary plus the statement, and for what the loan already holds.
 *
 * Pure: no network, no storage, no React.
 */

import { monthsBetween } from "../model/loanPlan.js";

/** The document that would supply an item. Said in plain words for the person; `kind` is for the code. */
export const SUPPLIERS = {
  summary: { kind: "summary", words: "the lender's loan account summary page" },
  statement: { kind: "statement", words: "the lender's loan account statement" },
  summaryOrStatement: { kind: "summaryOrStatement", words: "the lender's loan account summary, or its loan account statement" },
};

const has = (v) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0);
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** The first source that has the value wins, in the order given; the source's own name is kept. */
function pick(sources, get) {
  for (const [name, obj] of sources) {
    if (!obj) continue;
    const v = get(obj);
    if (has(v)) return { value: v, from: name };
  }
  return null;
}

const FIELDS = {
  anchor: [
    { key: "asOfDate", label: "The date the figures are as of", required: true, supplier: SUPPLIERS.summary },
    { key: "outstanding", label: "Outstanding principal", required: true, supplier: SUPPLIERS.summaryOrStatement },
    { key: "rate", label: "Interest rate", required: true, supplier: SUPPLIERS.summary },
    { key: "emi", label: "EMI", required: true, supplier: SUPPLIERS.summary },
    { key: "nextEmiDueDate", label: "Next EMI due date", required: false, supplier: SUPPLIERS.summary },
    { key: "remainingMonths", label: "Months left", required: false, supplier: SUPPLIERS.summary },
  ],
  identity: [
    { key: "loanAccountNumber", label: "Loan account number", required: false, supplier: SUPPLIERS.statement },
    { key: "borrowers", label: "Borrowers", required: false, supplier: SUPPLIERS.statement },
    { key: "loanType", label: "Loan type", required: false, supplier: SUPPLIERS.summary },
  ],
};

/**
 * @param input  { summary, statement, onLoan }, each optional and each a plain object with the summary reader's field names
 *               (`loanSummaryFields` output; the statement reader gives loanAccountNumber, borrowers and loanType; `onLoan` is what the loan already holds)
 * @returns { anchor: [item], identity: [item], canAnchor, identityComplete, missing: [item], derived: [item], next }
 *   item: { key, label, part, required, status: "found" | "derived" | "missing", value, from, why?, supplier? }
 *   canAnchor: every required anchor item is found or derived (a derived one is still confirmed by the person)
 *   next: the one document to ask for now ({ kind, words, forItems }) or null when nothing is missing that matters
 */
export function loanCompleteness(input) {
  const inp = input || {};
  const summary = inp.summary || null, statement = inp.statement || null, onLoan = inp.onLoan || null;
  // Anchor items come from the summary (a statement may print a running outstanding on some lenders and is then read as the second source).
  const anchorSources = [["summary", summary], ["statement", statement]];
  // Identity: what the loan already holds first, then the summary, then the statement.
  const identitySources = [["the loan", onLoan], ["summary", summary], ["statement", statement]];

  const out = { anchor: [], identity: [] };
  const mk = (part, f, r) => ({ key: f.key, label: f.label, part, required: f.required, ...r });

  for (const f of FIELDS.anchor) {
    let r = null;
    if (f.key === "outstanding") {
      const o = pick(anchorSources, (s) => (s.outstanding && has(s.outstanding.value) ? s.outstanding : null));
      if (o) r = { status: o.value.state === "derived" ? "derived" : "found", value: o.value.value, from: o.from, ...(o.value.state === "derived" ? { why: "worked out as the amount disbursed less the principal recovered; the person confirms it" } : {}) };
    } else if (f.key === "rate") {
      const o = pick(anchorSources, (s) => (has(s.rateAsOfSummary) ? s.rateAsOfSummary : has(s.currentRate) ? s.currentRate : null));
      if (o) r = { status: "found", value: o.value, from: o.from };
    } else if (f.key === "emi") {
      const o = pick(anchorSources, (s) => (has(s.emi) ? s.emi : null));
      if (o) r = { status: "found", value: o.value, from: o.from };
    } else if (f.key === "remainingMonths") {
      const o = pick(anchorSources, (s) => s.remainingMonths);
      if (o) r = { status: "found", value: o.value, from: o.from };
      else if (summary && isDay(summary.asOfDate) && isDay(summary.endDate)) {
        const n = monthsBetween(summary.asOfDate.slice(0, 7), summary.endDate.slice(0, 7));
        if (n > 0) r = { status: "derived", value: n, from: "summary", why: "counted from the as-of date to the printed end date" };
      }
    } else {
      const o = pick(anchorSources, (s) => s[f.key]);
      if (o) r = { status: "found", value: o.value, from: o.from };
    }
    // Backlog 719: a term worked out from the other three (intake/loanDerive.js) is derived, and the person confirms it.
    if (r && r.status === "found" && summary && summary.derivedTerms && summary.derivedTerms[f.key]) r = { ...r, status: "derived", why: summary.derivedTerms[f.key].how };
    out.anchor.push(mk("anchor", f, r || { status: "missing", value: null, from: null, supplier: f.supplier }));
  }

  for (const f of FIELDS.identity) {
    const o = pick(identitySources, (s) => s[f.key]);
    out.identity.push(mk("identity", f, o ? { status: "found", value: o.value, from: o.from } : { status: "missing", value: null, from: null, supplier: f.supplier }));
  }

  const all = out.anchor.concat(out.identity);
  const missing = all.filter((i) => i.status === "missing");
  const derived = all.filter((i) => i.status === "derived");
  const canAnchor = out.anchor.filter((i) => i.required).every((i) => i.status !== "missing");
  const identityComplete = out.identity.every((i) => i.status !== "missing");

  // The one document to ask for now: for a loan with no usable anchor, the summary (the easy document); for identity that is still missing, the statement.
  let next = null;
  const pickNext = (items) => {
    const kinds = [...new Set(items.map((i) => i.supplier.kind))];
    const kind = kinds.includes("summary") ? "summary" : kinds[0];
    const s = SUPPLIERS[kind];
    return { kind: s.kind, words: s.words, forItems: items.map((i) => i.key) };
  };
  const anchorMissing = out.anchor.filter((i) => i.required && i.status === "missing");
  if (anchorMissing.length) next = pickNext(anchorMissing);
  else {
    const idMissing = out.identity.filter((i) => i.status === "missing");
    if (idMissing.length) next = pickNext(idMissing);
  }

  return { anchor: out.anchor, identity: out.identity, canAnchor, identityComplete, missing, derived, next };
}
