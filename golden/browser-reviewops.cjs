// Version 2 step V5.3 (backlog 464, 465): actions that change more than one list. Renaming a group carries the new name to the rules
// that named it; deleting a group stops those rules putting its merchants back; deleting an account clears what other accounts'
// transfers and rules said about it. Real App in a real browser; the saved copy of the lists is read back.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const base = { direction: "debit", purpose: "Personal", frequencyClass: "Irregular", control: "Flexible" };
  const data = { accounts: [{ id: "accA", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [] }, { id: "accB", institution: "Beta Institution", nickname: "Beta Bank", type: "bank", uploadHistory: [] }],
    transactions: [
      { id: "a1", date: "2026-09-02", description: "UPI/1/ TRANSFER TO BETA", amount: 500, accountId: "accA", merchant: "TRANSFER TO BETA", category: "Transfer", subCategory: "Self", importBatchId: "bA", ...base },
      { id: "b1", date: "2026-09-02", description: "UPI/2/ TRANSFER FROM ALPHA", amount: 500, accountId: "accB", merchant: "TRANSFER FROM ALPHA", category: "Transfer", subCategory: "Self", linkedAccountId: "accA", substantiatedByAccountId: "accA", linkedTransactionId: "a1", importBatchId: "bB", ...base },
      { id: "b2", date: "2026-09-03", description: "UPI/3/ TECHSHOP", amount: 300, accountId: "accB", merchant: "TECHSHOP", category: "Expense", subCategory: "Personal", matchedRuleId: "rt", importBatchId: "bB", ...base },
    ],
    rules: [
      { id: "rt", pattern: "techshop", category: "Expense", subCategory: "Personal", frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", group: "Tech", source: "learned", priority: 1008 },
      { id: "rl", pattern: "transfer to alpha", category: "Transfer", subCategory: "Self", purpose: "Personal", linkedAccountId: "accA", source: "user", priority: 1017 },
    ],
    merchantAliases: [{ id: "g1", canonical: "Tech", type: "category", variants: ["TECHSHOP"] }],
    budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const rule = (d, id) => d.rules.find((r) => r.id === id);

  /* ---- groups ---- */
  await p.click('button:has-text("Rules")'); await p.waitForTimeout(500);
  await p.click('button:has-text("Spending groups")'); await p.waitForTimeout(600);
  const input = p.locator('input.bw-select-inline').first();
  await input.fill("Technology"); await input.blur(); await p.waitForTimeout(500);
  let d = await saved();
  ok("renaming a group renames it", d.merchantAliases[0].canonical === "Technology", d.merchantAliases);
  ok("the rule that named it now names the new name", rule(d, "rt").group === "Technology", rule(d, "rt"));
  ok("another rule is left as it was", rule(d, "rl").linkedAccountId === "accA");
  await p.click('[data-testid="delete-group"]'); await p.waitForTimeout(500);
  d = await saved();
  ok("deleting the group removes it", d.merchantAliases.length === 0, d.merchantAliases);
  ok("the rule that named it forgets it, so it would not put the merchant back", rule(d, "rt").group == null, rule(d, "rt"));
  ok("the rule itself stays", !!rule(d, "rt") && rule(d, "rt").pattern === "techshop");

  /* ---- delete an account ---- */
  await p.click('button:has-text("Accounts")'); await p.waitForTimeout(800);
  await p.click('tr:has-text("Alpha Bank") button:has-text("Delete")'); await p.waitForTimeout(300);
  ok("the confirmation says how many transactions go", /Delete "Alpha Bank" and 1 transaction/.test(await p.evaluate(() => document.body.innerText)));
  await p.click('button:has-text("Yes, delete")'); await p.waitForTimeout(500);
  d = await saved();
  ok("the account and its transaction are gone", d.accounts.length === 1 && d.accounts[0].id === "accB" && !d.transactions.some((t) => t.id === "a1"), { a: d.accounts.map((a) => a.id), t: d.transactions.map((t) => t.id) });
  const b1 = d.transactions.find((t) => t.id === "b1");
  ok("the other account's transfer no longer says it is linked to the deleted account", b1 && b1.linkedAccountId == null, b1);
  ok("or substantiated by it", b1 && b1.substantiatedByAccountId == null, b1);
  ok("or linked to its transaction", b1 && b1.linkedTransactionId == null, b1);
  ok("the rule that named it as its linked account no longer does", rule(d, "rl").linkedAccountId == null, rule(d, "rl"));
  ok("everything else about the other account is kept", d.transactions.some((t) => t.id === "b2") && b1.category === "Transfer" && b1.subCategory === "Self");
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
