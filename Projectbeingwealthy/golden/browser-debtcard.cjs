// Backlog 750: the Debt screen's loan card (top tiles, key-terms strip, chips, schedule on the card, closed details). Stubbed reader (no live key).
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
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1600 } }); const p = await ctx.newPage(); nav.install(p, { keepClosed: true });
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
  const cur = today.slice(0, 7);
  const inrS = (v) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Math.round(v));
  await session(seedOf([]), () => PAGE1, async ({ p, share, confirm }) => {
    await share(); await confirm();
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(900);

    const top = await body(p);
    ok("top tile: EMIs each month is the loan's EMI", new RegExp("EMIs each month\\s*" + inrS(157269), "i").test(top), (top.match(/EMIs each month[^\n]*\n[^\n]*/i) || ["none"])[0]);
    ok("top tile: debt-free by is the plan's last EMI, in plain words", new RegExp("Debt-free by\\s*" + plain(planAll.endPeriod), "i").test(top), (top.match(/Debt-free by[^\n]*\n[^\n]*/i) || ["none"])[0]);

    const terms = await t(p, "loan-terms-accL").innerText();
    ok("key terms: loan amount, rate, EMI, due day, EMIs left, last EMI, all six", ["Loan amount", "Interest rate", "EMI", "Due day", "EMIs left", "Last EMI"].every((x) => new RegExp(x, "i").test(terms)), terms);
    ok("key terms: values are the summary's own, in plain words", terms.includes(inrS(15955853)) && /7\.4% a year/.test(terms) && terms.includes(inrS(157269)) && /5th of each month/.test(terms) && terms.includes(plain(planAll.endPeriod)), terms);
    const tag = async (k) => (await t(p, "loan-term-" + k).innerText()).toLowerCase();
    ok("key terms: printed ones say printed, worked-out ones say worked out", /printed/.test(await tag("loanAmount")) && /printed/.test(await tag("rate")) && /printed/.test(await tag("emi")) && /printed/.test(await tag("dueDay")) && /worked out/.test(await tag("emisLeft")) && /worked out/.test(await tag("lastEmi")), [await tag("emisLeft"), await tag("lastEmi")]);
    const left = Number((await t(p, "loan-term-emisLeft").innerText()).match(/\d+/)[0]);
    ok("EMIs left counts the months not yet paid", left >= planAll.rows.filter((r) => r.period > cur).length && left <= planAll.rows.filter((r) => r.period >= cur).length, [left]);

    const rows = p.locator('[data-testid="loancard-row"]');
    const n = await rows.count();
    ok("the schedule is on the card: at most nine rows (three behind, six ahead)", n > 0 && n <= 9, n);
    const sts = await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-status")));
    ok("six rows from the next unpaid EMI on, taken from the plan beyond next month", sts.filter((x) => x === "due" || x === "future" || x === "to confirm").length === 6, sts);
    ok("rows run in order: months already due first, then upcoming", sts.indexOf("future") === -1 || sts.slice(sts.indexOf("future")).every((x) => x === "future"), sts);
    const sched = await t(p, "loan-card-schedule-accL").innerText();
    ok("the schedule has EMI, principal, interest and balance after", /EMI/.test(sched) && /Principal/.test(sched) && /Interest/.test(sched) && /Balance after/.test(sched), sched.slice(0, 200));
    ok("dates carry the year ('5 Jan 2027'), on the rows and under Next EMI", /\b\d{1,2} [A-Z][a-z]{2} 20\d\d\b/.test(sched) && /\b\d{1,2} [A-Z][a-z]{2} 20\d\d\b/.test(top.match(/Next EMI[^\n]*\n[^\n]*\n[^\n]*/i)[0]), [sched.slice(0, 120), (top.match(/Next EMI[^\n]*\n[^\n]*\n[^\n]*/i) || ["none"])[0]]);
    ok("it says principal, interest and balance are worked out", /worked out from your lender's summary/.test(await txt(p, "loan-card-schedule-note-accL")));

    const card = await p.evaluate(() => { const c = document.querySelector('[data-testid="loan-terms-accL"]').closest("div[style*='border']"); const how = c.querySelector('[data-testid="loan-how-accL"]'), full = c.querySelector('[data-testid="loan-full-accL"]'); return { how: how && how.open, full: full && full.open }; });
    ok("'How this was worked out' and 'Full schedule' are closed until asked for", card.how === false && card.full === false, card);
    ok("no month is written as 2026-12 on the card above them", !/\b20\d\d-\d\d\b/.test(await p.evaluate(() => { const c = document.querySelector('[data-testid="loan-terms-accL"]').closest("div[style*='border']").cloneNode(true); c.querySelectorAll("details").forEach((d) => d.remove()); return c.innerText; })), "an ISO month is showing");

    await p.click('[data-testid="loan-how-accL"] summary'); await p.waitForTimeout(300);
    ok("opening it shows where the figures come from and the interest basis", /From the lender's loan account summary/.test(await txt(p, "loan-anchor-line-accL")) && /Assumed, not read from your documents/.test(await txt(p, "loan-basis-accL")));
    await p.click('[data-testid="loan-full-accL"] summary'); await p.waitForTimeout(300);
    ok("opening the full schedule shows its own button, and the whole plan opens from it", (await t(p, "loan-fullschedule-toggle").isVisible()));
    await t(p, "loan-fullschedule-toggle").click(); await p.waitForTimeout(400);
    ok("the full schedule has every month", (await t(p, "loan-fullschedule-row").count()) === planAll.rows.length);
  });

  await b.close(); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
