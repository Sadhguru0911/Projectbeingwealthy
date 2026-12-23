/** The explicit result every learner can give (backlog 320/321, LEARNER_CARDS.md). Pure.
 *  status: STANCE.FLAGGED (the check found something), STANCE.IN_PLACE (it ran and found nothing) or STANCE.NEEDS_HISTORY (it could not run yet; shown to the person as "Needs more data").
 *  finding: the card Home shows today (same object the learner always returned), or null.
 *  measure: { value, better } the one number the month-on-month arrow follows, or null for a learner about an event or a yes/no fact. better is "lower" or "higher".
 *  working: plain lines that show the math, given in all three statuses (the "Explain" text).
 *  missing: when status is needs-more-data, one plain sentence saying exactly what is missing; else null. */
import { STANCE } from "./lanes.js";
export const BETTER = { LOWER: "lower", HIGHER: "higher" };

export function resultOf(id, status, { finding = null, measure = null, working = [], missing = null } = {}) {
  return { id, status, finding, measure, working, missing };
}
export const needsData = (id, missing, working = []) => resultOf(id, STANCE.NEEDS_HISTORY, { missing, working });
export const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
