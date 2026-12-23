// Backlog 795: the redesigned See page. Cards, Money insights, the monthly cards against the usual month with one shared trend toggle,
// "Customise this page" (show, hide, move, locked card, larger text, reset) and that the layout survives a reload.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const now = new Date(); const mk = (back) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)); return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0"); };
  let n = 0; const row = (date, d, amount, extra) => ({ id: "t" + ++n, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const tx = []; for (let back = 9; back >= 1; back--) { const m = mk(back);
    tx.push(row(m + "-01", "SALARY ACME", 100000, { direction: "credit", category: "Income", subCategory: "Salary", merchant: "ACME", frequencyClass: "Recurring", frequency: "Monthly" }));
    tx.push(row(m + "-10", "UPI/GROCER/" + back, back === 1 ? 20000 : 40000 + back * 1000, { category: "Expense", subCategory: "Household", merchant: "GROCER" }));
    tx.push(row(m + "-15", "SIP FUND", back === 1 ? 90000 : 15000, { category: "Investment", subCategory: "SIP", merchant: "FUND", frequencyClass: "Recurring", frequency: "Monthly" })); }
  const today = now.toISOString().slice(0, 10);
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 661894 }] }], transactions: tx, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 150000, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage(); p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 200)); });
  await ctx.addInitScript(([d]) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, [data]);
  const load = async () => { await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); };
  await load();
  const t = (id) => p.locator('[data-testid="' + id + '"]'), txt = async (id) => (await t(id).first().innerText({ timeout: 1500 }).catch(() => ""));
  const order = () => p.$$eval('[data-testid="see-cards"] > [data-card]', (e) => e.sort((a, b) => Number(a.style.order) - Number(b.style.order)).map((x) => x.getAttribute("data-card")));

  const ids = await order(); ok("Your money first, Legend last, Money insights third", ids[0] === "cash" && ids[ids.length - 1] === "legend" && ids[2] === "ins", ids);
  ok("Free to use is cash less what is set aside", /6,61,894/.test(await txt("free-to-use")), await txt("free-to-use"));
  ok("the freshness chip says how old the data is and links to Coverage", /See data coverage/.test(await txt("fresh-chip")));
  const ins = await txt("insights-list");
  ok("Money insights has the cushion, investing and spending statements, each with a button", /cushion/.test(ins) && /kept apart from spending/.test(ins) && /usual range/.test(ins) && (await p.$$('[data-testid^="insight-go-"]')).length >= 3, ins);
  ok("the headline counts what to watch and what is worth knowing", /to watch|Nothing needs watching/.test(await txt("insights-headline")), await txt("insights-headline"));
  ok("monthly cards show the usual month and the difference in rupees", /Your usual month/.test(await txt("tile-spending")) && /₹[\d,]+ (above|below)/.test(await txt("tile-compare-spending")));

  // one shared trend toggle
  ok("trend charts are hidden at first", (await t("tile-trend-chart-income").count()) === 0 && (await t("tile-trend-chart-spending").count()) === 0);
  await t("tile-trend-spending").click(); await p.waitForTimeout(200);
  ok("one Show trend opens the chart on all four cards", (await p.$$('[data-testid^="tile-trend-chart-"]')).length === 4 && /Hide trend/.test(await txt("tile-trend-income")));
  { const labs = await p.$$eval('[data-testid="tile-trend-chart-spending"] svg text', (e) => e.map((x) => x.textContent)); ok("the chart draws only the months that have data (no empty slots), in calendar order", labs.length >= 1 && labs.length < 12 && labs.join() === ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"].filter((m) => labs.includes(m)).join(), labs); }
  const w = await p.$eval('[data-card="m1"]', (e) => e.getBoundingClientRect().width); ok("the monthly cards widen to half width when the trend is on", w > 480, w);
  await t("tile-trend-spending").click(); await p.waitForTimeout(200);
  ok("Hide trend closes them again", (await t("tile-trend-chart-income").count()) === 0);

  // Customise
  await t("customise-open").click();
  ok("a warning card cannot be hidden", await t("customise-toggle-ins").isDisabled() && /Always shown/.test(await txt("customise-toggle-ins")));
  await t("customise-toggle-t1").click(); await t("customise-up-m2").click(); await t("customise-large").click(); await p.waitForTimeout(300);
  ok("hiding a card removes it from the page", (await p.$$('[data-card="t1"]')).length === 0 && /Hidden/.test(await txt("customise-toggle-t1")));
  const o2 = await order(); ok("moving a card up swaps it with the one above", o2.indexOf("m2") < o2.indexOf("m1"), o2);
  ok("Larger text is applied to the whole app", (await p.evaluate(() => document.documentElement.style.zoom)) === "1.15");
  await t("customise-done").click();

  // survives a reload
  await p.waitForTimeout(1500); await load();
  await p.waitForFunction(() => !document.querySelector('[data-card="t1"]'), null, { timeout: 8000 }).catch(() => {}); // a slow machine can still be opening the saved book
  const o3 = await order(); ok("after a reload the hidden card is still hidden and the order is kept", !o3.includes("t1") && o3.indexOf("m2") < o3.indexOf("m1"), o3);
  ok("and larger text is still on", (await p.evaluate(() => document.documentElement.style.zoom)) === "1.15");
  await t("customise-open").click(); await t("customise-reset").click(); await p.waitForTimeout(300);
  const o4 = await order(); ok("Reset to standard brings everything back, text size included", o4.includes("t1") && o4.indexOf("m1") < o4.indexOf("m2") && (await p.evaluate(() => document.documentElement.style.zoom)) === "", o4);
  await b.close();
  console.log(fail ? fail + " FAILED" : "ALL OK"); process.exit(fail ? 1 : 0);
})();
