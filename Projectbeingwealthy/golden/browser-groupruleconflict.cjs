// Version 5.3e (backlog 583): a Level 1 merchant group has one rule, and rule conflicts are shown and resolved.
// Checked in a real browser, three groups seeded with the rules that conflict:
//  1. Excitel: a rule `excitel` and a rule `excitel broadband` cover the same payments (one is a duplicate): Home says a conflict is to be checked, Review, Conflicts lists the group
//     with both rules; picking `excitel broadband` removes the other, the rows follow it, the conflict is gone and it stays gone after a reload;
//  2. Rapido / Roppen: two names, a rule for each, filed differently: picking one keeps both rules (they read different names) and files the second like the first;
//  3. "Accept as is" removes the conflict and changes nothing.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const base = { accountId: "acc1", direction: "debit", category: "Expense", purpose: "Personal", importBatchId: "b1", aiRegime: true, labelSource: "engine" };
  const lifestyle = { subCategory: "Personal", necessity: "Lifestyle", frequencyClass: "Irregular", control: "Flexible" };
  const necessary = { subCategory: "Household", necessity: "Necessary", frequencyClass: "Recurring", frequency: "Monthly", control: "Committed" };
  const tx = (id, d, merchant, desc, amount, fields, rule) => ({ id, date: d, description: desc, merchant, aiKey: merchant.toUpperCase(), amount, ...base, ...fields, matchedRuleId: rule });
  const rl = (id, pattern, fields, priority) => ({ id, pattern, category: "Expense", purpose: "Personal", source: "learned", priority, ...fields });
  const mk = (transactions, rules, groups) => ({ accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], transactions, rules, merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [],
    merchantLinks: { groups, notSame: [], later: {}, shortNames: {} }, household: { me: true }, householdAnswered: true });
  async function open(data) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    await p.goto(file); await p.waitForTimeout(3000);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    return { ctx, p };
  }
  const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  async function openConflicts(p) {
    await p.click('button:has-text("Home")'); await p.waitForTimeout(800);
    await p.click('button:has-text("Check conflicts")'); await p.waitForTimeout(900);
  }

  { // 1. a duplicate rule on the same payee
    const rows = [tx("a", "2026-09-01", "Excitel Broadband", "UPI/1/ EXCITEL BROADBAND /x@y/1/", 799, necessary, "r2"), tx("b", "2026-10-01", "Excitel Broadband", "UPI/2/ EXCITEL BROADBAND /x@y/1/", 799, necessary, "r2")];
    const rules = [rl("r1", "excitel", lifestyle, 7), rl("r2", "excitel broadband", necessary, 17)];
    const { ctx, p } = await open(mk(rows, rules, [{ id: "mg_excitel", name: "Excitel", members: ["Excitel Broadband"], createdAt: "2026-11-01" }])); try {
      let T = await nav.allText(p); ok("Home says a conflict is to be checked", /1 conflict to check/i.test(T), T.slice(0, 300));
      await openConflicts(p);
      ok("the group is listed with both rules", !!(await p.$('[data-testid="group-rule-conflict"]')) && (await p.$$('[data-testid="use-group-rule"]')).length === 2);
      await p.click('[data-testid="use-group-rule"]:has-text("excitel broadband")'); await p.waitForTimeout(1000);
      let s = await saved(p);
      ok("the duplicate rule is removed and one rule is left", s.rules.length === 1 && s.rules[0].pattern === "excitel broadband", s.rules.map((r) => r.pattern));
      ok("the rows follow the one rule", s.transactions.every((t) => t.matchedRuleId === "r2" && t.necessity === "Necessary"), s.transactions.map((t) => [t.matchedRuleId, t.necessity]));
      ok("the conflict is gone", !(await p.$('[data-testid="group-rule-conflict"]')));
      await p.reload(); await p.waitForTimeout(2500); T = await nav.allText(p);
      ok("and stays gone after a reload", !/conflict to check/i.test(T), T.slice(0, 200));
    } finally { await ctx.close(); } }

  { // 2. two names, a rule each, filed differently
    const rows = [tx("p", "2026-09-01", "Rapido", "UPI/3/ RAPIDO /r@y/1/", 120, lifestyle, "x"), tx("q", "2026-09-05", "Roppen Transport", "UPI/4/ ROPPEN TRANSPORT /r@y/1/", 90, necessary, "y")];
    const rules = [rl("x", "rapido", lifestyle, 6), rl("y", "roppen transport", necessary, 16)];
    const { ctx, p } = await open(mk(rows, rules, [{ id: "mg_rapido", name: "Rapido", members: ["Rapido", "Roppen Transport"], createdAt: "2026-11-01" }])); try {
      await openConflicts(p);
      ok("the group is listed", !!(await p.$('[data-testid="group-rule-conflict"]')));
      ok("it names what differs", /necessity/.test(await p.textContent('[data-testid="group-rule-conflict"]')));
      await p.click('[data-testid="use-group-rule"]:has-text("rapido")'); await p.waitForTimeout(1000);
      const s = await saved(p), y = s.rules.find((r) => r.id === "y");
      ok("both rules stay (they read different names)", s.rules.length === 2, s.rules.map((r) => r.pattern));
      ok("the second takes the first's filing and is marked edited by you", y && y.necessity === "Lifestyle" && y.frequencyClass === "Irregular" && y.control === "Flexible" && y.editedByYou === true && y.pattern === "roppen transport", y);
      ok("the rows agree", s.transactions.every((t) => t.necessity === "Lifestyle" && t.control === "Flexible"), s.transactions.map((t) => [t.necessity, t.control]));
      ok("the conflict is gone", !(await p.$('[data-testid="group-rule-conflict"]')));
    } finally { await ctx.close(); } }

  { // 3. accept as is
    const rows = [tx("a", "2026-09-01", "Excitel Broadband", "UPI/1/ EXCITEL BROADBAND /x@y/1/", 799, necessary, "r2")];
    const rules = [rl("r1", "excitel", lifestyle, 7), rl("r2", "excitel broadband", necessary, 17)];
    const { ctx, p } = await open(mk(rows, rules, [{ id: "mg_excitel", name: "Excitel", members: ["Excitel Broadband"], createdAt: "2026-11-01" }])); try {
      await openConflicts(p);
      await p.click('[data-testid="group-rule-conflict"] [data-testid="accept-conflict"]'); await p.waitForTimeout(900);
      const s = await saved(p);
      ok("accepting changes no rule and no row", s.rules.length === 2 && s.transactions[0].necessity === "Necessary", s.rules.map((r) => r.pattern));
      ok("the conflict is gone", !(await p.$('[data-testid="group-rule-conflict"]')));
    } finally { await ctx.close(); } }
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
