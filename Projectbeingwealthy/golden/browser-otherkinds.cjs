// V5.7 step 2 (backlog 661): the Other Investments screen takes its list of kinds from src/model/investmentKinds.js, shows each account's kind
// by its label, and an account's value is updated by adding a new dated entry (the older entries stay). Real App in a real browser; the saved copy is read back.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1400 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const data = { accounts: [{ id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [] }], transactions: [{ id: "t1", date: "2026-11-02", description: "UPI/1/ SHOP", amount: 100, accountId: "accB", merchant: "SHOP", category: "Expense", subCategory: "Personal", direction: "debit", purpose: "Personal", frequencyClass: "Irregular", control: "Flexible", importBatchId: "bA" }], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };

  await p.click('button:has-text("Investments")'); await p.waitForTimeout(600);
  await p.click('button.bw-tab:has-text("Other Investments")'); await p.waitForTimeout(500);
  const form = p.locator("#bw-oi-form");
  const typeSelect = form.locator("select").nth(1);
  const options = await typeSelect.locator("option").allTextContents();
  ok("the type list is the list of kinds (12 of them)", options.length === 12, options);
  ok("it offers the new kinds, not only PF, Gold, Property and Other", ["Fixed or recurring deposit", "PPF", "Vehicle", "Money lent to someone", "Gold bond (not in demat)"].every((l) => options.some((o) => o.includes(l))), options);
  ok("the four old kinds are still offered", ["PF (provident fund)", "Gold at home", "Property or land (your own share)", "Other (your own kind)"].every((l) => options.includes(l)), options);

  await typeSelect.selectOption("Vehicle");
  await p.fill('input[placeholder="e.g. Gold jewelry"]', "Family car");
  await p.fill('input[placeholder="e.g. 325000"]', "500000");
  await p.fill('input[placeholder="YYYY-MM-DD"]', "2026-11-01");
  await p.click('button:has-text("Add entry")'); await p.waitForTimeout(500);
  let d = await saved();
  const acct = d.accounts.find((a) => a.nickname === "Family car");
  ok("the new account is saved with the kind that was chosen", acct && acct.type === "otherInvestment" && acct.assetSubtype === "Vehicle", d.accounts);
  ok("its first value is saved with its date", d.otherInvestments.length === 1 && d.otherInvestments[0].currentValue === 500000 && d.otherInvestments[0].asOfDate === "2026-11-01", d.otherInvestments);
  ok("the account card shows the kind by its label", /Family car\s*Vehicle/.test(await p.evaluate(() => document.body.innerText)));

  await p.click('button:has-text("Update value")'); await p.waitForTimeout(300);
  ok("Update value selects that account in the form", acct && (await form.locator("select").first().inputValue()) === acct.id);
  await p.fill('input[placeholder="e.g. 325000"]', "450000");
  await p.fill('input[placeholder="YYYY-MM-DD"]', "2026-11-30");
  await p.click('button:has-text("Add entry")'); await p.waitForTimeout(500);
  d = await saved();
  const vals = d.otherInvestments.map((e) => e.currentValue + "@" + e.asOfDate).sort();
  ok("the update is a new dated entry and the older one stays", d.otherInvestments.length === 2 && vals.join() === ["450000@2026-11-30", "500000@2026-11-01"].join(), vals);
  ok("still one account (no second one was made by the update)", d.accounts.filter((a) => a.nickname === "Family car").length === 1 && d.accounts.length === 2, d.accounts);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
