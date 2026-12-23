/**
 * The core pack (backlog #42, step 1): the small, fixed set of facts about the person's money that goes with every Ask question,
 * each one a named metric with a plain-words definition. Pure: no network, no React. Built from the same `facts` object Ask already uses
 * (so it can never contradict a Home card) plus the net worth Home already computes.
 *
 * A metric is left OUT (and listed in `missing`) when it cannot be worked out, so the model is never handed a placeholder number.
 * The numbers-by-reference check (numberCheck.js) only lets an answer use values that are in this pack.
 */
import { lowInfo, normalMonth, typicalMonths } from "./askEngine.js";

const RULES = [
  "A card payment made from the bank is never a second expense: the card purchases are the spending.",
  "The lowest point is the lowest projected daily cash balance in the forecast window.",
  "The forecast assumes the bills that repeat and the person's usual spending; it is not a prediction of one-off events.",
  "Never state a number that is not in this pack. Refer to a number with {{metric_id}} and the app fills in the value.",
];

/** @returns {{asOf:string, stale:boolean, coverage:{months:number,from:string,to:string}, metrics:Object, missing:Array, rules:string[], openQuestions:Array}} */
export function buildCorePack(f, nw, openQuestions) {
  const metrics = {}, missing = [];
  const add = (id, label, value, unit, definition, why) => {
    if (value === null || value === undefined || (typeof value === "number" && !Number.isFinite(value))) { missing.push({ id, label, why: why || "not available yet" }); return; }
    metrics[id] = { id, label, value, unit, definition };
  };
  const age = f.lastTxnDate ? Math.max(0, Math.round((new Date(f.asOf) - new Date(f.lastTxnDate)) / 86400000)) : null;
  add("as_of", "Today", f.asOf, "date", "Today's date in the app.");
  add("data_through", "Latest transaction", f.lastTxnDate || null, "date", "The date of the most recent transaction the app has.");
  add("data_age_days", "Days since the latest transaction", age, "count", "How old the newest data is, in days.");
  add("months_of_history", "Months of history", f.months, "count", "How many different months of transactions the app has.");
  add("cash_today", "Cash in the bank today", f.cash, "inr", "Money in the person's bank accounts today, from verified balances.", "a verified balance is missing for a bank account");
  add("cushion", "Comfortable cash cushion", f.cushion > 0 ? f.cushion : null, "inr", "The lowest cash level the person said they are comfortable with.", "the person has not set a cushion");
  const li = lowInfo(f), enough = f.months >= 3;
  if (li && enough) {
    add("lowest_point", "Lowest projected cash", li.low, "inr", "The lowest projected daily cash balance in the forecast window.");
    add("lowest_date", "Date of the lowest point", li.lowDate, "date", "The day the projected cash is lowest.");
    add("forecast_end", "Forecast ends", li.endDate, "date", "The last day the forecast covers.");
    add("forecast_horizon_days", "Forecast length (days)", li.days.length, "count", "How many days the forecast covers.");
    add("forecast_horizon_months", "Forecast length (months)", Math.round(li.days.length / 30.4), "count", "The forecast length in months, rounded.");
    if (f.projection && Number.isFinite(f.projection.cashDrawdown)) add("drawdown", "Biggest drop in the forecast", f.projection.cashDrawdown, "inr", "The largest fall from a high point to a low point in the forecast.");
  } else { missing.push({ id: "lowest_point", label: "Lowest projected cash", why: enough ? "no forecast could be built" : "needs 3 months of history" }); }
  if (enough && f.transactions && f.transactions.length) {
    const nm = normalMonth(f), tm = typicalMonths(f), n = tm.months;
    add("normal_income", "Average month: money in", nm.income, "inr", "Average (mean) monthly income over the " + n + " months that have data. Income can be lumpy, so also see median_income.");
    add("normal_spend", "Average month: spending", nm.spending, "inr", "Average (mean) monthly spending over the " + n + " months that have data. Spending is Expense rows with refunds subtracted; transfers, debt payments and investments are not spending. One large month pulls the average up, so also see median_spend.");
    add("normal_left", "Average month: left over", nm.income - nm.spending, "inr", "Average monthly income minus average monthly spending.");
    add("median_income", "Typical month (median): money in", tm.income.median, "inr", "The middle month's income: half the months were higher, half lower. Not pulled up by one large month.");
    add("median_spend", "Typical month (median): spending", tm.spending.median, "inr", "The middle month's spending: half the months were higher, half lower.");
    add("recent3_income", "Last 3 months: average money in", tm.income.recent3, "inr", "Average monthly income over the latest three months with data.");
    add("recent3_spend", "Last 3 months: average spending", tm.spending.recent3, "inr", "Average monthly spending over the latest three months with data.");
  } else missing.push({ id: "normal_income", label: "A normal month", why: "needs 3 months of history" });
  const com = f.commitments || [];
  const monthlyOut = com.filter((c) => c.category !== "Income" && c.category !== "Investment" && (!c.frequency || c.frequency === "Monthly")).reduce((s, c) => s + (c.lastAmount || 0), 0);
  if (com.length) {
    add("committed_monthly", "Monthly bills that repeat", Math.round(monthlyOut), "inr", "The monthly total of bills that repeat on a regular pattern, at their latest amounts.");
    add("repeating_items", "Items that repeat", com.length, "count", "How many regular payments or incomes the app has recognised.");
  }
  if (nw) {
    add("net_worth", "Net worth", Math.round(nw.netWorth), "inr", "What the person owns minus what they owe, from the accounts the app knows about.");
    add("owned", "Owned", Math.round(nw.totalAssets), "inr", "Total of what the person owns that the app knows about.");
    if (Number.isFinite(nw.bankTotal) && Number.isFinite(nw.marketTrackedValue)) add("liquid_assets", "Easily spendable assets", Math.round(nw.bankTotal + nw.marketTrackedValue), "inr", "Bank balances plus market investments (shares, mutual funds): what could be used within days.");
    if (Number.isFinite(nw.otherInvestmentsValue)) add("other_assets", "Other assets (provident fund, gold, property and similar)", Math.round(nw.otherInvestmentsValue), "inr", "Assets that are not quickly turned into spendable cash. Counted in net worth, but not available for monthly spending.");
    add("owed", "Owed", Math.round(nw.totalLiabilities), "inr", "Total of what the person owes that the app knows about.");
  } else missing.push({ id: "net_worth", label: "Net worth", why: "not supplied" });
  if (f.invested > 0) add("invested", "Invested today", Math.round(f.invested), "inr", "Current value of the investments the app tracks.");
  if (f.goal) {
    add("goal_target", "Goal target", f.goal.target, "inr", "The target amount for the person's goal, in today's money.");
    add("goal_months_left", "Months left for the goal", f.goal.monthsLeft, "count", "Months remaining until the goal's target date.");
    add("goal_monthly_plan", "Planned monthly investment for the goal", f.goal.sipPlannedMonthly, "inr", "The monthly amount the person planned to invest toward the goal.");
  }
  return {
    asOf: f.asOf, stale: age !== null && age > 35,
    coverage: { months: f.months, from: f.firstMonth, to: f.lastMonth },
    metrics, missing, rules: RULES.slice(), openQuestions: openQuestions || [],
  };
}

/** What is actually sent with a question: plain, nothing the person cannot read in "What was sent". */
export function packForPrompt(pack) {
  const m = {};
  Object.values(pack.metrics).forEach((x) => { m[x.id] = { label: x.label, value: x.value, unit: x.unit, definition: x.definition }; });
  return { as_of: pack.asOf, data_is_stale: pack.stale, history: pack.coverage, metrics: m, not_available: pack.missing.map((x) => ({ id: x.id, label: x.label, why: x.why })), rules: pack.rules, open_questions: pack.openQuestions };
}

/** Only the core facts a question needs (backlog #181): the always-on basics plus the group each component uses. A spending question does
 *  not carry net worth, goals or the cash forecast. Without a component list the whole pack is kept (the older kinds of question). */
const BASE = ["as_of", "data_through", "data_age_days", "months_of_history"];
const SPEND_FACTS = ["normal_income", "normal_spend", "normal_left", "median_income", "median_spend", "recent3_income", "recent3_spend"];
const GROUPS = {
  spending: SPEND_FACTS, income: SPEND_FACTS, savings: SPEND_FACTS,
  bills: ["committed_monthly", "repeating_items"], cash: ["cash_today", "cushion", "lowest_point", "lowest_date", "forecast_end", "forecast_horizon_days", "forecast_horizon_months", "drawdown"],
  forecast: ["cash_today", "cushion", "lowest_point", "lowest_date", "forecast_end", "forecast_horizon_days", "forecast_horizon_months", "drawdown"],
  networth: ["net_worth", "owned", "owed", "invested", "liquid_assets", "other_assets"], debt: ["net_worth", "owned", "owed"], invest: ["invested"], goals: ["goal_target", "goal_months_left", "goal_monthly_plan"], projection: ["liquid_assets", "normal_income", "normal_spend"],
};
export function trimCorePack(pack, components) {
  if (!pack || !components || !components.length) return pack;
  const keep = new Set(BASE); components.forEach((c) => (GROUPS[c] || []).forEach((id) => keep.add(id)));
  return { ...pack, metrics: Object.fromEntries(Object.entries(pack.metrics).filter(([id]) => keep.has(id))), missing: (pack.missing || []).filter((x) => keep.has(x.id)) };
}
