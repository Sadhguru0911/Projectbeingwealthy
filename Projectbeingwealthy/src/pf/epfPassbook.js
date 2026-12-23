/** EPF passbook reader, the clean-up and the checks (backlog 347). Pure. Nothing here calls the network and nothing is saved.
 *  readEpfPassbook(answer) -> a reading: the header, the three balances at the start and the end, every row, the printed year totals, and the checks.
 *  The checks use exact rupee equality (a passbook prints whole rupees). A failed check never blocks the reading; it is shown.
 *  The three columns are kept apart: employee, employer, and pension (EPS). The pension balance is not part of the withdrawable corpus (decided 23 Oct). */
export { EPF_SCHEMA, EPF_PROMPT } from "./epfSchema.js";

const COLS = ["employee", "employer", "pension"];
const isIso = (s) => { if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d = new Date(s + "T00:00:00Z"); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; }; // a real calendar day: 31 February is not one
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** A rupee amount: a number, or a string such as "1,33,353". Anything else (N/A, a dash, empty) is null. */
export function toMoney(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^-?[\d,]+(\.\d+)?$/.test(v.trim())) return Number(v.replace(/,/g, ""));
  return null;
}
/** A date as YYYY-MM-DD. Accepts ISO or the printed dd-mm-yyyy / dd/mm/yyyy (with an optional time after it). Else null. */
export function toDate(v) {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (isIso(s)) return s;
  const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s.*)?$/.exec(s);
  if (m) { const iso = m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"); return isIso(iso) ? iso : null; }
  return null;
}
/** A wage month as YYYY-MM. Accepts YYYY-MM, "Mar-2023" or "03-2023". Else null. */
export function toMonth(v) {
  if (typeof v !== "string") return null;
  const s = v.trim();
  let m = /^(\d{4})-(\d{2})$/.exec(s); if (m && +m[2] >= 1 && +m[2] <= 12) return s;
  m = /^([A-Za-z]{3})[A-Za-z]*[- ](\d{4})$/.exec(s); if (m && MONTHS[m[1].toLowerCase()]) return m[2] + "-" + String(MONTHS[m[1].toLowerCase()]).padStart(2, "0");
  m = /^(\d{2})-(\d{4})$/.exec(s); if (m && +m[1] >= 1 && +m[1] <= 12) return m[2] + "-" + m[1];
  return null;
}
const text = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max || 120) : null);
const three = (o) => { const r = {}; COLS.forEach((c) => { r[c] = o && typeof o === "object" ? toMoney(o[c]) : null; }); return r; };
const allThree = (t) => COLS.every((c) => t[c] !== null);
const sumRows = (rows, pick) => { const r = { employee: 0, employer: 0, pension: 0 }; rows.forEach((x) => COLS.forEach((c) => { r[c] += x[c] || 0; })); return r; };
const same = (a, b) => COLS.every((c) => a[c] === b[c]);
const fy = (s) => { const m = /^(\d{4})\s*[-/]\s*(\d{2}|\d{4})$/.exec(String(s || "").trim()); return m ? { from: +m[1], to: m[2].length === 2 ? +(m[1].slice(0, 2) + m[2]) : +m[2] } : null; };

export function readEpfPassbook(answer) {
  const a = answer && typeof answer === "object" ? answer : {};
  const problems = [];
  const documentType = text(a.document_type, 40) || "unclear";
  const opening = a.opening && typeof a.opening === "object" ? { uptoDate: toDate(a.opening.upto_date), ...three(a.opening), quote: text(a.opening.quote, 300) } : null;
  const closing = a.closing && typeof a.closing === "object" ? { asOnDate: toDate(a.closing.as_on_date), ...three(a.closing), quote: text(a.closing.quote, 300) } : null;
  const ia = a.interest && typeof a.interest === "object" ? a.interest : null;
  const interest = ia ? { printed: ia.printed !== false && COLS.some((c) => toMoney(ia[c]) !== null), uptoDate: toDate(ia.upto_date), ...three(ia), quote: text(ia.quote, 300) } : { printed: false, uptoDate: null, employee: null, employer: null, pension: null, quote: null };
  const ta = a.year_totals && typeof a.year_totals === "object" ? a.year_totals : null;
  const totals = ta ? { contributions: three(ta.contributions), transferIns: three(ta.transfer_ins), withdrawals: three(ta.withdrawals), quote: text(ta.quote, 300) } : null;
  const lines = (Array.isArray(a.lines) ? a.lines : []).map((x, i) => {
    const type = typeof x.type === "string" && /^(CR|DR)$/i.test(x.type.trim()) ? x.type.trim().toUpperCase() : null;
    const row = { wageMonth: toMonth(x.wage_month), date: toDate(x.date), type, particulars: text(x.particulars, 160), wagesEpf: toMoney(x.wages_epf), wagesEps: toMoney(x.wages_eps), ...three(x), page: Number.isInteger(x.page) ? x.page : null };
    if (!type) problems.push("Row " + (i + 1) + " has no CR or DR type; it is left out of the checks.");
    if (!row.date) problems.push("Row " + (i + 1) + " has no readable date.");
    return row;
  });

  const checks = [];
  const add = (id, ok, label, detail) => checks.push({ id, ok, label, detail: detail || null });
  const typed = lines.filter((r) => r.type);
  const credits = sumRows(typed.filter((r) => r.type === "CR")), debits = sumRows(typed.filter((r) => r.type === "DR"));

  add("columns", !!(opening && closing && allThree(opening) && allThree(closing)), "Opening and closing balances are printed for employee, employer and pension");
  if (opening && closing && allThree(opening) && allThree(closing)) {
    const i = interest.printed ? { employee: interest.employee || 0, employer: interest.employer || 0, pension: interest.pension || 0 } : { employee: 0, employer: 0, pension: 0 };
    const expected = {}; COLS.forEach((c) => { expected[c] = opening[c] + credits[c] - debits[c] + i[c]; });
    add("balance", same(expected, closing), "Opening + credits - debits + interest = closing, in all three columns", same(expected, closing) ? null : { expected, printed: { employee: closing.employee, employer: closing.employer, pension: closing.pension } });
  } else add("balance", null, "Opening + credits - debits + interest = closing, in all three columns", "not checked: a balance is missing");
  if (totals && allThree(totals.contributions) && allThree(totals.transferIns) && allThree(totals.withdrawals)) {
    const cr = {}; COLS.forEach((c) => { cr[c] = totals.contributions[c] + totals.transferIns[c]; });
    add("totals", same(credits, cr) && same(debits, totals.withdrawals), "Rows add up to the printed year totals", same(credits, cr) && same(debits, totals.withdrawals) ? null : { creditRows: credits, printedContributionsPlusTransferIns: cr, debitRows: debits, printedWithdrawals: totals.withdrawals });
  } else add("totals", null, "Rows add up to the printed year totals", "not checked: the year totals are not all printed");
  const f = fy(a.financial_year);
  if (f && closing && closing.asOnDate) add("year", closing.asOnDate === f.to + "-03-31" && (!opening || !opening.uptoDate || opening.uptoDate.slice(0, 4) === String(f.from) || opening.uptoDate === f.from + "-04-01" || opening.uptoDate === f.from + "-03-31"), "The closing date is 31 March at the end of the financial year");
  else add("year", null, "The closing date is 31 March at the end of the financial year", "not checked: the year or the closing date is missing");

  const ranCount = checks.filter((c) => c.ok !== null).length;
  const failed = checks.filter((c) => c.ok === false);
  return {
    documentType, isPassbook: documentType === "epf_passbook",
    header: { establishmentId: text(a.establishment_id, 40), establishmentName: text(a.establishment_name, 120), memberId: text(a.member_id, 40), memberName: text(a.member_name, 120), uan: text(a.uan, 20) },
    financialYear: text(a.financial_year, 12), printedOn: toDate(a.printed_on),
    opening, lines, totals, interest, closing, checks, problems,
    notAdding: failed.length > 0, checksRun: ranCount,
    notFound: Array.isArray(a.not_found) ? a.not_found.filter((s) => typeof s === "string").slice(0, 20) : [],
  };
}

/** What would be saved from a reading, in the app's own shapes (the saving itself is the next step, the PF card).
 *  corpus = employee + employer closing balance. Pension (EPS) is kept apart and is not part of corpus.
 *  status is "closed" when employee and employer balances are both zero. One account per member id. balanceAsOf is the printed-on date (the closing line's own date can be later). */
export function passbookRecord(reading, ids) {
  const r = reading, c = r.closing;
  const ok = r.isPassbook && c && c.employee !== null && c.employer !== null;
  if (!ok) return null;
  const lastRowDate = r.lines.map((x) => x.date).filter(Boolean).sort().pop() || null;
  const balanceAsOf = r.printedOn || lastRowDate || c.asOnDate;
  const account = { assetSubtype: "PF", pfKind: "EPF", memberId: r.header.memberId, establishmentId: r.header.establishmentId, establishmentName: r.header.establishmentName, holderName: r.header.memberName, uan: r.header.uan, status: c.employee + c.employer === 0 ? "closed" : "active" };
  const entry = {
    asOfDate: balanceAsOf, financialYear: r.financialYear, source: "epf_passbook",
    employeeBalance: c.employee, employerBalance: c.employer, pensionBalance: c.pension,
    currentValue: c.employee + c.employer, investedValue: null, units: null, costPerUnit: null, currentPerUnit: null, checksFailed: r.notAdding,
  };
  const out = [];
  if (r.opening) out.push({ kind: "opening", date: r.opening.uptoDate, employee: r.opening.employee, employer: r.opening.employer, pension: r.opening.pension });
  r.lines.forEach((x) => out.push({ kind: x.type === "DR" ? "withdrawal" : /transfer/i.test(x.particulars || "") ? "transfer-in" : "contribution", date: x.date, wageMonth: x.wageMonth, particulars: x.particulars, wagesEpf: x.wagesEpf, wagesEps: x.wagesEps, employee: x.employee, employer: x.employer, pension: x.pension }));
  if (r.interest.printed) out.push({ kind: "interest", date: r.interest.uptoDate, employee: r.interest.employee, employer: r.interest.employer, pension: r.interest.pension });
  out.push({ kind: "closing", date: c.asOnDate, employee: c.employee, employer: c.employer, pension: c.pension });
  return { account, entry, lines: out.map((l) => ({ ...l, financialYear: r.financialYear })), ids: ids || null };
}

/** A UAN or member id for display, hidden except its last 4 digits (the person can reveal it). */
export const hiddenId = (v) => { const s = String(v || ""); return s.length <= 4 ? s : "•".repeat(Math.min(s.length - 4, 12)) + s.slice(-4); };
