/**
 * A fixed deposit's value through time (DATA_MODEL.md 3.12 decision 3, backlog 646, 651).
 *
 * The receipt prints the principal, the rate, how interest is paid, the deposit date and the maturity date.
 * From those the app works out the interest so far, as of any day, and labels it derived. It applies the
 * printed rate and never invents one. Principal and interest are kept apart: `principal` is what went in,
 * `interest` is what it has earned and is still held in the deposit.
 *
 * Rules:
 *   cumulative   interest is added to the deposit. Compounded each `compounding` period (monthly, quarterly,
 *                half-yearly, yearly) on whole periods since the deposit date, then simple interest on the
 *                balance for the days left over. "simple" or "none" is simple interest on the principal.
 *                A receipt that does not print the compounding is worked out quarterly, the usual for a bank
 *                deposit, and the result says so (`compoundingAssumed`) so the screen can show it.
 *   payout       interest is paid out to a bank account as it is earned, so the deposit holds only the
 *                principal (the interest is a credit in the bank statement, not part of this value).
 *   maturity     interest stops at the maturity date. When the receipt printed a maturity amount, that
 *                amount is the value from the maturity date on.
 *
 * Pure: no clock (the date is given), no storage, no React. A recurring deposit is not worked out here
 * (its instalment dates are not known from the receipt): it keeps the value printed on it.
 */

const DAY = 86400000;
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);
const dayNumber = (s) => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return Math.floor(Date.UTC(y, m - 1, d) / DAY); };
const round2 = (n) => Math.round(n * 100) / 100;

/** Periods a year, for each compounding word. */
export const COMPOUNDING_PER_YEAR = { monthly: 12, quarterly: 4, "half-yearly": 2, yearly: 1 };
export const COMPOUNDING_CHOICES = ["monthly", "quarterly", "half-yearly", "yearly", "simple"];
export const DEFAULT_COMPOUNDING = "quarterly";

/** The date `months` months after `day`, keeping the day of the month (clamped to the month's last day). */
function addMonths(day, months) {
  const y = +day.slice(0, 4), m = +day.slice(5, 7) - 1, d = +day.slice(8, 10);
  const total = y * 12 + m + months, ny = Math.floor(total / 12), nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ny, nm, Math.min(d, last))).toISOString().slice(0, 10);
}

/**
 * @param terms  { depositDate, maturityDate?, ratePercent, interestMode: "cumulative"|"payout", compounding?, maturityAmount? }
 * @param principal  the amount deposited
 * @param atDate     YYYY-MM-DD, given by the caller
 * @returns {null | { principal, interest, total, throughDate, matured, derived, compoundingUsed, compoundingAssumed }}
 *          null when the terms are not enough to work anything out.
 */
export function accrue(terms, principal, atDate) {
  if (!terms || !isDay(terms.depositDate) || !isDay(atDate)) return null;
  if (terms.ratePercent === null || terms.ratePercent === undefined || terms.ratePercent === "" || principal === null || principal === undefined || principal === "") return null;
  const p = Number(principal), rate = Number(terms.ratePercent);
  if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(rate) || rate < 0) return null;
  const deposit = terms.depositDate.slice(0, 10);
  const maturity = isDay(terms.maturityDate) ? terms.maturityDate.slice(0, 10) : null;
  const matured = maturity !== null && atDate.slice(0, 10) >= maturity;
  const through = matured ? maturity : atDate.slice(0, 10);

  if (terms.interestMode === "payout") {
    return { principal: p, interest: 0, total: round2(p), throughDate: through, matured, derived: false, compoundingUsed: null, compoundingAssumed: false };
  }
  if (matured && Number.isFinite(Number(terms.maturityAmount)) && Number(terms.maturityAmount) >= p) {
    const total = round2(Number(terms.maturityAmount));
    return { principal: p, interest: round2(total - p), total, throughDate: through, matured, derived: false, compoundingUsed: null, compoundingAssumed: false };
  }
  if (through <= deposit) return { principal: p, interest: 0, total: round2(p), throughDate: through, matured, derived: true, compoundingUsed: null, compoundingAssumed: false };
  const days = dayNumber(through) - dayNumber(deposit);
  const r = rate / 100;
  const word = terms.compounding && (COMPOUNDING_PER_YEAR[terms.compounding] || terms.compounding === "simple" || terms.compounding === "none") ? terms.compounding : null;
  const used = word || DEFAULT_COMPOUNDING;
  let total;
  if (used === "simple" || used === "none") total = p * (1 + r * days / 365);
  else {
    const perYear = COMPOUNDING_PER_YEAR[used], stepMonths = 12 / perYear;
    let n = 0;
    while (addMonths(deposit, (n + 1) * stepMonths) <= through) n++;
    const rest = dayNumber(through) - dayNumber(addMonths(deposit, n * stepMonths));
    total = p * Math.pow(1 + r / perYear, n) * (1 + r * rest / 365);
  }
  total = round2(total);
  return { principal: p, interest: round2(total - p), total, throughDate: through, matured, derived: true, compoundingUsed: used, compoundingAssumed: word === null };
}

/** Does this entry carry terms the value can be worked out from? Set when the entry is saved (see the Other Investments form). */
export function accrues(entry) {
  return !!(entry && entry.terms && entry.terms.accrues === true);
}

/**
 * The deposits' entries with one more dated `atDate` for each fixed deposit whose newest entry (on or before `atDate`)
 * carries terms: its value on that day, principal and interest apart. Nothing is stored; the list is for reading figures
 * (net worth) and a deposit's newer typed or printed value, having no terms, is used as it is.
 */
export function rollFdEntries(accounts, entries, atDate) {
  const list = entries || [];
  if (!isDay(atDate)) return list;
  const day = atDate.slice(0, 10), extra = [];
  for (const a of accounts || []) {
    if (!a || a.type !== "otherInvestment" || a.assetSubtype !== "FD") continue;
    const mine = list.filter((e) => e.accountId === a.id && String(e.asOfDate).slice(0, 10) <= day).sort((x, y) => String(x.asOfDate).localeCompare(String(y.asOfDate)));
    const last = mine[mine.length - 1];
    if (!accrues(last) || String(last.asOfDate).slice(0, 10) >= day) continue;
    const principal = last.terms.principal !== undefined ? last.terms.principal : last.investedValue;
    const v = accrue(last.terms, principal, day);
    if (!v) continue;
    extra.push({ id: "fdroll-" + a.id, accountId: a.id, asOfDate: day, units: null, unitOfMeasure: null, costPerUnit: null, currentPerUnit: null,
      investedValue: v.principal, currentValue: v.total, interestSoFar: v.interest, derived: v.derived, virtual: true });
  }
  return extra.length ? [...list, ...extra] : list;
}

/** The value of one deposit today for display: its newest entry, rolled to `atDate` when it has terms. Null when it has no entry. */
export function fdValueOf(account, entries, atDate) {
  const mine = (entries || []).filter((e) => e.accountId === account.id).sort((a, b) => String(a.asOfDate).localeCompare(String(b.asOfDate)));
  const last = mine[mine.length - 1];
  if (!last) return null;
  if (accrues(last)) {
    const principal = last.terms.principal !== undefined ? last.terms.principal : last.investedValue;
    const v = accrue(last.terms, principal, atDate);
    if (v) return { ...v, entry: last, rolled: true };
  }
  return { principal: last.investedValue, interest: null, total: last.currentValue, entry: last, rolled: false, derived: false, matured: false };
}
