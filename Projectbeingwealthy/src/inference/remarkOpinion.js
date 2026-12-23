/** The remark as a second opinion on what a payment is (backlog 339). Pure. Never settles anything: it only flags or suggests.
 *  The library reads the OTHER PARTY's name to decide (findLibraryEntry). The remark a person typed is looked up in the same library:
 *   - the payee is known and the remark points to a DIFFERENT entry with a different category, sub category or group -> "conflict":
 *     the library's answer is not used and the payment goes to a review card showing both (Amazon's counterparty with "AUDIBLE RECURRING CHARGE").
 *   - the payee is not known and the remark names an entry -> "suggest": the card opens with that group to confirm (a driver paid with "RAPIDO COMMUNITE").
 *   - a remark that only names a payment route (a Transfer entry such as CRED, or a payment aggregator) is ignored: "PAID VIA CRED" is how it was paid, not what it was.
 *  find(text, direction, includeLow) is App.jsx's findLibraryEntry. Low-confidence entries are allowed here, because this only ever suggests. */
import { remarkOf } from "./remark.js";

export function remarkOpinion({ remark, direction, lib, find }) {
  if (!remark || !find) return null;
  const re = find(remark, direction, true);
  if (!re || re.category == null || re.category === "Transfer" || re.merchantType === "Payment Aggregator") return null;
  if (!lib) return { kind: "suggest", entry: re, remark };
  if (re.merchant === lib.merchant) return null;
  if (re.category === lib.category && re.sub === lib.sub && re.group === lib.group) return null;
  return { kind: "conflict", entry: re, lib, remark };
}

/** A refund: money coming IN from a merchant the library knows as an Expense (a credit from Amazon). The sign blocks the library's answer
 *  for a credit, so nothing would be suggested; this finds the merchant ignoring the sign, so a card can ask the person to confirm (backlog 340).
 *  Returns the entry or null. Never settles anything. */
export function refundOf(find, { name, direction }) {
  if (direction !== "credit") return null;
  const e = find(name, "debit");
  return e && e.category === "Expense" ? e : null;
}

/** What a card shows for a refund: { refundHint: { merchant, group } } or {}. */
export function hintsFromRefund(entry) {
  return entry ? { refundHint: { merchant: entry.merchant, group: entry.group || null } } : {};
}

/** The library entry for a payment, with the remark's opinion applied: a conflict gives lib = null (so the payment is asked about, not settled).
 *  name: the other party's name (counterparty, else AI key, else the line). description: the full line, only used to find the remark. */
export function lookupWithRemark(find, { name, description, direction }) {
  const lib = find(name, direction);
  const opinion = remarkOpinion({ remark: remarkOf(description), direction, lib, find });
  const refund = lib ? null : refundOf(find, { name, direction }); // a credit the sign blocked, at an expense merchant: a refund to confirm
  return { lib: opinion && opinion.kind === "conflict" ? null : lib, opinion, refund };
}

/** What a card shows from an opinion: { remarkHint, counterpartyHint } (either may be absent). */
export function hintsFromOpinion(op) {
  if (!op) return {};
  const remarkHint = op.entry.group ? { group: op.entry.group, label: op.entry.merchant, also: [] } : null;
  return { ...(remarkHint ? { remarkHint } : {}), ...(op.kind === "conflict" ? { counterpartyHint: { merchant: op.lib.merchant, group: op.lib.group || null, remarkMerchant: op.entry.merchant } } : {}) };
}
