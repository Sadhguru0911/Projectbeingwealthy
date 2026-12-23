/**
 * The Debt screen's loan card, as plain data (backlog 750, DEBT_SCREEN_DESIGN.md). Pure: nothing here reads a store or writes one.
 * The screen only shows what these functions return, so each rule is tested without a browser.
 *
 * - keyTermsOf: the key-terms strip (loan amount, rate, EMI, due day, EMIs left, last EMI), each tagged "printed" (read from a lender document) or "worked out".
 * - scheduleWindow: the rows shown on the card itself: the last few before the next unpaid EMI and the next few after it.
 * - debtTopOf: the three tiles over all loans (still owed, EMIs each month, debt-free by).
 * - ordinal, monthYear: plain words for a day of the month and a month ("5th", "Jan 2027").
 */

import { clampDate } from "../inference/loanDue.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 1 -> "1st", 2 -> "2nd", 11 -> "11th", 23 -> "23rd". Anything that is not a whole day 1 to 31 gives null. */
export function ordinal(n) {
  const d = Number(n);
  if (!Number.isInteger(d) || d < 1 || d > 31) return null;
  const s = d % 100 >= 11 && d % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[d % 10] || "th";
  return d + s;
}

/** "2027-01" -> "Jan 2027". A value that is not a year and month is returned as it came (or a dash when empty). */
export function monthYear(ym) {
  const m = /^(\d{4})-(\d{2})/.exec(String(ym || ""));
  if (!m || +m[2] < 1 || +m[2] > 12) return ym ? String(ym) : "—";
  return MONTHS[+m[2] - 1] + " " + m[1];
}

/**
 * The key terms of one loan, in the order the strip shows them.
 * @param a { terms, rate, emi, due, months, planEnd, money }
 *   terms: the terms the latest loan summary printed (sanctionedAmount, endDate, ...), or {} / null when the loan has no summary
 *   rate, emi: what the plan runs on (the summary's own, so "printed"); null when not known
 *   due: dueInfo(...) for the loan: { day, source: "printed" | "debits" | null }
 *   months: the loan's schedule months (buildLoanScheduleList(...).months), each with a status; may be empty
 *   planEnd: "YYYY-MM" the plan ends, when known
 *   money: formats a rupee amount
 * @returns [{ key, label, value, tag }] where tag is "printed", "worked out" or "not known"
 */
export function keyTermsOf(a) {
  const x = a || {}, t = x.terms || {}, money = x.money || ((n) => String(n));
  const months = Array.isArray(x.months) ? x.months : [];
  const left = months.length ? months.filter((m) => m.status === "due" || m.status === "future" || m.status === "to confirm").length : null;
  const lastPeriod = x.planEnd || (months.length ? months[months.length - 1].period : null);
  const one = (key, label, value, tag) => ({ key, label, value: value == null ? "—" : value, tag: value == null ? "not known" : tag });
  const amount = t.sanctionedAmount != null ? t.sanctionedAmount : t.loanAmount; // the stored name is sanctionedAmount; loanAmount is what the reader calls it
  const dueDay = x.due && x.due.day != null ? ordinal(x.due.day) : null;
  const endPrinted = typeof t.endDate === "string" && /^\d{4}-\d{2}/.test(t.endDate) && lastPeriod && t.endDate.slice(0, 7) === lastPeriod;
  return [
    one("loanAmount", "Loan amount", typeof amount === "number" ? money(amount) : null, "printed"),
    one("rate", "Interest rate", typeof x.rate === "number" ? x.rate + "% a year" : null, "printed"),
    one("emi", "EMI", typeof x.emi === "number" ? money(x.emi) : null, "printed"),
    one("dueDay", "Due day", dueDay ? dueDay + " of each month" : null, x.due && x.due.source === "printed" ? "printed" : "worked out"),
    one("emisLeft", "EMIs left", left, "worked out"),
    one("lastEmi", "Last EMI", lastPeriod ? monthYear(lastPeriod) : null, endPrinted ? "printed" : "worked out"),
  ];
}

/**
 * The loan's months for the card: the schedule months the app already pairs with the bank (buildLoanScheduleList), then the plan's later months, which that list stops short of
 * (it reaches only to next month, where a debit can still be tied). A plan month is "future" and takes its due date from the last known one: the same day each month, clamped to the month's length.
 * @param months   buildLoanScheduleList(...).months (oldest first), possibly empty
 * @param planRows loanPlan(...).plan.rows ({ period, emi, principal, interest, closingBalance }), possibly empty
 * @returns the months, then the extra plan months (nothing is added when there is no plan or it ends inside the list)
 */
export function extendMonths(months, planRows) {
  const list = Array.isArray(months) ? months : [];
  const last = list.length ? list[list.length - 1].period : "";
  const dued = [...list].reverse().find((m) => m && typeof m.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(m.dueDate));
  const day = dued ? Number(dued.dueDate.slice(8, 10)) : null;
  const more = (Array.isArray(planRows) ? planRows : []).filter((r) => r && r.emi > 0 && r.period > last).map((r) => ({
    period: r.period, label: monthYear(r.period), dueDate: day ? clampDate(r.period, day) : null, emi: r.emi, principal: r.principal, interest: r.interest, closingBalance: r.closingBalance, status: "future", txn: null,
  }));
  return list.concat(more);
}

/**
 * The rows the card shows: up to `behind` rows just before the next unpaid EMI and up to `ahead` from it on.
 * "Unpaid" is a month whose status is due, to confirm or future. Rows before that (paid, "no debit" or "not checked") are all shown as they are, so a month with no
 * payment seen is never hidden behind the paid ones.
 * @param months buildLoanScheduleList(...).months (oldest first)
 * @returns { behind: [...], ahead: [...], hiddenBefore, hiddenAfter, total }
 */
export function scheduleWindow(months, opts) {
  const o = opts || {}, nBehind = o.behind == null ? 3 : o.behind, nAhead = o.ahead == null ? 6 : o.ahead;
  const list = Array.isArray(months) ? months : [];
  const isNext = (m) => m.status === "due" || m.status === "to confirm" || m.status === "future";
  let i = list.findIndex(isNext);
  if (i < 0) i = list.length; // everything is behind: a finished loan
  const before = list.slice(0, i), after = list.slice(i);
  return {
    behind: before.slice(Math.max(0, before.length - nBehind)),
    ahead: after.slice(0, nAhead),
    hiddenBefore: Math.max(0, before.length - nBehind),
    hiddenAfter: Math.max(0, after.length - nAhead),
    total: list.length,
  };
}

/**
 * The three tiles over all loans.
 * @param loans [{ owed, emi, lastPeriod }] one per loan with data (a closed loan has emi null); credit cards are not here, they have no EMI
 * @returns { owed, emiPerMonth, emiCount, debtFreeBy, debtFreeLoans }
 *   debtFreeBy is the latest last EMI among the loans, as "YYYY-MM", or null when no loan says; `debtFreeLoans` is how many loans it covers, so the tile can say when it is partial
 */
export function debtTopOf(loans) {
  const list = (loans || []).filter(Boolean);
  const emis = list.filter((l) => typeof l.emi === "number" && l.emi > 0);
  const ends = list.map((l) => l.lastPeriod).filter(Boolean).sort();
  return {
    owed: list.reduce((s, l) => s + (l.owed || 0), 0),
    emiPerMonth: emis.reduce((s, l) => s + l.emi, 0),
    emiCount: emis.length,
    debtFreeBy: ends.length ? ends[ends.length - 1] : null,
    debtFreeLoans: ends.length,
  };
}
