/**
 * Loan schedule reading: the pure part (backlog 668 and 669, 3 Dec).
 *
 * What a lender's amortisation page prints, and what the app does with it:
 *  - Each row covers a period (From Date to Date), not one due day. A row is keyed by its FROM date, so the same month
 *    in two different years can never meet, and a range such as "01-JAN-22 to 31-JAN-22" is accepted as it is printed.
 *  - A row that moves the balance without being an instalment (a disbursement or a prepayment: an amount in the
 *    Prep/Adj/Disb column, with no EMI, principal or interest) is not an instalment. It is kept apart as an
 *    "adjustment", so every month still has exactly one instalment row and nothing downstream has to change.
 *  - The balance rule becomes: opening + adjustment - principal = closing.
 *  - The interest on a row is checked against its own rate: opening x rate / 12 (advisory, not a reason to refuse a row).
 */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n) => String(n).padStart(2, "0");
const realDay = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };

/** One printed date to YYYY-MM-DD, or "" when it is not a date we can read for certain.
 *  Reads: 2022-01-31, 31-JAN-22, 31-Jan-2022, 31 Jan 2022, 31/01/2022, 31-01-22. */
export function parseLoanDate(v) {
  if (v === null || v === undefined) return "";
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return realDay(+m[1], +m[2], +m[3]) ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])}` : "";
  m = s.match(/^(\d{1,2})[\s\-\/.]([A-Za-z]{3,9})[\s\-\/.,]*(\d{2}|\d{4})$/);
  if (m) {
    const mon = MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)) + 1;
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return mon && realDay(y, mon, +m[1]) ? `${y}-${pad(mon)}-${pad(+m[1])}` : "";
  }
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return realDay(y, +m[2], +m[1]) ? `${y}-${pad(+m[2])}-${pad(+m[1])}` : "";
  }
  return "";
}

/** "01-JAN-22 to 31-JAN-22" (or with a dash) to { from, to }; a single date gives from only; anything else gives empty strings. */
export function parsePeriodRange(text) {
  const s = String(text == null ? "" : text).trim();
  if (!s) return { from: "", to: "" };
  const parts = s.split(/\s+(?:to|till|until|-|–|—)\s+/i);
  if (parts.length === 2) return { from: parseLoanDate(parts[0]), to: parseLoanDate(parts[1]) };
  return { from: parseLoanDate(s), to: "" };
}

/** A month label to YYYY-MM, or "" when it is not one we can read for certain (3 Dec, backlog 678).
 *  Reads: 2026-01, Jan 2026, January 2026, Jan-26, JAN-2026, 01/2026. A bare 01/26 is NOT read: it could be a day. */
export function parseLoanMonth(v) {
  if (v === null || v === undefined) return "";
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m) return +m[2] >= 1 && +m[2] <= 12 ? `${m[1]}-${pad(+m[2])}` : "";
  m = s.match(/^([A-Za-z]{3,9})[\s\-\/.,]*(\d{2}|\d{4})$/);
  if (m) {
    const mon = MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)) + 1;
    return mon ? `${m[2].length === 2 ? 2000 + +m[2] : +m[2]}-${pad(mon)}` : "";
  }
  m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) return +m[1] >= 1 && +m[1] <= 12 ? `${m[2]}-${pad(+m[1])}` : "";
  return "";
}

/** YYYY-MM plus n months (n may be negative), as YYYY-MM. */
export function addMonths(ym, n) {
  const [y, m] = String(ym).split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const round2 = (n) => Math.round(n * 100) / 100;

/** A row is an adjustment (disbursement or prepayment) when money moved the balance and no instalment was due:
 *  an amount in the Prep/Adj/Disb column, or a balance that changed, with EMI, principal and interest all nothing. */
export function isAdjustmentRow(r) {
  const emi = num(r.emi) || 0, prin = num(r.principal) || 0, int = num(r.interest) || 0;
  if (emi !== 0 || prin !== 0 || int !== 0) return false;
  const adj = num(r.adjustment);
  if (adj !== null && adj !== 0) return true;
  const open = num(r.openingBalance), close = num(r.closingBalance);
  return open !== null && close !== null && open !== close;
}

/** The signed amount of an adjustment: up for a disbursement, down for a prepayment.
 *  The printed amount is trusted for its size; the balances decide the sign (closing - opening + principal). */
export function adjustmentAmount(r) {
  const printed = num(r.adjustment), open = num(r.openingBalance), close = num(r.closingBalance);
  const moved = open !== null && close !== null ? round2(close - open + (num(r.principal) || 0)) : null;
  if (printed !== null && printed !== 0) {
    if (moved !== null && Math.abs(Math.abs(moved) - Math.abs(printed)) <= 5) return moved;
    return printed;
  }
  return moved;
}

/** Arithmetic on one row: EMI = principal + interest, and opening + adjustment - principal = closing (Rs 5 for rounding).
 *  `adjustment` is the signed amount on this row, nothing when there is none. */
export function reconcileLoanRow(e) {
  const tol = 5;
  const emiCheck = Math.abs((e.principal + e.interest) - e.emi) <= tol;
  const balanceCheck = Math.abs((e.openingBalance + (e.adjustment || 0) - e.principal) - e.closingBalance) <= tol;
  return { emiCheck, balanceCheck, reconciled: emiCheck && balanceCheck };
}

/** Interest against the row's own rate: opening x rate / 12, within Rs 2. Advisory: a lender that charges by the day
 *  will not match, so a failure is shown, never used to refuse a row. Null when there is no rate or nothing to check. */
export function rateCheck(e) {
  if (!(num(e.rate) > 0) || !(e.openingBalance > 0) || !(num(e.interest) > 0)) return null;
  return Math.abs(Math.round((e.openingBalance * e.rate) / 1200) - e.interest) <= 2;
}

/** The whole page to rows. `raw` is the list the reader returned: each item has period or fromDate/toDate, balances,
 *  emi, principal, interest, and optionally tranType, adjustment, rate, months, emiReceivable, dueDate.
 *  Returns { entries, adjustments, skippedCount }. Entries are the instalments (one per month, key `period` = YYYY-MM of
 *  the FROM date); adjustments are the disbursements and prepayments, kept beside them. */
export function buildLoanRows(raw) {
  const entries = [], adjustments = [];
  let skippedCount = 0;
  (raw || []).forEach((row) => {
    const rng = parsePeriodRange(row.period);
    const from = parseLoanDate(row.fromDate) || (rng.to ? rng.from : ""); // a single date in the period text is a due date, not a From date (3 Dec, backlog 678)
    const to = parseLoanDate(row.toDate) || rng.to;
    const rawPeriod = (row.period == null ? "" : String(row.period)).trim();
    // What the row prints decides how its month is found (3 Dec, backlog 678): a From date gives it; else a month label; else a due date or an instalment
    // number, which cannot give it until the timing (arrears or advance) is known, so the row is kept without a period and placed later (placeLoanRows).
    const monthLabel = from ? "" : (parseLoanMonth(row.month) || parseLoanMonth(rawPeriod));
    const dueRead = from || monthLabel ? "" : (parseLoanDate(row.dueDate) || parseLoanDate(rawPeriod));
    const nth = Number.isInteger(row.instalmentNumber) && row.instalmentNumber > 0 ? row.instalmentNumber : null;
    const period = from ? from.slice(0, 7) : monthLabel;
    if (!period && !dueRead && !nth) { skippedCount += 1; return; }
    const opening = num(row.openingBalance) ?? 0, principal = num(row.principal) ?? 0, interest = num(row.interest) ?? 0, closing = num(row.closingBalance) ?? 0;
    const printedEmi = num(row.emi);
    if (opening === 0 && principal === 0 && interest === 0 && closing === 0 && !(num(row.adjustment))) { skippedCount += 1; return; }
    const base = { openingBalance: opening, emi: printedEmi ?? round2(principal + interest), principal, interest, closingBalance: closing };
    const dates = { ...(from ? { fromDate: from } : {}), ...(to ? { toDate: to } : {}) };
    if (isAdjustmentRow({ ...base, adjustment: row.adjustment })) {
      const amount = adjustmentAmount({ ...base, adjustment: row.adjustment });
      const adjPeriod = period || (dueRead ? dueRead.slice(0, 7) : ""); // a prepayment or disbursement happens on its own date: no arrears shift
      if (!adjPeriod) { skippedCount += 1; return; }
      const adj = { period: adjPeriod, ...dates, kind: amount < 0 ? "prepayment" : "disbursement", amount, openingBalance: opening, closingBalance: closing };
      adj.reconciled = Math.abs(opening + amount - closing) <= 5;
      adjustments.push({ ...adj, include: true });
      return;
    }
    const e = { ...(period ? { period } : {}), ...dates, ...base };
    if (nth) e.instalmentNumber = nth;
    if (num(row.adjustment)) e.adjustment = adjustmentAmount({ ...base, adjustment: row.adjustment });
    if (num(row.rate) !== null) e.rate = row.rate;
    if (num(row.months) !== null) e.months = row.months;
    if (num(row.emiReceivable) !== null) e.emiReceivable = row.emiReceivable;
    const due = parseLoanDate(row.dueDate) || dueRead; // the date the lender prints for the EMI, when it prints one; kept as printed, never the period
    if (due) e.dueDate = due;
    entries.push({ ...e, ...reconcileLoanRow(e), rateOk: rateCheck(e), include: true });
  });
  return { entries, adjustments, skippedCount };
}

/** Rows that print no From date and no month (only a due date, or only an instalment number) have no period yet (3 Dec, backlog 678). ONE rule (731, 8 Dec): the
 *  row is the due month, so they get their period from the due date and no arrears or advance question is asked:
 *   - a due date: the period is that date's month, and the due date stays on the row;
 *   - an instalment number n: the first EMI date's month plus n - 1 is the due month, and the due date is the first EMI's day in that month (clamped to its end).
 *     Instalment 1 is the loan's first EMI, so a page that starts later still lines up.
 *  Returns { entries, adjustments, needs, unplaced }: needs is "firstEmiDate" (a numbered row waits for the first EMI date) or null; unplaced is how many rows have no
 *  period yet. Rows with a period are never touched. Same order. */
/** A day of a month YYYY-MM, clamped to the month's last day. */
const dayOfMonth = (ym, day) => { const [y, m] = ym.split("-").map(Number); const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return `${ym}-${String(Math.min(day, last)).padStart(2, "0")}`; };
export function placeLoanRows({ entries, adjustments, firstEmiDate } = {}) {
  const first = parseLoanDate(firstEmiDate);
  let needs = null, unplaced = 0;
  const placed = (entries || []).map((e) => {
    if (e.period) return e;
    if (e.dueDate) return { ...e, period: e.dueDate.slice(0, 7) };
    if (e.instalmentNumber) {
      if (!first) { needs = "firstEmiDate"; unplaced += 1; return e; }
      const period = addMonths(first.slice(0, 7), e.instalmentNumber - 1);
      return { ...e, period, dueDate: dayOfMonth(period, Number(first.slice(8, 10))) };
    }
    unplaced += 1; return e;
  });
  return { entries: placed, adjustments: adjustments || [], needs, unplaced };
}

/** Do the rows connect? Each row's opening must be the previous row's closing, with the adjustments between them counted. Rows are taken in date order. Where an adjustment
 *  sits between two rows is found by the arithmetic, not by its date (731, 8 Dec: a row is the month it falls due, while a disbursement belongs to the interest period before
 *  that, so a date can put it one row off and no timing is assumed to correct it): at a break, the next adjustments in date order are tried, and the break is closed when
 *  the previous closing, through them, reaches the next opening. A break nothing closes is a gap. */
export function checkLoanContinuity(entries, adjustments) {
  const rows = (entries || []).map((e) => ({ at: e.fromDate || (e.period ? `${e.period}-01` : (e.dueDate || String(e.instalmentNumber || 0).padStart(6, "0"))), open: e.openingBalance, close: e.closingBalance, period: e.period }))
    .sort((a, b) => a.at.localeCompare(b.at));
  const adjs = (adjustments || []).map((a) => ({ at: a.fromDate || `${a.period}-01`, open: a.openingBalance, close: a.closingBalance })).sort((a, b) => a.at.localeCompare(b.at));
  const near = (x, y) => Math.abs(x - y) <= 5;
  const gaps = []; let used = 0;
  for (let i = 0; i < rows.length - 1; i++) {
    if (near(rows[i].close, rows[i + 1].open)) continue;
    let bal = rows[i].close, k = used, joined = false;
    while (k < adjs.length && near(bal, adjs[k].open)) { bal = adjs[k].close; k += 1; if (near(bal, rows[i + 1].open)) { joined = true; break; } }
    if (joined) used = k; else gaps.push({ afterPeriod: rows[i].period, expectedOpening: rows[i].close, actualOpening: rows[i + 1].open });
  }
  return gaps;
}

/** The loan-level terms the page printed, only what was actually read: a number that is not above nothing, a blank text,
 *  or a date that is not a real day is left out, never guessed. */
export function cleanLoanTerms(t) {
  const out = {};
  const pos = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  [["sanctionedAmount", pos(t && t.sanctionedAmount)], ["currentRate", pos(t && t.currentRate)], ["originalTermMonths", pos(t && t.originalTermMonths)], ["currentEmi", pos(t && t.currentEmi)]]
    .forEach(([k, v]) => { if (v !== null) out[k] = v; });
  if (t && (t.rateType === "fixed" || t.rateType === "floating")) out.rateType = t.rateType;
  if (t && typeof t.productCode === "string" && t.productCode.trim()) out.productCode = t.productCode.trim();
  const d = parseLoanDate(t && t.documentDate);
  if (d) out.documentDate = d;
  // When the EMI is paid, only if the document says so in words (3 Dec): kept with the words as printed, so the person can see why.
  const mode = t && typeof t.emiMode === "string" ? t.emiMode.trim().toLowerCase().replace(/^(emi\s+)?(in\s+)?/, "").replace(/\s+emi$/, "") : "";
  if (mode === "arrears" || mode === "arrear" || mode === "advance") {
    out.emiMode = mode === "advance" ? "advance" : "arrears";
    if (typeof t.emiModeText === "string" && t.emiModeText.trim()) out.emiModeText = t.emiModeText.trim().slice(0, 80);
  }
  const first = parseLoanDate(t && t.firstEmiDate);
  if (first) out.firstEmiDate = first;
  return out;
}
