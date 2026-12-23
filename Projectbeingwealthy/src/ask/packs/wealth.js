/** Debt, investments, net worth and goals packs (backlog #176 step 4). Pure. Figures come from the same summaries Home shows (askFacts), never a second calculation.
 *  Holdings are reported as totals per account; individual securities are never listed. */
const r0 = (n) => Math.round(n);
const base = (component, f, definitions, data, extra) => ({ component, scope: null, period: { id: "today", label: "Today", from: f.asOf, to: f.asOf, partial: false }, as_of: f.asOf, tier: 1, definitions, data, ...(extra || {}) });

export function debtPack(f) {
  const cards = (f.accounts || []).filter((a) => a.type === "creditCard").map((a) => ({ card: a.nickname || a.id, owed: Number.isFinite(a.lastKnownBalance) ? r0(a.lastKnownBalance) : null }));
  const d = f.debt && f.debt.hasData ? f.debt : null;
  const definitions = { card_owed: "Outstanding balance on a credit card from its latest statement. Null when no balance is recorded. The card's due date is not recorded by the app.",
    loan_outstanding: "Principal still owed on loans with a schedule, as of the current period.", next_emi: "The next instalment in the loan schedule.", interest_paid: "Total interest paid so far, from the schedule." };
  if (!cards.length && !d) return base("debt", f, definitions, null, { unavailable: "no cards or loans added yet" });
  return base("debt", f, definitions, { cards, card_owed_total: r0(cards.reduce((s, c) => s + (c.owed || 0), 0)),
    loans: d ? { loan_outstanding: r0(d.currentOutstanding), as_of_period: d.asOfPeriod, principal_paid: r0(d.cumulativePrincipalPaid), interest_paid: r0(d.cumulativeInterestPaid), next_emi: d.nextEmiAmount ? r0(d.nextEmiAmount) : null, next_emi_period: d.nextEmiPeriod, complete: !!d.loanComplete } : null }, { tier: 2 });
}

export function investPack(f) {
  const h = f.holdings || [], nw = f.netWorth || {};
  const months = {};
  (f.transactions || []).filter((t) => t.category === "Investment" && t.direction === "debit").forEach((t) => { const k = t.date.slice(0, 7); months[k] = (months[k] || 0) + Math.abs(t.amount); });
  const keys = Object.keys(months).sort().slice(-6);
  const definitions = { invested: "Amount put in, as printed on the latest holdings statement.", current: "Market value on that statement's date.", gain: "Current minus invested; null when either is missing.", contributions: "Money the person moved to investments each month (from transactions), last six months with any.", other_investments: "Provident fund, gold, property and similar, at the person's last entered value." };
  if (!h.length && !(nw.otherInvestmentsValue > 0) && !keys.length) return base("invest", f, definitions, null, { unavailable: "no holdings statement, other investments or investment transactions yet" });
  const rows = h.map((x) => ({ account: x.account, as_of: x.asOf, invested: x.invested === null ? null : r0(x.invested), current: x.current === null ? null : r0(x.current), gain: x.invested !== null && x.current !== null ? r0(x.current - x.invested) : null, holding_count: x.count }));
  return base("invest", f, definitions, { tracked_value: r0(nw.marketTrackedValue || 0), other_investments_value: r0(nw.otherInvestmentsValue || 0), accounts: rows,
    contributions: keys.map((k) => ({ month: k, total: r0(months[k]) })), average_monthly_contribution: keys.length ? r0(keys.reduce((s, k) => s + months[k], 0) / keys.length) : null });
}

export function networthPack(f) {
  const n = f.netWorth;
  const definitions = { net_worth: "Everything owned minus everything owed, from the latest value of each account.", assets: "Bank balances, market-tracked investments and other investments.", liabilities: "Credit card balances plus loan principal outstanding.", previous: "Net worth at each account's previous data point; an account with one point counts the same in both." };
  if (!n || (!n.totalAssets && !n.totalLiabilities)) return base("networth", f, definitions, null, { unavailable: "no balances or holdings recorded yet" });
  const pv = f.netWorthPrevious || null;
  return base("networth", f, definitions, { net_worth: r0(n.netWorth), assets: r0(n.totalAssets), liabilities: r0(n.totalLiabilities),
    breakdown: { bank: r0(n.bankTotal), market_investments: r0(n.marketTrackedValue), other_investments: r0(n.otherInvestmentsValue), card_owed: r0(n.creditCardOwed), loans: r0((n.totalDebt || 0)) },
    previous_net_worth: pv ? r0(pv.netWorth) : null, change_since_previous: pv ? r0(n.netWorth - pv.netWorth) : null });
}

export function goalsPack(f) {
  const g = f.goals || [];
  const definitions = { target: "The cost of the goal in today's money.", months_left: "Months from today to the goal date; negative when the date has passed.", sip_planned_monthly: "The monthly amount the person planned to invest for the goal.", goal_date: "The month the goal falls due." };
  if (!g.length) return base("goals", f, definitions, null, { unavailable: "no goal set yet" });
  return base("goals", f, definitions, { goals: g.slice(0, 5).map((x) => ({ name: x.name, target: r0(x.target || 0), goal_date: x.targetDate, months_left: x.monthsLeft, sip_planned_monthly: x.sipPlannedMonthly ? r0(x.sipPlannedMonthly) : null })), goal_count: g.length });
}
