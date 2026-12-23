// Stale accounts (backlog #195): "is this account still in use?" on Home, closing, free-tier slots, cash today.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const acct = (id, name, last, bal) => ({ id, institution: name, nickname: name, type: "bank", uploadHistory: [], lastKnownBalance: bal, balanceHistory: [{ date: last, asOfDate: last, balance: bal }] });
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  const S = (id, date) => row(id, date, "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const data = { accounts: [acct("main", "Main Bank", ago(3), 100000), acct("kotak", "Kotak", ago(45), 65000), acct("au", "AU Bank", ago(80), 462000)],
    transactions: [E("e1", ago(100)), E("e2", ago(70)), E("e3", ago(40)), E("e4", ago(10)), S("s1", ago(95)), S("s2", ago(65)), S("s3", ago(35)), S("s4", ago(5))],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [],
    household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const stored = async () => { await p.waitForTimeout(900); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")).accounts); };
  const text = () => p.evaluate(() => document.body.innerText);

  await nav.openPane(p, "see"); let t = await text();
  ok("See says some figures are out of date, not 'up to date'", /Some of your figures are out of date/.test(t) && !/Up to date through/.test(t), t.slice(0, 300));
  await p.evaluate(() => document.querySelectorAll("details.sp-more").forEach((d) => { d.open = true; })); // the line sits inside "What do these mean?" on the new See page (backlog 795)
  const cashLine = await p.locator('[data-testid="coverage-line-cash"]').innerText().catch(() => "");
  ok("the cash card says which account is oldest, as a warning", /the oldest as of .*\(AU Bank\)/.test(cashLine) && /needs a fresh look|need a fresh look/.test(cashLine) && (await p.getAttribute('[data-testid="coverage-line-cash"]', "data-warn")) === "yes", cashLine);
  ok("the See tab carries the stale dot", !!(await p.$('[data-testid="stale-dot"]')));
  await nav.openPane(p, "act"); t = await text();
  ok("Act asks about the two stale accounts, oldest first, and not the current one", /AU Bank: last statement/.test(t) && /Kotak: last statement/.test(t) && !/Main Bank: last statement/.test(t) && t.indexOf("AU Bank: last") < t.indexOf("Kotak: last"));
  ok("the card offers the three answers", (await p.$$('[data-testid="stale-statement"]')).length === 2 && (await p.$$('[data-testid="stale-unchanged"]')).length === 2 && (await p.$$('[data-testid="stale-close"]')).length === 2);

  // Open, nothing has changed (AU)
  await p.click('[data-testid="stale-unchanged"]'); let a = await stored(); const au = a.find((x) => x.id === "au");
  ok("nothing-changed adds a confirmed balance as of today and rests the prompt", au.balanceHistory.slice(-1)[0].confirmed === true && au.balanceHistory.slice(-1)[0].asOfDate === ago(0) && au.staleSnoozeUntil > ago(0), au);
  t = await text(); ok("AU's card is gone and Kotak's remains", !/AU Bank: last statement/.test(t) && /Kotak: last statement/.test(t));

  // Closed (Kotak): date is filled with the last statement day
  await p.click('[data-testid="stale-close"]'); await p.waitForTimeout(300);
  ok("the closing date starts at the last statement day", (await p.inputValue('[data-testid="stale-date"]')) === ago(45));
  ok("it says what leaving the account out does to cash", /takes .*65,000.* out of your cash today/.test(await text()), (await text()).slice(0, 200));
  await p.click('[data-testid="stale-closed-save"]'); a = await stored(); const k = a.find((x) => x.id === "kotak");
  ok("closing stores status and date", k.status === "closed" && k.closedOn === ago(45), k);
  await nav.openPane(p, "see"); t = await text();
  ok("with Kotak closed and AU confirmed the pill no longer says figures are out of date, and the cash line is not a warning", !/Some of your figures are out of date/.test(t) && (await p.getAttribute('[data-testid="coverage-line-cash"]', "data-warn")) === "no", t.slice(0, 200));

  // Accounts screen: closed pill and reopen blocked on the free plan (one open bank account is already used)
  await p.click('button:has-text("Accounts")'); await p.waitForTimeout(500);
  ok("Accounts shows Kotak as closed with its date", !!(await p.$('[data-testid="closed-pill"]')) && new RegExp("Closed " + ago(45)).test(await text()));
  await p.click('[data-testid="reopen-account"]'); await p.waitForFunction(() => /Free plan limit/.test(document.body.innerText), null, { timeout: 3000 }).catch(() => {}); // the message can take a moment on a slow render (#273)
  const limitHit = /Free plan limit/.test(await text());
  a = await stored();
  const stillClosed = a.find((x) => x.id === "kotak").status === "closed";
  ok("on the Free plan, reopening is blocked while another bank account is open, with a clear message", stillClosed && limitHit, { stillClosed, limitHit });
  console.log(fail ? "\nFAILED" : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
