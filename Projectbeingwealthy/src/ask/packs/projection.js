/** Long-term outlook pack (backlog #184). Pure. The engine is src/projection/longTerm.js; this only reports it. Figures are rounded rupees. */
import { projectionInputs } from "../../projection/inputs.js";
import { projectLongTerm } from "../../projection/longTerm.js";

const r0 = Math.round;
const base = (f, definitions, data, extra) => ({ component: "projection", scope: null, period: { id: "today", label: "Today", from: f.asOf, to: f.asOf, partial: false }, as_of: f.asOf, tier: 1, definitions, data, ...(extra || {}) });
const DEF = {
  start: "What the projection starts from: cash and market-linked assets split into spendable (can be sold now), locked (waiting for an age) and the yearly gap between income and spending plus tax.",
  withdrawal_rate_percent: "The yearly gap divided by spendable assets. Under about 4 percent is usually sustainable for a long time; higher drains the assets.",
  scenarios: "Four cases from the same inputs: low, base and high use the person's own return ranges; stress uses lower returns. Each says whether the money lasts to the planning age and what it is worth at retirement and at the end.",
  in_todays_money: "The value divided by inflation so far, so it can be compared with prices today.",
  assumptions: "Inflation, return ranges, ages and the spending rule used. Income stays at its average until the income stop age; spending and tax rise with inflation.",
};
const sc = (s) => ({ lasts_to_planning_age: s.lasts_to_planning_age, money_runs_out_at_age: s.depletion_age,
  at_retirement: s.at_retirement ? { age: s.at_retirement.age, total: s.at_retirement.year_end_total, in_todays_money: s.at_retirement.in_todays_money } : null,
  at_planning_age: s.at_planning_age ? { age: s.at_planning_age.age, total: s.at_planning_age.year_end_total, in_todays_money: s.at_planning_age.in_todays_money } : null });

export function projectionPack(f) {
  const inp = projectionInputs(f), res = projectLongTerm(inp);
  if (!res.ok) return base(f, DEF, null, { unavailable: res.missing.includes("age") ? "your age is not known yet (answer the age question on Home)" : res.missing.includes("assets") ? "no cash or market-linked assets recorded" : res.missing.includes("spending") ? "no spending recorded yet" : "the planning age must be after today" });
  const b = res.scenarios.base;
  const marks = b.rows.filter((x) => x.age % 5 === 0 || x.age === res.inputs.retirement_age || x.age === res.inputs.planning_age).map((x) => ({ age: x.age, total: x.year_end_total, in_todays_money: x.in_todays_money, spendable: x.spendable, locked: x.locked }));
  return base(f, DEF, { assumptions: res.inputs, start: res.start, average_monthly_income: r0(inp.incomeMonthly), average_monthly_spending: r0(inp.spendMonthly), average_monthly_tax: r0(inp.taxMonthly), months_used: inp.monthsUsed,
    base: sc(b), low: sc(res.scenarios.low), high: sc(res.scenarios.high), stress: sc(res.scenarios.stress), checkpoints_base: marks, notes: inp.notes, to_confirm: inp.toConfirm });
}
