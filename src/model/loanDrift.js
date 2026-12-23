/**
 * Re-anchoring (backlog 696, V5.5 step 7): what a revised loan account summary says that the plan from the last one did not.
 *
 * The plan from the last anchor is run to the new summary's month and set beside what the new summary prints: the outstanding, the principal and interest
 * recovered, the rate, the EMI and the amount disbursed. A difference above a threshold is classified as a disbursement, a prepayment, a rate change or an EMI
 * change (never guessed beyond that: what none of them explains is returned as `unexplained`). The date of a change that no document dates is SOLVED to the
 * month from the two anchors' totals (the month that makes the plan land on the new outstanding and the new interest recovered), or kept as a range when
 * more than one month fits. A month split worked out this way is marked estimated; the totals over the interval come straight from the two anchors and are exact.
 *
 * A pending adjustment (a payment seen in the bank, not yet in a summary) inside the interval is matched to what the summary implies: the same amount within a
 * tolerance confirms it (its date is then known from the bank, not solved); a different amount is returned as a difference to resolve. Either way the new
 * summary's outstanding is the one that stands.
 *
 * Pure: reads the store, writes nothing. Nothing here is typed by the person.
 */
import { loanAnchor, loanAnchors, loanPlan, loanAdjustmentsOf } from "./selectors.js";
import { generatePlan } from "./loanPlan.js";

export const DRIFT_DEFAULTS = { minThreshold: 1000, pct: 0.0002, emiTolerance: 5, rateTolerance: 0.005, pendingTolerance: 0.02 };

const monthOf = (d) => String(d).slice(0, 7);
const addMonths = (ym, n) => { const t = (+ym.slice(0, 4)) * 12 + (+ym.slice(5, 7) - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };
const monthsFrom = (a, b) => { const out = []; for (let m = a; m <= b; m = addMonths(m, 1)) out.push(m); return out; };
const dayBefore = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - 86400000).toISOString().slice(0, 10);
const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const r0 = (x) => Math.round(x);

export function driftThreshold(outstanding, opts) {
  const o = opts || {};
  if (isNum(o.threshold) && o.threshold >= 0) return o.threshold;
  return Math.max(DRIFT_DEFAULTS.minThreshold, Math.round((outstanding || 0) * DRIFT_DEFAULTS.pct));
}

/** The plan from `prev` with `adjs` added to those it already used, run to `incMonth` (the last `k` months left out when the lender has not posted them):
 *  { outstanding, principal, interest, emis, rows }. A balance change that starts after the last month included is taken straight off the outstanding. */
function simulate(prev, lp, extra, incMonth, k) {
  const n = monthsFrom(addMonths(monthOf(prev.asOfDate), 1), incMonth).length;
  const adjs = [...(lp.used || []), ...(extra || [])];
  const plan = generatePlan({ asOfDate: prev.asOfDate, outstanding: prev.outstanding, rate: lp.rate, emi: lp.emi, remainingMonths: lp.remainingMonths }, { mode: lp.mode, adjustments: adjs, maxMonths: n + 1 });
  const rows = plan.rows.filter((r) => r.period <= incMonth).slice(0, Math.max(0, n - k));
  let out = rows.length ? rows[rows.length - 1].closingBalance : prev.outstanding;
  const lastPeriod = rows.length ? rows[rows.length - 1].period : monthOf(prev.asOfDate);
  const startOf = (d) => (d.slice(8, 10) === "01" ? d.slice(0, 7) : addMonths(d.slice(0, 7), 1));
  adjs.forEach((a) => { if ((a.kind === "prepayment" || a.kind === "disbursement") && a.effectiveDate > prev.asOfDate && startOf(a.effectiveDate) > lastPeriod) out += a.kind === "disbursement" ? a.amount : -a.amount; });
  return { outstanding: out, principal: rows.reduce((s, r) => s + r.principal, 0), interest: rows.reduce((s, r) => s + r.interest, 0), emis: rows.reduce((s, r) => s + r.emi, 0), rows };
}

/**
 * @param store      the model store (anchors, adjustments, schedule rows)
 * @param accountId  the loan
 * @param incoming   { asOfDate, outstanding, principalRecovered, interestRecovered, terms: { currentRate, rateAsOfSummary, currentEmi, sanctionedAmount } } - a summary just read, or a stored anchor
 * @param opts       { threshold }
 * @returns { hasPrev, prev, incoming, months, monthsIncluded, threshold, predicted, actual, diff, items, pendingStatus, residual, recoveredCheck, totals, rows, ok }
 *   items: { kind: disbursement | prepayment | rate | emi | unexplained, amount | from, to, when: { month, solved } | { from, to, solved: false } | { date, fromBank }, estimated, source: drift | pending, adjustmentId? }
 */
export function driftReport(store, accountId, incoming, opts) {
  const o = opts || {};
  const inc = incoming || {};
  const prev = loanAnchor(store, accountId, dayBefore(inc.asOfDate || "1900-01-02"));
  if (!prev || !inc.asOfDate || prev.asOfDate >= inc.asOfDate) return { hasPrev: false, items: [], pendingStatus: [], ok: true };
  const lp0 = loanPlan(store, accountId, { onOrBefore: prev.asOfDate, provisional: false });
  if (!lp0 || !lp0.plan || lp0.plan.error) return { hasPrev: true, prev: brief(prev), incoming: brief(inc), items: [], pendingStatus: [], ok: null, reason: "no plan from the last summary" };
  const incMonth = monthOf(inc.asOfDate), prevMonth = monthOf(prev.asOfDate);
  const t = prev.terms || {}, ti = inc.terms || {};
  // The adjustments the plan itself used (confirmed or derived, exactly dated) are passed again with the ones the solver adds.
  const used = loanAdjustmentsOf(store, accountId).filter((a) => a.state !== "pending" && a.effectiveDate != null && a.effectiveDate > prev.asOfDate && a.effectiveDate <= inc.asOfDate).map((a) => ({
    kind: a.kind, effectiveDate: a.effectiveDate, ...(a.kind === "disbursement" || a.kind === "prepayment" ? { amount: a.amount } : { value: a.value }), ...(a.emi != null ? { emi: a.emi } : {}), ...(a.months != null ? { months: a.months } : {}),
  }));
  const lp = { rate: lp0.rate, emi: lp0.emi, mode: lp0.mode, remainingMonths: t.remainingMonths != null ? t.remainingMonths : null, used };
  const threshold = driftThreshold(prev.outstanding, o);
  const months = monthsFrom(addMonths(prevMonth, 1), incMonth);
  const n = months.length;
  const knownRec = isNum(inc.principalRecovered) && isNum(inc.interestRecovered) && isNum(prev.principalRecovered) && isNum(prev.interestRecovered);
  const actual = { outstanding: inc.outstanding, principal: knownRec ? inc.principalRecovered - prev.principalRecovered : null, interest: knownRec ? inc.interestRecovered - prev.interestRecovered : null };
  const pa = { ...prev, accountId };

  // 1. whether the lender's figure stands with this month's instalment posted (k 0) or not yet (k 1)
  const sim0 = simulate(pa, lp, [], incMonth, 0), sim1 = n ? simulate(pa, lp, [], incMonth, 1) : sim0;
  const kScore = (x) => Math.abs(x.outstanding - inc.outstanding) + (knownRec ? Math.abs(x.interest - actual.interest) : 0);
  const k = n && kScore(sim1) < kScore(sim0) - threshold / 4 ? 1 : 0;

  const items = []; const unknown = [];
  // 2. what the summary states outright: a larger amount disbursed, another rate, another EMI
  const sancN = ti.sanctionedAmount, sancP = t.sanctionedAmount;
  if (isNum(sancN) && isNum(sancP) && sancN - sancP > threshold) { const it = { kind: "disbursement", amount: sancN - sancP, source: "drift" }; items.push(it); unknown.push(it); }
  const nr = isNum(ti.rateAsOfSummary) ? ti.rateAsOfSummary : ti.currentRate;
  if (isNum(nr) && isNum(lp.rate) && Math.abs(nr - lp.rate) > DRIFT_DEFAULTS.rateTolerance) { const it = { kind: "rate", from: lp.rate, to: nr, source: "drift" }; items.push(it); unknown.push(it); }
  if (isNum(ti.currentEmi) && isNum(lp.emi) && Math.abs(ti.currentEmi - lp.emi) > DRIFT_DEFAULTS.emiTolerance) { const it = { kind: "emi", from: lp.emi, to: ti.currentEmi, source: "drift" }; items.push(it); unknown.push(it); }

  // 3. payments the person noted from the bank inside the interval (pending): their dates are known, and they are in the sums below
  const pend = loanAdjustmentsOf(store, accountId).filter((a) => a.state === "pending" && a.effectiveDate && a.effectiveDate > prev.asOfDate && a.effectiveDate <= inc.asOfDate && (a.kind === "prepayment" || a.kind === "disbursement"));
  const known = pend.map((a) => ({ kind: a.kind, effectiveDate: a.effectiveDate, amount: a.amount }));

  const asAdj = (it, month) => (it.kind === "disbursement" ? { kind: "disbursement", effectiveDate: month + "-15", amount: it.amount } : { kind: it.kind, effectiveDate: month + "-15", value: it.to });
  const score = (sim) => Math.abs(sim.outstanding - inc.outstanding) + (knownRec ? Math.abs(sim.interest - actual.interest) : 0);
  const run = (assign, pre) => {
    const extra = known.slice();
    unknown.forEach((it, i) => { if (assign[i]) extra.push(asAdj(it, assign[i])); });
    if (pre) extra.push({ kind: "prepayment", effectiveDate: pre.month + "-15", amount: pre.amount });
    return simulate(pa, lp, extra, incMonth, k);
  };

  // 4 and 5. The dates of the stated changes, and what is left on the outstanding (a payment on the loan, or something the plan cannot explain), are solved
  // together: for each choice of months for the stated changes, an amount left over is tried as a payment in each month, its size worked out so the plan lands
  // on the new outstanding; the choice that also lands on the interest recovered wins. A payment is only reported when it fits better than none.
  const tolEq = 3 + 2 * Math.max(1, n);
  const refine = (a, m, first) => { let amt = first; for (let i = 0; i < 5; i++) { const d = run(a, { month: m, amount: amt }).outstanding - inc.outstanding; if (Math.abs(d) < 1) break; amt += d; } return amt; };
  const choices = [];
  if (unknown.length === 0) choices.push([]);
  else if (n > 0 && unknown.length === 1) months.forEach((m) => choices.push([m]));
  else if (n > 0) months.forEach((m1) => months.forEach((m2) => choices.push([m1, m2])));
  else choices.push([]);
  const searchPre = !pend.length && n > 0 && Math.pow(n, 1 + Math.min(2, unknown.length)) <= 8000;
  const results = [];
  choices.forEach((a) => {
    const simNo = run(a), res = simNo.outstanding - inc.outstanding;
    results.push({ a, pre: null, sc: score(simNo), sim: simNo, res });
    if (searchPre && res > threshold) months.forEach((m) => { const amt = refine(a, m, res); const sm = run(a, { month: m, amount: amt }); results.push({ a, pre: { month: m, amount: amt }, sc: score(sm), sim: sm, res: sm.outstanding - inc.outstanding }); });
  });
  results.sort((x, y) => x.sc - y.sc);
  // a payment must beat "no payment" by more than the rounding to be reported
  const bestNo = results.find((r) => !r.pre), bestPre = results.find((r) => r.pre);
  const best = bestPre && bestNo && bestPre.sc + tolEq < bestNo.sc ? bestPre : (bestNo || results[0]);
  const equiv = results.filter((r) => r.sc <= best.sc + tolEq && (best.pre ? !!r.pre : !r.pre));
  unknown.forEach((it, i) => {
    it.estimated = true;
    if (i > 1 || n === 0) { it.when = { from: months[0] || incMonth, to: months[n - 1] || incMonth, solved: false }; return; }
    const ms = [...new Set(equiv.map((r) => r.a[i]).filter(Boolean))].sort();
    it.when = ms.length === 1 ? { month: ms[0], solved: true } : { from: ms[0], to: ms[ms.length - 1], solved: false };
  });
  let sim = best.sim, residual = best.res;
  const pendingStatus = [];
  if (pend.length) {
    const noted = pend.reduce((s, a) => s + (a.kind === "prepayment" ? a.amount : -a.amount), 0);
    const tol = Math.max(threshold, Math.abs(noted) * DRIFT_DEFAULTS.pendingTolerance);
    const confirmed = Math.abs(residual) <= tol;
    pend.forEach((a) => {
      // a pending payment the summary agrees with is confirmed; otherwise the summary's figure stands and the difference is shown
      let implied = null;
      if (confirmed) implied = a.amount;
      else if (pend.length === 1 && a.kind === "prepayment") {
        // what the summary implies for this payment: its size worked out again, on its own date, so the plan lands on the summary's outstanding
        let amt = Math.max(0, a.amount + residual);
        for (let i = 0; i < 5; i++) { const sm = simulate(pa, lp, [{ kind: "prepayment", effectiveDate: a.effectiveDate, amount: amt }], incMonth, k); const d = sm.outstanding - inc.outstanding; if (Math.abs(d) < 1) break; amt = Math.max(0, amt + d); }
        implied = r0(amt);
      }
      pendingStatus.push({ adjustmentId: a.id, kind: a.kind, amount: a.amount, date: a.effectiveDate, status: confirmed ? "confirmed" : "difference", impliedAmount: implied });
      items.push({ kind: a.kind, amount: a.amount, source: "pending", adjustmentId: a.id, when: { date: a.effectiveDate, solved: true, fromBank: true }, estimated: false, status: confirmed ? "confirmed" : "difference" });
    });
    if (confirmed) residual = 0;
  } else if (best.pre) {
    const ms = [...new Set(equiv.map((r) => r.pre.month))].sort();
    items.push({ kind: "prepayment", amount: r0(best.pre.amount), source: "drift", estimated: true, when: ms.length === 1 ? { month: ms[0], solved: true } : { from: ms[0], to: ms[ms.length - 1], solved: false } });
  } else if (residual < -threshold) items.push({ kind: "unexplained", amount: r0(-residual), source: "drift", note: "the lender shows more owed than the plan does" });
  else if (residual > threshold) items.push({ kind: "unexplained", amount: r0(residual), source: "drift", note: "the plan shows more owed than the lender does" });

  // dates solved while something is left unexplained cannot be trusted: they are kept as the whole interval
  if (items.some((x) => x.kind === "unexplained")) unknown.forEach((it) => { it.when = { from: months[0] || incMonth, to: months[n - 1] || incMonth, solved: false }; });

  // 6. the totals over the interval are exact, from the two anchors; principal plus interest recovered is checked against the instalments and payments
  const prepay = items.filter((x) => x.kind === "prepayment").reduce((s, x) => s + x.amount, 0);
  const recoveredCheck = knownRec ? (() => { const rec = actual.principal + actual.interest; const expected = sim.emis + prepay; return { ok: Math.abs(rec - expected) <= Math.max(threshold, 3 * n), recovered: r0(rec), instalments: r0(sim.emis), prepayments: r0(prepay), gap: r0(rec - expected) }; })() : null;
  const rows = sim.rows.map((r) => ({ period: r.period, interest: r.interest, principal: r.principal, emi: r.emi, closingBalance: r.closingBalance, estimated: true }));
  return {
    hasPrev: true, prev: brief(prev), incoming: brief(inc), months: n, monthsIncluded: n - k, threshold,
    predicted: { outstanding: r0(sim0.outstanding), principal: r0(sim0.principal), interest: r0(sim0.interest), emis: r0(sim0.emis) },
    actual, diff: { outstanding: r0(inc.outstanding - sim0.outstanding) },
    items, pendingStatus, residual: r0(residual), recoveredCheck,
    totals: { exact: knownRec, principal: actual.principal, interest: actual.interest, recovered: knownRec ? actual.principal + actual.interest : null },
    rows, ok: items.every((x) => x.source === "pending" && x.status === "confirmed"),
  };
}

function brief(a) { return { asOfDate: a.asOfDate, outstanding: a.outstanding, state: a.state || null }; }

/** The bridges between a loan's stored anchors, oldest pair first: each is the drift report of the later anchor against the earlier, with the adjustments recorded inside the interval. */
export function loanBridges(store, accountId, opts) {
  const list = loanAnchors(store, accountId);
  const out = [];
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1], b = list[i];
    const report = driftReport(store, accountId, { ...b }, opts);
    const recorded = loanAdjustmentsOf(store, accountId).filter((x) => (x.effectiveDate != null ? x.effectiveDate > a.asOfDate && x.effectiveDate <= b.asOfDate : x.effectiveFrom >= monthOf(a.asOfDate) + "-01" && x.effectiveTo <= b.asOfDate));
    out.push({ from: a.asOfDate, to: b.asOfDate, report, recorded });
  }
  return out;
}
