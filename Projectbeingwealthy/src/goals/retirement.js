/**
 * Retirement, in words a beginner can follow (C8; GOALS_AND_PROFILES_DESIGN.md 5.5, decisions D3 and D4). Pure.
 * Same convention as the other goals (D2): a true yearly rate, money in at the end of each month.
 *
 * The pot is sized from the first year's spending: pot = first-year spending / cushion share. A Big cushion takes out a
 * smaller share each year (3%), so the pot is larger and lasts longer; Small takes 4% and lasts less long. The screen
 * shows each choice's pot and how long it lasts, never the words "withdrawal rate" first (D3).
 */
import { contributionFactor } from "./goalPlan.js";

export const CUSHIONS = [
  { id: "big", label: "Big cushion", sharePct: 3, line: "Safest. Needs the biggest pot and lasts the longest." },
  { id: "medium", label: "Medium cushion", sharePct: 3.5, line: "A balanced choice. Our suggestion." },
  { id: "small", label: "Small cushion", sharePct: 4, line: "Needs the smallest pot, but the money runs out sooner." },
];
export const DEFAULT_CUSHION = "medium";
export const DEFAULT_PLANNING_AGE = 90;

const n = (x, d = 0) => (Number.isFinite(Number(x)) ? Number(x) : d);
const r2 = (x) => Math.round(x * 100) / 100;

/** Spending in today's money per month, after leaving out loan payments that end before retirement (when asked) and any lifestyle change. */
export function monthlySpendToday(block) {
  const base = n(block.monthlySpendToday) - (block.excludeEndingPayments ? n(block.endingPaymentsMonthly) : 0);
  return Math.max(0, r2(base * (1 + n(block.lifestyleChangePct) / 100)));
}

/** Other income (rent, pension) per year in today's money, for the person's age, as it stands once prices have risen to that age. */
function otherIncomeAt(list, age, startAge, inflationPct) {
  let sum = 0;
  for (const i of list || []) {
    const from = n(i.fromAge, startAge), to = n(i.toAge, 200);
    if (age >= from && age <= to) sum += n(i.perYearToday) * Math.pow(1 + inflationPct / 100, age - startAge);
  }
  return sum;
}

/** The whole picture for one input. `input` carries ages (age, retireAge, planAge) and the retirement block fields plus savedToday and stepUpPct. */
export function planRetirement(input) {
  const age = n(input.age), retireAge = n(input.retireAge), planAge = n(input.planAge, DEFAULT_PLANNING_AGE);
  const inflation = n(input.inflationPct, 6), before = n(input.returnBeforePct, 10), after = n(input.returnAfterPct, 8);
  const yearsToGo = Math.max(0, retireAge - age);
  const spendToday = monthlySpendToday(input);
  const firstYearSpend = r2(spendToday * 12 * Math.pow(1 + inflation / 100, yearsToGo));
  const income1 = otherIncomeAt(input.otherIncome, retireAge, age, inflation);
  const netFirstYear = Math.max(0, firstYearSpend - income1);
  const oneTimeAtRetirement = (input.oneTimeExpenses || []).reduce((s, e) => {
    const at = n(e.atAge, retireAge);
    const cost = n(e.costToday) * Math.pow(1 + inflation / 100, at - age);
    return s + (at <= retireAge ? 0 : cost / Math.pow(1 + after / 100, at - retireAge));
  }, 0);
  const months = Math.round(yearsToGo * 12);
  const saved = n(input.savedToday);
  const savedAtRetirement = r2(saved * Math.pow(1 + before / 100, yearsToGo));
  const choices = CUSHIONS.map((c) => {
    const pot = r2(netFirstYear / (c.sharePct / 100) + oneTimeAtRetirement);
    const gap = Math.max(0, r2(pot - savedAtRetirement));
    const f = contributionFactor(before, months, 0);
    const fs = contributionFactor(before, months, n(input.stepUpPct));
    const lastsTo = lastsToAge({ pot, firstYearSpend, otherIncome: input.otherIncome, oneTimeExpenses: input.oneTimeExpenses, retireAge, startAge: age, inflation, after });
    return { ...c, pot, gap, monthlyNeeded: f > 0 ? Math.ceil(gap / f) : gap, monthlyStart: fs > 0 ? Math.ceil(gap / fs) : gap, lastsTo, shortOfPlan: lastsTo < planAge };
  });
  return { age, retireAge, planAge, yearsToGo, spendToday, monthlySpendAtRetirement: r2(firstYearSpend / 12), firstYearSpend, savedAtRetirement, choices, chosen: choices.find((c) => c.id === (input.cushion || DEFAULT_CUSHION)) };
}

/**
 * The last age whose whole year of spending the pot still covers. Spending is taken out at the start of each year (the
 * first year's amount is the share the cushion names), the rest grows at the after-retirement return, spending rises with
 * prices, other income reduces it, and a one-time expense comes out in its own year. 200 means it never runs out.
 */
export function lastsToAge({ pot, firstYearSpend, otherIncome, oneTimeExpenses, retireAge, startAge, inflation, after }) {
  let balance = pot;
  for (let a = retireAge; a < 200; a++) {
    const spend = firstYearSpend * Math.pow(1 + inflation / 100, a - retireAge);
    const income = otherIncomeAt(otherIncome, a, startAge, inflation);
    const once = (oneTimeExpenses || []).filter((e) => n(e.atAge, retireAge) === a && a > retireAge).reduce((s, e) => s + n(e.costToday) * Math.pow(1 + inflation / 100, a - startAge), 0);
    balance -= Math.max(0, spend - income) + once;
    if (balance < 0) return a - 1;
    balance *= 1 + after / 100;
  }
  return 200;
}

/** The balance by age from retirement to the planning age, for the chart. */
export function balanceByAge(input, pot) {
  const retireAge = n(input.retireAge), planAge = n(input.planAge, DEFAULT_PLANNING_AGE), age = n(input.age);
  const inflation = n(input.inflationPct, 6), after = n(input.returnAfterPct, 8);
  const firstYearSpend = r2(monthlySpendToday(input) * 12 * Math.pow(1 + inflation / 100, Math.max(0, retireAge - age)));
  const out = []; let balance = pot;
  for (let a = retireAge; a <= planAge; a++) {
    out.push({ age: a, balance: Math.max(0, r2(balance)) });
    const spend = firstYearSpend * Math.pow(1 + inflation / 100, a - retireAge);
    const income = otherIncomeAt(input.otherIncome, a, age, inflation);
    const once = (input.oneTimeExpenses || []).filter((e) => n(e.atAge, retireAge) === a && a > retireAge).reduce((s, e) => s + n(e.costToday) * Math.pow(1 + inflation / 100, a - age), 0);
    balance = (balance - Math.max(0, spend - income) - once) * (1 + after / 100);
  }
  return out;
}

/** The goal's amount-on-the-date for the ordinary goal arithmetic: the pot at the chosen cushion. */
export function retirementTarget(input) { return planRetirement(input).chosen.pot; }

/** The retirement block as it is stored (everything needed to work the plan out again), from the inputs on the screen. */
export function retirementBlock(input) {
  const plan = planRetirement(input);
  const block = {
    monthlySpendToday: n(input.monthlySpendToday), excludeEndingPayments: !!input.excludeEndingPayments, endingPaymentsMonthly: n(input.endingPaymentsMonthly),
    lifestyleChangePct: n(input.lifestyleChangePct), withdrawalRatePct: plan.chosen.sharePct, returnBeforePct: n(input.returnBeforePct, 10), returnAfterPct: n(input.returnAfterPct, 8),
    otherIncome: (input.otherIncome || []).map((i) => ({ label: String(i.label || "Other income"), perYearToday: n(i.perYearToday), fromAge: n(i.fromAge, n(input.retireAge)), toAge: n(i.toAge, 200), afterTax: i.afterTax !== false })),
    oneTimeExpenses: (input.oneTimeExpenses || []).map((e) => ({ label: String(e.label || "One-time expense"), costToday: n(e.costToday), atAge: n(e.atAge, n(input.retireAge)) })),
    cushion: input.cushion || DEFAULT_CUSHION, retireAge: n(input.retireAge), planAge: n(input.planAge, DEFAULT_PLANNING_AGE), ageAtStart: n(input.age), inflationPct: n(input.inflationPct, 6), savedToday: n(input.savedToday),
  };
  return { block, plan };
}

/** The inputs for planRetirement from a stored goal (the plan as it was made, so the pot matches the goal's amount). */
export function inputFromGoal(goal) {
  const b = goal.retirement || {};
  return { age: n(b.ageAtStart), retireAge: n(b.retireAge), planAge: n(b.planAge, DEFAULT_PLANNING_AGE), monthlySpendToday: n(b.monthlySpendToday), excludeEndingPayments: !!b.excludeEndingPayments, endingPaymentsMonthly: n(b.endingPaymentsMonthly), lifestyleChangePct: n(b.lifestyleChangePct), inflationPct: n(b.inflationPct, n(goal.inflationRate, 6)), returnBeforePct: n(b.returnBeforePct, n(goal.returnRate, 10)), returnAfterPct: n(b.returnAfterPct, 8), otherIncome: b.otherIncome, oneTimeExpenses: b.oneTimeExpenses, cushion: b.cushion || DEFAULT_CUSHION, savedToday: n(b.savedToday), stepUpPct: n(goal.sipStepUpPct) };
}

/** A change to a retirement goal (cushion, rates, ages): the patch to store, with the pot and the goal's own rates kept in step. */
export function retirementPatch(goal, changes) {
  const input = { ...inputFromGoal(goal), ...changes };
  const { block, plan } = retirementBlock(input);
  return { retirement: { ...(goal.retirement || {}), ...block }, costToday: plan.chosen.pot, amountBasis: "onDate", inflationRate: block.inflationPct, returnRate: block.returnBeforePct };
}

/** Whole years since the plan's starting age was set, so "your age now" stays right as time passes. */
export function ageNowOf(goal, todayIso) {
  const b = goal.retirement || {}, from = b.planMadeOn || (goal.createdAt ? new Date(goal.createdAt).toISOString().slice(0, 10) : todayIso);
  const yrs = (Date.parse(todayIso) - Date.parse(from)) / (365.25 * 86400000);
  return n(b.ageAtStart) + Math.max(0, Math.floor(yrs));
}

/**
 * The retirement page's whole picture for one set of numbers: the pot needed, what the person would have at the retirement age from
 * what they hold (`input.savedToday`), a monthly amount (raised by stepUpPct each year) and the plan, how long that money lasts, and the
 * balance by age from now to the planning age. Same maths as planRetirement; nothing new is assumed.
 */
export function retirementView(input, { monthly = 0, stepUp = 0 } = {}) {
  const plan = planRetirement({ ...input, stepUpPct: stepUp });
  const age = n(input.age), retireAge = n(input.retireAge), planAge = n(input.planAge, DEFAULT_PLANNING_AGE), before = n(input.returnBeforePct, 10), after = n(input.returnAfterPct, 8);
  const cur = n(input.savedToday), years = plan.yearsToGo, months = Math.round(years * 12), chosen = plan.chosen;
  const at = (t) => cur * Math.pow(1 + before / 100, t) + n(monthly) * contributionFactor(before, Math.round(t * 12), stepUp);
  const have = r2(at(years));
  const short = Math.max(0, r2(chosen.pot - have));
  const lasts = lastsToAge({ pot: have, firstYearSpend: plan.firstYearSpend, otherIncome: input.otherIncome, oneTimeExpenses: input.oneTimeExpenses, retireAge, startAge: age, inflation: n(input.inflationPct, 6), after });
  const points = [];
  for (let a = age; a < retireAge; a++) points.push({ age: a, v: r2(at(a - age)) });
  for (const row of balanceByAge(input, have)) points.push({ age: row.age, v: row.balance });
  return { plan, chosen, months, have, short, lasts, runsOut: lasts < planAge, behind: short > 1 || lasts < planAge, needFlat: chosen.monthlyNeeded, needStart: chosen.monthlyStart, points };
}

/** The earliest later retirement age (up to 75) at which the same monthly amount is enough, or null. */
export function laterRetireAge(input, { monthly = 0, stepUp = 0 } = {}) {
  for (let ra = n(input.retireAge) + 1; ra <= 75; ra++) {
    const v = retirementView({ ...input, retireAge: ra }, { monthly, stepUp });
    if (!v.behind) return ra;
  }
  return null;
}
