/** How a person named on a policy relates to the policyholder (PROFILE_MODEL.md). Pure. People themselves are kept in the profile (family.js), not here. */
import { relationGroup } from "./policy.js";

export const normName = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const SELF_WORDS = /^(self|myself|proposer|policy ?holder|applicant|policy owner|owner)$/i;
export const RELATION_LABELS = { me: "You", partner: "Partner or spouse", children: "Child", parents: "Parent", other: "Someone else" };

/** The relation of one person on one policy, as one of me / partner / children / parents / other. The policyholder is the person.
 *  Relations are taken as relative to the policyholder unless the policy says "of" someone else (then 'other': never guessed). */
export function relationOnPolicy(p) {
  if (p.role === "policyholder") return "me";
  const g = relationGroup(p.relation_as_printed);
  if (g === null) return null;
  const to = String(p.relation_to_as_printed || "").trim();
  if (to && !SELF_WORDS.test(to) && !/policy ?holder|proposer|applicant/i.test(to)) return "other";
  return g;
}
