import { STANCE } from "./lanes.js";
import { resultOf, needsData } from "./result.js";
/** Learner L27: no Emergency fund goal is set (LEARNER_LAYER.md). Pure.
 *  Emergency money is only the holdings assigned to a goal of type "emergency", so without that goal the app calls nothing emergency money.
 *  It states the fact and shows the months of cover already worked out; it does not say the person has no emergency money, and it does not advise.
 *  goals: the goals array. cover: coverForHome ({cover:{months,cash,emergency}|null, monthly}). monthsOfHistory: months of transactions.
 *  Returns null when there is nothing to say, else { id, act, title, body, evidence }. */
export function findNoEmergencyGoal(args) { return assessNoEmergencyGoal(args).finding; }

/** The explicit result for L27 (a yes/no learner: measure is null). */
export function assessNoEmergencyGoal({ goals, cover, monthsOfHistory }) {
  if (!(monthsOfHistory >= 1)) return needsData("L27", "Needs at least 1 month of your data.", ["Months of your data: " + (monthsOfHistory || 0)]); // nothing known about this person yet
  const inr = (n) => "\u20B9" + Math.round(n).toLocaleString("en-IN");
  const em = (goals || []).filter((g) => g && g.type === "emergency");
  if (em.length) return resultOf("L27", STANCE.IN_PLACE, { working: ["Goals of type Emergency fund: " + em.map((g) => (g.name || "Emergency fund") + (g.target ? " (target " + inr(g.target) + ")" : "")).join(", ")] });
  const cv = cover && cover.cover;
  const evidence = ["Goals: no goal of type Emergency fund"];
  if (cv) evidence.push("Months of cover now: about " + cv.months + " (from " + inr(cv.cash) + " in bank cash; nothing is assigned as emergency money)");
  const finding = {
    id: "L27", act: "goals",
    title: "No Emergency fund goal is set",
    body: "Emergency money is the holdings you assign to an Emergency fund goal, so none is counted yet." + (cv ? " Your bank cash alone covers about " + cv.months + (cv.months === 1 ? " month" : " months") + " of your recurring commitments." : ""),
    evidence,
  };
  return resultOf("L27", STANCE.FLAGGED, { finding, working: evidence });
}
