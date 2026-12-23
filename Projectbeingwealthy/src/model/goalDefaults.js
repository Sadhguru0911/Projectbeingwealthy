/**
 * What a new goal stores about itself beyond what the person typed (A4; backlog 761, 764, 765;
 * GOALS_AND_PROFILES_DESIGN.md 3 and 5.4). Pure, so it is tested without the screens.
 */

/** The three plain return choices and their numbers (confirmed 13 Dec, D1). 12 is what every goal used to carry unseen. */
export const RETURN_CHOICE_RATES = { safe: 7, balanced: 10, growth: 12 };

/** The name for a return rate: one of the three choices when it is exactly that number, otherwise the person's own. */
export function returnChoiceFor(ratePct) {
  const n = Number(ratePct);
  for (const [k, v] of Object.entries(RETURN_CHOICE_RATES)) if (n === v) return k;
  return "custom";
}

/** The day a goal falls due: the day it was made plus its years, in whole months, kept to the month's last day when the month is shorter. */
export function goalTargetDate(createdOnIso, years) {
  const months = Math.round((Number(years) || 0) * 12);
  const y = +createdOnIso.slice(0, 4), m = +createdOnIso.slice(5, 7) - 1, d = +createdOnIso.slice(8, 10);
  const t = y * 12 + m + months;
  const ty = Math.floor(t / 12), tm = t % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return `${ty}-${String(tm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/**
 * The fields a goal is given when it is created and the person did not choose them: where it stands (active),
 * when it was last looked at, how the amount was entered, the target date worked out from the horizon, and whether
 * each rate is still the app's suggestion (the card then says "Assumed"). `chosen` says which rates the person typed.
 */
export function newGoalFields(goal, todayIso, chosen) {
  const c = chosen || {};
  const out = { state: "active", reviewedOn: todayIso };
  const nearTerm = goal.type === "emergency" || goal.type === "shortterm";
  if (!nearTerm) {
    out.amountBasis = "today";
    out.inflationIsSuggested = !c.inflation;
    out.returnIsSuggested = !c.returnRate;
    out.returnChoice = returnChoiceFor(goal.returnRate);
  }
  if (!goal.targetDate && !(goal.type === "emergency") && Number(goal.yearsToGoal) > 0) out.targetDate = goalTargetDate(todayIso, goal.yearsToGoal);
  return out;
}
