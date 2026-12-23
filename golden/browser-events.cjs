// Events page redesign: back link, title, totals that match the Summary card, status chips, subtotals,
// merchant-group names, and "All" = forecast vs actual by spending group (the Summary table opens it).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const NOW = process.env.FAKE_TODAY ? new Date(process.env.FAKE_TODAY + "T10:00:00Z") : new Date(); // FAKE_TODAY=YYYY-MM-DD runs the whole test as if it were that day (backlog 638)
  const ago = (n) => new Date(NOW.getTime() - n * 86400000).toISOString().slice(0, 10);
  const now = NOW; const monthDay = (k, d) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, d)).toISOString().slice(0, 10);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1200, height: 1100 } }); if (process.env.FAKE_TODAY) await ctx.clock.install({ time: NOW }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const acct = { id: "A", institution: "A", nickname: "A", type: "bank", uploadHistory: [], lastKnownBalance: 400000, balanceHistory: [{ date: ago(1), asOfDate: ago(1), balance: 400000 }] };
  let n = 0;
  const row = (date, direction, amount, name, category, subCategory, extra = {}) => ({ id: "t" + (++n), date, description: name, merchant: name, amount, accountId: "A", direction, purpose: "Personal", importBatchId: "b1", frequencyClass: "Recurring", frequency: "Monthly", category, subCategory, ...extra });
  const tx = [];
  for (let k = 1; k <= 7; k++) {
    tx.push(row(monthDay(k, 1), "credit", 90000, "SALARY", "Income", "Salary"));
    tx.push(row(monthDay(k, 5), "debit", 30000, "RENT", "Expense", "Rent"));
    tx.push(row(monthDay(k, 9), "debit", 1180, "Airtel Fiber", "Expense", "Utilities"));
    tx.push(row(monthDay(k, 9), "debit", 800, "ACT BROADBAND", "Expense", "Utilities"));
    tx.push(row(monthDay(k, 14), "debit", 3000, "Water Co", "Expense", "Utilities", { frequencyClass: "Irregular", frequency: null }));
  }
  const data = { accounts: [acct], transactions: tx, goals: [], rules: [], merchantAliases: [{ id: "g1", canonical: "Internet", type: "category", variants: ["AIRTEL FIBER", "ACT BROADBAND"] }], budgets: {}, cashBuffer: 50000, holdingSnapshots: [], household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const text = () => p.evaluate(() => document.body.innerText);
  await p.click('button:has-text("Cash Flow")'); await p.waitForTimeout(600); await p.click('button:has-text("Summary")').catch(() => {}); await p.waitForTimeout(900);

  // --- the Summary table opens Events for that month ("All")
  const summaryActual = await p.evaluate(() => { const r = document.querySelector("table.bw-table tbody tr"); const c = r.querySelectorAll("td"); return c[c.length - 1].innerText.trim(); });
  const summaryDiffRow = await p.evaluate(() => { const r = document.querySelectorAll("table.bw-table tbody tr")[2]; const c = r.querySelectorAll("td"); return c[c.length - 1].innerText.trim(); });
  await p.evaluate(() => { const r = document.querySelector("table.bw-table tbody tr"); const c = r.querySelectorAll("td"); c[c.length - 1].click(); });
  await p.waitForTimeout(900);
  let t = await text();
  ok("clicking the month opens Events as 'Forecast vs actual'", /Forecast vs actual ·/.test(await p.innerText('[data-testid="events-title"]')));
  ok("a back link to Cash Flow Summary is shown", !!(await p.$('[data-testid="events-back"]')));
  const totalRow = await p.innerText('[data-testid="compare-total"]');
  ok("the Actual total equals the Summary table's Actual for that month", totalRow.includes(summaryActual.replace(/^[+−-]/, "")) || totalRow.replace(/\s/g, "").includes(summaryActual.replace(/\s/g, "")), { totalRow, summaryActual });
  ok("the Difference total equals the Summary table's Difference", totalRow.replace(/[\s+−-]/g, "").includes(summaryDiffRow.replace(/[\s+−-]/g, "")), { totalRow, summaryDiffRow });
  ok("spending groups are listed with Forecast, Actual and Difference", (await p.locator('[data-testid="compare-row"]').count()) >= 2 && /forecast/i.test(t) && /difference/i.test(t));
  await p.click('[data-testid="compare-row"]'); await p.waitForTimeout(300);
  ok("clicking a spending group shows what is behind it", !!(await p.$('[data-testid="compare-detail"]')));
  ok("the old audit drawer is gone", !/Audit/i.test(await text()));
  ok("a month picker is shown for All", !!(await p.$('[data-testid="events-month"]')));
  const chips = await p.$$eval("button.bw-tab", (els) => els.map((e) => e.innerText.trim()));
  ok("chips: All, Actual, Scheduled, Expected, Planned, Projected; no Future or Needs review", ["All", "Actual", "Scheduled", "Expected", "Planned", "Projected"].every((c) => chips.includes(c)) && !chips.includes("Future") && !chips.includes("Needs review"), chips);

  // --- back to Summary, then a bucket card
  await p.click('[data-testid="events-back"]'); await p.waitForTimeout(700);
  t = await text(); ok("the back link returns to the Summary", /Cash Position/.test(t) && /Cash Flow Performance/.test(t));
  const cards = await p.$$(".bw-stat"); let picked = null;
  for (const c of cards) { const ct = await c.innerText(); if (/event/.test(ct) && /Scheduled|Expected/i.test(ct)) { picked = ct; await c.click(); break; } }
  ok("a Scheduled or Expected card was found and clicked", !!picked, picked);
  await p.waitForTimeout(900); t = await text();
  const title = await p.innerText('[data-testid="events-title"]');
  ok("the title says the status and the period", /(Scheduled|Expected) · Next 3 months/.test(title), title);
  const stripIn = await p.innerText('[data-testid="totals-in"]'), stripOut = await p.innerText('[data-testid="totals-out"]');
  const num = (s) => (s.match(/[\d,]+/g) || []).join("|");
  ok("the totals strip matches the numbers on the card that was clicked", picked && num(picked).includes(num(stripIn).split("|").join(",")) && num(picked).includes(num(stripOut).split("|").join(",")), { picked, stripIn, stripOut });
  ok("each month shows a subtotal", !!(await p.$('[data-testid="month-subtotal"]')));
  ok("two payments of one merchant group on the same day are one row", (await p.locator('[data-testid="event-club"]').count()) >= 1);
  const clubText = await p.innerText('[data-testid="event-club"] >> nth=0');
  ok("the club row shows the group, the item count and the total of both (1,180 + 800)", /Internet/.test(clubText) && /2 items/.test(clubText) && /1,980/.test(clubText), clubText);
  await p.click('[data-testid="event-club"] >> nth=0 >> text=See details'); await p.waitForTimeout(300);
  const subs = await p.$$eval('[data-testid="event-sub"]', (els) => els.map((e) => e.innerText));
  const titles = await p.evaluate(() => document.body.innerText);
  ok("see details lists each merchant, tidy name under the group name", subs.includes("AIRTEL FIBER") && subs.includes("ACT BROADBAND"), subs);
  console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
