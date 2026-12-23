/**
 * What one event does to its account's position (backlog 352, version 2 step V1).
 *
 * Shared by the selectors (rolling a balance forward from a reading) and by
 * reconcile (checking movements against a printed closing), so the two can never
 * drift apart. DATA_MODEL.md 2.4 is the design.
 *
 * Direction is always relative to the account. A position's value is what the
 * account holds for an asset, and what is owed for a liability, so on a credit card
 * a purchase ("out") increases the value and a payment ("in") reduces it.
 *
 * An effect of null means "not known from this event alone". It is never treated as
 * zero: a caller that cannot account for an event says so rather than reporting a
 * figure it did not compute.
 */

/** Market accounts hold instruments whose value moves on its own. Between two
 *  readings the change is partly what was added or redeemed and partly growth, and
 *  growth is the remainder, so events alone never give the value. */
export const MARKET_TYPES = ["demat", "mutualFund"];

export function isMarket(type) { return MARKET_TYPES.includes(type); }

function isCat(e, category, subCategory) {
  const c = e && e.classification;
  return !!c && c.category === category && (subCategory == null || c.subCategory === subCategory);
}

/**
 * The signed effect of one event on the account's position value.
 *
 * @returns {number|null} rupees to add to the position, or null when the event's
 *          effect cannot be known without a classification it does not have.
 */
export function effectOf(accountType, event) {
  if (!event || typeof event.amount !== "number") return null;
  const amt = event.amount;
  const inward = event.direction === "in";

  switch (accountType) {
    // Assets whose value is only what moved in and out. Direction alone settles it,
    // so these need no classification to reconcile.
    case "bank":
    case "fd":
    case "otherInvestment":
      return inward ? amt : -amt;

    // A liability's value is the amount owed: spending grows it, paying reduces it.
    case "creditCard":
      return inward ? -amt : amt;

    // A loan is the exception: only principal moves the balance. Interest is a cost
    // and does not reduce what is owed, so an event here must say which it is.
    case "debt":
      if (isCat(event, "Transfer", "Debt Payment")) return -amt;
      if (isCat(event, "Transfer", "Debt Add")) return amt;
      if (isCat(event, "Expense")) return 0; // interest, fees: a cost, not a repayment
      return null;

    // Market accounts: what was added and redeemed is known, growth is not, so an
    // individual event's effect is known but a balance rolled from them is not
    // complete. balanceOn is what refuses to roll these forward.
    case "demat":
    case "mutualFund":
      if (isCat(event, "Investment", "Add")) return amt;
      if (isCat(event, "Investment", "Redemption")) return -amt;
      return null;

    // A policy holds no balance of the person's own.
    case "insurance":
      return null;

    default:
      return null;
  }
}

/**
 * Apply a list of events to an opening value.
 *
 * @returns { value, applied, unknown } - unknown counts events whose effect could
 *          not be worked out, so a caller can refuse to report a figure.
 */
export function applyEvents(accountType, opening, events) {
  let value = opening, applied = 0, unknown = 0;
  for (const e of events) {
    const eff = effectOf(accountType, e);
    if (eff == null) { unknown++; continue; }
    value += eff; applied++;
  }
  return { value, applied, unknown };
}
