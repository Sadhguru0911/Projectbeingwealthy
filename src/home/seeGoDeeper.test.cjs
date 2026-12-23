// Tests for the six Go deeper tiles on See (backlog 795). Run: node src/home/seeGoDeeper.test.cjs
(async () => {
  const G = await import("./seeGoDeeper.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const day = (date, balance, events = [], plannedDelta = 0) => ({ date, balance, events, plannedDelta });

  // Cash Flow: the rest of this month's forecast
  const proj = { actualCashState: 1000, dailyStates: [
    day("2026-12-29", 1000), day("2026-12-30", 900, [{ amount: -100, name: "Rent" }]), day("2026-12-31", 1400, [{ amount: 600, name: "Salary" }, { amount: -50, name: "Phone" }]),
    day("2027-01-01", 1300, [{ amount: -100, name: "Rent" }]), day("2027-01-02", 1200)] };
  let t = G.cashFlowTile(proj, "2026-12-29");
  check("rest of this month: label, net, income, expense", [t.label, t.big, t.lines], ["Expected for the rest of December 2026", "+\u20B9400".replace("+", ""), [["Income", "+\u20B9600"], ["Expense", "-\u20B9200"]]]);
  check("income plus expense is the net", 600 - 200, t.bigNum);
  check("the largest bill is named", t.chips, [{ label: "Rent \u20B9100 is the largest", tone: "neutral" }]);
  t = G.cashFlowTile(proj, "2026-12-31");
  check("on the last day it reads the next month", [t.month, t.label], ["2027-01", "Expected for January 2027"]);
  check("no forecast: no tile", [G.cashFlowTile(null, "2026-12-29"), G.cashFlowTile({ dailyStates: [] }, "2026-12-29")], [null, null]);

  // Investments
  t = G.investmentsTile({ positions: [{ kind: "Mutual Funds", value: 400, invested: 300, asOf: "2026-08-28" }, { kind: "Equity / Demat", value: 200, invested: 100, asOf: "2026-10-01" }, { kind: "Mutual Funds", value: 100, invested: 50, asOf: "2026-09-01" }], otherValue: 0, oldWarn: true, today: "2026-12-17" });
  check("investments: worth, put in, split by kind (largest first)", [t.big, t.bigsub, t.lines], ["\u20B9700", "Market investments: put in \u20B9450, worth \u20B9700", [["Mutual Funds", "\u20B9500"], ["Equity / Demat", "\u20B9200"]]]);
  const t817 = G.investmentsTile({ positions: [{ kind: "Mutual Funds", value: 400, invested: 300, asOf: "2026-08-28" }], otherValue: 1000, today: "2026-10-02" });
  check("investments: the put-in figure is set against market investments only, the big figure keeps the other investments (backlog 817)", [t817.big, t817.bigsub, t817.lines], ["\u20B91,400", "Market investments: put in \u20B9300, worth \u20B9400", [["Mutual Funds", "\u20B9400"], ["Other investments", "\u20B91,000"]]]);
  check("oldest reading, amber when a limit is passed", t.chips, [{ label: "Oldest reading 28 Aug", tone: "attn" }]);
  check("nothing on file", G.investmentsTile({ positions: [], otherValue: 0 }).big, "Nothing yet");

  // Debt
  t = G.debtTile({ cards: 72101, loans: 0, toAdd: 1 });
  check("debt", [t.big, t.lines, t.chips], ["\u20B972,101", [["Credit cards", "\u20B972,101"], ["Loans", "\u20B90"]], [{ label: "1 loan to add", tone: "attn" }]]);

  // Goals
  t = G.goalsTile({ count: 5, going: 0, still: 5663363, goals: [{ name: "Retirement", status: "behind" }, { name: "Education", status: "onTrack" }, { name: "House", status: "onTrack" }, { name: "Trip", status: "other" }] });
  check("goals", [t.big, t.bigsub, t.chips], ["5 goals", "\u20B956,63,363 a month still needed to be on track", [{ label: "Behind: Retirement", tone: "attn" }, { label: "On track: Education and House", tone: "good" }]]);
  check("no goals", G.goalsTile({ count: 0 }).big, "No goals yet");
  check("nothing more needed", G.goalsTile({ count: 1, going: 5000, still: 0, goals: [{ name: "A", status: "onTrack" }] }).bigsub, "Nothing more needed each month to be on track");
  t = G.goalsTile({ count: 4, going: 30000, still: 0, goals: [{ name: "Education", status: "onTrack" }, { name: "Retirement", status: "onTrack" }, { name: "Emergency fund", status: "other" }, { name: "Goa trip", status: "other" }], short: [{ name: "Emergency fund", pct: 65.4 }] });
  check("a part-funded Emergency fund is said on the Goals tile, apart from Behind (backlog 831)", [t.bigsub, t.chips], ["Nothing more needed each month for goals with a plan", [{ label: "Short: Emergency fund, 65% funded", tone: "attn" }, { label: "On track: Education and Retirement", tone: "good" }]]);
  check("a fully funded Emergency fund adds nothing", G.goalsTile({ count: 1, going: 0, still: 0, goals: [], short: [{ name: "Emergency fund", pct: 100 }] }).chips, []);

  // Protection
  t = G.protectionTile({ today: "2026-12-17", policies: [{ group: "health", sumInsured: 5000000, totalPremium: 59679, nextDue: "2027-03-30", endsOn: "2027-03-29" }, { group: "health", sumInsured: 500000, totalPremium: 9000, nextDue: "2027-06-01", endsOn: null }] });
  check("protection: count, group, next premium, sums", [t.big, t.bigsub, t.lines, t.chips], ["2 policies", "Both health insurance", [["Next premium", "\u20B959,679 on 30 Mar 2027"], ["Sum insured", "\u20B950,00,000 and \u20B95,00,000"]], [{ label: "Up to date", tone: "good" }]]);
  t = G.protectionTile({ today: "2026-12-17", policies: [{ group: "life", nextDue: null, endsOn: "2026-01-01" }, { group: "health" }, { group: "health" }] });
  check("protection: mixed groups, an ended policy, no due date", [t.bigsub, t.lines[0], t.chips[0].label], ["2 health, 1 life", ["Next premium", "No due date on file"], "1 policy has ended"]);
  check("no policies", G.protectionTile({ policies: [], today: "2026-12-17" }).big, "No policies");

  // Coverage
  t = G.coverageTile({ summary: { total: 11, gaps: 5, unknown: 4, current: 2 }, rows: [{ group: "statements", status: "gap" }, { group: "statements", status: "unknown" }, { group: "statements", status: "current" }, { group: "holdings", status: "gap" }, { group: "valued", status: "unknown" }, { group: "schedule", status: "gap" }] });
  check("coverage", [t.big, t.bigsub, t.lines, t.chips], ["9 of 11", "need a look", [["Statements", "2 need a look"], ["Holdings", "2 need a look"], ["Other", "1 needs a look"]], [{ label: "Needs a look", tone: "attn" }]]);
  t = G.coverageTile({ summary: { total: 6, gaps: 0, unknown: 0 }, rows: [] });
  check("coverage with nothing to look at reads 6 of 6, up to date (backlog 830)", [t.big, t.bigsub, t.chips], ["6 of 6", "up to date", [{ label: "All up to date", tone: "good" }]]);
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
