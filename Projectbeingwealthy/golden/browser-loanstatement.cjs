// V5.5 second pass, step 9 (backlog 697): the loan account statement as optional evidence. Read on the Debt screen (and when dropped on Upload), checked by the person, then kept with the
// loan: the number and borrowers, the span as coverage, and the debits it matches tied to their months. It changes no outstanding and no plan. Stubbed reader (no live key); the sample is the HDFC
// statement for 1 Apr to 5 Dec 2026, whose receipts took effect on the 15th of each month.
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

  async function session(seed, pageFn, steps, stmtFn) {
    stmtFn = stmtFn || (() => STMT);
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1600 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    let reads = 0, sreads = 0, classified = 0, classifyAs = "loan_account_summary"; const notes = [];
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const sent = route.request().postData() || ""; let out;
      if (/looking at a loan account statement/.test(sent)) { sreads++; notes.push(/at least one figure was wrong/.test(sent)); out = stmtFn(sreads); }
      else if (/loan account summary: a lender's page/.test(sent)) { reads++; out = pageFn(reads); } else { classified++; out = { documentCategory: shareMode.v || classifyAs, confidence: "high", institution: "HDFC Bank" }; }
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
    const share = async () => { shareMode.v = null; await p.click('button:has-text("Debt")'); await p.waitForTimeout(500); await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500); if (!(await p.inputValue('[data-testid="loan-summary-pick"]'))) await p.selectOption('[data-testid="loan-summary-pick"]', "accL"); };
    const confirm = async () => { await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1300); };
    const home = async () => { await p.click('button:has-text("Home")'); await p.waitForTimeout(800); await nav.openPane(p, "act"); await p.waitForTimeout(500); };
    const closeDeck = async () => { await p.click('button:has-text("Finish later")', { timeout: 2000 }).catch(() => {}); await p.waitForTimeout(500); };
    const debtControl = async () => { await p.click('button:has-text("Review")'); await p.waitForTimeout(600); await p.click('button:has-text("Debt Control")'); await p.waitForTimeout(600); };
    const coverage = async () => { await p.click('button:has-text("Home")').catch(() => {}); await p.waitForTimeout(400); await p.click('[data-testid="primary-nav"] button:has-text("Explore")'); await p.waitForTimeout(400); if (!(await p.isVisible('[data-testid="explore-coverage"]'))) { await p.click('[data-testid="explore-yourdata"]'); await p.waitForTimeout(300); } await p.click('[data-testid="explore-coverage"]'); await p.waitForTimeout(600); };
    const r = await steps({ p, idb, share, confirm, home, closeDeck, debtControl, coverage, seen: { get sreads() { return sreads; }, get classified() { return classified; }, notes }, classifyAs: (c) => { classifyAs = c; } }); await ctx.close(); return r;
  }

  const STMT = { lender: "HDFC Bank", loanType: "RESIDENT PLOT PURCHASE LOAN-VARIABLE RATE-MONTHLY REST", loanAccountNumber: "669423827", borrowers: ["AGRAWAL ANKITA", "GUPTA SAMEER"], statementDate: "05-DEC-2026", periodFrom: "01-APR-26", periodTo: "05-DEC-26",
    loanAmount: 15955853, disbursedToDate: 15955853, ratePercent: 7.65, emiAmount: 157269, openingEmi: -157269, receivableEmi: 1415421, receivedEmi: 1258152, otherReceived: 0, currency: "INR", evidence: "STATEMENT OF ACCOUNT FOR THE PERIOD",
    lines: [["16-APR-2026", "15-APR-2026"], ["16-MAY-2026", "15-MAY-2026"], ["16-JUN-2026", "15-JUN-2026"], ["16-JUL-2026", "15-JUL-2026"], ["17-AUG-2026", "15-AUG-2026"], ["16-SEP-2026", "15-SEP-2026"], ["16-OCT-2026", "15-OCT-2026"], ["16-NOV-2026", "15-NOV-2026"]]
      .map(([a, e], i) => ({ accountedOn: a, effectiveOn: e, docNo: "34304" + i, mode: "A", description: "E M I", amount: 157269, bounceReason: null })) };
  const emi = (id, date, extra) => row(id, date, 157269, { description: "HDFC LOAN EMI", merchant: "HDFC LOAN EMI", frequencyClass: "Monthly", ...(extra || {}) });
  const own = () => ["2026-04-15", "2026-05-15", "2026-06-15", "2026-07-15", "2026-08-15", "2026-09-15", "2026-10-15", "2026-11-15"].map((d, i) => emi("d" + (i + 1), d));
  const appData = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  const shareMode = { v: null };
  const shareStmt = async (p) => { shareMode.v = "loan_account_statement"; await p.click('button:has-text("Debt")'); await p.waitForTimeout(500); await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1800); };

  /* ---- A. share, check, confirm: kept with the loan, the debits it matches tied, nothing else moves ---- */
  await session(seedOf(own()), () => PAGE1, async ({ p, idb, share, confirm, closeDeck, coverage }) => {
    await share(); await confirm(); await p.click('[data-testid="loan-summary-saved"] button').catch(() => {}); await p.waitForTimeout(400);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    const anchorLine = await txt(p, "loan-anchor-line-accL");
    ok("the outstanding line is there to compare against", anchorLine.length > 10, anchorLine);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    ok("the Debt screen points to the Upload screen for the statement, on the loan's own card", await p.isVisible('[data-testid="loan-add-docs-accL"]') && !(await p.$('[data-testid="loan-statement-ask"]')));
    await shareStmt(p);
    ok("the review shows the number, both borrowers, the span and the payments, read-only", /669423827/.test(await txt(p, "loan-statement-value-loanAccountNumber")) && /AGRAWAL ANKITA, GUPTA SAMEER/.test(await txt(p, "loan-statement-value-borrowers")) && /1 Apr 2026 to 5 Dec 2026/.test(await txt(p, "loan-statement-value-period")) && /8 payments, ₹12,58,152 in all/.test(await txt(p, "loan-statement-value-receipts")), await txt(p, "loan-statement-ask"));
    ok("nothing on the review can be typed", (await t(p, "loan-statement-ask").locator('input[type=text], textarea').count()) === 0);
    ok("looking saves nothing: no statement document, and no tie beyond the two the summary's plan tied at once (749)", JSON.stringify((await appData(p)).transactions.filter((x) => x.emiPeriod).map((x) => [x.id, x.emiPeriod, x.emiTieAuto])) === JSON.stringify([["d7", "2026-10", "auto"], ["d8", "2026-11", "auto"]]) && !Object.values((await idb("documents")) || {}).some((d) => d.kind === "loanStatement"));
    ok("confirm needs the loan to be picked (the number matched none), and the pick is the person's", await t(p, "loan-statement-confirm").isDisabled());
    await p.selectOption('[data-testid="loan-statement-pick"]', "accL"); await p.waitForTimeout(400);
    ok("it says all eight payments are among the bank debits", /8 of the 8 payments on the statement are among your bank debits/.test(await txt(p, "loan-statement-evidence-found")), await txt(p, "loan-statement-evidence"));
    ok("it has no debit left to tie: the two for October and November were tied automatically when the summary was saved", (await t(p, "loan-statement-evidence-tied").count()) === 0, await txt(p, "loan-statement-evidence"));
    ok("it says six debits pay for months before the first summary and stay as they are", /6 debits pay for months before your first loan summary/.test(await txt(p, "loan-statement-evidence-nomonth")), await txt(p, "loan-statement-evidence-nomonth"));
    await p.click('[data-testid="loan-statement-confirm"]'); await p.waitForTimeout(1300);
    const saved = await txt(p, "loan-statement-saved");
    ok("the person is told what was kept and tied, and that the outstanding and plan are unchanged", /Saved with Plot loan: the statement for 1 Apr 2026 to 5 Dec 2026\./.test(saved) && /No debit needed tying/.test(saved) && /loan account number is now on the loan/.test(saved) && /outstanding and the plan are unchanged/.test(saved), saved);
    const s = await appData(p);
    ok("the two debits carry the month they pay for, still marked automatic; the six earlier ones are untouched", JSON.stringify(s.transactions.filter((x) => x.emiPeriod).map((x) => [x.id, x.emiPeriod, x.emiTieAuto])) === JSON.stringify([["d7", "2026-10", "auto"], ["d8", "2026-11", "auto"]]) && s.transactions.filter((x) => x.emiPeriod === undefined).length === 6, s.transactions.map((x) => [x.id, x.emiPeriod]));
    ok("nothing else on the rows moved", s.transactions.every((x) => x.amount === 157269 && /^2026-\d\d-15$/.test(x.date)));
    ok("the loan account number is now on the loan", (s.accounts.find((a) => a.id === "accL").identifiers || {}).loanAccountNumber === "669423827", s.accounts.find((a) => a.id === "accL"));
    const docs = Object.values((await idb("documents")) || {}).filter((d) => d.kind === "loanStatement");
    ok("the statement is kept as a document with its period, borrowers and number", docs.length === 1 && docs[0].periodFrom === "2026-04-01" && docs[0].periodTo === "2026-12-05" && docs[0].borrowers.length === 2 && docs[0].loanAccountNumber === "669423827" && docs[0].matchedCount === 8, docs);
    const cov = Object.values((await idb("coverage")) || {}).filter((c) => c.accountId === "accL");
    ok("its span is coverage on the loan", cov.length === 1 && cov[0].claimedFrom === "2026-04-01" && cov[0].claimedTo === "2026-12-05", cov);
    ok("no new anchor and no adjustment: still one anchor, none recorded", Object.keys((await idb("positions")) || {}).filter((k) => k.startsWith("loananchor:")).length === 1 && Object.keys((await idb("loanAdjustments")) || {}).length === 0);
    await p.click('[data-testid="loan-statement-saved"] button'); await p.waitForTimeout(500);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    ok("the outstanding line is exactly as before", (await txt(p, "loan-anchor-line-accL")) === anchorLine, [anchorLine, await txt(p, "loan-anchor-line-accL")]);
    ok("the Debt screen says what it decided: due on the 5th as printed, the EMI leaves on the 15th, 10 days after, a standing habit with no question", /due on the 5th of each month \(printed on your loan summary\)/.test(await txt(p, "loan-due-reading")) && /leaves on the 15th, 10 days after the due date/.test(await txt(p, "loan-due-reading")) && !/newer loan summary/.test(await txt(p, "loan-due-reading")), await txt(p, "loan-due-reading"));
    if (await t(p, "loanmonths-toggle").count()) await t(p, "loanmonths-toggle").first().click().catch(() => {});
    await p.waitForTimeout(400);
    const months = await txt(p, "loanmonths");
    ok("the month list shows October and November paid, on the 15th", /Due 5 Oct[\s\S]{0,40}Paid 15 Oct/.test(months) && /Due 5 Nov[\s\S]{0,40}Paid 15 Nov/.test(months), months);
    await coverage();
    ok("Coverage shows the span the statement covers beside the summary, and the summary's own check is unchanged", /Lender's statement covers 2026-04-01 to 2026-12-05/.test(await txt(p, "coverage-statement-accL")) && /Loan summary as of 2026-09-30/.test(await txt(p, "coverage-row-accL")), await txt(p, "coverage-row-accL"));
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(600);
    ok("the statement shows 7.65% where the summary showed 7.4% (the same EMI): the Debt screen says so, keeps the plan on 7.4%, and asks for a newer summary; the EMI is not mentioned", /Your lender's statement of 2026-12-05 shows a rate of 7.65%, the loan summary of 2026-09-30 showed 7.4%\. A statement does not change your plan, so the plan keeps 7.4%/.test(await txt(p, "loan-doc-disagrees-accL")) && !/EMI of/.test(await txt(p, "loan-doc-disagrees-accL")), await txt(p, "loan-doc-disagrees-accL"));
    ok("the interest basis is said to be assumed (monthly rest), not read", /Assumed, not read from your documents/.test(await txt(p, "loan-basis-accL")) && /rate ÷ 12/.test(await txt(p, "loan-basis-accL")), await txt(p, "loan-basis-accL"));
  });

  /* ---- B. a figure is wrong: read again; the page is cut off: another copy is asked for; nothing is saved ---- */
  await session(seedOf(own()), () => PAGE1, async ({ p, idb, share, confirm, seen }) => {
    await share(); await confirm(); await p.click('[data-testid="loan-summary-saved"] button').catch(() => {}); await p.waitForTimeout(300);
    await shareStmt(p);
    await p.click('[data-testid="loan-statement-reject"]'); await p.click('[data-testid="loan-statement-reason-figureWrong"]'); await p.click('[data-testid="loan-statement-reject-go"]'); await p.waitForTimeout(1500);
    ok("a wrong figure reads the statement again, with the note about what was wrong", seen.sreads === 2 && seen.notes[1] === true, [seen.sreads, seen.notes]);
    await p.click('[data-testid="loan-statement-reject"]'); await p.click('[data-testid="loan-statement-reason-cutOff"]'); await p.click('[data-testid="loan-statement-reject-go"]'); await p.waitForTimeout(500);
    ok("a cut-off statement asks for the whole one, in plain words, and says nothing was saved", /cut off.*whole statement/.test(await txt(p, "loan-statement-another")) && /Nothing from this statement was saved/.test(await txt(p, "loan-statement-another")), await txt(p, "loan-statement-another"));
    ok("nothing was kept", !Object.values((await idb("documents")) || {}).some((d) => d.kind === "loanStatement") && JSON.stringify((await appData(p)).transactions.filter((x) => x.emiPeriod).map((x) => x.id)) === JSON.stringify(["d7", "d8"]));
  });

  /* ---- C. a debit marked "not an EMI" is never changed; a statement with a row missing says so ---- */
  const short = { ...STMT, lines: STMT.lines.slice(0, 7) };
  await session(seedOf(own().map((x) => (x.id === "d7" ? { ...x, emiPeriod: "" } : x))), () => PAGE1, async ({ p, share, confirm }) => {
    await share(); await confirm(); await p.click('[data-testid="loan-summary-saved"] button').catch(() => {}); await p.waitForTimeout(300);
    await shareStmt(p); await p.selectOption('[data-testid="loan-statement-pick"]', "accL"); await p.waitForTimeout(400);
    ok("the debit marked not an EMI is reported as a disagreement and stays as marked", /1 debit you marked as not an EMI is listed on the statement as an EMI the lender received/.test(await txt(p, "loan-statement-evidence-disagree")), await txt(p, "loan-statement-evidence"));
    ok("a row missing against what the statement says it received is shown to the person before confirming", /The rows add up to ₹11,00,883 but the statement says ₹12,58,152 was received/.test(await txt(p, "loan-statement-notes")), await txt(p, "loan-statement-notes"));
    await p.click('[data-testid="loan-statement-confirm"]'); await p.waitForTimeout(1200);
    const s = await appData(p);
    ok("only the unanswered debit in the plan's month was tied (automatically, 749); the answered one is as the person left it", s.transactions.find((x) => x.id === "d7").emiPeriod === "" && s.transactions.find((x) => x.id === "d8").emiPeriod === "2026-11", s.transactions.map((x) => [x.id, x.emiPeriod]));
  }, () => short);

  /* ---- D. dropped on Upload: told apart from the summary and the schedule, the same review step ---- */
  await session(seedOf(own()), () => PAGE1, async ({ p, idb, share, confirm, seen, classifyAs }) => {
    await share(); await confirm(); await p.click('[data-testid="loan-summary-saved"] button').catch(() => {}); await p.waitForTimeout(300);
    classifyAs("loan_account_statement");
    await p.click('button:has-text("Upload")'); await p.waitForTimeout(400);
    await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2800);
    ok("the file is classified as a loan account statement and read once", seen.classified >= 1 && seen.sreads === 1, [seen.classified, seen.sreads]);
    ok("the statement's review step opens on the Upload screen", await p.isVisible('[data-testid="loan-statement-row-period"]') && await p.isVisible('[data-testid="loan-statement-pick"]'));
    await p.selectOption('[data-testid="loan-statement-pick"]', "accL"); await p.click('[data-testid="loan-statement-confirm"]'); await p.waitForTimeout(1200);
    ok("confirming there keeps it with the loan", Object.values((await idb("documents")) || {}).some((d) => d.kind === "loanStatement"));
  });


  /* ---- D. 731 step 6: a statement printed after the summary that shows another rate or EMI changes no plan and asks for a newer summary ---- */
  const other = { ...STMT, ratePercent: 8.1, emiAmount: 160000, principalPaid: 1250000, interestPaid: 987654, totalsFrom: "01-APR-26", totalsTo: "05-DEC-26" };
  await session(seedOf(own()), () => PAGE1, async ({ p, idb, share, confirm, home }) => {
    await share(); await confirm(); await p.click('[data-testid="loan-summary-saved"] button').catch(() => {}); await p.waitForTimeout(300);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    const planBefore = await txt(p, "loan-anchor-line-accL");
    await shareStmt(p); await p.selectOption('[data-testid="loan-statement-pick"]', "accL"); await p.waitForTimeout(400);
    await p.click('[data-testid="loan-statement-confirm"]'); await p.waitForTimeout(1300);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(600);
    const d = await txt(p, "loan-doc-disagrees-accL");
    ok("the Debt screen says what the statement shows against the summary, that the plan keeps the summary's figures, and asks for a newer summary", /Your lender's statement of 2026-12-05 shows a rate of 8.1%, the loan summary of 2026-09-30 showed 7.4%; an EMI of ₹1,60,000, the loan summary showed ₹1,57,269/.test(d) && /does not change your plan/.test(d) && /Please share one/.test(d), d);
    ok("the outstanding line is unchanged by the statement", (await txt(p, "loan-anchor-line-accL")) === planBefore, [planBefore, await txt(p, "loan-anchor-line-accL")]);
    ok("721: the lender's printed totals are shown on the Debt screen as the lender's own figures, and the plan does not use them", /₹12,50,000 of principal repaid and ₹9,87,654 of interest paid from 1 Apr 2026 to 5 Dec 2026/.test(await txt(p, "loan-printed-totals-accL")) && /plan going forward does not use them/.test(await txt(p, "loan-printed-totals-accL")), await txt(p, "loan-printed-totals-accL"));
    await p.click('button:has-text("Home")'); await p.waitForTimeout(800);
    await require("./home-nav.cjs").openPane(p, "act").catch(() => {}); await p.waitForTimeout(500);
    ok("Home has one line saying a newer loan summary is needed", /1 loan where something disagrees with the loan summary/.test(await txt(p, "home-newersummary")), await txt(p, "home-newersummary"));
    // 746: the line's button goes to the one Upload screen, pointed at a loan summary. A different kind of document dropped there is read as what it is, and the screen says so.
    await p.click('[data-testid="home-newersummary"]'); await p.waitForTimeout(600);
    ok("the Home line opens the Upload screen, not the Debt screen", !!(await p.$('.bw-dropzone input[type=file]')) && !(await p.$('[data-testid="loan-summary-ask"]')));
    shareMode.v = "loan_account_statement";
    await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2800);
    ok("a statement dropped when a summary was wanted is read as a statement, and the screen says what it did", /You came to add a loan summary, but this looks like a loan statement/.test(await txt(p, "upload-kind-note")) && await p.isVisible('[data-testid="loan-statement-pick"]'), await txt(p, "upload-kind-note"));
  }, () => other);

  await b.close(); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
