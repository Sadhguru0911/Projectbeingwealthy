// V5.7 step 5 (backlog 646): a fixed deposit that has reached its maturity date asks "was it renewed?" on Home. Renewed or paid out closes it on its
// maturity date (and a renewal goes to Upload for the new receipt); Later rests the card. Until answered the old figure stays in net worth.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1000 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const acct = { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: 100000, balanceHistory: [{ date: ago(3), asOfDate: ago(3), balance: 100000 }] };
  const fd = (id, name, maturity) => ({ id, type: "otherInvestment", assetSubtype: "FD", nickname: name, maturityDate: maturity });
  const ent = (id, acc, dep, maturity) => ({ id, accountId: acc, asOfDate: dep, investedValue: 100000, currentValue: 100000, terms: { depositDate: dep, maturityDate: maturity, ratePercent: 7, interestMode: "cumulative", compounding: "quarterly", principal: 100000, accrues: true } });
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  const S = (id, date) => row(id, date, "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const data = { accounts: [acct, fd("fdA", "Alpha FD", ago(2)), fd("fdB", "Beta FD", ago(1)), fd("fdC", "Gamma FD", "2999-01-01")],
    transactions: [E("e1", ago(100)), E("e2", ago(70)), E("e3", ago(40)), E("e4", ago(10)), S("s1", ago(95)), S("s2", ago(65)), S("s3", ago(35)), S("s4", ago(5))],
    otherInvestments: [ent("oA", "fdA", ago(400), ago(2)), ent("oB", "fdB", ago(400), ago(1)), ent("oC", "fdC", ago(30), "2999-01-01")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [],
    household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const stored = async () => { await p.waitForTimeout(900); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")).accounts); };
  const text = () => p.evaluate(() => document.body.innerText);

  await nav.openPane(p, "act"); let t = await text();
  ok("Act asks about the two matured deposits, oldest first, and not the one that has not matured", /Alpha FD: matured/.test(t) && /Beta FD: matured/.test(t) && !/Gamma FD: matured/.test(t) && t.indexOf("Alpha FD: matured") < t.indexOf("Beta FD: matured"), t.slice(0, 500));
  ok("the card offers renewed, paid out and later, naming the value", (await p.$$('[data-testid="maturity-renewed"]')).length === 2 && (await p.$$('[data-testid="maturity-matured"]')).length === 2 && /No, it paid out \(₹/.test(t));

  await p.locator('[data-testid="maturity-later"]').first().click(); let a = await stored(); const fa = a.find((x) => x.id === "fdA");
  ok("Later rests the card for two weeks and leaves the deposit open", fa.staleSnoozeUntil > ago(0) && fa.status !== "closed", fa);
  t = await text(); ok("Alpha's card is gone, Beta's remains", !/Alpha FD: matured/.test(t) && /Beta FD: matured/.test(t));

  await p.locator('[data-testid="maturity-matured"]').first().click(); a = await stored(); const fb = a.find((x) => x.id === "fdB");
  ok("Paid out closes the deposit on its maturity date and says how it ended", fb.status === "closed" && fb.closedOn === ago(1) && fb.maturedAs === "paid out", fb);
  t = await text(); ok("Beta's card is gone", !/Beta FD: matured/.test(t));
  const d1 = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")).otherInvestments.length);
  ok("nothing was deleted: its entries are still there", d1 === 3, d1);

  // Renewed: a fresh browser holding only one matured deposit.
  const ctx2 = await b.newContext({ viewport: { width: 1100, height: 1000 } }); const p2 = await ctx2.newPage(); require("./home-nav.cjs").install(p2);
  p2.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const one = { ...data, accounts: data.accounts.filter((x) => x.id !== "fdB" && x.id !== "fdC"), otherInvestments: data.otherInvestments.filter((x) => x.accountId === "fdA") };
  await ctx2.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, one);
  await p2.goto("file://" + path.join(__dirname, "appharness/index.html")); await p2.waitForTimeout(2500); await p2.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await nav.openPane(p2, "act"); await p2.waitForSelector('[data-testid="maturity-renewed"]', { timeout: 5000 }).catch(() => {});
  await p2.locator('[data-testid="maturity-renewed"]').first().click(); await p2.waitForTimeout(1200);
  const a2 = await p2.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")).accounts); const fa2 = a2.find((x) => x.id === "fdA");
  ok("Renewed closes it on its maturity date and goes to Upload for the new receipt", fa2.status === "closed" && fa2.closedOn === ago(2) && fa2.maturedAs === "renewed" && await p2.isVisible('.bw-dropzone'), fa2);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
