// V5.5 second pass, step 7 (backlog 696): a revised loan account summary is shown against the plan from the last one BEFORE it is used; a payment noted from the bank is confirmed
// by it (or its difference shown), a change nothing recorded is worked out and dated to the month from the two summaries; Debt Control shows the latest summary and the bridge; the
// Coverage row asks for a newer summary while a payment is noted and clears when it is confirmed. Stubbed reader (no live key); the "lender's" second page is made by running the
// plan with the payment, so the numbers agree the way a real page would.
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

  /* ---- A. a payment noted from the bank, then a revised summary that confirms it ---- */
  await session(seedOf([row("lump", "2026-10-20", 500000)]), (n) => (n === 1 ? PAGE1 : page2()), async ({ p, idb, share, confirm, home, closeDeck, debtControl, coverage }) => {
    await share(); ok("the first summary has nothing to compare with: no drift panel", !(await p.isVisible('[data-testid="loan-summary-drift"]')));
    await confirm();
    await home(); await t(p, "home-loanlump").locator("button").click(); await p.waitForTimeout(900);
    await t(p, "loanlump-yes").click(); await p.waitForTimeout(1200); await closeDeck();
    await coverage();
    ok("while a payment is noted and not yet in a summary, Coverage asks for a newer summary", /Needs a look/.test(await txt(p, "coverage-state-accL")) && /noted but not in your latest loan summary/.test(await txt(p, "coverage-gap-accL")), [await txt(p, "coverage-state-accL"), await txt(p, "coverage-gap-accL")]);
    ok("the row offers to share the latest loan summary", /Share your latest loan summary/.test(await txt(p, "coverage-act-accL-summary")));
    await t(p, "coverage-act-accL-summary").click(); await p.waitForTimeout(700);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1600);
    const adjBefore = Object.values((await idb("loanAdjustments")) || {});
    ok("the revised summary shows what it says against the plan before it is used", await p.isVisible('[data-testid="loan-summary-drift"]'));
    ok("the payment you noted is confirmed by the page, with its date from the bank", /payment of ₹5,00,000 you noted on 20 Oct 2026 is confirmed by this page/.test(await txt(p, "loan-summary-drift-prepayment")), await txt(p, "loan-summary-drift"));
    ok("it says the totals since the last summary are exact and the monthly split is an estimate", /exact, from the pages/.test(await txt(p, "loan-summary-drift-totals")) && /estimate/.test(await txt(p, "loan-summary-drift-totals")), await txt(p, "loan-summary-drift-totals"));
    ok("principal plus interest recovered is checked against the instalments and the payment", /matches the instalments and payments/.test(await txt(p, "loan-summary-drift-check")), await txt(p, "loan-summary-drift-check"));
    ok("looking changes nothing: the payment is still pending and only one anchor exists", adjBefore.length === 1 && adjBefore[0].state === "pending" && Object.keys((await idb("positions")) || {}).filter((k) => k.startsWith("loananchor:")).length === 1);
    await confirm();
    const saved = await txt(p, "loan-summary-saved");
    ok("the person is told the payment is now confirmed", /Saved for Plot loan/.test(saved) && /payment you noted is now confirmed/.test(saved), saved);
    const adj = Object.values((await idb("loanAdjustments")) || {});
    ok("the pending payment is now confirmed by the new document, and nothing else was recorded", adj.length === 1 && adj[0].state === "confirmed" && /^loansummary:accL:2026-11-30/.test(adj[0].documentId || ""), adj);
    ok("two anchors now", Object.keys((await idb("positions")) || {}).filter((k) => k.startsWith("loananchor:")).length === 2);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(800);
    const dt = await body(p);
    ok("the Debt screen's note about the payment is gone: the summary has it", !/not yet in the outstanding/.test(dt) && /summary of 30 Nov 2026/.test(dt));
    await debtControl();
    ok("Debt Control shows the latest summary line", /latest loan summary 30 Nov 2026/.test(await txt(p, "debtctl-anchor-accL")) && /rate 7\.4%/.test(await txt(p, "debtctl-anchor-accL")), await txt(p, "debtctl-anchor-accL"));
    const br = await txt(p, "debtctl-bridge-accL-0");
    ok("it shows the bridge between the two summaries with the confirmed payment and the exact totals", /30 Sep 2026/.test(br) && /30 Nov 2026/.test(br) && /Part-payment of ₹5,00,000 on 20 Oct 2026: confirmed by a loan summary/.test(br) && /exact, from the pages/.test(br), br);
    ok("the bank debit says it is confirmed by the loan summary of 30 Nov 2026", /confirmed by the loan summary of 30 Nov 2026/.test(await txt(p, "lump-status-lump")), await txt(p, "lump-status-lump"));
    await coverage();
    ok("Coverage clears: the loan is up to date, covered through the new summary", /Up to date/.test(await txt(p, "coverage-state-accL")) && /Loan summary as of 2026-11-30/.test(await txt(p, "coverage-row-accL")), await txt(p, "coverage-row-accL"));
  });

  /* ---- B. a payment nothing recorded: worked out and dated to the month from the two summaries ---- */
  await session(seedOf([]), (n) => (n === 1 ? PAGE1 : page2()), async ({ p, idb, share, confirm, debtControl }) => {
    await share(); await confirm();
    await p.click('[data-testid="loan-summary-saved"] button'); await p.waitForTimeout(400);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1600);
    const d = await txt(p, "loan-summary-drift-prepayment");
    ok("the drift says a part-payment of about 5,00,000 was made in October, estimated from the two summaries", /part-payment of about ₹5,0\d,\d{3} was made in Oct 2026 \(estimated from your two summaries\)/.test(d) || /part-payment of about ₹4,9\d,\d{3} was made in Oct 2026/.test(d), d);
    await confirm();
    ok("the person is told a change was noted", /A change since your last summary was noted/.test(await txt(p, "loan-summary-saved")), await txt(p, "loan-summary-saved"));
    const adj = Object.values((await idb("loanAdjustments")) || {});
    ok("it is kept as a derived adjustment from the drift, dated to October, never typed", adj.length === 1 && adj[0].kind === "prepayment" && adj[0].state === "derived" && adj[0].source === "drift" && /^2026-10/.test(adj[0].effectiveDate) && Math.abs(adj[0].amount - 500000) < 1500, adj);
    await debtControl();
    const br = await txt(p, "debtctl-bridge-accL-0");
    ok("Debt Control's bridge lists it as estimated, and reports nothing left to explain", /Part-payment of ₹5,0\d,\d{3} in Oct 2026 \(estimated\): worked out from the two summaries/.test(br) || /Part-payment of ₹4,9\d,\d{3} in Oct 2026 \(estimated\)/.test(br), br);
  });

  /* ---- C. a summary that agrees with the plan, one with a difference nothing explains, and a payment noted for another amount ---- */
  const nothing = generatePlan({ asOfDate: "2026-09-30", outstanding: 13368598, rate: 7.4, emi: 157269, remainingMonths: 120 }, { maxMonths: 12 }).rows.filter((r) => r.period <= "2026-11");
  const pageNo = (o) => ({ ...PAGE1, asOfDate: "30-NOV-2026", outstandingPrincipal: nothing[nothing.length - 1].closingBalance, principalRecovered: 2587255 + Math.round(nothing.reduce((s, r) => s + r.principal, 0)),
    interestRecovered: 5590662 + Math.round(nothing.reduce((s, r) => s + r.interest, 0)), nextEmiDueDate: "05-JAN-2027", remainingMonths: 118, ...(o || {}) });
  await session(seedOf([]), (n) => (n === 1 ? PAGE1 : pageNo()), async ({ p, idb, share, confirm }) => {
    await share(); await confirm(); await p.click('[data-testid="loan-summary-saved"] button'); await p.waitForTimeout(400);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1600);
    ok("a page that agrees with the plan says so, and lists no change", /agrees with the plan from your 30 Sep 2026 summary/.test(await txt(p, "loan-summary-drift-agrees")) && !(await p.isVisible('[data-testid="loan-summary-drift-prepayment"]')), await txt(p, "loan-summary-drift"));
    await confirm();
    ok("confirming records no adjustment", Object.keys((await idb("loanAdjustments")) || {}).length === 0 && !/change since/.test(await txt(p, "loan-summary-saved")));
  });
  await session(seedOf([]), (n) => (n === 1 ? PAGE1 : pageNo({ outstandingPrincipal: nothing[nothing.length - 1].closingBalance + 80000 })), async ({ p, idb, share, confirm }) => {
    await share(); await confirm(); await p.click('[data-testid="loan-summary-saved"] button'); await p.waitForTimeout(400);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1600);
    const u = await txt(p, "loan-summary-drift-unexplained");
    ok("a difference nothing explains is said so, in words, and is not turned into a payment", /nothing in the figures explains why/.test(u) && /Nothing is recorded for it/.test(u) && !(await p.isVisible('[data-testid="loan-summary-drift-prepayment"]')), u);
    await confirm();
    ok("the page's outstanding is the one saved, and no adjustment is recorded", Object.keys((await idb("loanAdjustments")) || {}).length === 0 && ((await idb("positions")) || {})["loananchor:accL:2026-11-30"].value === nothing[nothing.length - 1].closingBalance + 80000);
  });
  await session(seedOf([row("lump", "2026-10-20", 300000)]), (n) => (n === 1 ? PAGE1 : page2()), async ({ p, idb, share, confirm, home, closeDeck, debtControl }) => {
    await share(); await confirm();
    await home(); await t(p, "home-loanlump").locator("button").click(); await p.waitForTimeout(900); await t(p, "loanlump-yes").click(); await p.waitForTimeout(1200); await closeDeck();
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1600);
    const d = await txt(p, "loan-summary-drift-prepayment");
    ok("a payment noted for 3,00,000 that the page shows as about 5,00,000 is a difference to resolve, and the page's outstanding is the one used", /You noted ₹3,00,000 paid on 20 Oct 2026; this page implies about ₹(4,9|5,0)\d,\d{3}/.test(d) && /outstanding is the one used/.test(d), d);
    await confirm();
    const adj = Object.values((await idb("loanAdjustments")) || {});
    ok("the noted payment stays as it was (pending), not silently rewritten", adj.length === 1 && adj[0].state === "pending" && adj[0].amount === 300000, adj);
    await debtControl();
    ok("Debt Control marks the bank debit as a difference to resolve", /does not match it: a difference to resolve/.test(await txt(p, "lump-status-lump")), await txt(p, "lump-status-lump"));
  });
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
