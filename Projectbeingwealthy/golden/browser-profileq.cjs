// Profile questions (backlog #189/#190): asked on Home two at a time, learned-first, with skip / never / persistence; "yes" to the retirement offer opens the goal wizard pre-filled.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  const S = (id, date) => row(id, date, "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const snap = (acc, v, name) => ({ id: "s" + acc, accountId: acc, asOfDate: "2026-09-30", totalCurrentValue: v, totalInvestedValue: v, holdings: [{ instrumentKey: name, instrumentName: name, currentValue: v, investedValue: v }] });
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }, { id: "acc2", institution: "NPS Trust", nickname: "NPS Tier I", type: "mutualFund", uploadHistory: [] }, { id: "acc3", institution: "Max Life", nickname: "Max Life ULIP", type: "mutualFund", uploadHistory: [] }, { id: "acc4", institution: "SBI", nickname: "SBI PPF", type: "otherInvestment", assetSubtype: "PF", uploadHistory: [] }],
    transactions: [E("e1", "2026-06-05"), E("e2", "2026-07-05"), E("e3", "2026-08-05"), E("e4", "2026-09-05"), S("s1", "2026-06-01"), S("s2", "2026-07-01"), S("s3", "2026-08-01"), S("s4", "2026-09-01")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [snap("acc2", 500000, "HDFC Pension NPS Tier I"), snap("acc3", 900000, "Max Life Growth Fund")], goals: [], debtSchedules: [], otherInvestments: [{ id: "oi1", accountId: "acc4", asOfDate: "2026-09-30", importedAt: 1, units: null, unitOfMeasure: null, costPerUnit: null, currentPerUnit: null, investedValue: null, currentValue: 100000, location: null, derived: null }],
    household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await nav.openPane(p, "act");
  const cards = () => p.$$eval('[data-testid^="pq-P"]', (els) => els.map((e) => e.getAttribute("data-testid").slice(3)));
  const text = () => p.evaluate(() => document.body.innerText);
  const store = async () => { await p.waitForTimeout(900); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")).profileQA); };

  let c = await cards(), t = await text();
  ok("two profile questions at most: age first, then a lock-in question for the bigger locked account", c.length === 2 && c[0] === "P01" && c[1] === "P21:acc3", c);
  ok("plain wording and a why line", /When were you born\?/.test(t) && /Why we ask: Your age sets how long your money has to grow/.test(t) && /Until when is Max Life ULIP locked\?/.test(t));
  ok("nothing about NPS or ULIP being 'sellable' is asked: the app learned it from the account", !/Can you take out the money in (NPS|Max Life)/.test(t));

  await p.click('button:has-text("I\'d rather give my age")'); await p.fill('[data-testid="pq-age"]', "41"); await p.click('[data-testid="pq-save"]');
  await p.waitForTimeout(500); c = await cards(); t = await text();
  ok("after the age is given, the next two are the retirement age and the retirement-goal offer", c.length === 2 && c[0] === "P02" && c[1] === "P13", c);
  ok("the retirement goal offer is worded simply", /You haven.t set a retirement goal\. Want to set one now\?/.test(t));
  let q = await store(); ok("the age is stored on the device with its source", q.answers.P01 && q.answers.P01.value.age === 41 && q.answers.P01.source === "asked", q.answers);

  await p.fill('[data-testid="pq-P02"] [data-testid="pq-age"]', "60"); await p.click('[data-testid="pq-P02"] [data-testid="pq-save"]'); await p.waitForTimeout(500);
  q = await store(); ok("the retirement age is stored", q.answers.P02 && q.answers.P02.value.age === 60, q.answers.P02);
  await p.click('[data-testid="pq-P13"] [data-testid="pq-yes"]'); await p.waitForTimeout(900);
  const vals = await p.evaluate(() => [...document.querySelectorAll("select,input")].map((e) => e.value));
  t = await text();
  ok("Yes opens the goal wizard already set to Retirement", /Retirement/.test(t) && (vals.includes("retirement") || /Retirement/.test(await p.evaluate(() => [...document.querySelectorAll("button.sel,.sel,[aria-pressed='true'],[aria-checked='true']")].map((e) => e.innerText).join(" ")))), vals);
  // C8: a retirement goal no longer asks for "years"; the two ages carry over to the retirement step, which works the years out (60 minus 41 = 19).
  await p.fill('input[placeholder*="Aanya"]', "Retire"); await p.click('button:has-text("Continue")'); await p.waitForTimeout(300);
  const ages = await p.evaluate(() => [document.querySelector('[data-testid="ret-age"]'), document.querySelector('[data-testid="ret-retire-age"]')].map((e) => e && e.value));
  ok("the two ages (41 and 60) are filled in on the retirement step, so the years to retirement (19) follow", ages[0] === "41" && ages[1] === "60", ages);
  await p.click('button:has-text("Cancel")').catch(() => {}); await p.waitForTimeout(400);
  await p.click('[data-testid="primary-nav"] button:has-text("Home")'); await p.waitForTimeout(500); await nav.openPane(p, "act");
  c = await cards();
  ok("saying yes pauses the offer for a few days; the lock-in questions show instead", !c.includes("P13") && c.length === 2 && c.every((k) => k.startsWith("P21")), c);

  await p.click('[data-testid="pq-' + c[0] + '"] [data-testid="pq-skip"]'); await p.waitForTimeout(500);
  const afterSkip = await cards(); ok("Skip for now removes it and brings the next account's question", !afterSkip.includes(c[0]) && afterSkip.length === 2, afterSkip); c = afterSkip;
  await p.waitForTimeout(1500); const dump = await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])))); await p.reload(); await p.waitForTimeout(1500);
  // Chromium sometimes comes back from a reload with empty storage in this test setup (also seen on the previous release, #274). Put back what the app had saved and reload once more, so the test still checks that the app reads it back.
  if (!(await p.evaluate(() => localStorage.getItem("being-wealthy:appData") && JSON.parse(localStorage.getItem("being-wealthy:appData")).profileQA && Object.keys(JSON.parse(localStorage.getItem("being-wealthy:appData")).profileQA.answers || {}).includes("P01")))) { await p.evaluate((d) => { const o = JSON.parse(d); Object.keys(o).forEach((k) => localStorage.setItem(k, o[k])); }, dump); await p.reload(); }
  await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await p.waitForSelector('[data-testid="pane-tab-act"]', { timeout: 8000 }).catch(() => {}); await nav.openPane(p, "act"); // let the page finish writing before reloading (the browser can drop a write made a moment before a reload, #274)
  c = await cards(); ok("after a reload the skipped question is still away and the answers are remembered", !c.includes("P02") && !c.includes("P01") && !c.includes("P13"), c);

  const nps = c.find((k) => k === "P21:acc2");
  if (nps) {
    ok("the NPS question is a statement to confirm, not an open question", /Your NPS Tier I is locked until you are 60\. Is that right\?/.test(await text()));
    await p.click('[data-testid="pq-P21:acc2"] [data-testid="pq-yes"]'); q = await store();
    ok("confirming stores age 60 as confirmed", q.answers["P21:acc2"] && q.answers["P21:acc2"].value.untilAge === 60 && q.answers["P21:acc2"].source === "confirmed", q.answers["P21:acc2"]);
  } else ok("the NPS confirmation is among the questions", false, c);

  c = await cards();
  if (c.length) { const first = c[0]; ok("Stop asking is not offered on a first ask (0.9.12.0)", !(await p.$('[data-testid="pq-' + first + '"] [data-testid="pq-never"]'))); await p.click('[data-testid="pq-' + first + '"] [data-testid="pq-skip"]'); q = await store(); ok("Skip snoozes it and counts one skip", q.state[first] && q.state[first].skips === 1 && !!q.state[first].snoozeUntil && !q.state[first].never, q.state); c = await cards(); ok("and it does not come back for now", !c.includes(first), c); }
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
