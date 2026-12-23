/**
 * Tying the person's bank debits to the lender's own statement (V5_SCOPE.md 13 step 9, backlog 697).
 *
 * A loan account statement lists each payment the lender received, with the date it took effect (the day the money left the bank) and the amount. A bank debit of
 * the same amount on, or within two days of, that date is the lender's receipt seen from the bank. Pure: reads the read statement and the person's rows, writes nothing.
 *
 *   matchStatementLines   each statement line to at most one bank debit, each debit to at most one line. A debit already filed against this loan is preferred.
 *   statementTies         for the matched debits filed against the loan and not yet answered, the schedule month each pays for (the plan or schedule month, the loan's
 *                         timing as learned from the person's own ties), by the same rule the Home EMI card uses. A debit the person answered "not an EMI" is never changed:
 *                         it is reported as a disagreement. A debit with no month on the plan (before the first loan summary) stays untied and is counted.
 *   applyStatementTies    the rows with `emiPeriod` set for those ties.
 */
import { matchEmiDebits } from "./loanEmiMatch.js";

export const STATEMENT_DAY_TOLERANCE = 2;   // days between the line's effective (or accounting) date and the bank debit's date
export const STATEMENT_AMOUNT_TOLERANCE = 1; // rupees

const dayNum = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ""); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null; };

/**
 * @param lines  the statement's rows (`loanStatementFields(...).lines`)
 * @param transactions  the person's rows
 * @param accountId  the loan these lines belong to
 * @returns { matched: [{ index, txnId, linked, gap, line }], unmatched: [line], unlinked: [txnId] }
 *          `unlinked` are matched debits not filed against this loan: they are reported, never changed.
 */
export function matchStatementLines({ lines, transactions, accountId } = {}) {
  const todo = (lines || []).filter((l) => l && !l.bounced && (l.kind === "emi" || l.kind === "pemi" || l.kind === "other"));
  const debits = (transactions || []).filter((t) => t && t.direction !== "credit" && t.date && typeof t.amount === "number" && t.amount > 0);
  const pairs = [];
  todo.forEach((l) => {
    const eff = dayNum(l.effectiveOn), acc = dayNum(l.accountedOn);
    debits.forEach((t) => {
      if (Math.abs(t.amount - l.amount) > STATEMENT_AMOUNT_TOLERANCE) return;
      const d = dayNum(t.date); if (d === null) return;
      const gap = Math.min(...[eff === null ? Infinity : Math.abs(d - eff), acc === null ? Infinity : Math.abs(d - acc)]);
      if (gap > STATEMENT_DAY_TOLERANCE) return;
      pairs.push({ line: l, txn: t, gap, linked: t.linkedAccountId === accountId });
    });
  });
  pairs.sort((a, b) => a.gap - b.gap || (b.linked ? 1 : 0) - (a.linked ? 1 : 0) || a.line.index - b.line.index || String(a.txn.id).localeCompare(String(b.txn.id)));
  const usedLine = new Set(), usedTxn = new Set(), matched = [];
  pairs.forEach((p) => {
    if (usedLine.has(p.line.index) || usedTxn.has(p.txn.id)) return;
    usedLine.add(p.line.index); usedTxn.add(p.txn.id);
    matched.push({ index: p.line.index, txnId: p.txn.id, linked: p.linked, gap: p.gap, line: p.line });
  });
  matched.sort((a, b) => a.index - b.index);
  return { matched, unmatched: todo.filter((l) => !usedLine.has(l.index)), unlinked: matched.filter((m) => !m.linked).map((m) => m.txnId) };
}

/**
 * @param matched  matchStatementLines(...).matched
 * @param schedules  the schedules the ties read (saved ones plus the generated plan of an anchored loan)
 * @returns { tied: [{ txnId, period, line }], already: [txnId], disagree: [{ txnId, line }], noMonth: [{ txnId, line }] }
 */
export function statementTies({ matched, transactions, schedules, accountId } = {}) {
  const all = transactions || [];
  const byId = new Map(all.map((t) => [t.id, t]));
  const out = { tied: [], already: [], disagree: [], noMonth: [] };
  const candidates = [];
  (matched || []).forEach((m) => {
    if (!m.linked) return;
    const t = byId.get(m.txnId); if (!t) return;
    if (m.line.kind !== "emi") return; // only a receipt the lender calls an EMI pays for a schedule month
    if (typeof t.emiPeriod === "string" && t.emiPeriod !== "") { out.already.push(m.txnId); return; }
    if (t.emiPeriod === "") { out.disagree.push({ txnId: m.txnId, line: m.line }); return; }
    candidates.push(m);
  });
  if (!candidates.length) return out;
  // The lender's statement says these are its EMIs, so a "one-time" label on the row does not keep one from being tied; the copies below are only read, never saved.
  const ids = new Set(candidates.map((m) => m.txnId));
  const view = all.map((t) => (ids.has(t.id) ? { ...t, frequencyClass: undefined, category: "Transfer", subCategory: "Debt Payment", linkedAccountId: accountId } : t));
  const { matches } = matchEmiDebits({ transactions: view, schedules });
  const month = new Map(matches.filter((x) => ids.has(x.txnId)).map((x) => [x.txnId, x.period]));
  candidates.forEach((m) => { if (month.has(m.txnId)) out.tied.push({ txnId: m.txnId, period: month.get(m.txnId), line: m.line }); else out.noMonth.push({ txnId: m.txnId, line: m.line }); });
  return out;
}

/** The rows with each tied debit's `emiPeriod` set. The same array when there is nothing to tie. */
export function applyStatementTies(transactions, tied) {
  if (!tied || !tied.length) return transactions;
  const at = new Map(tied.map((t) => [t.txnId, t.period]));
  return (transactions || []).map((t) => (at.has(t.id) && (t.emiPeriod === undefined || t.emiPeriod === null) ? { ...t, emiPeriod: at.get(t.id) } : t));
}
