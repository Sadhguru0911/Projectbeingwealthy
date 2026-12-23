globalThis.__DEMO_TODAY__ = "2026-12-18"; // the demo's dates are relative to today: pinned so the history (Jan-Dec 2026, latest statement 15 Dec) is the same on every run
(async () => {
  const assert = require("assert");
  const { callEngine } = require("../../golden/load-engine.cjs");
  const { labelStatement, labelStatementFull } = await import("./labelStatement.js");
  const { rawAshaStatement } = await import("./ashaStatement.js");
  const { sliceDemoJourney } = await import("./sliceDemo.js");
  const { generateDemoData } = await import("./generateDemoData.js");
  const memo = {}; const m = (fn) => (...a) => { const k = fn + JSON.stringify(a).replace(/\d+/g, "#"); return k in memo ? memo[k] : (memo[k] = callEngine(fn, a)); };
  const rules = callEngine("seedRules", []);
  const engine = { matchRule: m("matchRule"), seedRules: () => rules, findLibraryEntry: m("findLibraryEntry"), normalizeMerchant: m("normalizeMerchant") };
  const all = rawAshaStatement();
  const win = (from, accts = ["acc_bank"]) => all.filter((r) => r.date >= from && accts.includes(r.accountId));
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const one = labelStatement(win("2026-12-01"), engine, []);
  const twelve = labelStatement(win("2026-01-01"), engine, [], { linked: { loan: true, card: false, demat: true } });
  const find = (rows, s) => rows.filter((r) => r.description.includes(s));
  t("same rows in, same count out; raw fields preserved", () => { assert.strictEqual(one.length, win("2026-12-01").length); one.forEach((r, i) => assert.strictEqual(r.description, win("2026-12-01")[i].description)); });
  t("single-sighting rule at import: nothing is Recurring after one month", () => one.forEach((r) => assert.notStrictEqual(r.frequencyClass, "Recurring", r.description)));
  t("...even for names the starter rules call recurring (Netflix, salary)", () => ["NETFLIX", "SALARY"].forEach((s) => assert.strictEqual(find(one, s)[0].frequencyClass, "One-Time")));
  t("but a rule still sets category and control at first sight", () => { const n = find(one, "NETFLIX")[0]; assert.strictEqual(n.category, "Expense"); assert(n.control); assert.strictEqual(find(one, "SALARY")[0].category, "Income"); });
  t("home-loan EMI is a debt payment, not an expense (rule said Expense)", () => { const e = find(one, "HOME LOAN EMI")[0]; assert.strictEqual(e.category, "Transfer"); assert.strictEqual(e.subCategory, "Debt Payment"); });
  t("card bill is a debt payment (no rule matched it before)", () => assert.strictEqual(find(one, "CREDIT CARD PAYMENT")[0].category, "Transfer"));
  t("links exist only for accounts the person added", () => { assert(!find(one, "HOME LOAN EMI")[0].linkedAccountId); assert.strictEqual(find(twelve, "HOME LOAN EMI")[0].linkedAccountId, "acc_loan"); assert(!find(twelve, "CREDIT CARD PAYMENT")[0].linkedAccountId); assert(!find(twelve, "ZERODHA")[0].linkedAccountId); /* Zerodha is Low in the v4 library: it goes to a review card, so it is not auto-linked to the demat account (backlog 339) */ });
  t("12 months: Netflix is Recurring / Monthly, and Personal (Sub Category 1, from the library)", () => { const n = find(twelve, "NETFLIX")[0]; assert.strictEqual(n.frequencyClass, "Recurring"); assert.strictEqual(n.frequency, "Monthly"); assert.strictEqual(n.subCategory, "Personal"); });
  t("12 months: school fee is Semi-Annual, inferred from two sightings 6 months apart", () => { const f = find(twelve, "SCHOOL FEES")[0]; assert.strictEqual(f.frequencyClass, "Recurring"); assert.strictEqual(f.frequency, "Semi-Annual"); });
  t("Zepto is Household (Sub Category 1 is Household / Personal, never Fixed / Variable) and Irregular: many payments a month is spending, not a commitment", () => { const z = find(twelve, "ZEPTO")[0]; assert.strictEqual(z.frequencyClass, "Irregular"); assert(!z.frequency); assert.strictEqual(z.subCategory, "Household"); twelve.filter((x) => x.category === "Expense" && x.subCategory).forEach((x) => assert(["Household", "Personal"].includes(x.subCategory), x.subCategory)); });
  t("Income carries its kind as Sub Category 1 (salary is Salary)", () => assert.strictEqual(find(twelve, "SALARY")[0].subCategory, "Salary"));
  t("a card answer changes the label: R Sharma = Household help is Committed", () => { const key = m("normalizeMerchant")(find(one, "R SHARMA")[0].description); const r = labelStatement(win("2026-12-01"), engine, [{ key, label: "Household help" }]); assert.strictEqual(find(r, "R SHARMA")[0].control, "Committed"); assert.strictEqual(find(r, "R SHARMA")[0].subCategory, "Household"); });
  const full12 = labelStatementFull(win("2026-01-01"), engine, []);
  const alias = (name) => full12.merchantAliases.find((a) => a.canonical === name);
  t("library groups are applied at import: Zepto and Blinkit land in Grocery together", () => { const g = alias("Grocery"); assert(g, "no Grocery group"); assert(g.variants.includes("Zepto") && g.variants.includes("Blinkit")); });
  t("group variants are the merchant names the transactions carry (so Sub Category 2 resolves)", () => full12.merchantAliases.forEach((a) => a.variants.forEach((v) => assert(full12.transactions.some((x) => x.merchant === v), v))));
  t("Eating Out groups Swiggy and Zomato (both on the credit card now); Electricity holds BESCOM", () => { const withCard = labelStatementFull(win("2026-01-01", ["acc_bank", "acc_card"]), engine, [], { cardAccounts: new Set(["acc_card"]) }); const e = withCard.merchantAliases.find((a) => a.canonical === "Eating Out"); assert(e.variants.some((v) => /^Swiggy/.test(v)) && e.variants.includes("Zomato")); assert(alias("Electricity")); });
  t("the v4 library supplies a Subscription group, so Netflix is grouped there at import (backlog 339)", () => { const g = full12.merchantAliases.find((a) => /subscri/i.test(a.canonical)); assert(g && g.variants.includes("Netflix")); });
  t("only Expense / Income merchants are grouped (Sub Category 2 does not exist for transfers)", () => full12.merchantAliases.forEach((a) => a.variants.forEach((v) => assert(["Expense", "Income"].includes(full12.transactions.find((x) => x.merchant === v).category)))));
  t("a card answer saves a learned rule in the shape Review's bulk apply saves, and a group when the choice has one", () => {
    const key = m("normalizeMerchant")(find(one, "R SHARMA")[0].description);
    const ans = labelStatementFull(win("2026-12-01"), engine, [{ key, label: "Household help" }]);
    const merchant = ans.transactions.find((x) => x.description.includes("R SHARMA")).merchant;
    const r = ans.rules[0]; assert(r && r.source === "learned" && r.pattern === merchant.toLowerCase() && r.category === "Expense" && r.control === "Committed" && r.subCategory === "Household");
    assert(ans.merchantAliases.find((a) => a.canonical === "Home Services").variants.includes(merchant));
  });
  t("handles do not split a merchant: Zepto is one merchant, not 'zepto zepto axisbank'", () => assert(!full12.transactions.some((x) => /axisbank|hdfcbank/i.test(x.merchant))));
  t("only one steady payment a month is Recurring: society maintenance, the maid, EMI, Netflix, BESCOM are; Zepto, BigBasket, Uber, Rapido are not", () => {
    ["MAINTENANCE", "ASHA HELP", "NETFLIX", "BESCOM", "HOME LOAN"].forEach((k) => assert.strictEqual(find(twelve, k)[0].frequencyClass, "Recurring", k));
    ["ZEPTO", "BIGBASKET", "UBER", "RAPIDO"].forEach((k) => assert.strictEqual(find(twelve, k)[0].frequencyClass, "Irregular", k));
  });
  t("the bank account carries an opening balance worked back from the closing one (closing 2,05,000), so Cash Flow can show both", () => {
    const sl = sliceDemoJourney(generateDemoData(), 3, {}, (rows, o) => labelStatementFull(rows, engine, [], o));
    const bank = sl.accounts.find((a) => a.id === "acc_bank"); assert.strictEqual(bank.balanceHistory.length, 2);
    const net = sl.transactions.filter((x) => x.accountId === "acc_bank").reduce((q, x) => q + (x.direction === "credit" ? x.amount : -x.amount), 0);
    assert.strictEqual(Math.round(bank.balanceHistory[0].balance + net), 205000); assert(bank.balanceHistory[0].asOfDate < sl.transactions[0].date);
  });
  t("merchant names set by the engine are locked so a reload cannot undo the group match", () => twelve.forEach((x) => assert(x.merchantLocked)));
  t("a group answer on a known merchant (Netflix: library says Subscription) puts it in the answered group instead", () => {
    const grp = "Entertainment";
    const base = labelStatementFull(win("2026-01-01"), engine, []);
    assert(base.merchantAliases.find((a) => /subscri/i.test(a.canonical)).variants.includes("Netflix"));
    const ans = labelStatementFull(win("2026-01-01"), engine, [{ key: "netflix", label: grp, patch: { category: "Expense", sub1: "Personal", control: "Flexible", group: grp, groupType: "category" } }]);
    const a = ans.merchantAliases.find((x) => x.canonical === grp); assert(a && a.variants.includes("Netflix")); assert(!(ans.merchantAliases.find((x) => /subscri/i.test(x.canonical)) || { variants: [] }).variants.includes("Netflix"));
  });
  t("a refund (money in from an expense merchant) is not Income: its category is left open for a card to confirm; a credit from an unknown payer is still Income (backlog 340)", () => {
    const mk = (id, d, dir) => ({ id, accountId: "acc_bank", date: "2026-09-10", description: d, amount: 300, direction: dir });
    const out = labelStatement([mk("r1", "UPI/1/ AMAZON INDIA/AMAZON@RAPL /RATN000RAPL/ 1/REFUND/ 1/", "credit"), mk("r2", "UPI/2/ ASHA K/ASHA@OKAXIS /UTIB/ 2/GIFT/ 2/", "credit"), mk("r3", "UPI/3/ AMAZON INDIA/AMAZON@RAPL /RATN000RAPL/ 3/ORDER/ 3/", "debit")], engine, []);
    assert(!out[0].category); assert.strictEqual(out[1].category, "Income"); assert.strictEqual(out[2].category, "Expense");
  });
  console.log("\n" + pass + " passed");
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
