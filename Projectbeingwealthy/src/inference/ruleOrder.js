/**
 * Which rule wins when several match a line (backlog 358; decided 30 Oct 2026, version 2 step V5.3).
 *
 * Three tiers, then the rule's own number, then (on a new import) the newest:
 *   3  typed        a rule the person typed on the Rules tab (source "user")
 *   2  taught       a rule made from the person's own tagging ("remember this"), which carries the +1000 boost
 *   1  automatic    a rule the labeller learned by itself, with no boost
 *
 * Before this, the number alone decided: pattern length, plus 1000 for typed and taught rules. That already put
 * taught above automatic, but a typed rule could lose to a longer taught one. The tier is read from the number
 * (a rule at 1000 or more is the person's own), so no stored rule changes and no rule needs migrating.
 *
 * Pure. Rows already stored are never re-matched, so no saved label moves.
 */

export const TIER_TYPED = 3, TIER_TAUGHT = 2, TIER_AUTOMATIC = 1;
const BOOST = 1000;

export function ruleTier(rule) {
  if (!rule) return TIER_AUTOMATIC;
  if (rule.source === "user") return TIER_TYPED;
  return Number(rule.priority) >= BOOST ? TIER_TAUGHT : TIER_AUTOMATIC;
}

const stamp = (r) => String(r.updatedAt || r.createdAt || "");

/** Sort comparator: negative when `a` should be tried before `b`. `newestWins` is the new-import tie-break (backlog 240). */
export function compareRules(a, b, newestWins = false) {
  return ruleTier(b) - ruleTier(a)
    || (Number(b.priority) || 0) - (Number(a.priority) || 0)
    || (newestWins ? stamp(b).localeCompare(stamp(a)) : 0);
}
