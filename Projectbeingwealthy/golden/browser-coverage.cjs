// V5.7 coverage view C2 (backlog 662): the Coverage screen shows every component and its gap, the answers work, and the Your data tile says how many need a look.
// Real App in a real browser; the saved copy is read back. Dates are worked out from today so the test does not age.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1600 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const data = {
    accounts: [
      { id: "accOld", institution: "Alpha Institution", nickname: "Old Bank", type: "bank", uploadHistory: [{ batchId: "b1", periodStart: ago(120), periodEnd: ago(60), importedAt: Date.now() }], balanceHistory: [{ date: ago(60), asOfDate: ago(60), balance: 5000 }] },
      { id: "accNew", institution: "Beta Institution", nickname: "Fresh Bank", type: "bank", uploadHistory: [{ batchId: "b2", periodStart: ago(40), periodEnd: ago(5), importedAt: Date.now() }], balanceHistory: [{ date: ago(5), asOfDate: ago(5), balance: 9000 }] },
      { id: "accGold", nickname: "Gold at home", type: "otherInvestment", assetSubtype: "Gold" },
      { id: "accFlat", nickname: "Flat", type: "otherInvestment", assetSubtype: "Property" },
    ],
    transactions: [{ id: "t1", date: ago(60), description: "UPI/1/ SHOP", amount: 100, accountId: "accOld", merchant: "SHOP", category: "Expense", subCategory: "Personal", direction: "debit", purpose: "Personal", frequencyClass: "Irregular", control: "Flexible", importBatchId: "b1" }],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [],
    otherInvestments: [
      { id: "o1", accountId: "accGold", asOfDate: ago(300), currentValue: 200000, importedAt: Date.now() },
      { id: "o2", accountId: "accFlat", asOfDate: ago(100), currentValue: 5000000, importedAt: Date.now() },
    ],
    household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"],
  };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const text = () => p.evaluate(() => document.body.innerText);

  // Home, See: each card says what its figure stands on, and the line opens Coverage.
  await p.click('button:has-text("Home")').catch(() => {}); await p.waitForTimeout(400);
  await require("./home-nav.cjs").openPane(p, "see");
  await p.evaluate(() => document.querySelectorAll("details.sp-more").forEach((d) => { d.open = true; })); // the lines sit inside "What do these mean?" on the new See page (backlog 795)
  const cashLine = await p.locator('[data-testid="coverage-line-cash"]').innerText().catch(() => "");
  ok("the cash card names the bank accounts it stands on and the oldest, as a warning", new RegExp("^From 2 bank accounts, the oldest as of \\d+ \\w+( \\d{4})? \\(Old Bank\\)\\. 1 needs a fresh look").test(cashLine) && (await p.getAttribute('[data-testid="coverage-line-cash"]', "data-warn")) === "yes", cashLine);
  // Step 5 (backlog 663): net worth now counts the other investments' entries too, so its card stands on the four accounts and has its own line.
  const nwLine = await p.locator('[data-testid="coverage-line-networth"]').innerText().catch(() => "");
  ok("net worth stands on all four accounts (the gold and the flat are counted) and says so in its own line", /^From 4 accounts, the oldest as of \d+ \w+( \d{4})? \(Gold at home\)\./.test(nwLine), nwLine);
  ok("the old 'Cash includes a balance' wording is gone", !/Cash includes a balance/.test(await text()));
  await p.click('[data-testid="coverage-line-cash"]'); await p.waitForTimeout(500);
  ok("tapping the line opens the Coverage screen", await p.isVisible('[data-testid="coverage-screen"]'));
  await p.click('button:has-text("Home")').catch(() => {}); await p.waitForTimeout(400);

  // The tile in the Your data row says how many need a look.
  await p.click('button:has-text("Home")').catch(() => {}); await p.waitForTimeout(400);
  await p.click('[data-testid="primary-nav"] button:has-text("Explore")'); await p.waitForTimeout(400);
  await p.click('[data-testid="explore-yourdata"]'); await p.waitForTimeout(300);
  const tile = await p.locator('[data-testid="explore-coverage"]').innerText().catch(() => "");
  ok("the Your data row has a Coverage tile that counts what needs a look (old bank, gold)", /Coverage/.test(tile) && /2 to look at/.test(tile), tile);

  await p.click('[data-testid="explore-coverage"]'); await p.waitForTimeout(600);
  ok("the Coverage screen opens", await p.isVisible('[data-testid="coverage-screen"]'));
  ok("it says how many need a look", /2 things need a look, out of 4/.test(await p.locator('[data-testid="coverage-summary"]').innerText()), await p.locator('[data-testid="coverage-summary"]').innerText());
  ok("the old bank, the gold are in 'Needs a look'", (await p.locator('[data-testid="coverage-needs"] [data-testid^="coverage-row-"]').count()) === 2);
  ok("the fresh bank and the flat are up to date", (await p.locator('[data-testid="coverage-current"] [data-testid^="coverage-row-"]').count()) === 2);
  ok("the old bank says when its last word was", /Last word/.test(await p.locator('[data-testid="coverage-gap-accOld"]').innerText()));
  ok("the gold row offers Update the value, not Add a statement", await p.isVisible('[data-testid="coverage-act-accGold-updateValue"]') && !(await p.$('[data-testid="coverage-act-accGold-upload"]')));

  // Nothing has changed on the gold: a new dated entry with the same value, and the row moves to up to date.
  await p.click('[data-testid="coverage-act-accGold-unchanged"]'); await p.waitForTimeout(500);
  let d = await saved();
  const gold = d.otherInvestments.filter((e) => e.accountId === "accGold").sort((a, b) => a.asOfDate.localeCompare(b.asOfDate));
  ok("'nothing has changed' adds a new dated entry with the same value, the old one stays", gold.length === 2 && gold[1].currentValue === 200000 && gold[1].asOfDate === ago(0) && gold[0].asOfDate === ago(300), gold);
  ok("the gold row is now up to date", /Up to date/.test(await p.locator('[data-testid="coverage-state-accGold"]').innerText()));

  // The person's own rule for one account.
  await p.click('[data-testid="coverage-setlimit-accFlat"]'); await p.fill('[data-testid="coverage-limit-accFlat"]', "60"); await p.click('[data-testid="coverage-limit-save-accFlat"]'); await p.waitForTimeout(500);
  d = await saved();
  ok("a rule for one account is saved on that account", d.accounts.find((a) => a.id === "accFlat").checkEveryDays === 60, d.accounts.find((a) => a.id === "accFlat"));
  ok("the flat (last value 100 days ago) now needs a look under the person's rule", /Needs a look/.test(await p.locator('[data-testid="coverage-state-accFlat"]').innerText()));

  // Closed: same as the old stale card.
  await p.click('[data-testid="coverage-act-accOld-closed"]'); await p.fill('[data-testid="coverage-date-accOld"]', ago(60)); await p.click('[data-testid="coverage-closed-save-accOld"]'); await p.waitForTimeout(500);
  d = await saved(); const old = d.accounts.find((a) => a.id === "accOld");
  ok("closed marks the account closed with the date", old.status === "closed" && old.closedOn === ago(60), old);
  ok("a closed account is no longer in the view", !(await p.$('[data-testid="coverage-row-accOld"]')));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
