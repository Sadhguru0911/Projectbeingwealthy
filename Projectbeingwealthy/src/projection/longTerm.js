/** Long-term outlook (backlog #184). Pure: no React, no storage. One engine; Ask reads it now, the Retirement goal and Home can read it later.
 *  Question answered: starting from cash and market-linked assets, with income at its average until an age and spending rising with inflation,
 *  does the money last to a planning age, and what is it worth along the way?
 *  Model, year by year (money moves at the start of the year, then the pots grow, so withdrawals are taken before growth: slightly cautious):
 *    income  = average yearly income until `incomeStopAge`, then nothing (it does not grow unless `incomeGrowth` is set)
 *    outflow = (average spending + average tax paid) x (1 + inflation)^years   (x `retirementSpendRatio` from retirement age; default 100%)
 *    surplus goes to the growth pot; a shortfall is taken from the growth pot first, then the emergency pot; locked money joins the growth pot at its unlock age
 *  Pots: growth (market money not marked emergency), emergency (cash and money marked emergency), locked (waiting for an age).
 *  Four return cases: low / base / high from the person's own ranges, and a "stress" case with lower returns so the answer is not only as good as the optimistic range. */

export const ASSUMPTIONS = {
  inflation: 8, // the Retirement goal's default inflation
  growth: { low: 12, base: 13.5, high: 15 }, // percent a year on money not marked emergency
  emergency: { low: 7, base: 7.5, high: 8 }, // percent a year on emergency money and cash
  stress: { growth: 8, emergency: 6 },
  incomeStopAge: 70, planningAge: 90, retirementSpendRatio: 1, incomeGrowth: 0,
};
const num = (v) => typeof v === "number" && Number.isFinite(v);
const r0 = (n) => Math.round(n);

function run(inp, g, e) {
  const infl = inp.inflation / 100, incG = (inp.incomeGrowth || 0) / 100;
  let G = 0, E = 0; const locked = [];
  inp.buckets.forEach((b) => {
    if (!(b.value > 0)) return;
    if (b.kind === "emergency" || b.kind === "cash") E += b.value;
    else if (num(b.lockedUntilAge) && b.lockedUntilAge > inp.age) locked.push({ v: b.value, until: b.lockedUntilAge });
    else G += b.value;
  });
  const rows = []; let depletionAge = null, unfunded = 0;
  for (let k = 0, a = inp.age; a < inp.planningAge; k++, a++) {
    for (let i = locked.length - 1; i >= 0; i--) if (a >= locked[i].until) { G += locked[i].v; locked.splice(i, 1); }
    const f = Math.pow(1 + infl, k);
    const income = a < inp.incomeStopAge ? inp.incomeYear * Math.pow(1 + incG, k) : 0;
    const spendNow = (inp.spendYear + inp.taxYear) * f * (num(inp.retirementAge) && a >= inp.retirementAge ? inp.retirementSpendRatio : 1);
    const net = income - spendNow;
    if (net >= 0) G += net;
    else {
      let need = -net; const fromG = Math.min(G, need); G -= fromG; need -= fromG;
      const fromE = Math.min(E, need); E -= fromE; need -= fromE;
      if (need > 0.5) { unfunded += need; if (depletionAge === null) depletionAge = a; }
    }
    G *= 1 + g / 100; E *= 1 + e / 100; locked.forEach((L) => { L.v *= 1 + g / 100; });
    const lockedTotal = locked.reduce((s, L) => s + L.v, 0), total = G + E + lockedTotal, real = total / Math.pow(1 + infl, k + 1);
    rows.push({ age: a + 1, year_end_total: r0(total), in_todays_money: r0(real), spendable: r0(G + E), locked: r0(lockedTotal), income_that_year: r0(income), outflow_that_year: r0(spendNow) });
  }
  const at = (age) => rows.find((x) => x.age === age) || null;
  const last = rows[rows.length - 1];
  return { depletion_age: depletionAge, lasts_to_planning_age: depletionAge === null, unfunded_total: r0(unfunded),
    at_retirement: num(inp.retirementAge) ? (inp.retirementAge === inp.age ? { age: inp.age, year_end_total: r0(inp.buckets.reduce((s, b) => s + (b.value || 0), 0)), in_todays_money: r0(inp.buckets.reduce((s, b) => s + (b.value || 0), 0)) } : at(inp.retirementAge)) : null,
    at_income_stop: at(inp.incomeStopAge), at_planning_age: last || null, rows };
}

/** input: { age, retirementAge?, planningAge?, incomeStopAge?, inflation?, incomeMonthly, spendMonthly, taxMonthly?, buckets:[{id,label,value,kind:'growth'|'emergency'|'cash', lockedUntilAge?}], returns? } */
export function projectLongTerm(input) {
  const A = ASSUMPTIONS, inp = {
    age: input.age, retirementAge: num(input.retirementAge) ? input.retirementAge : null, planningAge: num(input.planningAge) ? input.planningAge : A.planningAge,
    incomeStopAge: num(input.incomeStopAge) ? input.incomeStopAge : A.incomeStopAge, inflation: num(input.inflation) ? input.inflation : A.inflation,
    incomeGrowth: num(input.incomeGrowth) ? input.incomeGrowth : A.incomeGrowth, retirementSpendRatio: num(input.retirementSpendRatio) ? input.retirementSpendRatio : A.retirementSpendRatio,
    incomeYear: (input.incomeMonthly || 0) * 12, spendYear: (input.spendMonthly || 0) * 12, taxYear: (input.taxMonthly || 0) * 12, buckets: input.buckets || [],
  };
  const missing = [];
  if (!num(inp.age)) missing.push("age");
  if (!inp.buckets.some((b) => b.value > 0)) missing.push("assets");
  if (!(inp.spendYear > 0)) missing.push("spending");
  if (num(inp.age) && inp.planningAge <= inp.age) missing.push("planning_age_after_today");
  if (missing.length) return { ok: false, missing };
  const R = input.returns || {}, gr = { ...A.growth, ...(R.growth || {}) }, em = { ...A.emergency, ...(R.emergency || {}) }, st = { ...A.stress, ...(R.stress || {}) };
  const scenarios = { low: run(inp, gr.low, em.low), base: run(inp, gr.base, em.base), high: run(inp, gr.high, em.high), stress: run(inp, st.growth, st.emergency) };
  const sum = (kinds) => inp.buckets.filter((b) => kinds.includes(b.kind) && b.value > 0 && !(num(b.lockedUntilAge) && b.lockedUntilAge > inp.age)).reduce((s, b) => s + b.value, 0);
  const lockedNow = inp.buckets.filter((b) => b.kind === "growth" && b.value > 0 && num(b.lockedUntilAge) && b.lockedUntilAge > inp.age).reduce((s, b) => s + b.value, 0);
  const growthNow = sum(["growth"]), emergencyNow = sum(["emergency", "cash"]);
  const yearIncome = inp.age < inp.incomeStopAge ? inp.incomeYear : 0, yearOut = inp.spendYear + inp.taxYear, gap = yearOut - yearIncome;
  return { ok: true,
    inputs: { age: inp.age, retirement_age: inp.retirementAge, planning_age: inp.planningAge, income_stops_at_age: inp.incomeStopAge, inflation_percent: inp.inflation, growth_return_percent: gr, emergency_return_percent: em, stress_return_percent: st, retirement_spending_share_percent: Math.round(inp.retirementSpendRatio * 100), income_growth_percent: inp.incomeGrowth },
    start: { spendable_assets: r0(growthNow + emergencyNow), growth_assets: r0(growthNow), emergency_and_cash: r0(emergencyNow), locked_assets: r0(lockedNow),
      yearly_income: r0(yearIncome), yearly_spending_and_tax: r0(yearOut), yearly_gap_today: r0(gap), withdrawal_rate_percent: growthNow + emergencyNow > 0 && gap > 0 ? Math.round((gap / (growthNow + emergencyNow)) * 1000) / 10 : 0 },
    scenarios };
}
