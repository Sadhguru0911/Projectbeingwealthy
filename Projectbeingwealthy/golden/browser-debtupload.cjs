// 746 / 757: the Debt screen has no upload of its own. (1) A loan's "Add or update documents" opens the one Upload screen pointed at that loan: the loan is preselected,
// and after the person confirms they are returned to the Debt screen with a toast. (2) A recurring debt payment in the bank that no account explains is shown on the
// Debt screen in neutral words (a loan or a card cannot be told apart), with the button to Upload and a way to say it is not a debt payment. Gemini is stubbed.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const PAGE = { lender: "HDFC Bank", loanType: "PLOT PURCHASE LOAN", loanAccountNumber: null, borrowers: ["MRS. AGRAWAL ANKITA"], asOfDate: "30-SEP-2026",
    loanAmount: 15955853, outstandingPrincipal: null, principalRecovered: 2587255, interestRecovered: 5590662, currentRatePercent: 7.65, rateAsOfSummaryPercent: 7.4, aprPercent: 7.97, rateType: "floating",
    emiAmount: 157269, nextEmiAmount: 157269, nextEmiDueDate: "05-JAN-2027", preEmiDue: 0, originalTermMonths: 180, remainingMonths: 120, endDate: "30-SEP-2036", firstDisbursementDate: "30-DEC-2021", firstEmiDate: "01-JAN-2022" };
  const today = new Date().toISOString().slice(0, 10);
  const bank = { id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 50000 }] };
  const loan = { id: "accL", institution: "HDFC Bank", nickname: "Plot loan", type: "debt", loanType: "PLOT PURCHASE LOAN" };
  const base = { rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const f = path.join(os.tmpdir(), "loan-summary.pdf"); fs.writeFileSync(f, "%PDF-1.4\n%fake\n");
  const nav = require("./home-nav.cjs");
  async function open(seed) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1600 } }); const p = await ctx.newPage(); nav.install(p); let reads = 0;
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const sent = route.request().postData() || "";
      const out = /loan account summary: a lender's page/.test(sent) ? (++reads === 1 ? PAGE : { ...PAGE, asOfDate: "31-OCT-2026" }) : { documentCategory: "loan_account_summary", confidence: "high", institution: "HDFC Bank" };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
    });
    await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, seed);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click("text=Finish later", { timeout: 1500 }).catch(() => {});
    return { p, ctx, text: () => p.evaluate(() => document.body.innerText) };
  }

  /* ---- 1. a loan's "Add or update documents": Upload pointed at the loan, then back to the Debt screen ---- */
  {
    const { p, ctx, text } = await open({ ...base, accounts: [bank, loan], transactions: [] });
    // a first summary through the Upload screen, so the loan has a card
    await nav.addLoanDoc(p, f); await p.waitForTimeout(2000);
    ok("on first use nothing is preselected (no loan was named), the person picks", (await p.inputValue('[data-testid="loan-summary-pick"]')) === "");
    await p.selectOption('[data-testid="loan-summary-pick"]', "accL"); await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1300);
    ok("added from Upload directly, the person stays on Upload (they did not come from anywhere)", !!(await p.$('[data-testid="loan-summary-saved"]')));
    await p.click('[data-testid="loan-summary-saved"] button').catch(() => {}); await p.waitForTimeout(300);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(600);
    ok("the loan card has one button for documents", await p.isVisible('[data-testid="loan-add-docs-accL"]') && !(await p.$('[data-testid="loan-summary-ask"]')) && !(await p.$('[data-testid="loan-statement-ask"]')));
    await p.click('[data-testid="loan-add-docs-accL"]'); await p.waitForTimeout(600);
    ok("it opens the one Upload screen", !!(await p.$('.bw-dropzone input[type=file]')));
    await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2200);
    ok("the file is identified as a loan summary and the loan the person came for is already chosen", await p.isVisible('[data-testid="loan-summary-pick"]') && (await p.inputValue('[data-testid="loan-summary-pick"]')) === "accL");
    ok("no note about a different kind: it is what they came for", !(await p.$('[data-testid="upload-kind-note"]')));
    await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1500);
    const t = await text();
    ok("after confirming the person is back on the Debt screen, where they started", /Total still owed/i.test(t) && !!(await p.$('[data-testid="loan-add-docs-accL"]')) && !(await p.$('.bw-dropzone input[type=file]')), t.slice(0, 200));
    ok("the Debt card shows the summary now on file", /Loan summary of 31 Oct 2026/.test(await p.textContent('[data-testid="loan-chip-summary-accL"]').catch(() => "")));
    ok("a toast says what was saved", /Saved for Plot loan/.test(t), t.slice(0, 300));
    await ctx.close();
  }

  /* ---- 2. a recurring debit classified as a debt payment but linked to no account: seen, neutral, nothing assumed ---- */
  const dp = (id, date) => ({ id, date, description: "NACH DEBIT XYZ FINANCE " + id, amount: 40000, accountId: "accB", direction: "debit", purpose: "Personal", importBatchId: "b1", merchant: "XYZ FINANCE",
    category: "Transfer", subCategory: "Debt Payment", frequencyClass: "Recurring", frequency: "Monthly" });
  {
    const { p, ctx, text } = await open({ ...base, accounts: [bank], transactions: [dp("d1", "2026-07-05"), dp("d2", "2026-08-05"), dp("d3", "2026-09-05"), dp("d4", "2026-10-05")] });
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(700);
    const seen = await p.$('[data-testid="debt-seen"]');
    ok("the Debt screen shows what the bank shows: a debt payment with nothing behind it", !!seen);
    const st = seen ? await seen.innerText() : "";
    ok("it says the amount and the day in plain words and does not claim it is a loan", /Rs 40,000|₹40,000/.test(st) && /5th/.test(st) && !/loan EMI\b.*is/.test(st) && /card/.test(st.toLowerCase()), st);
    ok("it offers the document and a way to say it is not a debt payment", !!(await p.$('[data-testid^="debt-seen-add-"]')) && !!(await p.$('[data-testid^="debt-seen-dismiss-"]')));
    await p.click('[data-testid^="debt-seen-add-"]'); await p.waitForTimeout(600);
    ok("the button opens the Upload screen", !!(await p.$('.bw-dropzone input[type=file]')));
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await p.click('[data-testid^="debt-seen-dismiss-"]'); await p.waitForTimeout(600);
    ok("'Not a debt payment' removes the entry", !(await p.$('[data-testid="debt-seen"]')));
    await ctx.close();
  }


  /* ---- 2b. one classified debt payment is enough to raise the entry (the person, 10 Dec) ---- */
  {
    const { p, ctx } = await open({ ...base, accounts: [bank], transactions: [dp("d1", "2026-10-05")] });
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(700);
    const st = (await p.$('[data-testid="debt-seen"]')) ? await (await p.$('[data-testid="debt-seen"]')).innerText() : "";
    ok("a single classified debit raises the entry, says it is the only payment seen, and claims no monthly pattern", /only payment seen so far/.test(st) && !/each month/.test(st), st);
    await ctx.close();
  }
  /* ---- 3. first run: a loan summary given at the very start is not refused; it is handed to the Upload screen ---- */
  {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const sent = route.request().postData() || "";
      const out = /loan account summary: a lender's page/.test(sent) ? PAGE : { documentCategory: "loan_account_summary", confidence: "high", institution: "HDFC Bank" };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
    });
    await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) };
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); });
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(900);
    await p.click('button:has-text("Start")');
    const c = p.waitForEvent("filechooser"); await p.click('button:has-text("Choose a file")'); (await c).setFiles(f); await p.waitForTimeout(3500);
    const t = await p.evaluate(() => document.body.innerText);
    ok("a loan summary at first run is not turned away, and the old 'share it on the Debt screen' line is gone", !/Share it on the Debt screen/i.test(t), t.slice(0, 300));
    ok("it lands on the Upload screen's loan summary review", await p.isVisible('[data-testid="loan-summary-pick"]') || await p.isVisible('[data-testid="loan-summary-row-emi"]'), t.slice(0, 300));
    await ctx.close();
  }

  /* ---- 4. the review step offers to link the bank debits that match the printed EMI: on by default and said in words; leaving it off links nothing; earlier ones are noted quietly in Debt Control ---- */
  const emiDeb = (id, date) => ({ id, date, description: "NACH DEBIT HDFC LTD " + id, amount: 157269, accountId: "accB", direction: "debit", purpose: "Personal", importBatchId: "b1", merchant: "HDFC LTD",
    category: "Transfer", subCategory: "Debt Payment", frequencyClass: "Recurring", frequency: "Monthly" });
  const emis = [emiDeb("e1", "2026-03-05"), emiDeb("e2", "2026-07-05"), emiDeb("e3", "2026-08-05"), emiDeb("e4", "2026-09-05"), emiDeb("e5", "2026-10-05"), { ...emiDeb("o1", "2026-10-09"), amount: 12000 }];
  const appData = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  {
    const { p, ctx } = await open({ ...base, accounts: [bank], transactions: emis });
    await nav.addLoanDoc(p, f); await p.waitForTimeout(2200);
    const offer = await p.$('[data-testid="loan-summary-linkoffer"]');
    const ot = offer ? await offer.innerText() : "";
    ok("the review offers to link the 5 debits of about the printed EMI, with the span and the reason, and not the other amount", /Link the 5 bank debits of about ₹1,57,269 \(5 Mar 2026 to 5 Oct 2026\)/.test(ot) && /classified as debt payments but linked to nothing/.test(ot) && /Untick to leave them/.test(ot), ot);
    ok("the offer is on by default", await p.isChecked('[data-testid="loan-summary-linkoffer-on"]'));
    await p.selectOption('[data-testid="loan-summary-pick"]', "__new__");
    await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1500);
    const d = await appData(p), L = (d.accounts.find((a) => a.type === "debt") || {}).id;
    const linked = d.transactions.filter((t) => t.linkedAccountId === L).map((t) => t.id).sort();
    ok("confirming links exactly those 5 debits to the new loan and no other", L && JSON.stringify(linked) === JSON.stringify(["e1", "e2", "e3", "e4", "e5"]) && !d.transactions.find((t) => t.id === "o1").linkedAccountId, linked);
    ok("the saved message says how many were linked", /5 bank debits of about ₹1,57,269 are now linked to this loan/.test(await p.textContent('[data-testid="loan-summary-saved"]')));
    await p.click('[data-testid="loan-summary-saved"] button').catch(() => {});
    const tap = async (sel) => { await p.evaluate((q) => { const e = document.querySelector(q); if (e) e.click(); }, sel); await p.waitForTimeout(500); };
    await tap('[data-testid="primary-nav"] button:nth-child(2)'); if (!(await p.$('[data-testid="yourdata-tiles"]'))) await tap('[data-testid="explore-yourdata"]'); await tap('[data-testid="explore-review"]'); await p.waitForTimeout(500);
    await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /Open the full Review table instead/.test(x.innerText)); if (b) b.click(); }); await p.waitForTimeout(600);
    await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /Debt Control/.test(x.innerText)); if (b) b.click(); }); await p.waitForTimeout(800);
    const bt = await p.textContent('[data-testid^="debtctl-recon-before-"]').catch(() => "");
    ok("Debt Control notes the debits from before the summary quietly: how many, how much, and that nothing is wrong", /earlier debits are linked to this loan/.test(bt) && /before the loan summary/.test(bt) && /Nothing is wrong with them/.test(bt), bt);
    ok("and does not list them as debits that fit no month", !(await p.$('[data-testid^="debtctl-recon-extras-"]')) || !/5 Mar 2026|5 Jul 2026/.test(await p.textContent('[data-testid^="debtctl-recon-extras-"]')));
    await ctx.close();
  }
  {
    const { p, ctx } = await open({ ...base, accounts: [bank], transactions: emis });
    await nav.addLoanDoc(p, f); await p.waitForTimeout(2200);
    await p.click('[data-testid="loan-summary-linkoffer-on"]');
    await p.selectOption('[data-testid="loan-summary-pick"]', "__new__"); await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1500);
    const d = await appData(p);
    ok("with the offer unticked nothing is linked", d.transactions.every((t) => !t.linkedAccountId) && !/now linked to this loan/.test(await p.textContent('[data-testid="loan-summary-saved"]')));
    await ctx.close();
  }
  await b.close(); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
