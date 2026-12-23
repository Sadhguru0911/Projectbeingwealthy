// Backlog #356: when the browser's storage is full the save used to fail silently. Now a plain notice with Back up now appears, and goes away when a later save works.
// Real browser, real quota: the store is filled to its limit, then data is changed.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p); p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 150)); });
  const upi = (n, payee, remark) => `UPI/6000000000${n}/ ${payee} /X${n}@YBL /SBIN0000001/ 00000000${n}/${remark}/ 6000000000${n}/BRANCH/`;
  const row = (id, date, d, amount) => ({ id, date, description: d, amount, aiRegime: true, aiKey: d.split("/")[2].trim(), counterpartyType: "person", accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", merchant: d.split("/")[2].trim(), category: null, subCategory: null });
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [row("t1", "2026-09-01", upi("11", "BASUDEV MALLIK", "RAPIDO COMMUNITE"), 120), row("t2", "2026-09-02", upi("12", "SECOND DRIVER", "RAPIDO COMMUNITE"), 140), row("t5", "2026-09-05", upi("15", "ESHA BANSAL", "FOOD"), 300)],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const banner = () => p.$('[data-testid="save-failed"]');
  ok("no notice while storage has room", !(await banner()));
  // fill the store to its limit: big chunks, then small ones, then single characters
  const filled = await p.evaluate(() => { let n = 0; for (const size of [100000, 1000, 10, 1]) { for (;;) { try { localStorage.setItem("filler" + n, "x".repeat(size)); n++; } catch (e) { break; } } } return n; });
  ok("the store was filled to its limit", filled > 10, filled);
  await p.click('button:has-text("Review")'); await p.waitForSelector(".qcard", { timeout: 8000 }).catch(() => {});
  // change the data: answer a whole card (this makes a rule and sorts rows, which the app then tries to save)
  const answerCard = async () => {
    await p.click('[data-field="category"] .chip:has-text("Expense")').catch(() => {}); await p.waitForTimeout(300);
    await p.click('[data-field="subCategory"] .chip:has-text("Personal")').catch(() => {}); await p.waitForTimeout(300);
    await p.click('[data-field="group"] .chip[data-suggested="true"]').catch(() => {}); await p.waitForTimeout(300);
    for (let k = 0; k < 6; k++) { const need = await p.$$eval("[data-field]", (e) => e.filter((x) => x.getAttribute("data-field") !== "linkedAccountId" && !x.querySelector(".chip.sel") && x.querySelector(".chip")).map((x) => x.getAttribute("data-field"))); if (!need.length) break; await p.click(`[data-field="${need[0]}"] .chip`).catch(() => {}); await p.waitForTimeout(250); }
    await p.click(".qcard button.btn.teal").catch(() => {}); await p.waitForTimeout(2500);
  };
  await answerCard();
  const b1 = await banner();
  ok("the notice appears when the save cannot go through", !!b1);
  const text = b1 ? await b1.textContent() : "";
  ok("it says plainly what happened and offers a backup", /could not be saved/.test(text) && /Back up now/.test(text), text);
  // make room again and change something else: the next save works and the notice goes
  await p.evaluate(() => { Object.keys(localStorage).filter((k) => k.startsWith("filler")).forEach((k) => localStorage.removeItem(k)); });
  await answerCard();
  ok("the notice goes once a save works again", !(await banner()));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
