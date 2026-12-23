/**
 * What to do with a statement, given the holders printed on it (A5; decisions D11 to D14). Pure.
 * One person's accounts only (familyLimit.js): a statement in someone else's name is not imported.
 *
 *   file     the statement is in the person's name: import it, say so. `coHolders` are the other holders printed, kept as text on the account.
 *   unnamed  no name is printed: import it under the person, say so.
 *   ask      partly the person's name, or the person has confirmed no name yet: ask "Is that you?" before importing. `lean` is the answer to offer first.
 *   block    nothing like the person's name (or the person said it is someone else's): do not import.
 */
import { matchHolders } from "./nameMatch.js";

/**
 * @param printed  the holders as printed, joined ("A & B")
 * @param myNames  the names the person has confirmed as theirs
 */
export function holderGate(printed, myNames) {
  const m = matchHolders(printed, myNames);
  if (m.result === "unnamed") return { action: "unnamed", holders: [], coHolders: [], name: null };
  if (m.result === "full") return { action: "file", holders: m.holders, coHolders: m.coHolders, name: m.matchedHolder, matchedMine: m.matchedMine };
  if (!(myNames && myNames.length)) return { action: "ask", holders: m.holders, coHolders: m.holders.filter((h) => h !== m.primary), name: m.primary, lean: "me", first: true }; // nothing to match against yet
  if (m.result === "partial") return { action: "ask", holders: m.holders, coHolders: m.holders.filter((h) => h !== m.matchedHolder), name: m.matchedHolder, matchedMine: m.matchedMine, lean: m.lean || "me", shared: m.shared };
  return { action: "block", holders: m.holders, coHolders: [], name: m.primary };
}

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The other holders of a joint account are kept as text on the account (D14). The account appears only when the statement has been read,
 * so the names wait (`pending`: the institution, the names, the ids of the accounts there were, and when) until a new account turns up.
 * @returns {{accounts:Array, done:boolean}}  `accounts` is the list with the names put on, or the same list; `done` says to drop the waiting names.
 */
export function attachCoHolders(accounts, pending, now) {
  if (!pending) return { accounts, done: false };
  if ((now || Date.now()) - pending.at > FIFTEEN_MINUTES) return { accounts, done: true };
  const fresh = accounts.filter((a) => !pending.knownIds.has(a.id) && !(a.coHolderNames && a.coHolderNames.length));
  if (!fresh.length) return { accounts, done: false };
  const sameInstitution = fresh.filter((a) => pending.institution && norm(a.institution) === norm(pending.institution));
  const target = sameInstitution.length ? sameInstitution : fresh.length === 1 ? fresh : []; // with no clear match and several new accounts, none is guessed
  if (!target.length) return { accounts, done: true };
  const ids = new Set(target.map((a) => a.id));
  return { accounts: accounts.map((a) => (ids.has(a.id) ? { ...a, coHolderNames: pending.names } : a)), done: true };
}
