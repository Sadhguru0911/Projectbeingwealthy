// V5.5 second pass, step 8 (backlog 698): the generated EMIs tie to the person's bank debits (a loan known only from a loan account summary has no saved schedule), and the month the debit
// leaves in is read from the due date and the debits (731), so the 15 Sep type of debit pays the EMI due near it. Stubbed reader (no live key).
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

  const emi = (id, date, extra) => row(id, date, 157269, { description: "HDFC LOAN EMI", merchant: "HDFC LOAN EMI", frequencyClass: "Monthly", ...(extra || {}) });
  const setNoPlan = (n) => PAGE1;
  /* ---- A. debits on the 15th, the loan known only from a summary: they are tied to the plan's months at once, learned timing = advance, the Debt screen says paid ---- */
  await session(seedOf([emi("d1", "2026-10-15"), emi("d2", "2026-11-15")]), () => PAGE1, async ({ p, idb, share, confirm, home, closeDeck }) => {
    await share(); await confirm();
    await home();
    ok("Home asks nothing: the debits are tied to the plan's months at once (749), October's to October and November's to November", (await t(p, "home-loanemi").count()) === 0);
    await closeDeck();
    const txns = (await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")))).transactions;
    ok("the debits carry the month they pay for, marked automatic", txns.find((x) => x.id === "d1").emiPeriod === "2026-10" && txns.find((x) => x.id === "d2").emiPeriod === "2026-11" && txns.find((x) => x.id === "d1").emiTieAuto === "auto", txns.map((x) => [x.id, x.emiPeriod, x.emiTieAuto]));
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(900);
    const tl = (await txt(p, "loan-due-reading")) + "\n" + (await txt(p, "loan-due-asks")); // 750: the ask for a newer summary stays on the card, the readings are in "How this was worked out"
    ok("the Debt screen says what it decided: due on the 5th as printed, the EMI leaves on the 15th, and (nothing before the summary shows the habit) it asks for a newer loan summary, no missed-payment alert meanwhile", /due on the 5th of each month \(printed on your loan summary\)/.test(tl) && /leaves on the 15th, 10 days after the due date/.test(tl) && /please share a newer loan summary/.test(tl) && /no missed-payment alert is raised/.test(tl), tl);
    if (await t(p, "loanmonths-toggle").count()) await t(p, "loanmonths-toggle").first().click().catch(() => {});
    await p.waitForTimeout(500);
    const months = await txt(p, "loanmonths");
    ok("the month list shows October and November as paid on the 15th, and December as due", /Due 5 Oct[\s\S]{0,40}Paid 15 Oct/.test(months) && /Due 5 Nov[\s\S]{0,40}Paid 15 Nov/.test(months) && /Due 5 Dec[\s\S]{0,40}Not yet taken/.test(months), months);
    ok("no timing question, no misfit notice, nothing for the person to fix", !(await p.isVisible('[data-testid="loan-timing-notice"]')) && !(await p.isVisible('[data-testid="loan-timing-line"]')));
  });

  /* ---- B. debits on the 5th of the next month: they are tied at once, the Debt screen shows a timing from the ties and no misfit (a limit: the card suggests months from the plan hint, so the ties start from the hint; noted in backlog 698) ---- */
  await session(seedOf([emi("d1", "2026-11-05", {}), emi("d2", "2026-12-05", {})]), () => PAGE1, async ({ p, share, confirm, home, closeDeck }) => {
    await share(); await confirm(); await home();
    await closeDeck();
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(900);
    const tl = await txt(p, "loan-due-reading");
    ok("the Debt screen says the debits match the due date, and asks nothing", /Your bank debits match the due date \(the 5th\)/.test(tl) && !/newer loan summary/.test(tl), tl);
    if (await t(p, "loanmonths-toggle").count()) await t(p, "loanmonths-toggle").first().click().catch(() => {});
    ok("the 5 Nov and 5 Dec debits pay the rows due on 5 Nov and 5 Dec, and October is left unpaid", (await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")))).transactions.filter((x) => x.id === "d1" || x.id === "d2").map((x) => x.emiPeriod).join() === "2026-11,2026-12", (await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")))).transactions.map((x) => [x.id, x.emiPeriod]));
  });

  await b.close(); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
