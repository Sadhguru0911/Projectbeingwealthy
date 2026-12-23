/**
 * The lump-sum card (backlog 704, V5.5 step 6a, decided 5 Dec): a bank debit linked to a loan that is not an EMI, or a credit from the lender, asks
 * "Is this a part-payment of this loan?". A Yes records a PENDING adjustment on the loan and puts its id on the bank row (`adjustmentId`); it does not change
 * the plan, the outstanding or net worth (a pending prepayment is a note, until a revised summary confirms it, step 7). A No marks the row answered
 * (`adjustmentDeclined`) so it is not asked again. Nothing is saved before the answer.
 *
 * Which rows: a Debt Payment transfer linked to a loan that has an anchor, dated after that anchor's own date (before it, the summary already counts it),
 * with no adjustment and no earlier No. A debit is a lump sum when the person said "not an EMI" (`emiPeriod` ""), or it is a one-time payment, or its amount is
 * not any EMI the loan is known to have (the summary's EMI, the plan's EMIs, the saved schedule's rows) within Rs 5. A debit already tied to a month is never
 * asked. A credit linked to the loan is read as a disbursement from the lender and asked in those words (the decided wording says "part-payment" for both; a
 * credit from the lender cannot be one, so the question for a credit is "is this a disbursement of this loan?": flagged for the person to confirm).
 *
 * 731 step 5: a debit on an EMI's due date that is larger than the EMI asks "EMI plus a part-payment, or a changed EMI?" (the extra is a provisional part-payment; a changed EMI is
 * cash only, the plan keeps the summary's EMI); a second EMI-sized debit within 20 days of an EMI already tied is read as an extra payment and asked as a part-payment; a debit of
 * 90 percent or more of the outstanding asks whether the loan is closing.
 *
 * Pure: the model store, the transactions and the formatters are passed in; the answer returns the new store and the new transactions.
 */
import { loanAnchor, loanPlan, loanSummary } from "../model/selectors.js";
import { addLoanAdjustment, removeRecord } from "../model/store.js";
import { planSchedulesOf } from "./loanPlanSchedule.js";
import { DAY_ALLOWANCE, daysBetween, isDay } from "./loanDue.js";
import { MIN_GAP_DAYS } from "./loanEmiMatch.js";

export const LUMP_TOLERANCE = 5;
export const LUMP_YES_DEBIT = "Yes, note it as a part-payment";
export const LUMP_NO_DEBIT = "No, it is not";
export const LUMP_YES_CREDIT = "Yes, it is an additional disbursement";
export const LUMP_NO_CREDIT = "No, it is not";
// 731 step 5 (8 Dec): three more ways a debit can be more than an EMI. All of them are asked, never decided; a Yes applies provisionally and says so on screen.
export const LUMP_EMI_PLUS = "EMI plus a part-payment";
export const LUMP_EMI_CHANGED = "A changed EMI";
export const LUMP_NEITHER = "Neither";
export const LUMP_YES_CLOSING = "Yes, the loan is closing";
export const CLOSING_SHARE = 0.9; // a debit of this share of the outstanding or more asks whether the loan is closing
const inr = (n) => "Rs " + Math.round(n).toLocaleString("en-IN");

function knownEmis(store, accountId, anchor) {
  const out = [];
  const t = (anchor && anchor.terms) || {};
  [t.currentEmi, t.nextEmiAmount].forEach((x) => { if (typeof x === "number" && x > 0) out.push(x); });
  Object.values(store.loanScheduleRows || {}).forEach((r) => { if (r.accountId === accountId) [r.emi, r.emiReceivable].forEach((x) => { if (typeof x === "number" && x > 0) out.push(x); }); });
  const lp = loanPlan(store, accountId);
  if (lp && lp.plan && lp.plan.rows) lp.plan.rows.forEach((r) => { if (r.emi > 0) out.push(r.emi); });
  return out;
}

/** The rows that would be asked about, grouped by loan: [{ accountId, kind: "prepayment"|"disbursement"|"emiplus", closing?, rows: [txn], emiPlus?: [{ txnId, period, emi, excess }] }] */
export function lumpSumCandidates(transactions, store, opts) {
  const today = (opts && opts.today) || new Date().toISOString().slice(0, 10);
  const loans = {};
  const get = (id) => {
    if (id in loans) return loans[id];
    const acc = store && store.accounts && store.accounts[id];
    const anchor = acc && acc.type === "debt" ? loanAnchor(store, id) : null;
    loans[id] = anchor ? { anchor, emis: null, rows: null } : null;
    return loans[id];
  };
  const planRows = (L, id) => {
    if (!L.rows) { const sc = planSchedulesOf(store, today).find((x) => x.accountId === id); L.rows = sc ? sc.entries : []; }
    return L.rows;
  };
  // the months already paid, and the dates of the EMIs already tied, on each loan
  const tiedPeriods = {}, tiedDates = {};
  (transactions || []).forEach((t) => { if (t && t.linkedAccountId && typeof t.emiPeriod === "string" && t.emiPeriod) { (tiedPeriods[t.linkedAccountId] = tiedPeriods[t.linkedAccountId] || new Set()).add(t.emiPeriod); (tiedDates[t.linkedAccountId] = tiedDates[t.linkedAccountId] || []).push(t.date); } });
  const by = {};
  (transactions || []).forEach((t) => {
    if (!t || !t.linkedAccountId || !t.date || t.adjustmentId || t.adjustmentDeclined) return;
    if (t.category !== "Transfer" || t.subCategory !== "Debt Payment") return;
    const L = get(t.linkedAccountId);
    if (!L || t.date <= L.anchor.asOfDate) return;
    let kind, closing = false, emiPlus = null;
    if (t.direction === "credit") kind = "disbursement";
    else {
      if (typeof t.emiPeriod === "string" && t.emiPeriod !== "") return; // tied to a month: an EMI
      if (t.emiPeriod !== "" && t.frequencyClass !== "One-Time") {
        if (!L.emis) L.emis = knownEmis(store, t.linkedAccountId, L.anchor);
        const emiLike = L.emis.some((x) => Math.abs(x - t.amount) <= LUMP_TOLERANCE);
        // a debit on an unpaid EMI's due date that is more than that EMI: EMI plus a part-payment, or a changed EMI
        const paid = tiedPeriods[t.linkedAccountId] || new Set();
        const row = planRows(L, t.linkedAccountId).find((r) => !paid.has(r.period) && isDay(r.dueDate) && t.date > r.notBefore && Math.abs(daysBetween(t.date, r.dueDate)) <= DAY_ALLOWANCE && t.amount > r.emi + LUMP_TOLERANCE);
        if (row && !emiLike) emiPlus = { txnId: t.id, period: row.period, emi: row.emi, excess: Math.round((t.amount - row.emi) * 100) / 100 };
        else if (emiLike) {
          // an EMI-sized debit: the EMI card's business, unless an EMI was already paid within MIN_GAP_DAYS before it (then it is an extra payment)
          const near = (tiedDates[t.linkedAccountId] || []).some((d) => d < t.date && daysBetween(d, t.date) < MIN_GAP_DAYS);
          if (!near) return;
        }
      }
      kind = emiPlus ? "emiplus" : "prepayment";
      if (kind === "prepayment") {
        let out = 0; try { const sm = loanSummary(store, t.linkedAccountId, t.date); out = sm && sm.hasData ? sm.currentOutstanding : 0; } catch (e) { out = 0; }
        closing = out > 0 && t.amount >= CLOSING_SHARE * out;
      }
    }
    const key = t.linkedAccountId + "|" + kind + (closing ? "|closing" : "");
    const g = (by[key] = by[key] || { accountId: t.linkedAccountId, kind, ...(closing ? { closing: true } : {}), rows: [], ...(kind === "emiplus" ? { emiPlus: [] } : {}) });
    g.rows.push(t); if (emiPlus) g.emiPlus.push(emiPlus);
  });
  return Object.values(by).map((g) => ({ ...g, rows: g.rows.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id))) }));
}

/** One card per loan and kind. deps: { accounts, fmtDate(iso), fmtMoney(n), today } */
export function buildLumpSumCards(transactions, store, deps) {
  const d = deps || {}, fmtD = d.fmtDate || ((x) => x), fmtM = d.fmtMoney || inr;
  return lumpSumCandidates(transactions, store, { today: d.today }).map((g) => {
    const account = (d.accounts || []).find((a) => a.id === g.accountId);
    const name = account ? account.nickname || account.institution || "loan" : "loan";
    const one = g.rows.length === 1, debit = g.kind === "prepayment", plus = g.kind === "emiplus";
    const newer = "A newer loan summary from your lender settles it.";
    const base = { key: "loanlump:" + g.accountId + ":" + g.kind + (g.closing ? ":closing" : "") + ":" + g.rows[0].id, loanLump: true, accountId: g.accountId, name, kind: g.kind, txnIds: g.rows.map((r) => r.id) };
    if (plus) return {
      ...base, emiPlus: g.emiPlus,
      ask: one ? `Is this your ${name} EMI plus a part-payment, or a changed EMI?` : `Are these your ${name} EMIs plus a part-payment, or a changed EMI?`,
      why: `${one ? "This debit is" : "These debits are"} on the day an EMI is due, but ${one ? "it is" : "they are"} more than the EMI. If you say EMI plus a part-payment, the EMI is tied to its month and the extra is counted as a part-payment, provisionally: the balance and the interest after it use it, and so does your net worth, until a newer loan summary confirms it. If you say a changed EMI, the debit is tied to its month and the plan keeps the EMI your last loan summary shows; the difference is cash only, with no split into interest and principal. ${newer}`,
      meta: name + " · " + g.rows.length + " payment" + (one ? "" : "s"),
      emiRows: g.rows.map((r, k) => ({ label: fmtD(r.date) + " · " + fmtM(r.amount), text: `the EMI due on ${fmtD(g.emiPlus[k].period + "-01").replace(/^\d+ /, "")} is ${fmtM(g.emiPlus[k].emi)}; this is ${fmtM(g.emiPlus[k].excess)} more` })),
      choices: [LUMP_EMI_PLUS, LUMP_EMI_CHANGED, LUMP_NEITHER],
    };
    return {
      ...base, ...(g.closing ? { closing: true } : {}),
      ask: g.closing ? (one ? `Is this the closing payment of your ${name}?` : `Are these closing payments of your ${name}?`)
        : debit ? (one ? `Is this a part-payment of your ${name}?` : `Are these part-payments of your ${name}?`) : (one ? `Is this an additional disbursement on your ${name}?` : `Are these additional disbursements on your ${name}?`),
      why: debit
        ? `${g.closing ? "This payment is almost the whole outstanding. " : "This payment is not one of the loan's EMIs. "}If you say yes, it is counted as paid on ${fmtD(g.rows[0].date)}, provisionally: the balance${g.closing ? " falls to about nothing" : " falls"} and the interest after it is worked out on the lower balance at the last known rate, and your net worth follows. ${newer}`
        : `This money came from the lender. If you say yes, it is counted as an additional disbursement on ${fmtD(g.rows[0].date)}, provisionally: the outstanding goes up by it, the interest after it is worked out on the higher balance at the last known rate, and your net worth follows. ${newer}`,
      meta: name + " · " + g.rows.length + (debit ? " payment" : " credit") + (one ? "" : "s"),
      emiRows: g.rows.map((r) => ({ label: fmtD(r.date) + " · " + fmtM(r.amount), text: debit ? "a payment toward " + name + ", not one of its EMIs" : "a credit from the lender" })),
      choices: debit ? [g.closing ? LUMP_YES_CLOSING : LUMP_YES_DEBIT, LUMP_NO_DEBIT] : [LUMP_YES_CREDIT, LUMP_NO_CREDIT],
    };
  });
}

/**
 * Yes: each row becomes a pending adjustment and carries its id (all of them or none: one refused record leaves everything as it was). A part-payment applies provisionally (731).
 * EMI plus a part-payment: each debit is tied to its month and the extra becomes the pending part-payment. A changed EMI: each debit is tied to its month and nothing else is written.
 * No (or Neither): each row is marked answered. Anything else changes nothing. Returns { ok, store, transactions, problems }; the same objects when nothing changes.
 */
export function answerLumpSumCard(store, transactions, card, choice) {
  const plus = choice === LUMP_EMI_PLUS || choice === LUMP_EMI_CHANGED;
  const yes = choice === LUMP_YES_DEBIT || choice === LUMP_YES_CREDIT || choice === LUMP_YES_CLOSING, no = choice === LUMP_NO_DEBIT || choice === LUMP_NO_CREDIT || choice === LUMP_NEITHER;
  if (!card || !card.loanLump || (!yes && !no && !plus)) return { ok: true, store, transactions, problems: [] };
  const ids = new Set(card.txnIds);
  const rows = (transactions || []).filter((t) => ids.has(t.id));
  if (no) return { ok: true, store, transactions: transactions.map((t) => (ids.has(t.id) ? { ...t, adjustmentDeclined: true } : t)), problems: [] };
  if (plus) {
    const by = {}; (card.emiPlus || []).forEach((e) => { by[e.txnId] = e; });
    if (choice === LUMP_EMI_CHANGED) return { ok: true, store, transactions: transactions.map((t) => (by[t.id] ? { ...t, emiPeriod: by[t.id].period } : t)), problems: [] };
    let st = store; const idOf = {}; const problems = [];
    rows.forEach((t) => {
      const e = by[t.id]; if (!e) return;
      const r = addLoanAdjustment(st, { accountId: card.accountId, kind: "prepayment", effectiveDate: t.date, amount: e.excess, state: "pending", source: "bankDebit", sourceRef: t.id });
      if (r.problems.length) problems.push(...r.problems); else { st = r.store; idOf[t.id] = r.added[0].id; }
    });
    if (problems.length) return { ok: false, store, transactions, problems };
    return { ok: true, store: st, transactions: transactions.map((t) => (idOf[t.id] ? { ...t, emiPeriod: by[t.id].period, adjustmentId: idOf[t.id] } : t)), problems: [] };
  }
  let st = store; const idOf = {}; const problems = [];
  rows.forEach((t) => {
    const r = addLoanAdjustment(st, { accountId: card.accountId, kind: card.kind, effectiveDate: t.date, amount: t.amount, state: "pending", source: card.kind === "prepayment" ? "bankDebit" : "bankCredit", sourceRef: t.id });
    if (r.problems.length) problems.push(...r.problems); else { st = r.store; idOf[t.id] = r.added[0].id; }
  });
  if (problems.length) return { ok: false, store, transactions, problems };
  return { ok: true, store: st, transactions: transactions.map((t) => (idOf[t.id] ? { ...t, adjustmentId: idOf[t.id] } : t)), problems: [] };
}

/**
 * Undo a lump sum the person confirmed (backlog 738, 740; 9 Dec): the PENDING adjustment is removed, and each bank row that carried its id loses the id and is marked answered
 * (`adjustmentDeclined`) so it is not asked again. A debit that was also tied to its EMI month (EMI plus a part-payment) stays tied: only the extra is taken back.
 * An adjustment a newer summary has already confirmed is not touched. Returns { ok, store, transactions, problems }; the same objects when there is nothing to undo.
 */
export function undoLumpAdjustment(store, transactions, adjustmentId) {
  const none = { ok: true, store, transactions, problems: [] };
  const rec = adjustmentId && store && store.loanAdjustments ? store.loanAdjustments[adjustmentId] : null;
  if (!rec || rec.state !== "pending") return none;
  const r = removeRecord(store, "loanAdjustments", adjustmentId);
  if (r.problems.length) return { ok: false, store, transactions, problems: r.problems };
  const rows = (transactions || []).map((t) => {
    if (t.adjustmentId !== adjustmentId) return t;
    const { adjustmentId: _gone, ...rest } = t;
    return { ...rest, adjustmentDeclined: true };
  });
  return { ok: true, store: r.store, transactions: rows, problems: [] };
}
