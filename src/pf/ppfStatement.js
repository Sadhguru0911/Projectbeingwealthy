/** PPF statement reader, the clean-up and the checks (V5.7 step 7, backlog 655). Pure: nothing here calls the network and nothing is saved.
 *  readPpfStatement(answer) -> a reading: the institution, the account number, the opening and closing balance, every row with its direction and kind, and the checks.
 *  A PPF statement reads like a bank statement, so the checks are a bank statement's: opening + credits - debits = closing, and each printed running balance follows the one before.
 *  A failed check never blocks the reading; it is shown. Amounts are compared to the paisa. */
export { PPF_SCHEMA, PPF_PROMPT } from "./ppfSchema.js";
import { toMoney, toDate } from "./epfPassbook.js";

const text = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max || 120) : null);
const pos = (v) => { const m = toMoney(v); return m !== null && m > 0 ? m : null; };
const r2 = (x) => Math.round(x * 100) / 100;
const near = (a, b) => Math.abs(a - b) < 0.005;
const KINDS = ["deposit", "interest", "withdrawal", "other"];

export function readPpfStatement(answer) {
  const a = answer && typeof answer === "object" ? answer : {};
  const problems = [];
  const documentType = text(a.document_type, 40) || "unclear";
  const bal = (o) => (o && typeof o === "object" ? { date: toDate(o.date), amount: toMoney(o.amount), quote: text(o.quote, 300) } : null);
  const opening = bal(a.opening), closingPrinted = bal(a.closing);

  const lines = [];
  (Array.isArray(a.lines) ? a.lines : []).forEach((x, i) => {
    const credit = pos(x && x.credit), debit = pos(x && x.debit);
    if ((credit === null) === (debit === null)) { problems.push("Row " + (i + 1) + (credit === null ? " has no amount" : " has both a credit and a debit") + "; it is left out."); return; }
    const hint = typeof x.kind === "string" && KINDS.includes(x.kind.trim().toLowerCase()) ? x.kind.trim().toLowerCase() : null;
    const particulars = text(x.particulars, 160);
    const direction = credit !== null ? "in" : "out";
    // The column the amount is printed in decides the direction; the model's word decides the kind only where the two agree.
    let kind;
    if (direction === "out") kind = "withdrawal";
    else if (hint === "interest" || (!hint && /\binterest\b|\bint\.?\b/i.test(particulars || ""))) kind = "interest";
    else if (hint === "deposit" || !hint) kind = "deposit";
    else kind = "other";
    if (direction === "out" && hint && hint !== "withdrawal" && hint !== "other") problems.push("Row " + (i + 1) + " is printed in the debit column, so it is read as money paid out.");
    const date = toDate(x.date);
    if (!date) problems.push("Row " + (i + 1) + " has no readable date.");
    lines.push({ date, particulars, direction, kind, amount: credit !== null ? credit : debit, balance: toMoney(x.balance) });
  });

  const credits = r2(lines.filter((l) => l.direction === "in").reduce((s, l) => s + l.amount, 0));
  const debits = r2(lines.filter((l) => l.direction === "out").reduce((s, l) => s + l.amount, 0));
  const lastWithBalance = [...lines].reverse().find((l) => l.balance !== null) || null;
  // The closing balance is the printed one. If none is printed, the balance on the last row that prints one stands in, and says so.
  const closing = closingPrinted && closingPrinted.amount !== null ? { ...closingPrinted, from: "printed" }
    : lastWithBalance ? { date: lastWithBalance.date, amount: lastWithBalance.balance, quote: null, from: "last row" } : null;

  const checks = [];
  const add = (id, ok, label, detail) => checks.push({ id, ok, label, detail: detail || null });
  const haveBoth = !!(opening && opening.amount !== null && closing && closing.amount !== null);
  add("balances", haveBoth, "An opening and a closing balance are printed");
  if (haveBoth) {
    const expected = r2(opening.amount + credits - debits);
    add("balance", near(expected, closing.amount), "Opening + credits - debits = closing", near(expected, closing.amount) ? null : { expected, printed: closing.amount });
  } else add("balance", null, "Opening + credits - debits = closing", "not checked: a balance is missing");
  // Each printed running balance should follow the one before it (the opening balance before the first row, if one is printed).
  let prev = opening && opening.amount !== null ? opening.amount : null, ran = 0, bad = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.balance !== null && prev !== null) { ran++; const exp = r2(prev + (l.direction === "in" ? l.amount : -l.amount)); if (!near(exp, l.balance) && !bad) bad = { row: i + 1, expected: exp, printed: l.balance }; }
    prev = l.balance !== null ? l.balance : null;
  }
  if (ran > 0) add("running", !bad, "Each running balance follows the row before it", bad);
  else add("running", null, "Each running balance follows the row before it", "not checked: no running balance is printed");

  const failed = checks.filter((c) => c.ok === false);
  return {
    documentType, isStatement: documentType === "ppf_statement",
    institution: text(a.institution, 120), accountNumber: text(a.account_number, 40),
    periodFrom: toDate(a.period_from), periodTo: toDate(a.period_to),
    opening, closing, lines,
    totals: { deposits: r2(lines.filter((l) => l.kind === "deposit").reduce((s, l) => s + l.amount, 0)), interest: r2(lines.filter((l) => l.kind === "interest").reduce((s, l) => s + l.amount, 0)), withdrawals: debits },
    checks, problems, notAdding: failed.length > 0, checksRun: checks.filter((c) => c.ok !== null).length,
    notFound: Array.isArray(a.not_found) ? a.not_found.filter((s) => typeof s === "string").slice(0, 20) : [],
  };
}
