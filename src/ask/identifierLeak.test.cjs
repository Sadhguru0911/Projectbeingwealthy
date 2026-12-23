/** V5.2a privacy rule (decided 29 Oct, backlog 441): an account's numbers are never put into the questions sent to the AI in Ask,
 *  and so never into the "what was sent" views, which show that same text. Builds every Ask data pack and the whole prompt from facts
 *  whose accounts hold numbers, and looks for any of them. Run: node src/ask/identifierLeak.test.cjs
 *
 *  What this covers: the packs (src/ask/packs) and the prompt builder. The data bundles App.jsx builds for the older prompts
 *  (buildAccountBundle, buildAffordabilityBundle, buildGoalBundle, buildInvestingConsistencyBundle) were read on 29 Oct and pick named
 *  fields only (nickname, type, balances); they are not importable here, so they are covered by that reading, not by this test. */
(async () => {
  const K = await import("./packs/index.js"); const P = await import("./askPrompts.js");
  let pass = 0, fail = 0;
  const check = (l, c, x) => { c ? pass++ : (fail++, console.log("FAIL:", l, x === undefined ? "" : String(x).slice(0, 400))); };
  const NUMBERS = ["50100123456789", "4111 XXXX XXXX 1111", "LOAN00998877", "IN30009512345678", "HDFC0001234", "9999888877"];
  const tx = (id, date, amt, cat, sub, acc) => ({ id, date, description: "X", merchant: "X", amount: amt, direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, accountId: acc || "bank" });
  const f = { asOf: "2026-10-10", months: 4, cash: 50000, cushion: 0, firstMonth: "2026-07", lastMonth: "2026-10", lastTxnDate: "2026-10-08", aliases: [],
    accounts: [
      { id: "bank", nickname: "HDFC", type: "bank", institution: "HDFC Bank", identifiers: { accountNumber: NUMBERS[0], ifsc: NUMBERS[4] }, lastKnownBalance: 50000, uploadHistory: [] },
      { id: "card", nickname: "SBI Card", type: "creditCard", identifiers: { cardNumber: NUMBERS[1] }, lastKnownBalance: 12000, uploadHistory: [] },
      { id: "loan", nickname: "Home loan", type: "debt", identifiers: { loanAccountNumber: NUMBERS[2] } },
      { id: "dmt", nickname: "Zerodha", type: "demat", identifiers: { dpId: NUMBERS[3], clientId: NUMBERS[5] } },
    ],
    transactions: [tx("1", "2026-08-03", 5000, "Investment", "Add"), tx("2", "2026-09-03", 7000, "Investment", "Add"), tx("3", "2026-09-04", 100, "Expense", "Food"), tx("4", "2026-09-05", 3000, "Expense", "Shopping", "card"), tx("5", "2026-09-01", 90000, "Income", "Salary")],
    debt: { hasData: true, currentOutstanding: 400000, asOfPeriod: "2026-10", cumulativePrincipalPaid: 100000, cumulativeInterestPaid: 30000, nextEmiPeriod: "2026-11", nextEmiAmount: 15000, loanComplete: false },
    holdings: [{ account: "Zerodha", asOf: "2026-10-01", invested: 100000, current: 120000, count: 8 }],
    netWorth: { bankTotal: 50000, creditCardOwed: 12000, marketTrackedValue: 120000, otherInvestmentsValue: 30000, totalDebt: 400000, totalAssets: 200000, totalLiabilities: 412000, netWorth: -212000 },
    netWorthPrevious: { netWorth: -230000 },
    goals: [{ name: "House", target: 5000000, monthsLeft: 60, sipPlannedMonthly: 25000, targetDate: "Oct 2031" }] };
  const holds = (text) => NUMBERS.filter((n) => text.includes(n) || text.includes(n.replace(/\D/g, "")) && n.replace(/\D/g, "").length >= 8);

  check("the facts do hold the numbers (so the test can find a leak)", holds(JSON.stringify(f)).length === NUMBERS.length);

  const components = Object.keys(K.BUILDERS);
  check("every component was tried", components.length >= 10, components.join(","));
  const bundlePacks = [];
  for (const c of components) {
    let pack;
    try { pack = K.buildPackFor(c, f, "last_3_months", {}); } catch (e) { check(c + " builds", false, e.message); continue; }
    if (pack) bundlePacks.push(pack);
    check(c + ": no account number in its output", holds(JSON.stringify(pack || {})).length === 0, holds(JSON.stringify(pack || {})).join(", "));
  }
  const cat = K.buildCatalogue(f);
  check("the catalogue holds no account number", holds(JSON.stringify(cat)).length === 0);

  // the whole prompt, as built for a question that uses every component
  const bundle = { packs: bundlePacks.map((p) => ({ component: p.component || (p.meta && p.meta.component) || "x", ...p })) };
  for (const persona of ["cfo", "analyst"]) {
    const prompt = P.buildPersonaPrompt(persona, "Where does my money go?", bundle, null, cat);
    check(persona + " prompt holds no account number", holds(prompt).length === 0, holds(prompt).join(", "));
    check(persona + " prompt is a real prompt (holds the data)", prompt.includes("DATA PROVIDED") && prompt.length > 1000);
  }
  console.log(`\n${pass} passed${fail ? ", " + fail + " FAILED" : ""}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
