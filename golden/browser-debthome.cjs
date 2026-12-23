// Backlog 750 step 4: Home reads the Debt screen (a Debt tile on See, a line in 'What the app is unsure of' on Understand, a live line on Explore). Stubbed reader (no live key).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const { generatePlan } = await import(path.join(__dirname, "../src/model/loanPlan.js"));
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 800)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const PAGE1 = {
    lender: "HDFC Bank", loanType: "PLOT PURCHASE LOAN", loanAccountNumber: null, borrowers: ["MRS. AGRAWAL ANKITA"], asOfDate: "30-SEP-2026",
    loanAmount: 15955853, outstandingPrincipal: 13368598, principalRecovered: 2587255, interestRecovered: 5590662,
    currentRatePercent: 7.4, rateAsOfSummaryPercent: 7.4, aprPercent: 7.97, rateType: "floating",
    emiAmount: 157269, nextEmiAmount: 157269, nextEmiDueDate: "05-DEC-2026", preEmiDue: 0,
    originalTermMonths: 180, remainingMonths: 120, endDate: "30-SEP-2036", firstDisbursementDate: "30-DEC-2021", firstEmiDate: "01-JAN-2022",
  };
  // the lender's page of 30 Nov, made by the plan with a part-payment of 5,00,000 on 20 Oct
  const plan = generatePlan({ asOfDate: "2026-09-30", outstanding: 13368598, rate: 7.4, emi: 157269, remainingMonths: 120 }, { adjustments: [{ kind: "prepayment", effectiveDate: "2026-10-20", amount: 500000 }], maxMonths: 12 });
  const rows = plan.rows.filter((r) => r.period <= "2026-11");
  const page2 = (o) => ({ ...PAGE1, asOfDate: "30-NOV-2026", outstandingPrincipal: rows[rows.length - 1].closingBalance, principalRecovered: 2587255 + Math.round(rows.reduce((s, r) => s + r.principal, 0)) + 500000,
    interestRecovered: 5590662 + Math.round(rows.reduce((s, r) => s + r.interest, 0)), nextEmiDueDate: "05-JAN-2027", remainingMonths: 118, ...(o || {}) });
  const today = new Date().toISOString().slice(0, 10);
  const row = (id, date, amt, extra) => ({ id, date, description: "NEFT PRE-CLOSURE PART PAYMENT", merchant: "NEFT PRE-CLOSURE PART PAYMENT", amount: amt, accountId: "accB", direction: "debit", purpose: "Personal", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "accL", frequencyClass: "One-Time", ...(extra || {}) });
  const seedOf = (txns) => ({ accounts: [
      { id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 900000 }] },
      { id: "accL", institution: "HDFC Bank", nickname: "Plot loan", type: "debt", loanType: "PLOT PURCHASE LOAN" },
    ], transactions: txns, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] });
  const f = path.join(os.tmpdir(), "loan-summary.pdf"); fs.writeFileSync(f, "%PDF-1.4\n%fake\n");
  const t = (p, id) => p.locator('[data-testid="' + id + '"]');
  const txt = (p, id) => t(p, id).first().innerText({ timeout: 1500 }).catch(() => "");
  const body = (p) => p.evaluate(() => document.body.innerText);

  async function session(seed, pageFn, steps) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1600 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    let reads = 0;
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const sent = route.request().postData() || ""; let out;
      if (/loan account summary: a lender's page/.test(sent)) { reads++; out = pageFn(reads); } else out = { documentCategory: "loan_account_summary", confidence: "high", institution: "HDFC Bank" };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
    });
    await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, seed);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
    const idb = (key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) return res(null); const g = d.transaction("collections").objectStore("collections").get(k); g.onsuccess = () => res(g.result === undefined ? null : g.result); g.onerror = () => res(null); }; }), key);
    const share = async () => { await p.click('button:has-text("Debt")'); await p.waitForTimeout(500); await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500); if (!(await p.inputValue('[data-testid="loan-summary-pick"]'))) await p.selectOption('[data-testid="loan-summary-pick"]', "accL"); };
    const confirm = async () => { await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1300); };
    const home = async () => { await p.click('button:has-text("Home")'); await p.waitForTimeout(800); await nav.openPane(p, "act"); await p.waitForTimeout(500); };
    const closeDeck = async () => { await p.click('button:has-text("Finish later")', { timeout: 2000 }).catch(() => {}); await p.waitForTimeout(500); };
    const debtControl = async () => { await p.click('button:has-text("Review")'); await p.waitForTimeout(600); await p.click('button:has-text("Debt Control")'); await p.waitForTimeout(600); };
    const coverage = async () => { await p.click('button:has-text("Home")').catch(() => {}); await p.waitForTimeout(400); await p.click('[data-testid="primary-nav"] button:has-text("Explore")'); await p.waitForTimeout(400); if (!(await p.isVisible('[data-testid="explore-coverage"]'))) { await p.click('[data-testid="explore-yourdata"]'); await p.waitForTimeout(300); } await p.click('[data-testid="explore-coverage"]'); await p.waitForTimeout(600); };
    const r = await steps({ p, idb, share, confirm, home, closeDeck, debtControl, coverage }); await ctx.close(); return r;
  }
  const planAll = generatePlan({ asOfDate: "2026-09-30", outstanding: 13368598, rate: 7.4, emi: 157269, remainingMonths: 120 }, {});
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const plain = (ym) => MON[Number(ym.slice(5)) - 1] + " " + ym.slice(0, 4);
  const num = (s) => Number(String(s).replace(/[^\d]/g, ""));
  await session(seedOf([]), () => PAGE1, async ({ p, share, confirm }) => {
    await share(); await confirm();
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    const debtBody = await body(p);
    const owedDebt = num((debtBody.match(/Total still owed\s*(₹[\d,]+)/i) || ["", "0"])[1]);
    await p.click('button:has-text("Home")'); await p.waitForTimeout(900);
    await nav.openPane(p, "see"); await p.waitForTimeout(400);

    const tile = await txt(p, "tile-debt");
    ok("See has a Debt tile", (await t(p, "tile-debt").count()) === 1, tile);
    ok("it shows what is owed, the same figure as the Debt screen", owedDebt > 0 && num((tile.match(/₹[\d,]+/) || ["0"])[0]) === owedDebt, [owedDebt, tile.slice(0, 80)]);
    ok("it splits what is owed into credit cards and loans (the EMI and last EMI now live in Understand, backlog 795)", /Credit cards/.test(tile) && /Loans\s*₹1,\d\d,\d\d,\d\d\d/.test(tile), tile);
    await t(p, "tile-debt").click(); await p.waitForTimeout(700);
    ok("tapping the Debt tile goes to the Debt screen", /Total still owed/i.test(await body(p)));

    await p.click('button:has-text("Home")'); await p.waitForTimeout(800); await nav.openPane(p, "understand"); await p.waitForTimeout(400);
    ok("Understand no longer carries a Debt card (removed 17 Dec, backlog 799: the sketch has none)", (await t(p, "understand-debt").count()) === 0);
    ok("nothing is listed as not known (the loan has a summary)", (await t(p, "unsure-debt").count()) === 0);

    await p.click('[data-testid="primary-nav"] button:has-text("Explore")'); await p.waitForTimeout(500);
    const ex = await txt(p, "explore-debt");
    ok("Explore's Debt tile carries a live line: loans, owed, last EMI", /1 loan, ₹[\d,]+ owed/.test(ex) && new RegExp("last EMI " + plain(planAll.endPeriod)).test(ex), ex);
  });

  // no loan at all: Home says nothing about debt and Explore keeps its plain words
  await session(seedOf([]), () => PAGE1, async ({ p }) => {
    await p.click('button:has-text("Home")').catch(() => {}); await p.waitForTimeout(800); await nav.openPane(p, "see"); await p.waitForTimeout(300);
    ok("with no loan there is no Debt tile on See", (await t(p, "tile-debt").count()) === 0);
    await nav.openPane(p, "understand"); await p.waitForTimeout(300);
    ok("and no Debt line on Understand", (await t(p, "unsure-debt").count()) === 0);
    await p.click('[data-testid="primary-nav"] button:has-text("Explore")'); await p.waitForTimeout(500);
    ok("and Explore's Debt tile keeps 'What you owe'", /What you owe/.test(await txt(p, "explore-debt")), await txt(p, "explore-debt"));
  });

  // a loan whose EMIs leave the bank but that has no summary or schedule: named on Understand, left out of the totals, nothing invented
  {
    const row = (id, date, amt) => ({ id, date, description: "NACH DR PLOT LOAN EMI " + id, merchant: "NACH DR PLOT LOAN EMI " + id, amount: amt, accountId: "acc1", direction: "debit", purpose: "Personal", category: "Transfer", subCategory: "Debt Payment", subCategory2: "", frequencyClass: "Recurring", linkedAccountId: "loan3" });
    const seed3 = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: "2026-12-01", balance: 900000 }] }, { id: "loan3", institution: "SBI", nickname: "Plot loan", type: "debt", loanType: "Plot loan" }],
      transactions: [row("p1", "2026-10-05", 20000), row("p2", "2026-11-05", 20000)], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home" };
    const ctx3 = await b.newContext({ viewport: { width: 1300, height: 1500 } }); await ctx3.clock.setFixedTime(new Date("2026-12-04T10:00:00"));
    const p3 = await ctx3.newPage(); nav.install(p3);
    p3.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p3.goto("file://" + path.join(__dirname, "appharness/index.html")); await p3.waitForTimeout(800);
    await p3.evaluate((x) => { localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, seed3);
    await p3.reload(); await p3.waitForTimeout(2800); await p3.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await p3.click('text=Finish later', { timeout: 1500 }).catch(() => {});
    await p3.click('button:has-text("Home")').catch(() => {}); await p3.waitForTimeout(800); await nav.openPane(p3, "see"); await p3.waitForTimeout(300);
    ok("a loan with no summary gives no Debt tile (nothing owed is known)", (await t(p3, "tile-debt").count()) === 0);
    await nav.openPane(p3, "understand"); await p3.waitForTimeout(300);
    const nk = await txt(p3, "unsure-debt");
    ok("Understand names it, says what is left out and where to add it", /Plot loan/.test(nk) && /left out/.test(nk) && /Add it on Debt/.test(nk), nk);
    await p3.click('[data-testid="primary-nav"] button:has-text("Explore")'); await p3.waitForTimeout(500);
    ok("Explore's Debt line says there is one loan to add", /1 loan to add/.test(await txt(p3, "explore-debt")), await txt(p3, "explore-debt"));
    await ctx3.close();
  }

  await b.close(); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
