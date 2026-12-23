// Version 2 step V5.3b.3 (RULE_MATCH_MODEL.md): a book whose rules carry the Match model fields is matched by the live app's new matcher.
// Checked in a real browser, through the rows the app brings in line with the rule book when it opens (backlog 124):
//  - a row whose key is exactly the rule's text (equals) takes that rule; a row whose key only starts with it does not;
//  - a remark rule (contains) takes the row whose remark has the word, ahead of a rule on the person's name;
//  - the rules still carry their `matchMode` after the store round trip.
// A book with no rule on the Match model is covered by every other browser test: it is matched by the old code, which is unchanged.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const upi = (name, remark) => `UPI/603748734965/ ${name} /X@OKSBI /IOBA0000050/ 005001000047635/${remark}/ 603748734965/INDIAN OVERSEAS BANK/`;
  const tx = (id, n, description, aiKey, extra) => ({ id, date: ago(n), description, merchant: aiKey, aiKey, aiMerchant: aiKey, amount: 100, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1",
    category: "Expense", subCategory: "Other", frequencyClass: "Irregular", control: "Flexible", matchedRuleId: "rStale", ...extra });
  const rule = (id, pattern, o) => ({ id, pattern, source: "learned", priority: pattern.length + 1000, category: "Expense", subCategory: "Utilities", frequencyClass: "Recurring", frequency: "Monthly", control: "Mandatory", purpose: "Personal", ...o });
  const data = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(40), periodEnd: ago(1), transactionCount: 4 }], lastKnownBalance: 1000, balanceHistory: [{ date: ago(1), balance: 1000, importBatchId: "b1" }] }],
    transactions: [
      tx("t1", 5, "NEFT/BESCOM", "BESCOM"),
      tx("t2", 4, "NEFT/BESCOM BILL", "BESCOM BILL"),
      tx("t3", 3, upi("ARIJIT PAUL", "RAPIDO COMMUNITE"), "ARIJIT PAUL"),
      tx("t4", 2, upi("ARIJIT PAUL", "LUNCH"), "ARIJIT PAUL"),
    ],
    rules: [
      rule("rStale", "zzzzzz", { matchMode: "equals", category: "Expense", subCategory: "Other", frequencyClass: "Irregular", frequency: undefined, control: "Flexible" }),
      rule("rBescom", "bescom", { matchMode: "equals" }),
      rule("rArijit", "arijit paul", { matchMode: "equals", subCategory: "Family" }),
      rule("rComm", "communite", { scope: "remark", matchMode: "contains", subCategory: "Transport" }),
    ],
    merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.waitForTimeout(1500);
  const blob = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));
  const row = (id) => (blob.transactions || []).find((t) => t.id === id) || {};
  ok("the app saved the book", !!blob && (blob.transactions || []).length === 4, blob && Object.keys(blob));
  ok("the rules still carry their match mode after the store round trip", (blob.rules || []).filter((r) => r.matchMode).length === 4, (blob.rules || []).map((r) => [r.id, r.matchMode]));
  ok("a row whose key is exactly the rule's text takes the rule (equals)", row("t1").matchedRuleId === "rBescom" && row("t1").subCategory === "Utilities", row("t1"));
  ok("a row whose key only starts with the text does not (equals needs the whole key); it keeps what it had", row("t2").matchedRuleId === "rStale" && row("t2").subCategory === "Other", row("t2"));
  ok("the remark rule takes the row whose remark has the word, ahead of the rule on the person's name", row("t3").matchedRuleId === "rComm" && row("t3").subCategory === "Transport", row("t3"));
  ok("the same person with another remark takes the rule on the name", row("t4").matchedRuleId === "rArijit" && row("t4").subCategory === "Family", row("t4"));
  // a rule typed on the Rules tab in a book on the Match model reads whole words (contains); Re-apply rules gives every row the rule it already has
  await p.click('button:has-text("Rules")'); await p.waitForTimeout(600);
  ok("the new-rule form offers Equals / Contains, Equals first (backlog 619)", (await p.$$eval('[data-testid="new-rule-mode"] option', (os) => os.map((o) => o.value))).join() === "equals,contains" && (await p.$eval('[data-testid="new-rule-mode"]', (s) => s.value)) === "equals");
  await p.selectOption('[data-testid="new-rule-mode"]', "contains");
  await p.fill('input[placeholder="e.g. swiggy"]', "Swiggy Instamart"); await p.click('button:has-text("Add rule")'); await p.waitForTimeout(1200);
  let after = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));
  const typed = (after.rules || []).find((r) => r.pattern === "swiggy instamart");
  ok("a rule typed on the Rules tab is on the Match model: contains when the person chose contains", !!typed && typed.matchMode === "contains" && typed.source === "user", typed);
  await p.selectOption('[data-testid="new-rule-mode"]', "equals"); await p.fill('input[placeholder="e.g. swiggy"]', "Zepto Cafe"); await p.click('button:has-text("Add rule")'); await p.waitForTimeout(1000);
  const eq = ((await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"))).rules || []).find((r) => r.pattern === "zepto cafe");
  ok("and equals when the person leaves it on Equals", !!eq && eq.matchMode === "equals" && eq.source === "user", eq);
  await p.click('button:has-text("Re-apply rules to existing data")'); await p.click('button:has-text("Yes, re-apply")'); await p.waitForTimeout(1200);
  after = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));
  const same = ["t1", "t3", "t4"].every((id) => { const o = row(id), n = (after.transactions || []).find((t) => t.id === id) || {}; return o.matchedRuleId === n.matchedRuleId && o.subCategory === n.subCategory; });
  const t2 = (after.transactions || []).find((t) => t.id === "t2") || {};
  ok("Re-apply rules leaves every row that a rule hits on that rule", same, (after.transactions || []).map((t) => [t.id, t.matchedRuleId, t.subCategory]));
  ok("and, as it always has, clears the label of a row no rule hits (equals does not reach BESCOM BILL)", t2.matchedRuleId == null && t2.category == null, t2);
  await ctx.close(); await b.close();
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
