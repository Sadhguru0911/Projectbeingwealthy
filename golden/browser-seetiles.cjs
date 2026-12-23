// Backlog 312/313, redone for the new See page (backlog 795): the four monthly cards now compare with the usual month, not last month.
// the See tiles (Income, Spending, Savings, Investments), the income profile, and the Understand workings. Two made-up people: salaried (Recurring) and freelancer (Variable).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const now = new Date(); const mk = (back) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)); return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0"); };
  let n = 0; const row = (date, d, amount, extra) => ({ id: "t" + ++n, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const life = (kind) => { const tx = []; for (let back = 8; back >= 1; back--) { const m = mk(back);
    if (kind === "salaried") tx.push(row(m + "-01", "SALARY ACME", 100000, { direction: "credit", category: "Income", subCategory: "Salary", merchant: "ACME", frequencyClass: "Recurring", frequency: "Monthly" }));
    else tx.push(row(m + "-0" + (2 + (back % 5)), "INVOICE CLIENT" + back, [40000, 52000, 30000, 61000, 45000, 38000, 55000, 47000][back - 1], { direction: "credit", category: "Income", subCategory: "Others", merchant: "Client" + back }));
    tx.push(row(m + "-10", "UPI/GROCER/" + back, back === 1 ? 52000 : 30000, { category: "Expense", subCategory: "Household", merchant: "GROCER" }));
    tx.push(row(m + "-12", "UPI/SHOP/" + back, 10000, { category: "Expense", subCategory: "Personal", merchant: "SHOP" }));
    tx.push(row(m + "-15", "SIP FUND", 15000, { category: "Investment", subCategory: "SIP", merchant: "FUND", frequencyClass: "Recurring", frequency: "Monthly" })); }
    return { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], transactions: tx, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] }; };
  const open = async (data) => {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 1000 } }); const p = await ctx.newPage(); p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 200)); });
    await ctx.addInitScript(([d]) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, [data]);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); return p;
  };
  const txt = (p, sel) => p.textContent(sel);

  let p = await open(life("salaried"));
  ok("See shows four monthly cards: Income, Spending, Savings, Investments", JSON.stringify(await p.$$eval('[data-card^="m"] > [data-testid^="tile-"]', (e) => e.map((x) => x.getAttribute("data-testid")))) === JSON.stringify(["tile-income", "tile-spending", "tile-savings", "tile-investments"]));
  ok("income tile shows the latest complete month and the usual month", /1,00,000/.test(await txt(p, '[data-testid="tile-income"]')) && /usual month/i.test(await txt(p, '[data-testid="tile-income"]')));
  ok("income profile reads Recurring for a salary every month", /Income profile: Recurring/.test(await txt(p, '[data-testid="income-profile"]')), await txt(p, '[data-testid="income-profile"]'));
  ok("spending card gives the difference from the usual month in rupees (above or below)", /^₹[\d,]+ (above|below)$|^The same as your usual month$/.test((await txt(p, '[data-testid="tile-compare-spending"]')).trim()), await txt(p, '[data-testid="tile-compare-spending"]'));
  ok("and never mentions last month", !/last month/i.test(await p.evaluate(() => document.querySelector('[data-testid="see-cards"]').innerText)));
  const all = await p.evaluate(() => [...document.querySelectorAll('[data-testid^="tile-"][data-testid$="income"], [data-testid="tile-spending"], [data-testid="tile-savings"], [data-testid="tile-investments"]')].map((x) => x.innerText).join("\n"));
  ok("no growth percentage, no return, no advice words on the monthly cards", !/growth|return|%|should|great|well done|wasted|lost/i.test(all.replace(/Income profile[^\n]*/g, "")), all);
  ok("investments card is rupees only, says money put in and that investing is not spending (on the Savings card)", /15,000/.test(await txt(p, '[data-testid="tile-investments"]')) && /Investing is not spending/.test(await txt(p, '[data-testid="tile-savings"]')));
  await p.click('[data-testid="pane-tab-understand"]'); await p.waitForTimeout(300);
  const u = await txt(p, '[data-testid="card-matrix"]'), sv = await txt(p, '[data-testid="card-sav"]'), ic = await txt(p, '[data-testid="card-inc"]');
  ok("Understand lists spending by Necessary and Lifestyle with this month and usual", /Necessary/.test(u) && /Lifestyle/.test(u) && /usual/.test(u), u.slice(0, 300));
  ok("Understand shows savings as income less each group", /Income.*1,00,000/.test(sv) && /less Necessary spending/.test(sv) && /left after spending/.test(sv), sv);
  ok("Understand shows how the profile was worked out", /Recurring/.test(ic) && /more than half/i.test(await txt(p, '[data-testid="income-profile-working"]')), ic);
  await p.context().close();

  p = await open(life("freelancer"));
  ok("freelancer: income profile reads Variable", /Income profile: Variable/.test(await txt(p, '[data-testid="income-profile"]')), await txt(p, '[data-testid="income-profile"]'));
  await p.context().close();

  const short = life("salaried"); short.transactions = short.transactions.filter((t) => t.date.slice(0, 7) >= mk(4));
  p = await open(short);
  ok("under 6 complete months: the profile says what is missing and shows no label", /not yet known/.test(await txt(p, '[data-testid="income-profile"]')) && /Needs 2 more complete months/.test(await txt(p, '[data-testid="income-profile-note"]')), await txt(p, '[data-testid="income-profile-note"]'));
  await b.close();
  console.log(fail ? fail + " FAILED" : "ALL OK"); process.exit(fail ? 1 : 0);
})();
