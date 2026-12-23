// The Act tab, built to the agreed sketch (backlog 801): Do this next, What the app sees, Alerts and Questions (Unread / Read / Dismissed), Sorting, and the optional Act history.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1000 } }); const p = await ctx.newPage();
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs"); nav.install(p);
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
  const text = () => p.evaluate(() => document.body.innerText);
  const stored = async () => { await p.waitForTimeout(900); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };

  await nav.openPane(p, "act"); let t = await text();
  ok("Act shows the cards of the sketch", !!(await p.$('[data-testid="card-next"]')) && !!(await p.$('[data-testid="card-rail"]')) && !!(await p.$('[data-testid="card-queue"]')) && !!(await p.$('[data-testid="card-sort"]')) && !!(await p.$('[data-testid="card-guide"]')));
  ok("it names the cards in plain words", /Do this next/.test(t) && /What the app sees/.test(t) && /Alerts and Questions/.test(t) && /Sorting/.test(t), t.slice(0, 400));
  ok("the old headings are gone", !/Worth your attention/.test(t));
  ok("the two old accounts are Questions, oldest first, the current one is not asked about", /AU Bank: last statement/.test(t) && /Kotak: last statement/.test(t) && !/Main Bank: last statement/.test(t) && t.indexOf("AU Bank: last") < t.indexOf("Kotak: last"));
  ok("they sit under a Questions heading", !!(await p.$('[data-testid="sec-questions"]')));
  ok("the rail says the data is out of date and points to Coverage", /Your data is out of date/.test(await p.textContent('[data-testid="rail-data"]')) && /Open Coverage/.test(await p.textContent('[data-testid="rail-data"]')));
  ok("the other rail rows are there; an empty one says so, one with a finding shows it", /Nothing here yet/.test(await p.textContent('[data-testid="rail-build"]')) && /Nothing here right now/.test(await p.textContent('[data-testid="rail-threat"]')) && /No Emergency fund goal is set/.test(await p.textContent('[data-testid="rail-protect"]')));
  ok("a finding in the rail is not repeated under Next steps", (t.match(/No Emergency fund goal is set/g) || []).length === 1);
  const badge = Number(await p.textContent('[data-testid="act-badge"]')), unreadTab = await p.textContent('[data-testid="act-tab-unread"]');
  ok("the Act count is the Unread count", "Unread " + badge === unreadTab.trim(), [badge, unreadTab]);
  ok("there is no progress line until something is done", !(await p.$('[data-testid="act-progress"]')));
  ok("Read and Dismissed start empty and say so", (await p.textContent('[data-testid="act-tab-read"]')).trim() === "Read 0" && (await p.textContent('[data-testid="act-tab-dismissed"]')).trim() === "Dismissed 0");
  ok("the Sorting card says how many merchants to finish, with the time", /Finish sorting 2 merchants/.test(await p.textContent('[data-testid="act-sorting"]')) && /About 1 min/.test(await p.textContent('[data-testid="card-sort"]')));

  // Answer one: it moves to Read and the progress line appears.
  await p.click('[data-testid="stale-unchanged"]'); let a = await stored();
  ok("the answer is kept in the Act history", Array.isArray(a.actHistory) && a.actHistory.length === 1 && a.actHistory[0].key === "stale:au" && a.actHistory[0].outcome === "answered", a.actHistory);
  t = await text(); ok("AU's question is gone from Unread", !/AU Bank: last statement/.test(t) && /Kotak: last statement/.test(t));
  ok("Read has one", (await p.textContent('[data-testid="act-tab-read"]')).trim() === "Read 1");
  ok("the progress line counts it", /1 of \d+ done/.test(await p.textContent('[data-testid="act-progress"]')), await p.textContent('[data-testid="act-progress"]').catch(() => ""));
  await p.click('[data-testid="act-tab-read"]'); ok("the Read tab lists it, with the day", /AU/.test(await p.textContent('[data-testid="act-read"]')) && /Answered on /.test(await p.textContent('[data-testid="act-read"]')));
  ok("an answer cannot be put back (the app cannot undo it)", !(await p.$('[data-testid^="putback-"]')));

  // Put one off: it moves to Dismissed, comes back with "Put back" only where the app can undo it.
  await p.click('[data-testid="act-tab-unread"]'); await p.click('[data-testid="stale-later"]'); a = await stored();
  ok("a put-off is kept as dismissed", a.actHistory.length === 2 && a.actHistory[0].outcome === "dismissed", a.actHistory);
  ok("Dismissed has one", (await p.textContent('[data-testid="act-tab-dismissed"]')).trim() === "Dismissed 1");
  await p.click('[data-testid="act-tab-dismissed"]'); ok("the Dismissed tab lists it", /Kotak/.test(await p.textContent('[data-testid="act-dismissed"]')) && /Put off on /.test(await p.textContent('[data-testid="act-dismissed"]')));

  // Customise: hide a card; "Do this next" cannot be hidden.
  await p.click('[data-testid="customise-open"]');
  ok("Customise lists the five Act cards and Do this next is always shown", (await p.$$('[data-testid^="customise-row-"]')).length === 5 && (await p.isDisabled('[data-testid="customise-toggle-next"]')));
  await p.click('[data-testid="customise-toggle-sort"]'); await p.click('[data-testid="customise-done"]'); await p.waitForTimeout(300);
  ok("a hidden card is gone, nothing else changed", !(await p.$('[data-testid="card-sort"]')) && !!(await p.$('[data-testid="card-queue"]')));
  a = await stored(); ok("the choice is kept in the layout setting", a.homeLayout && a.homeLayout.act && a.homeLayout.act.hidden && a.homeLayout.act.hidden.sort === true, a.homeLayout);
  await p.click('[data-testid="customise-open"]'); await p.click('[data-testid="customise-reset"]'); await p.click('[data-testid="customise-done"]'); await p.waitForTimeout(300);
  ok("reset brings every card back", !!(await p.$('[data-testid="card-sort"]')));

  // Survives a reload.
  await p.reload(); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await nav.openPane(p, "act");
  await p.waitForFunction(() => { const r = document.querySelector('[data-testid="act-tab-read"]'), d = document.querySelector('[data-testid="act-tab-dismissed"]'); return r && d && r.textContent.trim() === "Read 1" && d.textContent.trim() === "Dismissed 1"; }, null, { timeout: 15000 }).catch(() => {});
  ok("the history is still there after reopening", (await p.textContent('[data-testid="act-tab-read"]')).trim() === "Read 1" && (await p.textContent('[data-testid="act-tab-dismissed"]')).trim() === "Dismissed 1", [await p.textContent('[data-testid="act-tab-read"]'), await p.textContent('[data-testid="act-tab-dismissed"]')]);

  await b.close(); console.log(fail ? fail + " FAILED" : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
