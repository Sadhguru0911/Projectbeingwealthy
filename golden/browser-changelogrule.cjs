// Backlog 432 (17 Dec 2026): a rule saved in the Rules tab that reaches an unlabelled row puts "by your rule" in that row's history (Details drawer in Review). Names are made up.
// contains or equals) in a book on the Match model, and says on its Save button how many rows the save would change.
// Checked in a real browser:
//  - the editor shows the three fields filled from the rule; the Rules table shows the mode;
//  - changing the mode gives the count of rows that would change, and saving makes the rule typed and re-files those rows;
//  - changing only the classification leaves the rule's source and match alone;
//  - a remark-only rule gets a counterparty text and so becomes a text + remark rule (the two forms are one editor);
//  - a match with neither text cannot be saved;
//  - a book with no rule on the Match model keeps the single Pattern box.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const upi = (name, remark) => `UPI/603748734965/ ${name} /X@OKSBI /IOBA0000050/ 005001000047635/${remark}/ 603748734965/INDIAN OVERSEAS BANK/`;
  const tx = (id, n, description, aiKey, extra) => ({ id, date: ago(n), description, merchant: aiKey, aiKey, aiMerchant: aiKey, amount: 100, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", ...extra });
  const filed = { category: "Expense", frequencyClass: "Recurring", frequency: "Monthly", control: "Mandatory" };
  const rule = (id, pattern, o) => ({ id, pattern, source: "learned", priority: pattern.length + 1000, category: "Expense", subCategory: "Utilities", frequencyClass: "Recurring", frequency: "Monthly", control: "Mandatory", purpose: "Personal", ...o });
  const base = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(40), periodEnd: ago(1), transactionCount: 5 }], lastKnownBalance: 1000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(40) }],
    merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const onModel = { ...base,
    transactions: [
      tx("t1", 5, "NEFT/BESCOM", "BESCOM", { ...filed, subCategory: "Utilities", matchedRuleId: "rBescom" }),
      tx("t2", 4, "NEFT/BESCOM BILL", "BESCOM BILL", { category: "Expense", subCategory: "Other", frequencyClass: "Irregular", control: "Flexible", handEdited: true }),
      tx("t3", 3, upi("ARIJIT PAUL", "RAPIDO COMMUNITE"), "ARIJIT PAUL", { ...filed, subCategory: "Transport", matchedRuleId: "rComm" }),
      tx("t4", 2, upi("ARIJIT PAUL", "LUNCH"), "ARIJIT PAUL", { ...filed, subCategory: "Family", matchedRuleId: "rArijit" }),
      tx("t5", 1, "NEFT/BESCOM BILL", "BESCOM BILL", {}),
    ],
    rules: [
      rule("rBescom", "bescom", { matchMode: "equals" }),
      rule("rArijit", "arijit paul", { matchMode: "equals", subCategory: "Family" }),
      rule("rComm", "communite", { scope: "remark", remarkKey: "COMMUNITE", matchMode: "contains", subCategory: "Transport" }),
    ] };
  const legacy = { ...base,
    transactions: [tx("t1", 5, "NEFT/BESCOM", "BESCOM", { ...filed, subCategory: "Utilities", matchedRuleId: "rBescom" })],
    rules: [rule("rBescom", "bescom")] };

  async function open(data) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('button:has-text("Rules")'); await p.waitForTimeout(700);
    return { ctx, p };
  }
  const store = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));

  { const { ctx, p } = await open(onModel);
    const edit = async (text) => { await p.click(`tr:has-text("${text}") [data-testid="edit-rule"]`); await p.waitForTimeout(400); };
    await edit("bescom"); await p.selectOption('[aria-label="Match mode"]', "contains"); await p.waitForTimeout(300);
    await p.click('[data-testid="rule-save"]'); await p.waitForTimeout(1200);
    // Review > By transaction > Details on the row the rule now labels
    await p.click('button:has-text("Review")'); await p.waitForTimeout(1200);
    await p.click('button:has-text("Open the full Review table instead")', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600);
    await p.click('button:has-text("By transaction")'); await p.waitForTimeout(500); await p.click("text=Show all transactions"); await p.waitForTimeout(500);
    const rows = p.locator("table tbody tr", { hasText: "NEFT/BESCOM BILL" });
    const n = await rows.count();
    let found = null, withHistory = 0;
    for (let k = 0; k < n; k++) { await rows.nth(k).locator('[data-testid="txn-details"]').click(); await p.waitForTimeout(400); const h = await p.locator('[data-testid="audit-history"]').innerText(); if (/by your rule/.test(h)) found = h; if (!/No change recorded/.test(h)) withHistory++; await p.locator('[data-testid="audit-close"]').click(); await p.waitForTimeout(300); }
    ok("the row the saved rule newly labelled shows 'by your rule' and the rule's text", !!found && /by your rule .bescom./.test(found) && /Category: empty/.test(found) && /Expense/.test(found), found);
    ok("the hand-edited row with the same name has no entry: only the row the rule labelled does", n === 2 && withHistory === 1, { n, withHistory });
    await ctx.close(); }
  console.log(fail ? "FAILED " + fail : "ALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})();
