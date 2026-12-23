/** The one definition of "spending" for Ask (backlog #179). Pure. It is the Cash Flow screen's definition:
 *  spending = rows whose category is Expense; a refund (an Expense credit) reduces it.
 *  NOT spending, however they are labelled: transfers (to yourself, to others, debt payments, card bills paid from the bank), investments and income.
 *  Those are shown separately by `notCounted`, so every rupee that left an account is accounted for exactly once. */
export const isSpend = (t) => t && t.category === "Expense";
/** Signed amount: a purchase adds, a refund subtracts. */
export const spendAmt = (t) => (t.direction === "credit" ? -Math.abs(t.amount) : Math.abs(t.amount));
export const isCountedSpend = (f, t) => isSpend(t);

const mk = (t) => t.date.slice(0, 7);
const r2 = (n) => Math.round(n * 100) / 100;

/** Spending per month straight from the rows, with no grouping, scope or period logic: the plain re-sum the packs are checked against. */
export function expenseByMonth(transactions) {
  const by = {};
  (transactions || []).forEach((t) => { if (isSpend(t)) by[mk(t)] = r2((by[mk(t)] || 0) + spendAmt(t)); });
  return by;
}

/** Which bucket a debit belongs to. Exactly one, so the buckets always add up to all debits. */
export function bucketOf(t) {
  if (isSpend(t)) return "spending_purchases";
  if (t.category === "Investment") return "investments";
  if (t.category === "Transfer") {
    if (t.subCategory === "Debt Payment") return "debt_payments";
    if (t.subCategory === "Self") return "transfers_to_yourself";
    if (t.subCategory === "External") return "transfers_to_others";
    if (t.linkedAccountId) return "card_bills_paid_from_bank";
  }
  return "other";
}
const BUCKETS = ["spending_purchases", "investments", "debt_payments", "card_bills_paid_from_bank", "transfers_to_yourself", "transfers_to_others", "other"];

/** What left the accounts in [from, to], split so the parts add up to the whole. Debits only; refunds are shown on their own line. */
export function moneyOut(transactions, from, to) {
  const rows = (transactions || []).filter((t) => t.date >= from && t.date <= to), out = Object.fromEntries(BUCKETS.map((b) => [b, 0]));
  let all = 0;
  rows.filter((t) => t.direction === "debit").forEach((t) => { out[bucketOf(t)] += Math.abs(t.amount); all += Math.abs(t.amount); });
  BUCKETS.forEach((b) => { out[b] = r2(out[b]); });
  all = r2(all);
  const parts = r2(BUCKETS.reduce((s, b) => s + out[b], 0));
  const refunds = r2(rows.filter((t) => isSpend(t) && t.direction === "credit").reduce((s, t) => s + Math.abs(t.amount), 0));
  return { all_debits: all, ...out, refunds_reducing_spending: refunds, ties: Math.abs(all - parts) < 0.5, unaccounted: r2(all - parts) };
}
