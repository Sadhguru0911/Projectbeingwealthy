// Backlog 607 (24 Nov 2026): Review and Rules show the classification the person works with, in the words they use.
//  - Review (by transaction and by merchant): the Sub Category 1 column stays; Necessary / Lifestyle (Expense) is what it holds, other categories keep their own values; the group column says Spending group.
//  - Rules: a column each for Category, Necessary or Lifestyle, Spending group, How often, Repeats every, Personal or business (not one slash-joined pill).
//  - The tab that lists spending groups is called Spending groups.
// Real App in a real browser. Names and amounts are made up for the test.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1500, height: 1400 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const now = new Date(), mk = now.toISOString().slice(0, 7), day = (d) => mk + "-" + String(d).padStart(2, "0");
  const row = (id, d, desc, amount, extra) => ({ id, date: day(d), description: desc, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", category: "Expense", frequencyClass: "Recurring", frequency: "Monthly", merchant: desc, ...extra });
  const data = { accounts: [{ id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [] }],
    transactions: [
      row("a1", 2, "ZZ POWER BILL", 4000, { necessity: "Necessary", control: "Committed", subCategory: "Household" }),
      row("a2", 3, "ZZ CINEMA", 700, { necessity: "Lifestyle", control: "Flexible", frequencyClass: "Irregular", frequency: undefined, subCategory: "Personal" }),
      row("a3", 1, "ZZ SALARY", 90000, { direction: "credit", category: "Income", subCategory: "Salary", merchant: "ZZ SALARY", control: undefined })],
    rules: [{ id: "r1", pattern: "zz power", category: "Expense", necessity: "Necessary", control: "Committed", frequencyClass: "Recurring", frequency: "Quarterly", group: "Utilities", purpose: "Personal", source: "user", priority: 1005 },
            { id: "r2", pattern: "zz salary", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly", purpose: "Personal", source: "user", priority: 1004 }],
    merchantAliases: [{ id: "g1", canonical: "Utilities", type: "category", variants: ["ZZ POWER BILL"] }, { id: "g2", canonical: "Entertainment", type: "category", variants: ["ZZ CINEMA"] }, { id: "g3", canonical: "Pay", type: "category", variants: ["ZZ SALARY"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const go = async (name) => { await p.click(`button:has-text("${name}")`); await p.waitForTimeout(900); if (await p.$('[data-testid="explore-tiles"]')) { await p.click(`button:has-text("${name}")`); await p.waitForTimeout(900); } };

  // Review, by transaction
  await go("Review");
  await p.click('button:has-text("By transaction")').catch(() => {}); await p.waitForTimeout(600);
  await p.click("text=Show all transactions").catch(() => {}); await p.waitForTimeout(500);
  let h = (await p.$$eval("table.bw-table", (ts) => ts.map((t) => [...t.querySelectorAll("thead th")].map((x) => x.textContent.trim())))).find((x) => x.includes("Description")) || [];
  const h0 = h;
  ok("Review (by transaction) keeps the Sub Category 1 column, once, straight after Category", h.filter((x) => x === "Sub Category 1").length === 1 && h.indexOf("Sub Category 1") === h.indexOf("Category") + 1 && !h.includes("Necessary or Lifestyle?"), h);
    ok("the group column is called Spending group", h.includes("Spending group") && !h.includes("Group"), h);
  const cellsOf = (needle) => p.evaluate((n) => { const tr = [...document.querySelectorAll("tbody tr")].find((r) => r.innerText.includes(n)); const heads = [...tr.closest("table").querySelectorAll("thead th")].map((x) => x.textContent.trim()); const i = heads.indexOf("Sub Category 1"); const td = tr.querySelectorAll("td")[i]; const sel = td.querySelector("select"); return { value: sel ? sel.value : null, text: td.innerText.trim() }; }, needle);
  const power = await cellsOf("ZZ POWER BILL"); const cinema = await cellsOf("ZZ CINEMA"); const salary = await cellsOf("ZZ SALARY");
  ok("an Expense row shows its Necessary / Lifestyle in that column", power.value === "Necessary" && cinema.value === "Lifestyle", [power, cinema]);
  ok("an Income row keeps its own kind (Salary) in the same place, so it can still be changed", salary.value === "Salary", salary);

  ok("Review has a Control column, read-only, after Amount pattern", h0.indexOf("Control") === h0.indexOf("Amount pattern") + 1, h0);
  const ctl = await p.evaluate(() => { const g = (n) => { const tr = [...document.querySelectorAll("tbody tr")].find((r) => r.innerText.includes(n)); const c = tr && tr.querySelector('[data-testid="txn-control"]'); return c ? { text: c.innerText.trim(), editable: !!c.querySelector("select,input") } : null; }; return { power: g("ZZ POWER BILL"), cinema: g("ZZ CINEMA"), salary: g("ZZ SALARY") }; });
  ok("Control is worked out: Necessary + regular = Committed; Lifestyle = Flexible; income has none; never a choice", ctl.power && ctl.power.text === "Committed" && ctl.cinema && ctl.cinema.text === "Flexible" && ctl.salary && ctl.salary.text === "\u2014" && !ctl.power.editable && !ctl.cinema.editable, ctl);

  // Rules
  await go("Rules");
  const tabs = await p.$$eval(".bw-tab", (xs) => xs.map((x) => x.textContent.trim()));
  ok("the tab that lists spending groups is called Spending groups; Merchant groups is gone", tabs.some((t) => /^Spending groups/.test(t)) && !tabs.some((t) => /Merchant groups/.test(t)) && tabs.some((t) => /^Same merchant/.test(t)), tabs);
  h = (await p.$$eval("table.bw-table", (ts) => ts.map((t) => [...t.querySelectorAll("thead th")].map((x) => x.textContent.trim())))).find((x) => x.includes("Pattern")) || [];
  ok("the Rules table has a column for each field the person works with", ["Pattern", "Category", "Sub Category 1", "Spending group", "How often", "Repeats every", "Control", "Personal or business", "Transactions", "Source", "Saved"].every((x) => h.includes(x)) && !h.includes("Maps to"), h);
  const r1 = await p.evaluate(() => { const tr = [...document.querySelectorAll("tbody tr")].find((r) => r.innerText.includes("zz power")); const g = (id) => (tr.querySelector(`[data-testid="${id}"]`) || {}).innerText; return { cat: g("rule-category"), nec: g("rule-necessity"), grp: g("rule-group"), often: g("rule-how-often"), rep: g("rule-repeats"), ctl: g("rule-control"), purpose: g("rule-purpose") }; });
  ok("the expense rule shows Expense, Necessary, Utilities, Happens regularly, Quarterly, Committed, Personal", r1.cat === "Expense" && r1.nec === "Necessary" && r1.grp === "Utilities" && /Happens regularly/.test(r1.often) && r1.rep === "Quarterly" && r1.purpose === "Personal" && r1.ctl === "Committed", r1);
  const r2 = await p.evaluate(() => { const tr = [...document.querySelectorAll("tbody tr")].find((r) => r.innerText.includes("zz salary")); const g = (id) => (tr.querySelector(`[data-testid="${id}"]`) || {}).innerText; return { cat: g("rule-category"), nec: g("rule-necessity") }; });
  ok("an Income rule shows its own kind (Salary) in the Sub Category 1 column", /^Income \/ Salary$/.test(r2.cat) && r2.nec === "Salary", r2);
  await p.click('button:has-text("Spending groups")'); await p.waitForTimeout(500);
  ok("that tab's heading is Spending groups", /Spending groups/.test(await p.evaluate(() => document.querySelector("h2.bw-h2") ? document.querySelector("h2.bw-h2").innerText : "")));
  console.log(fail ? `\n${fail} FAILED` : "\nALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
