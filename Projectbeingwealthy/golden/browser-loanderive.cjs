// Backlog 719 narrowed by 731 step 1: arithmetic only. A missing EMI line is taken from the printed next EMI amount; a missing rate, EMI or outstanding is never solved by formula, the figure is named and the document asked for. Stubbed reader (no live key).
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

  // A. the EMI line is missing but the page prints the next EMI amount: the EMI is taken from it, marked as worked out, and once confirmed the schedule is there
  await session(seedOf([]), () => ({ ...PAGE1, emiAmount: null }), async ({ p, share, confirm }) => {
    await share();
    ok("the review row for the EMI is tagged as worked out", /Worked out/.test(await txt(p, "loan-summary-row-emi")), await txt(p, "loan-summary-row-emi"));
    ok("it shows the next EMI amount as the EMI", (await txt(p, "loan-summary-value-emi")).replace(/[^0-9]/g, "") === "157269", await txt(p, "loan-summary-value-emi"));
    ok("a note says the page does not print the EMI line and that it was taken from the next EMI amount", /does not print the EMI line/.test(await txt(p, "loan-summary-notes")) && /next EMI amount/.test(await txt(p, "loan-summary-notes")), await txt(p, "loan-summary-notes"));
    ok("it can be confirmed, and no document is asked for", (await t(p, "loan-summary-confirm").count()) === 1 && (await t(p, "loan-summary-cannot").count()) === 0);
    await confirm();
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(900);
    ok("the Debt screen anchor line says confirmed by you", /confirmed by you/.test(await txt(p, "loan-anchor-line-accL")), await txt(p, "loan-anchor-line-accL"));
    await t(p, "loan-fullschedule-toggle").click(); await p.waitForTimeout(500);
    ok("the full schedule works from that EMI", (await t(p, "loan-fullschedule-row").count()) > 100 && /1,57,269/.test(await t(p, "loan-fullschedule-row").first().innerText()), await t(p, "loan-fullschedule-row").first().innerText());
  });
  // B. the EMI is missing everywhere (731 step 1: never solved by formula): the figure is named, the reason is given and the document is asked for
  await session(seedOf([]), () => ({ ...PAGE1, emiAmount: null, nextEmiAmount: null }), async ({ p }) => {
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500); await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    const cannot = await txt(p, "loan-summary-cannot");
    ok("it says it cannot be used and names the missing EMI", /cannot be used/.test(cannot) && /EMI is not printed/.test(cannot), cannot);
    ok("it says it does not work the figure out from the others, and why", /do not work it out from the other figures/.test(cannot) && /looks exact and is not/.test(cannot), cannot);
    ok("it names the document and the figure it must print", /Please share the lender's loan account summary page that prints the emi/i.test(cannot), cannot);
    ok("there is nothing to confirm", (await t(p, "loan-summary-confirm").count()) === 0);
  });
  // C. the rate is missing: a rate is never solved from the other figures, the document is asked for
  await session(seedOf([]), () => ({ ...PAGE1, rateAsOfSummaryPercent: null, currentRatePercent: null }), async ({ p }) => {
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500); await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    const cannot = await txt(p, "loan-summary-cannot");
    ok("the interest rate is named as not printed and not worked out", /interest rate is not printed/.test(cannot) && /do not work it out/.test(cannot), cannot);
    ok("nothing is offered to confirm", (await t(p, "loan-summary-confirm").count()) === 0);
  });
  // D. two terms missing (EMI and rate): the reason is given and the summary page is asked for
  await session(seedOf([]), () => ({ ...PAGE1, emiAmount: null, nextEmiAmount: null, rateAsOfSummaryPercent: null, currentRatePercent: null }), async ({ p }) => {
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500); await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    const cannot = await txt(p, "loan-summary-cannot");
    ok("it says it cannot be used and names what is missing", /cannot be used/.test(cannot) && /EMI/.test(cannot) && /interest rate/i.test(cannot), cannot);
    ok("it says why nothing was worked out", /More than one key term is missing/.test(cannot), cannot);
    ok("it asks for the lender's summary page", /Please share/.test(cannot), cannot);
    ok("there is nothing to confirm", (await t(p, "loan-summary-confirm").count()) === 0);
  });

  await b.close(); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
