// Backlog 718: the Debt screen's button for the full schedule to the end (expand and collapse), for a loan known from a loan account summary. Stubbed reader (no live key).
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
  const cur = today.slice(0, 7);
  const ahead = planAll.rows.filter((r) => r.period > cur);
  await session(seedOf([]), () => PAGE1, async ({ p, share, confirm }) => {
    await share(); await confirm();
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(900);
    ok("the button is there and the schedule is closed", (await t(p, "loan-fullschedule-toggle").count()) === 1 && (await t(p, "loan-fullschedule-table").count()) === 0);
    ok("the button says to show the full schedule", /Show the full schedule to the end/.test(await txt(p, "loan-fullschedule-toggle")));
    await t(p, "loan-fullschedule-toggle").click(); await p.waitForTimeout(500);
    const n = await t(p, "loan-fullschedule-row").count();
    ok("one row per month, to the end of the plan", n === planAll.rows.length, [n, planAll.rows.length]);
    ok("the last row is " + planAll.endPeriod + " and the balance after it is zero", new RegExp(["January","February","March","April","May","June","July","August","September","October","November","December"][Number(planAll.endPeriod.slice(5)) - 1] + " " + planAll.endPeriod.slice(0, 4)).test(await t(p, "loan-fullschedule-row").nth(n - 1).innerText()) && /₹0\b/.test(await t(p, "loan-fullschedule-row").nth(n - 1).innerText()), await t(p, "loan-fullschedule-row").nth(n - 1).innerText());
    const worked = await p.locator('[data-testid="loan-fullschedule-row"][data-when="worked"]').count();
    ok("months up to this month are marked worked out", worked === planAll.rows.length - ahead.length, [worked, planAll.rows.length - ahead.length]);
    const totals = await txt(p, "loan-fullschedule-totals");
    const inrS = (v) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Math.round(v));
    ok("the totals say how many EMIs are still to come and the interest still to pay", totals.includes(ahead.length + " EMIs still to come") && totals.includes("Interest still to pay " + inrS(ahead.reduce((s, r) => s + r.interest, 0))), totals);
    ok("it says it is projected from the summary", /Projected from the lender's summary/.test(await txt(p, "loan-fullschedule-note")));
    await t(p, "loan-fullschedule-toggle").click(); await p.waitForTimeout(300);
    ok("a second click closes it again", (await t(p, "loan-fullschedule-table").count()) === 0 && /Show the full schedule/.test(await txt(p, "loan-fullschedule-toggle")));
    await t(p, "loan-fullschedule-toggle").click(); await p.waitForTimeout(300);
    ok("and a third opens it again", (await t(p, "loan-fullschedule-row").count()) === planAll.rows.length);
  });

  await b.close(); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
