/** Learners L16 (idle money) and L28 (emergency money held in the bank). Pure. See LEARNER_LAYER.md.
 *  Plain facts. The app works out no interest rate and no investment return (decided 16 Oct): both cards carry one fixed statement that idle cash can be deployed at a better rate of return than it earns in the bank.
 *  Neither card says money was lost or wasted, or says what to do. */
import { STANCE } from "./lanes.js";
import { resultOf, needsData, plural, BETTER } from "./result.js";
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
export const IDLE_WINDOW = 6;          // month-ends looked at (the count App.jsx asks for)
export const IDLE_MIN_MONTH_ENDS = 1;  // fewest month-ends with cash known before a result is given. This is what the code did before; LEARNER_CARDS.md proposes the full window (6) for the user to confirm.
export const IDLE_STATEMENT = "Idle cash can be deployed at a better rate of return than it earns sitting in the bank.";
const day = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** series: [{ date, amount, cash?, low?, lowDate?, cushion? }] the deployable cash at each recent month-end (0 when none). Idle = the amount that was deployable at every one of them.
 *  Each month-end's working is listed when its parts are there: cash, lowest balance in the next 30 days, cushion.
 *  Returns null when there is no series or any month-end had nothing deployable. */
export function findIdleMoney(args) { return assessIdleMoney(args).finding; }

/** The explicit result for L16. Measure: the amount free at every month-end (lower is better). */
export function assessIdleMoney({ series }) {
  const n = series ? series.length : 0;
  if (n < IDLE_MIN_MONTH_ENDS) return needsData("L16", "Needs " + plural(IDLE_MIN_MONTH_ENDS - n, "more month-end", "more month-ends") + " with your bank balances known. It looks at the last " + IDLE_WINDOW + " and you have " + n + ".", ["Month-ends with your cash known: " + n]);
  const idle = Math.min(...series.map((s) => s.amount || 0));
  const work = series.map((s) => s.low !== undefined ? s.date.slice(0, 10) + ": cash " + inr(s.cash) + "; lowest balance in the next 30 days " + inr(s.low) + (s.lowDate ? " (" + day(s.lowDate) + ")" : "") + "; less cushion " + inr(s.cushion) + " = " + inr(s.amount) + " free" : s.date.slice(0, 10) + ": " + inr(s.amount) + " free");
  const working = ["How each month-end was worked out (the cash that stays above your cushion for the next 30 days, from what was known at that date):", ...work, "Free at every month-end = the smallest of them = " + inr(Math.max(0, idle))];
  const measure = { value: Math.max(0, Math.round(idle)), better: BETTER.LOWER };
  if (!(idle > 0)) return resultOf("L16", STANCE.IN_PLACE, { measure, working });
  const finding = { id: "L16", act: "cashflow", amount: idle,
    title: inr(idle) + " has been free to use at each of the last " + series.length + " month-ends",
    body: "After the cushion and money set aside, at least " + inr(idle) + " of your bank cash was free to use at every month-end. " + IDLE_STATEMENT,
    evidence: ["How each month-end was worked out (the cash that stays above your cushion for the next 30 days, from what was known at that date):", ...work] };
  return resultOf("L16", STANCE.FLAGGED, { finding, measure, working });
}

/** cashSetAside: the bank cash the person set aside in the Emergency fund goal (already capped at the cash they hold). */
export function findEmergencyCash(args) { return assessEmergencyCash(args).finding; }

/** The explicit result for L28. hasGoal: whether an Emergency fund goal exists; false means the check cannot run (left out, it is taken as known). Measure: bank cash set aside for the goal (lower is better). */
export function assessEmergencyCash({ cashSetAside, hasGoal }) {
  if (hasGoal === false) return needsData("L28", "Needs an Emergency fund goal first.", ["Goals: no goal of type Emergency fund"]);
  const amt = cashSetAside > 0 ? cashSetAside : 0, working = ["Held in the bank for the goal: " + inr(amt) + " (the cash you set aside, capped at the cash you hold)"], measure = { value: Math.round(amt), better: BETTER.LOWER };
  if (!(amt > 0)) return resultOf("L28", STANCE.IN_PLACE, { measure, working });
  const finding = { id: "L28", act: "goals", amount: cashSetAside,
    title: inr(cashSetAside) + " of your Emergency fund goal is held in the bank",
    body: inr(cashSetAside) + " of the goal sits in bank cash. " + IDLE_STATEMENT,
    evidence: ["Held in the bank for the goal: " + inr(cashSetAside)] };
  return resultOf("L28", STANCE.FLAGGED, { finding, measure, working });
}
