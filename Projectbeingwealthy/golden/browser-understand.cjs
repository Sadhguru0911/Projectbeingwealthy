// Backlog 799: the redesigned Understand page. The twelve cards in the sketch's order, each figure checked against See, "Customise this page" (hide, move, reload, reset) and no sideways scroll on a phone.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const now = new Date(); const mk = (back) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)); return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0"); };
  let n = 0; const row = (date, d, amount, extra) => ({ id: "t" + ++n, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const tx = []; for (let back = 9; back >= 1; back--) { const m = mk(back);
    tx.push(row(m + "-01", "SALARY ACME", 100000, { direction: "credit", category: "Income", subCategory: "Salary", merchant: "ACME", frequencyClass: "Recurring", frequency: "Monthly" }));
    tx.push(row(m + "-10", "UPI/GROCER/" + back, back === 1 ? 20000 : 40000, { category: "Expense", subCategory: "Household", subCategory2: "Groceries", merchant: "GROCER", necessity: "Necessary", frequencyClass: "Recurring" }));
    tx.push(row(m + "-12", "UPI/SHOP/" + back, 10000, { category: "Expense", subCategory: "Personal", subCategory2: "Shopping", merchant: "SHOP", necessity: "Lifestyle", frequencyClass: "Irregular" }));
    tx.push(row(m + "-15", "SIP FUND", back === 1 ? 90000 : 15000, { category: "Investment", subCategory: "SIP", merchant: "FUND", frequencyClass: "Recurring", frequency: "Monthly" })); }
  const today = now.toISOString().slice(0, 10);
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 661894 }] }], transactions: tx, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 150000, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage(); p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 200)); });
  await ctx.addInitScript(([d]) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, [data]);
  const load = async () => { await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); };
  await load();
  const t = (id) => p.locator('[data-testid="' + id + '"]'), txt = async (id) => (await t(id).first().textContent({ timeout: 1500 }).catch(() => "")) || "";
  const order = () => p.$$eval('[data-testid="understand-cards"] > [data-card]', (e) => e.sort((a, b) => Number(a.style.order) - Number(b.style.order)).map((x) => x.getAttribute("data-card")));
  const num = (s) => Number(String(s).replace(/[^\d.-]/g, ""));
  const seeCover = await txt("cover-line"), seeSpending = num((await txt("tile-spending")).match(/₹[\d,]+/)[0]), seeSavingsLeft = (await txt("tile-savings")).match(/₹[\d,]+/)[0], seeUsualIncome = await txt("tile-usual-income");
  await p.click('[data-testid="pane-tab-understand"]'); await p.waitForTimeout(500);

  const ids = await order();
  ok("the cards are in the sketch's order", JSON.stringify(ids) === JSON.stringify(["guide", "lens", "cash", "struct", "matrix", "merch", "unsure", "sure", "assume", "sav", "inc", "mbm"]) || JSON.stringify(ids.filter((x) => x !== "sure")) === JSON.stringify(["guide", "lens", "cash", "struct", "matrix", "merch", "unsure", "assume", "sav", "inc", "mbm"]), ids);
  const last = mk(1), [ly, lm] = last.split("-").map(Number), end = new Date(Date.UTC(ly, lm, 0)).toISOString().slice(0, 10);
  ok("Period says it runs through the last day of the last complete month", (await txt("period-through")).includes(end), await txt("period-through"));
  ok("Cash math gives the same months as 'Covers about' on See", seeCover.match(/about ([\d.]+) month/)[1] === (await txt("cash-math-months")).match(/([\d.]+) month/)[1], [seeCover, await txt("cash-math-months")]);
  ok("Cash math counts the cash in the bank against essential spending a month", /6,61,894/.test(await txt("card-cash-math")) && /÷/.test(await txt("card-cash-math")), await txt("card-cash-math"));
  ok("Spending structure gives the usual month and shares of Necessary and Lifestyle", /50,000/.test(await txt("usual-spending")) && /Necessary 80%/.test(await txt("card-structure")) && /Lifestyle 20%/.test(await txt("card-structure")), await txt("card-structure"));
  const mx = await txt("card-matrix");
  ok("Where the money goes: Necessary is below its usual month, Lifestyle is usual, and the sentence says so", /Necessary\s*₹20,000 · usual ₹40,000\s*Below/.test(mx) && /Lifestyle\s*₹10,000 · usual ₹10,000\s*Usual/.test(mx), mx.slice(0, 400));
  ok("the parts add up to the Spending shown on See", seeSpending === 30000 && num((await txt("where-necessary")).match(/₹([\d,]+)/)[1]) + num((await txt("where-lifestyle")).match(/₹([\d,]+)/)[1]) === seeSpending, seeSpending);
  ok("investing is shown apart and marked Not spending", /Put into investments\s*₹90,000/.test(await txt("where-investing")) && /Not spending/.test(await txt("where-investing")), await txt("where-investing"));
  ok("Top merchant groups: Groceries first, then Shopping, with the years' totals", /Groceries/.test(await txt("merch-Groceries")) && /3,40,000/.test(await txt("merch-Groceries")) && /Groceries and Shopping are the largest/.test(await txt("merch-sentence")), await txt("merch-sentence"));
  ok("What the app is unsure of counts transactions not filed yet and leads to Review", /still incomplete/.test(await txt("unsure-incomplete")) && (await t("unsure-go-incomplete").count()) === 1, await txt("unsure-incomplete"));
  ok("How the forecast was worked out gives the expected month", (await t("assume-month").count()) === 1 && /Total/.test(await txt("assume-month")), await txt("card-assume"));
  ok("How Savings was worked out ends at the same figure as the Savings card on See", (await txt("savings-left")).trim() === seeSavingsLeft || (await txt("savings-left")).trim() === "-" + seeSavingsLeft, [await txt("savings-left"), seeSavingsLeft]);
  ok("Income by source gives the share that repeats and the working", (await t("income-share-chart").count()) === 1 && /more than half/i.test(await txt("income-profile-working")), await txt("income-profile-working"));
  const tbl = await p.$$eval('[data-testid="mbm-table"] thead th', (e) => e.map((x) => x.textContent));
  ok("Month by month: months that have data, then Your usual month", tbl.length === 11 && tbl[tbl.length - 1] === "Your usual month", tbl);
  ok("its usual income is the same as the Income card on See", (await txt("mbm-table")).replace(/\s/g, "").includes(seeUsualIncome.replace(/[^₹\d,]/g, "")), seeUsualIncome);
  // The warning lives on See. The "why your cash dips" walk inside How the forecast was worked out (backlog 824) is an explanation, not a warning, so it is left out of this check.
  ok("a cash-cushion warning is not repeated on Understand (it lives on See)", !/cushion\)? is what|falls from|dip/.test((await p.evaluate(() => { const el = document.querySelector('[data-testid="understand-cards"]').cloneNode(true); el.querySelectorAll('[data-testid="assume-dip"]').forEach((n) => n.remove()); return el.innerText; })).replace(/is what .a dip. means\./g, "").replace(/Why your cash dips, and the \d+ bills that repeat behind the forecast\./g, "")), "");
  const wide = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok("no sideways scroll on a wide screen", wide);

  // Customise
  await t("customise-open").click();
  ok("every Understand card can be hidden (none is a warning)", (await p.$$('[data-testid^="customise-toggle-"]:disabled')).length === 0);
  await t("customise-toggle-struct").click(); await t("customise-up-cash").click(); await p.waitForTimeout(300);
  ok("hiding a card removes it from the page", (await p.$$('[data-card="struct"]')).length === 0);
  const o2 = await order(); ok("moving a card up swaps it with the one above", o2.indexOf("cash") < o2.indexOf("lens"), o2);
  await t("customise-done").click();
  await p.waitForTimeout(2500); await load(); await p.click('[data-testid="pane-tab-understand"]');
  await p.waitForFunction(() => !document.querySelector('[data-testid="understand-cards"] [data-card="struct"]'), null, { timeout: 8000 }).catch(() => {});
  const o3 = await order(); ok("after a reload the hidden card is still hidden and the order is kept", !o3.includes("struct") && o3.indexOf("cash") < o3.indexOf("lens"), o3);
  await t("customise-open").click(); await t("customise-reset").click(); await p.waitForTimeout(300);
  const o4 = await order(); ok("Reset to standard brings everything back", o4.includes("struct") && o4.indexOf("lens") < o4.indexOf("cash"), o4);
  await p.context().close();

  // a phone
  const mctx = await b.newContext({ viewport: { width: 390, height: 800 } }); const mp = await mctx.newPage(); await mctx.addInitScript(([d]) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, [data]);
  await mp.goto("file://" + path.join(__dirname, "appharness/index.html")); await mp.waitForTimeout(2500); await mp.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await mp.click('[data-testid="pane-tab-understand"]'); await mp.waitForTimeout(500);
  await mp.$$eval("details", (d) => d.forEach((x) => { x.open = true; })); await mp.waitForTimeout(200);
  ok("no sideways scroll on a phone, with every card open", await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await mp.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]));
  await b.close();
  console.log(fail ? fail + " FAILED" : "ALL OK"); process.exit(fail ? 1 : 0);
})();
