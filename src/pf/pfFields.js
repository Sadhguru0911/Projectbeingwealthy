/**
 * From a passbook reading to what the Other Investments form takes (V5.7 step 7, backlog 347, 348, 655, 656). Pure.
 *
 * A PF or PPF reader gives the form what every other-investment reader gives it (institution, subtype, as-of date, current value) and one more thing, `pf`:
 * the account's own details, the balances, the checks, and the passbook's entries as EVENTS.
 *
 * Every event is NON-CASH (decided 2 Dec). It records that money moved inside the PF account (a contribution, a transfer in, interest credited, a withdrawal).
 * It is not a bank transaction, so it is kept off the transactions list and never reaches cash flow, savings, income, or the invested-in and invested-out totals.
 * The cash side of a PPF deposit or a PF withdrawal is the bank statement's own row; `matchBankSide` only points at that row, so the two are never added together.
 * The classification on each event (DATA_MODEL.md 3.2) is what it will carry when events are promoted to the model.
 */
import { readEpfPassbook, passbookRecord } from "./epfPassbook.js";
import { readPpfStatement } from "./ppfStatement.js";

const CLASS = {
  contribution: { category: "Investment", subCategory: "Add" },
  "transfer-in": { category: "Investment", subCategory: "Add" },
  deposit: { category: "Investment", subCategory: "Add" },
  withdrawal: { category: "Investment", subCategory: "Redemption" },
  interest: { category: "Income", subCategory: "Interest" },
};
const r2 = (x) => Math.round(x * 100) / 100;

/** The EPF reading as form fields. null when it is not an EPF passbook or the closing balances are not printed. */
export function epfFields(answer) {
  const reading = readEpfPassbook(answer);
  const rec = passbookRecord(reading);
  if (!rec) return null;
  const events = rec.lines.filter((l) => l.kind !== "opening" && l.kind !== "closing").map((l) => ({
    kind: l.kind, date: l.date, wageMonth: l.wageMonth || null, particulars: l.particulars || null,
    employee: l.employee, employer: l.employer, pension: l.pension,
    // What moved in all, the three columns together; the pension part is split out above and never counts as the person's corpus.
    amount: r2((l.employee || 0) + (l.employer || 0) + (l.pension || 0)),
    direction: l.kind === "withdrawal" ? "out" : "in", cash: false, ...CLASS[l.kind],
  })).filter((e) => e.amount > 0);
  const e = rec.entry;
  const notes = [];
  if (reading.notAdding) notes.push("Some checks on this passbook did not pass (shown below). Look at the figures before you add it.");
  if (rec.account.status === "closed") notes.push("The employee and employer balances are zero, so this account is marked closed. The pension balance stays apart.");
  return {
    institution: rec.account.establishmentName || null, assetSubtype: "PF",
    asOfDate: e.asOfDate, units: null, unitOfMeasure: null, costPerUnit: null, currentPerUnit: null, investedValue: null, currentValue: e.currentValue,
    note: notes.length ? notes.join(" ") : null,
    pf: {
      kind: "EPF", reference: { field: "memberId", value: rec.account.memberId || null },
      account: { pfKind: "EPF", memberId: rec.account.memberId, establishmentId: rec.account.establishmentId, uan: rec.account.uan, status: rec.account.status },
      balances: { employee: e.employeeBalance, employer: e.employerBalance, pension: e.pensionBalance },
      opening: reading.opening ? { date: reading.opening.uptoDate, employee: reading.opening.employee, employer: reading.opening.employer, pension: reading.opening.pension } : null,
      financialYear: e.financialYear, events, checks: reading.checks, checksFailed: reading.notAdding, problems: reading.problems,
    },
  };
}

/** The PPF reading as form fields. null when it is not a PPF statement or no closing balance can be found. */
export function ppfFields(answer) {
  const reading = readPpfStatement(answer);
  if (!reading.isStatement || !reading.closing || reading.closing.amount === null) return null;
  const asOf = reading.closing.date || reading.periodTo || ([...reading.lines].reverse().find((l) => l.date) || {}).date || null;
  const events = reading.lines.map((l) => ({
    kind: l.kind, date: l.date, particulars: l.particulars, amount: l.amount, direction: l.direction, cash: false, ...(CLASS[l.kind] || { category: "Investment", subCategory: l.direction === "in" ? "Add" : "Redemption" }), // "other": a credit or a debit the statement does not name
  }));
  const notes = [];
  if (reading.notAdding) notes.push("Some checks on this statement did not pass (shown below). Look at the figures before you add it.");
  if (reading.closing.from === "last row") notes.push("No closing balance was printed, so the balance on the last row is used.");
  if (!asOf) notes.push("No date was printed for the balance. Enter it below.");
  else if (!/-03-31$/.test(asOf)) notes.push("PPF interest is added once a year, on 31 March, so this balance does not include interest earned since then.");
  return {
    institution: reading.institution, assetSubtype: "PPF",
    asOfDate: asOf, units: null, unitOfMeasure: null, costPerUnit: null, currentPerUnit: null, investedValue: null, currentValue: reading.closing.amount,
    note: notes.length ? notes.join(" ") : null,
    pf: {
      kind: "PPF", reference: { field: "accountNumber", value: reading.accountNumber },
      account: { pfKind: "PPF", accountNumber: reading.accountNumber, status: "active" },
      balances: { balance: reading.closing.amount },
      opening: reading.opening && reading.opening.amount !== null ? { date: reading.opening.date, balance: reading.opening.amount } : null,
      financialYear: null, events, checks: reading.checks, checksFailed: reading.notAdding, problems: reading.problems,
    },
  };
}

const DAY = 86400000;
const dayNum = (s) => Date.parse(s + "T00:00:00Z") / DAY;

/**
 * Point a PF event at the bank row that is its cash side, so the two are not counted as two things. Display only: nothing here changes a total.
 *  - a PPF deposit (money in) matches a bank DEBIT of the same amount within `window` days;
 *  - a withdrawal (money out) matches a bank CREDIT of the same amount within `window` days;
 *  - an EPF contribution, a transfer in and interest never match: they have no bank side (contributions come out of salary before it is paid).
 * Each bank row is used once. Only rows on bank accounts are considered.
 * @returns one entry per event: the matching bank row's { date, amount, accountId, id } or null
 */
export function matchBankSide(events, transactions, accounts, pfKind, window = 5) {
  const bankIds = new Set((accounts || []).filter((a) => a.type === "bank").map((a) => a.id));
  const used = new Set();
  return (events || []).map((e) => {
    const eligible = e.kind === "withdrawal" || (pfKind === "PPF" && e.kind === "deposit");
    if (!eligible || !e.date || !(e.amount > 0)) return null;
    const wantDirection = e.kind === "withdrawal" ? "credit" : "debit";
    let best = null, bestGap = Infinity;
    (transactions || []).forEach((t, i) => {
      if (used.has(i) || !t || !bankIds.has(t.accountId) || t.direction !== wantDirection || !t.date || Math.abs(t.amount - e.amount) >= 0.005) return;
      const gap = Math.abs(dayNum(String(t.date).slice(0, 10)) - dayNum(e.date));
      if (gap <= window && gap < bestGap) { best = { i, t }; bestGap = gap; }
    });
    if (!best) return null;
    used.add(best.i);
    return { id: best.t.id || null, date: String(best.t.date).slice(0, 10), amount: best.t.amount, accountId: best.t.accountId };
  });
}

/** The newest entry of each PF account that carries an EPS (pension) balance: what the Net Worth note adds up. Never part of the total (decided 23 Oct, 1 Dec; backlog 656). */
export function epsNote(accounts, otherInvestments) {
  let total = 0, count = 0;
  (accounts || []).filter((a) => a.type === "otherInvestment" && a.pfKind === "EPF").forEach((a) => {
    const newest = (otherInvestments || []).filter((e) => e.accountId === a.id && e.pf && e.pf.balances && typeof e.pf.balances.pension === "number")
      .sort((x, y) => String(y.asOfDate).localeCompare(String(x.asOfDate)))[0];
    if (newest && newest.pf.balances.pension > 0) { total += newest.pf.balances.pension; count++; }
  });
  return count ? { total: r2(total), accounts: count } : null;
}
