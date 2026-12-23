/**
 * A debt payment seen in the bank with no account behind it (backlog 757, decided 10 Dec). The classification says only that a debt is being paid, so this states what the bank shows and no more:
 * how much, about which day, how many times, since when, and the total. Whether it is a loan or a card is not guessed; the document the person adds says so.
 *
 * Pure. `transactionIds` come from the missing-object finding; the words are built here so the Debt screen only draws them.
 */
import { ordinal, monthYear } from "./debtCard.js";

const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };

/**
 * @param a { transactionIds, transactions, money(n) }
 * @returns null | { count, total, amount, day, firstMonth, lastDate, steady, words }
 */
export function seenFacts(a) {
  const x = a || {}, byId = {};
  (x.transactions || []).forEach((t) => { if (t && t.id) byId[t.id] = t; });
  const rows = (x.transactionIds || []).map((id) => byId[id]).filter((t) => t && t.date && typeof t.amount === "number");
  if (rows.length === 0) return null;
  const money = x.money || ((n) => "Rs " + Math.round(n));
  const amounts = rows.map((t) => t.amount), amount = med(amounts), day = Math.round(med(rows.map((t) => Number(t.date.slice(8, 10)))));
  const dates = rows.map((t) => t.date).sort(), total = amounts.reduce((s, v) => s + v, 0);
  const steady = amounts.every((v) => Math.abs(v - amount) <= 5);
  const firstMonth = dates[0].slice(0, 7);
  const words = rows.length === 1
    ? money(amount) + " left your account on the " + ordinal(day) + " of " + monthYear(firstMonth) + ". It is the only payment seen so far, so the usual day is not known yet." // one payment is enough to ask (decided 10 Dec), but it is not a pattern
    : (steady ? money(amount) : "About " + money(amount)) + " leaves your account on about the " + ordinal(day) + " of each month. "
    + rows.length + " payment" + (rows.length === 1 ? "" : "s") + " seen since " + monthYear(firstMonth) + ", " + money(total) + " in all.";
  return { count: rows.length, total, amount, day, firstMonth, lastDate: dates[dates.length - 1], steady, words };
}
