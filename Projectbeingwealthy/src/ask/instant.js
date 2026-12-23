/**
 * Instant answers (backlog #176, step 3): the app answers a data question itself from a pack, with no AI. Pure.
 * Every figure is written by the app, so there is nothing to check. Anything the renderer has no plain answer for says so and offers
 * "Explain this" (the same cells sent as an AI question).
 */
import { formatINR } from "./numberCheck.js";

const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const mon = (k) => MN[parseInt(k.slice(5, 7), 10) - 1] + " " + k.slice(0, 4);
const day = (iso) => parseInt(iso.slice(8, 10), 10) + " " + MN[parseInt(iso.slice(5, 7), 10) - 1] + " " + iso.slice(0, 4);
const inr = (n) => (n === null || n === undefined ? "not known" : formatINR(n));
const covNote = (pack) => (pack.coverage && pack.coverage.missing_months && pack.coverage.missing_months.length ? ["No data for: " + pack.coverage.missing_months.map(mon).join(", ") + "."] : []);
const scopeText = (pack) => (pack.scope ? " (" + Object.values(pack.scope).join(", ") + ")" : "");
const top = (rows, n, f) => rows.slice(0, n).map(f);
const series = (m) => m.filter((x) => x.has_data).map((x) => mon(x.month) + ": " + inr(x.total));

/** What left the accounts but is not spending, so nothing is hidden and nothing is counted twice. */
const notCounted = (pack) => {
  const n = pack.data && pack.data.not_counted_as_spending; if (!n) return [];
  const parts = [["investments", n.investments], ["debt payments", n.debt_payments], ["card bills paid from the bank", n.card_bills_paid_from_bank], ["transfers to yourself", n.transfers_to_yourself], ["transfers to others", n.transfers_to_others], ["other", n.other]].filter((x) => x[1] > 0);
  return parts.length ? ["Not counted as spending: " + parts.map((x) => inr(x[1]) + " " + x[0]).join(", ") + "."] : [];
};
const checked = (pack) => (pack.control ? [pack.control.ok ? "Checked: months, categories and groups add up to the total, and it matches the Cash Flow rule (Expense rows, refunds subtracted)." : "Warning: these figures did not add up (" + pack.control.checks.filter((c) => !c.ok).map((c) => c.name).join("; ") + "). Do not rely on them."] : []);

export function instantAnswer(cell, pack) {
  if (!pack) return { title: "Not available", lines: ["I could not build this."], explainable: false };
  if (pack.unavailable) return { title: "Not available yet", lines: ["This needs more data: " + pack.unavailable + "."], explainable: false };
  const d = pack.data, L = cell.lens, p = pack.period && pack.period.label, out = (title, lines) => ({ title, lines: [...lines, ...covNote(pack)], explainable: true });
  switch (pack.component) {
    case "spending": {
      if (L === "trend") return out("Spending" + scopeText(pack) + ", " + p, [...series(d.monthly), d.average_per_month !== null ? "Average per month: " + inr(d.average_per_month) : "No months with data.", d.latest_vs_average_pct !== null ? "Latest month vs the earlier average: " + (d.latest_vs_average_pct > 0 ? "+" : "") + d.latest_vs_average_pct + "%." : ""].filter(Boolean));
      if (L === "compare") return out("Spending" + scopeText(pack) + ", " + p, [d.highest_month ? "Highest month: " + mon(d.highest_month.month) + ", " + inr(d.highest_month.total) : "", d.lowest_month ? "Lowest month: " + mon(d.lowest_month.month) + ", " + inr(d.lowest_month.total) : "", d.latest_vs_average_pct !== null ? "Latest month vs the earlier average: " + (d.latest_vs_average_pct > 0 ? "+" : "") + d.latest_vs_average_pct + "%." : ""].filter(Boolean));
      if (L === "biggest_items") {
        const pc = (x) => x.share_pct + "%";
        const rows = [];
        if (d.by_category) rows.push("By necessity: " + d.by_category.map((x) => x.category + " " + inr(x.total) + " (" + pc(x) + ")").join(", "));
        if (d.by_group && d.by_group.length) { rows.push("Biggest groups:"); rows.push(...top(d.by_group, 6, (x) => x.group + ": " + inr(x.total) + " (" + pc(x) + ")")); if (d.by_group_other) rows.push("Other " + d.by_group_other.groups + " groups: " + inr(d.by_group_other.total) + " (" + pc(d.by_group_other) + ")"); }
        if (d.not_in_any_group && d.not_in_any_group.total > 0) rows.push("Not in any group: " + inr(d.not_in_any_group.total) + " (" + pc(d.not_in_any_group) + ")");
        if (d.top_merchants) { rows.push("Biggest single merchants:"); rows.push(...top(d.top_merchants, 6, (x) => x.merchant + ": " + inr(x.total) + " (" + pc(x) + ")")); }
        return out("Biggest in spending" + scopeText(pack) + ", " + p, [...rows, ...notCounted(pack), ...checked(pack)]);
      }
      return out("Spending" + scopeText(pack) + ", " + p, ["Total: " + inr(d.total), ...(d.by_source ? top(d.by_source, 4, (x) => x.source + (x.account ? " (" + x.account + ")" : "") + ": " + inr(x.total)) : []), ...notCounted(pack), ...checked(pack)]);
    }
    case "income": return out("Income, " + p, L === "trend" ? [...series(d.monthly), d.steadiness_pct !== null ? "Steadiness: " + d.steadiness_pct + "% (lowest month vs highest)." : ""].filter(Boolean) : ["Total: " + inr(d.total), ...top(d.by_source, 4, (x) => x.source + ": " + inr(x.total) + " (" + x.share_pct + "%)")]);
    case "savings": return out("Savings, " + p, [...d.monthly.filter((m) => m.has_data).map((m) => mon(m.month) + ": " + inr(m.left) + " left, " + m.savings_rate_pct + "% of income"), d.average_savings_rate_pct !== null ? "Average savings rate: " + d.average_savings_rate_pct + "%." : "", d.caveat || ""].filter(Boolean));
    case "cash": return out("Cash today", ["Cash in the bank: " + inr(d.cash_today), d.cushion ? "Your cushion: " + inr(d.cushion) + (d.above_cushion !== null ? " (" + (d.above_cushion >= 0 ? inr(d.above_cushion) + " above" : inr(-d.above_cushion) + " below") + ")" : "") : "No cushion set.", d.latest_transaction ? "Latest transaction: " + day(d.latest_transaction) : ""].filter(Boolean));
    case "forecast": {
      if (!d) return out("Cash forecast", ["Not available: " + pack.unavailable]);
      const lines = [d.lowest_point ? "Lowest point: " + inr(d.lowest_point.balance) + " on " + day(d.lowest_point.date) : "", d.end_balance !== null ? "Balance at the end of the window: " + inr(d.end_balance) : "", d.below_cushion ? "That is below your cushion." : ""];
      if (L === "next_due") lines.push(...[...d.biggest_outflows].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5).map((e) => day(e.date) + ": " + e.name + ", " + inr(e.amount)));
      else lines.push(...top(d.biggest_outflows, 5, (e) => day(e.date) + ": " + e.name + ", " + inr(e.amount)));
      return out("Cash forecast, " + p, lines.filter(Boolean));
    }
    case "bills": {
      let rows = d.items;
      if (L === "next_due") rows = rows.filter((i) => i.next_expected).sort((a, b) => a.next_expected.localeCompare(b.next_expected));
      return out("Bills and learned patterns", [L === "next_due" ? "" : "Monthly total going out: " + inr(d.monthly_out_equivalent), ...top(rows, 6, (i) => i.name + ": " + inr(i.usual_amount) + (i.cadence ? " " + i.cadence.toLowerCase() : "") + (i.next_expected ? ", next about " + day(i.next_expected) : "") + (i.is_card_payment ? " (usual payment day, not the due date)" : "") + (i.pattern_confidence ? " [" + i.pattern_confidence + "]" : ""))].filter(Boolean));
    }
    case "channels": return out("How money moved, " + p, [...top(d.by_channel, 6, (x) => x.channel + ": " + inr(x.total) + " (" + x.share_pct + "%)"), d.unclassified_share_pct ? d.unclassified_share_pct + "% had no recognisable channel." : ""].filter(Boolean));
    case "accounts": return out("Accounts, " + p, top(d.accounts, 6, (a) => a.account + " (" + a.type + "): " + inr(a.money_in) + " in, " + inr(a.money_out) + " out"));
    case "debt": return out("Cards and debt", [...top(d.cards, 6, (c) => c.card + ": owed " + inr(c.owed)), d.loans ? "Loans: " + inr(d.loans.loan_outstanding) + " still owed" + (d.loans.next_emi ? ", next EMI " + inr(d.loans.next_emi) + " (" + d.loans.next_emi_period + ")" : "") : "", "Card due dates are not recorded by the app."].filter(Boolean));
    case "invest": return out("Investments", [d.tracked_value ? "Market investments: " + inr(d.tracked_value) : "", d.other_investments_value ? "Other investments: " + inr(d.other_investments_value) : "", ...top(d.accounts, 5, (a) => a.account + ": " + inr(a.current) + (a.gain !== null ? " (" + (a.gain >= 0 ? "up " : "down ") + inr(Math.abs(a.gain)) + ")" : "")), ...(L === "trend" ? d.contributions.map((c) => mon(c.month) + ": put in " + inr(c.total)) : []), d.average_monthly_contribution ? "Average put in per month: " + inr(d.average_monthly_contribution) : ""].filter(Boolean));
    case "networth": return out("Net worth", ["Net worth: " + inr(d.net_worth), "Owns " + inr(d.assets) + ", owes " + inr(d.liabilities), d.change_since_previous !== null ? "Since the previous data points: " + (d.change_since_previous >= 0 ? "up " : "down ") + inr(Math.abs(d.change_since_previous)) : "No earlier data point to compare with."]);
    case "goals": return out("Goals", top(d.goals, 5, (g) => g.name + ": " + inr(g.target) + " by " + g.goal_date + " (" + g.months_left + " months left)" + (g.sip_planned_monthly ? ", plan " + inr(g.sip_planned_monthly) + " a month" : "")));
    case "projection": {
      const b = d.base, a = d.assumptions, s = d.start;
      const lead = b.lasts_to_planning_age ? "On the base case your money lasts beyond age " + a.planning_age + "." : "On the base case your money runs out at age " + b.money_runs_out_at_age + ".";
      if (L === "trend") return out("Long-term outlook by age", [...top(d.checkpoints_base, 12, (x) => "Age " + x.age + ": " + inr(x.total) + " (" + inr(x.in_todays_money) + " in today's money)"), "Base case. Money you cannot use yet is included in these totals until it unlocks."]);
      return out("Long-term outlook", [lead,
        "Starting point: " + inr(s.spendable_assets) + " you can use now (" + inr(s.growth_assets) + " growing, " + inr(s.emergency_and_cash) + " in cash and emergency money)" + (s.locked_assets ? ", plus " + inr(s.locked_assets) + " locked until it opens" : "") + ".",
        "Each year: " + inr(s.yearly_income) + " comes in and " + inr(s.yearly_spending_and_tax) + " goes out (spending " + inr(d.average_monthly_spending * 12) + (d.average_monthly_tax ? " and tax " + inr(d.average_monthly_tax * 12) : "") + ")" + (s.yearly_gap_today > 0 ? ", so about " + inr(s.yearly_gap_today) + " is drawn from your money, " + s.withdrawal_rate_percent + "% of what you can use" : "") + ".",
        b.at_retirement ? "At " + b.at_retirement.age + " (base): " + inr(b.at_retirement.total) + ", about " + inr(b.at_retirement.in_todays_money) + " in today's money." : "",
        b.at_planning_age ? "At " + b.at_planning_age.age + " (base): " + inr(b.at_planning_age.total) + ", about " + inr(b.at_planning_age.in_todays_money) + " in today's money." : "",
        "Other cases: " + [["lower returns", d.low], ["higher returns", d.high], ["stress (" + a.stress_return_percent.growth + "% growth, " + a.stress_return_percent.emergency + "% emergency)", d.stress]].map(([n, x]) => n + (x.lasts_to_planning_age ? " lasts to " + a.planning_age : " runs out at " + x.money_runs_out_at_age)).join("; ") + ".",
        "Assumed: " + a.inflation_percent + "% inflation, " + a.growth_return_percent.low + "-" + a.growth_return_percent.high + "% a year on growing money, " + a.emergency_return_percent.low + "-" + a.emergency_return_percent.high + "% on cash and emergency money, income at its " + d.months_used + "-month average until age " + a.income_stops_at_age + ".",
        ...(d.notes || [])].filter(Boolean));
    }
    case "profile": return out("What the app does not know yet", d.not_known.length ? d.not_known.map((x) => x.what + ": " + x.why) : ["Nothing important is missing."]);
    default: return { title: "Not available", lines: ["No plain answer for this yet."], explainable: true };
  }
}
