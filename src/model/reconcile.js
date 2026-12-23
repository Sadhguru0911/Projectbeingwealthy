/**
 * One check for every account type (backlog 352 and 355, version 2 step V1).
 *
 * Opening plus what moved must equal the printed closing. The identity differs by
 * account type (DATA_MODEL.md 2.4) but the check is one function, so bank, card,
 * loan, PF and market accounts are all checked the same way and a new account type
 * inherits the check instead of needing its own.
 *
 * The rule throughout: where a check cannot run it says so. It never reports a pass
 * it did not compute, and an event whose effect is unknown fails the check rather
 * than being quietly treated as zero.
 */

import { sameMoney } from "./schema.js";
import { applyEvents, isMarket } from "./movement.js";
import { eventsOf, latestPositionOn } from "./selectors.js";

/** The identity each account type is checked against, in the same words as the
 *  design, so a failure can be explained without reading the code. */
export const IDENTITIES = {
  bank: "opening + money in - money out",
  fd: "opening + money in - money out",
  otherInvestment: "opening + contributions + transfer-ins - withdrawals + interest",
  creditCard: "opening + purchases, interest and fees - payments",
  debt: "opening - principal paid. Interest is a cost and does not reduce the balance",
  demat: "opening + added - redeemed + growth. Growth is the remainder, which is why it is derived",
  mutualFund: "opening + added - redeemed + growth. Growth is the remainder, which is why it is derived",
  insurance: null, // a policy holds no balance of the person's own
};

const cannot = (accountId, reason) => ({
  accountId, ran: false, ok: null, reason,
  opening: null, closing: null, expected: null, difference: null, growth: null,
  eventsApplied: 0, unknownEvents: 0,
});

/**
 * Check one account over a period.
 *
 * Opening and closing are taken from the account's own balance readings: the
 * latest reading on or before `from`, and the reading on `to`. Either can be
 * supplied instead, which is what an importer does when a statement prints its own
 * opening and closing before anything is saved.
 *
 * @returns { ran, ok, opening, closing, expected, difference, growth, ... }
 *          ok is null when the check could not run. For a market account ok is
 *          true whenever it ran, and `growth` carries the remainder, because growth
 *          is derived rather than checked.
 */
export function reconcile(store, accountId, range, printed) {
  const account = store.accounts[accountId];
  if (!account) return cannot(accountId, "no such account");

  const identity = IDENTITIES[account.type];
  if (identity == null) return cannot(accountId, "this account type holds no balance of its own, so there is nothing to reconcile");

  const from = range && range.from, to = range && range.to;
  if (!from || !to) return cannot(accountId, "a period with a from and a to date is needed");

  const given = printed || {};
  const openingPos = given.opening != null ? null : latestPositionOn(store, accountId, from);
  const opening = given.opening != null ? given.opening : (openingPos ? openingPos.value : null);
  if (opening == null) return cannot(accountId, "no opening balance: neither printed on the statement nor read on or before the start of the period");

  const closingPos = given.closing != null ? null : latestPositionOn(store, accountId, to);
  const closing = given.closing != null ? given.closing : (closingPos && closingPos.asOf === to ? closingPos.value : null);
  if (closing == null) return cannot(accountId, "no closing balance: neither printed on the statement nor read on the last day of the period");

  // Events after the opening reading, up to and including the closing date. An
  // event on the opening day is already inside the opening figure.
  const openingDay = openingPos ? openingPos.asOf : from;
  const events = eventsOf(store, accountId, { from: openingDay, to })
    .filter((e) => (openingPos ? e.date > openingDay : e.date >= from));

  const { value, applied, unknown } = applyEvents(account.type, opening, events);

  // A market account's closing is the printed reading and the difference IS the
  // growth, so there is nothing to fail: the check's job is to name the remainder.
  if (isMarket(account.type)) {
    return {
      accountId, ran: true, ok: true, identity, opening, closing,
      expected: value, difference: null, growth: closing - value,
      eventsApplied: applied, unknownEvents: unknown,
      reason: unknown ? `${unknown} movement(s) are not classified as Add or Redemption, so the growth figure includes them` : null,
    };
  }

  if (unknown) {
    return {
      accountId, ran: false, ok: null, identity, opening, closing,
      expected: null, difference: null, growth: null,
      eventsApplied: applied, unknownEvents: unknown,
      reason: `${unknown} movement(s) have no classification saying what they do to this account, so the check was not run`,
    };
  }

  const difference = closing - value;
  return {
    accountId, ran: true, ok: sameMoney(value, closing), identity, opening, closing,
    expected: value, difference, growth: null,
    eventsApplied: applied, unknownEvents: 0,
    reason: sameMoney(value, closing) ? null : `movements give ${value}, the statement says ${closing}`,
  };
}

/** Reconcile every account that has something to check, for one period. */
export function reconcileAll(store, range) {
  return Object.values(store.accounts).map((a) => reconcile(store, a.id, range));
}

/**
 * The seventh identity: the instrument readings on a date add up to the account
 * total printed for that date.
 *
 * Unlike the others this is a point in time, not a period, because a holdings
 * statement is a point in time. The app already keeps a reconciled flag on each
 * snapshot; this makes that the same check as the rest, run by the same code.
 *
 * It runs only where both sides exist. A statement that prints no account total,
 * or one the reader did not break into lines, leaves nothing to compare.
 */
export function reconcileHoldings(store, accountId, date) {
  const account = store.accounts[accountId];
  if (!account) return cannot(accountId, "no such account");

  const lines = Object.values(store.positions).filter((p) => p.accountId === accountId && p.holdingId && p.asOf === date);
  const total = Object.values(store.positions).find((p) => p.accountId === accountId && !p.holdingId && p.asOf === date);

  if (!lines.length) return cannot(accountId, `no instrument readings for ${date}`);
  if (!total) return cannot(accountId, `no account total printed for ${date}, so the lines have nothing to be checked against`);

  const sum = lines.reduce((s, p) => s + p.value, 0);
  const ok = sameMoney(sum, total.value);
  return {
    accountId, ran: true, ok,
    identity: "the instrument readings on a date add up to the account total printed for that date",
    date, lines: lines.length, sum, printed: total.value, difference: total.value - sum,
    reason: ok ? null : `${lines.length} instrument reading(s) add up to ${sum}, the statement prints ${total.value}`,
  };
}
