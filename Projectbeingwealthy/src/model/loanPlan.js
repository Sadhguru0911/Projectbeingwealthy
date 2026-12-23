/**
 * The forward loan plan, generated from an anchor (V5_SCOPE.md 13 step 2, backlog 695; DATA_MODEL.md 3.9, design 5 Dec).
 *
 * An anchor is what a lender's loan account summary says on a date: the outstanding principal, the rate, the EMI and the
 * months left. From it the plan is worked out forward, month by month, and never stored: each month's interest on the
 * opening balance at the rate then in force (monthly rest), the instalment, the principal that is left over, and the closing
 * balance, until the loan clears with a smaller final instalment.
 *
 * Any lender: nothing here knows a lender's name or layout. Months are calendar months (YYYY-MM), the same key every loan
 * screen reads. The first generated month is the month after the anchor's as-of date; the outstanding is the opening balance
 * of that month.
 *
 * Two kinds of floating loan (the person, 5 Dec):
 *   emiFixed     the EMI stays and the tenure floats (usual for home loans). A rate change changes how many months are left.
 *   tenureFixed  the end date stays and the EMI is worked out again from the balance, the rate and the months left, whenever
 *                the rate or the balance changes.
 *
 * Adjustments (backlog 703) change the money side of the loan from a date. A balance-moving one (disbursement, prepayment) has an
 * amount; a term-changing one (rate, emi, tenure) has a new value. Each takes effect from the first month that starts on or
 * after its effective date, and one dated on or before the anchor is ignored (the anchor already includes it).
 * What a lender does to the EMI when the balance moves differs, so a balance-moving adjustment may say it: `emi` (the new EMI as
 * printed) or `months` (the EMI is worked out again over that many months, rounded up to the rupee). With neither, the EMI
 * stays (emiFixed) or is worked out again over the months left (tenureFixed). A real printed schedule showed one lender working
 * the EMI out again over the whole original tenure after each disbursement and leaving it alone when the rate changed.
 *
 * Rounding: interest is rounded to `decimals` places (default 0, whole rupees, as lenders print). It differs a little by lender,
 * so a plan is an estimate that the next summary corrects; it is never a fact about a month.
 *
 * Pure: no network, no storage, no React.
 */

const MAX_MONTHS = 600;
const pad = (n) => String(n).padStart(2, "0");

/** YYYY-MM plus n months, as YYYY-MM. */
export function addMonths(ym, n) {
  const [y, m] = String(ym).split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}
/** Whole months from a to b (YYYY-MM each); b later gives a positive number. */
export function monthsBetween(a, b) {
  const [ya, ma] = String(a).split("-").map(Number); const [yb, mb] = String(b).split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
}

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const roundTo = (n, d) => { const f = Math.pow(10, d); return Math.round(n * f) / f; };
// A computed instalment is rounded up to the rupee, as lenders print it (a back-test on a real printed schedule: 115,387.72 is printed 115,388 and 133,953.27 is 133,954).
const ceilTo = (n, d) => { const f = Math.pow(10, d); return Math.ceil(n * f - 1e-9) / f; };

/** The standard instalment for a balance, a yearly rate (percent) and a number of months. */
export function emiFor(outstanding, ratePercent, months) {
  if (!(outstanding > 0) || !(months > 0)) return null;
  const r = ratePercent / 1200;
  if (r === 0) return outstanding / months;
  return (outstanding * r) / (1 - Math.pow(1 + r, -months));
}
/** Months an EMI takes to clear a balance at a yearly rate (percent), as a fraction; null when the EMI never clears it. */
export function monthsToClear(outstanding, ratePercent, emi) {
  if (!(outstanding > 0) || !(emi > 0)) return null;
  const r = ratePercent / 1200;
  if (r === 0) return outstanding / emi;
  const x = 1 - (outstanding * r) / emi;
  if (x <= 0) return null;
  return -Math.log(x) / Math.log(1 + r);
}
/** The balance that an EMI at a yearly rate clears in exactly n months. */
export function outstandingFor(emi, ratePercent, months) {
  if (!(emi > 0) || !(months > 0)) return null;
  const r = ratePercent / 1200;
  if (r === 0) return emi * months;
  return (emi * (1 - Math.pow(1 + r, -months))) / r;
}
/** The yearly rate (percent) at which an EMI clears a balance in n months; by bisection, null when none fits between 0 and 100. */
export function rateFor(outstanding, emi, months) {
  if (!(outstanding > 0) || !(emi > 0) || !(months > 0)) return null;
  if (emi * months < outstanding) return null;
  let lo = 0, hi = 100;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2; const e = mid === 0 ? outstanding / months : emiFor(outstanding, mid, months);
    if (e > emi) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Do the printed figures agree with one another? Any three of the outstanding, the rate, the EMI and the months left give the
 * fourth, so the printed months are compared with the months the other three imply. Lenders show whole months, so a balance of up
 * to about one EMI left after the printed months is rounding, not an error.
 *
 * @param a  { outstanding, rate (percent: the rate as of the summary date where there is one), emi, remainingMonths }
 * @returns { ok, impliedMonths, printedMonths, gapMonths, residualAtPrintedEnd, reason }
 */
export function checkAnchorConsistency(a) {
  const P = num(a && a.outstanding), rate = num(a && a.rate), emi = num(a && a.emi), n = num(a && a.remainingMonths);
  if (!(P > 0) || rate === null || !(emi > 0) || !(n > 0)) return { ok: null, impliedMonths: null, printedMonths: n, gapMonths: null, residualAtPrintedEnd: null, reason: "missing" };
  const frac = monthsToClear(P, rate, emi);
  if (frac === null) return { ok: false, impliedMonths: null, printedMonths: n, gapMonths: null, residualAtPrintedEnd: null, reason: "emi-below-interest" };
  const implied = Math.ceil(frac - 1e-9);
  // What is still owed after the printed number of months: the balance left, in EMIs.
  const r = rate / 1200;
  const left = r === 0 ? Math.max(0, P - emi * n) : P * Math.pow(1 + r, n) - (emi * (Math.pow(1 + r, n) - 1)) / r;
  const residual = Math.round(left * 100) / 100;
  const gap = implied - n;
  const withinRounding = Math.abs(gap) <= 1 && Math.abs(residual) <= emi * 1.05;
  return { ok: withinRounding, impliedMonths: implied, printedMonths: n, gapMonths: gap, residualAtPrintedEnd: residual, reason: withinRounding ? null : (gap > 0 ? "more-months-than-printed" : "fewer-months-than-printed") };
}

/**
 * Which kind of floating loan is this? Told apart by the months elapsed plus the months left against the original tenure: when the
 * two do not add up to the original tenure, the tenure has floated and the EMI has stayed. When they do add up, one summary cannot
 * tell the two kinds apart, and emiFixed is assumed and said so.
 *
 * @param a  { firstEmiDate (YYYY-MM-DD), asOfDate, originalTermMonths, remainingMonths }
 */
export function detectEmiMode(a) {
  const first = a && isDay(a.firstEmiDate) ? a.firstEmiDate.slice(0, 7) : null, asOf = a && isDay(a.asOfDate) ? a.asOfDate.slice(0, 7) : null;
  const orig = num(a && a.originalTermMonths), rem = num(a && a.remainingMonths);
  if (!first || !asOf || !(orig > 0) || !(rem > 0)) return { mode: "emiFixed", basis: "assumed", reason: "not enough printed to tell" };
  const elapsed = monthsBetween(first, asOf) + 1; // EMIs from the first EMI month through the as-of month
  const sum = elapsed + rem;
  if (Math.abs(sum - orig) <= 1) return { mode: "emiFixed", basis: "assumed", elapsed, sum, reason: "elapsed plus left equals the original tenure, so one summary cannot tell the two kinds apart" };
  return { mode: "emiFixed", basis: "read", elapsed, sum, reason: "elapsed plus left differs from the original tenure by " + (sum - orig) + " months: the tenure has floated and the EMI has stayed" };
}

const BALANCE_KINDS = ["disbursement", "prepayment"];
const TERM_KINDS = ["rate", "emi", "tenure"];

/**
 * @param anchor  { asOfDate (YYYY-MM-DD), outstanding, rate (percent now in force), emi, remainingMonths (needed for tenureFixed and for tenure adjustments) }
 * @param opts    { mode: "emiFixed" | "tenureFixed" (default emiFixed), adjustments: [{ kind, effectiveDate, amount | value }], decimals (default 0), maxMonths }
 * @returns { rows, endPeriod, months, mode, assumptions, adjustmentsApplied, adjustmentsIgnored, warnings, error }
 *   rows: { period, openingBalance, interest, principal, emi, closingBalance, rate, adjustment (signed: up for a disbursement, down for a prepayment; 0 if none), notes }
 */
export function generatePlan(anchor, opts) {
  const o = opts || {}; const a = anchor || {};
  const decimals = Number.isInteger(o.decimals) ? o.decimals : 0;
  const mode = o.mode === "tenureFixed" ? "tenureFixed" : "emiFixed";
  const max = Number.isInteger(o.maxMonths) && o.maxMonths > 0 ? o.maxMonths : MAX_MONTHS;
  const fail = (error) => ({ rows: [], endPeriod: null, months: 0, mode, assumptions: null, adjustmentsApplied: [], adjustmentsIgnored: [], warnings: [], error });
  if (!isDay(a.asOfDate)) return fail("no-as-of-date");
  let balance = num(a.outstanding), rate = num(a.rate), emi = num(a.emi);
  if (!(balance > 0)) return fail("no-outstanding");
  if (rate === null || rate < 0 || rate > 100) return fail("no-rate");
  let remaining = num(a.remainingMonths); if (!(remaining > 0)) remaining = null;
  if (mode === "tenureFixed" && remaining === null) return fail("tenure-fixed-needs-months-left");
  if (!(emi > 0)) { if (mode === "tenureFixed") emi = ceilTo(emiFor(balance, rate, remaining), decimals); else return fail("no-emi"); }

  const anchorPeriod = a.asOfDate.slice(0, 7);
  const first = addMonths(anchorPeriod, 1);
  const warnings = []; const applied = []; const ignored = [];
  // Adjustments: kept in date order; one dated on or before the anchor is already in the anchor.
  const adjs = (Array.isArray(o.adjustments) ? o.adjustments : []).filter((x) => x && isDay(x.effectiveDate)).slice().sort((p, q) => p.effectiveDate.localeCompare(q.effectiveDate));
  const pending = [];
  adjs.forEach((x) => {
    const okKind = BALANCE_KINDS.includes(x.kind) ? num(x.amount) > 0 : TERM_KINDS.includes(x.kind) ? num(x.value) > 0 : false;
    if (!okKind) { ignored.push({ ...x, why: "not a usable adjustment" }); return; }
    if (x.effectiveDate <= a.asOfDate) { ignored.push({ ...x, why: "on or before the anchor date: already in the anchor" }); return; }
    pending.push(x);
  });
  // The first month that starts on or after the effective date.
  const startPeriod = (d) => (d.slice(8, 10) === "01" ? d.slice(0, 7) : addMonths(d.slice(0, 7), 1));

  const rows = [];
  let period = first;
  for (let i = 0; i < max && balance > 0; i++, period = addMonths(period, 1)) {
    const notes = []; let adjustment = 0; let recalc = false;
    // Adjustments that take effect from this month's opening.
    while (pending.length && startPeriod(pending[0].effectiveDate) <= period) {
      const x = pending.shift(); applied.push({ ...x, from: period });
      if (BALANCE_KINDS.includes(x.kind)) {
        const amt = x.kind === "disbursement" ? x.amount : Math.min(x.amount, balance);
        balance += x.kind === "disbursement" ? amt : -amt; adjustment += x.kind === "disbursement" ? amt : -amt; notes.push(x.kind + " " + amt);
        if (num(x.emi) > 0) { emi = x.emi; notes.push("emi " + x.emi); }
        else if (num(x.months) > 0 && balance > 0) { emi = ceilTo(emiFor(balance, rate, x.months), decimals); remaining = x.months; notes.push("emi worked out again over " + x.months + " months"); }
        else recalc = true;
      }
      else if (x.kind === "rate") { rate = x.value; recalc = true; notes.push("rate " + x.value + "%"); }
      else if (x.kind === "emi") { emi = x.value; notes.push("emi " + x.value); }
      else if (x.kind === "tenure") { remaining = x.value; emi = ceilTo(emiFor(balance, rate, remaining), decimals); notes.push("tenure " + x.value + " months; emi worked out again"); }
    }
    if (balance <= 0) { rows.push({ period, openingBalance: 0, interest: 0, principal: 0, emi: 0, closingBalance: 0, rate, adjustment, notes }); break; }
    // tenureFixed: the EMI is worked out again from the balance, the rate and the months left whenever either moves.
    if (mode === "tenureFixed" && recalc && remaining !== null && remaining > 0) emi = ceilTo(emiFor(balance, rate, remaining), decimals);
    const opening = balance;
    const interest = roundTo((opening * rate) / 1200, decimals);
    if (emi <= interest && opening > 0 && !(opening + interest <= emi)) {
      warnings.push("The EMI (" + emi + ") does not cover the month's interest (" + interest + ") from " + period + ", so the balance would not fall. The plan stops there.");
      rows.push({ period, openingBalance: opening, interest, principal: 0, emi, closingBalance: opening, rate, adjustment, notes: notes.concat("emi below interest") });
      return { rows, endPeriod: null, months: rows.length, mode, assumptions: { asOfDate: a.asOfDate, rate: num(a.rate), emi: num(a.emi), decimals }, adjustmentsApplied: applied, adjustmentsIgnored: ignored, warnings, error: "emi-below-interest" };
    }
    let pay = emi, principal;
    // The last month of a fixed tenure takes whatever is left, so rounding in the months before never adds a month.
    const lastOfFixedTenure = mode === "tenureFixed" && remaining !== null && remaining <= 1;
    if (opening + interest <= emi + 1e-9 || lastOfFixedTenure) { pay = roundTo(opening + interest, decimals); principal = opening; notes.push("final instalment"); }
    else principal = roundTo(emi - interest, decimals);
    balance = roundTo(opening - principal, decimals);
    if (remaining !== null) remaining = Math.max(0, remaining - 1);
    rows.push({ period, openingBalance: opening, interest, principal, emi: pay, closingBalance: balance, rate, adjustment, notes });
  }
  if (balance > 0) warnings.push("The loan does not clear within " + max + " months.");
  const end = rows.length && rows[rows.length - 1].closingBalance === 0 ? rows[rows.length - 1].period : null;
  return { rows, endPeriod: end, months: rows.length, mode, assumptions: { asOfDate: a.asOfDate, rate: num(a.rate), emi: num(a.emi), decimals }, adjustmentsApplied: applied, adjustmentsIgnored: ignored, warnings, error: null };
}

/**
 * The soft check of the printed end date. Lenders show whole months, so a plan that ends one month after the printed end, with less
 * than about one EMI still owed at the printed end, is rounding. Anything further is worth showing.
 *
 * @param plan        a generatePlan result
 * @param printedEnd  YYYY-MM-DD (the installment end date the lender printed)
 */
export function endDateCheck(plan, printedEnd) {
  if (!plan || !plan.endPeriod || !isDay(printedEnd)) return { ok: null, monthsGap: null, planEnd: plan && plan.endPeriod || null, printedEnd: isDay(printedEnd) ? printedEnd : null, owedAtPrintedEnd: null };
  const pe = printedEnd.slice(0, 7); const gap = monthsBetween(pe, plan.endPeriod);
  const row = plan.rows.find((r) => r.period === pe);
  const owed = row ? row.closingBalance : 0;
  const emi = plan.rows.length ? plan.rows[0].emi : 0;
  return { ok: Math.abs(gap) <= 1 && owed <= emi * 1.05, monthsGap: gap, planEnd: plan.endPeriod, printedEnd, owedAtPrintedEnd: owed };
}
