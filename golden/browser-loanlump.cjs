// V5.5 second pass, step 6a (backlog 704): the lump-sum card. A bank debit linked to a loan with an anchor that is not an EMI asks "Is this a part-payment of this loan?" on
// Home. Yes records a PENDING adjustment (the debit carries its id) and, since 731 (8 Dec), it applies PROVISIONALLY: the outstanding, the interest after it and net worth follow it, and the screens say so; (older wording: the outstanding and net worth did not
// move. No marks it answered. Nothing is saved before the answer. The summary is read by a stubbed reader (no live key); names and amounts as on the lender's page of 5 Dec.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const PAGE = {
    lender: "HDFC Bank", loanType: "PLOT PURCHASE LOAN", loanAccountNumber: null, borrowers: ["MRS. AGRAWAL ANKITA"], asOfDate: "30-SEP-2026",
    loanAmount: 15955853, outstandingPrincipal: 13368598, principalRecovered: 2587255, interestRecovered: 5590662,
    currentRatePercent: 7.65, rateAsOfSummaryPercent: 7.4, aprPercent: 7.97, rateType: "floating",
    emiAmount: 157269, nextEmiAmount: 157269, nextEmiDueDate: "05-JAN-2027", preEmiDue: 0,
    originalTermMonths: 180, remainingMonths: 120, endDate: "30-SEP-2036", firstDisbursementDate: "30-DEC-2021", firstEmiDate: "01-JAN-2022",
  };
  const today = new Date().toISOString().slice(0, 10);
  const names = { emi1: "ACH D- HDFC LTD-EMI", emi2: "ACH D- HDFC LTD-EMI", lump: "NEFT PRE-CLOSURE PART PAYMENT", old: "CHEQUE 004512 LOAN" };
  const row = (id, date, amt, extra) => ({ id, date, description: names[id], merchant: names[id], amount: amt, accountId: "accB", direction: "debit", purpose: "Personal", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "accL", frequencyClass: "Recurring", ...(extra || {}) });
  const txns = [row("emi1", "2026-10-05", 157269, { emiPeriod: "2026-10" }), row("lump", "2026-10-20", 500000, { frequencyClass: "One-Time" }), row("emi2", "2026-11-05", 157269, { emiPeriod: "2026-11" }), row("old", "2026-08-12", 300000, { frequencyClass: "One-Time" })];
  const seed = { accounts: [
      { id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 900000 }] },
      { id: "accL", institution: "HDFC Bank", nickname: "Plot loan", type: "debt", loanType: "PLOT PURCHASE LOAN" },
    ], transactions: txns, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const f = path.join(os.tmpdir(), "loan-summary.pdf"); fs.writeFileSync(f, "%PDF-1.4\n%fake\n");
  const t = (p, id) => p.locator('[data-testid="' + id + '"]');
  const txt = (p, id) => t(p, id).first().innerText({ timeout: 1500 }).catch(() => "");

  async function session(steps, extraSeed) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1400 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const sent = route.request().postData() || ""; const out = /loan account summary: a lender's page/.test(sent) ? PAGE : { documentCategory: "loan_account_summary", confidence: "high", institution: "HDFC Bank" };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
    });
    await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, { ...seed, ...(extraSeed || {}) });
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
    const idb = (key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) return res(null); const g = d.transaction("collections").objectStore("collections").get(k); g.onsuccess = () => res(g.result === undefined ? null : g.result); g.onerror = () => res(null); }; }), key);
    const anchorIt = async () => { await p.click('button:has-text("Debt")'); await p.waitForTimeout(500); await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500); await p.selectOption('[data-testid="loan-summary-pick"]', "accL"); await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1200); await p.click('button:has-text("Debt")'); await p.waitForTimeout(500); };
    const home = async () => { await p.click('button:has-text("Home")'); await p.waitForTimeout(800); await nav.openPane(p, "act"); await p.waitForTimeout(500); };
    const events = async () => { await p.waitForTimeout(1200); return Object.values((await idb("events")) || {}); };
    const r = await steps({ p, idb, anchorIt, home, events }); await ctx.close(); return r;
  }
  const body = (p) => p.evaluate(() => document.body.innerText);
  // the book's loan payments look like one merchant to the combine check, so a second card can follow; leave it for Home
  const owed = async (p) => { const m = (await body(p)).match(/Total still owed\s*(₹[\d,]+)/i); return m ? m[1] : null; };
  const closeDeck = async (p) => { await p.click('button:has-text("Finish later")', { timeout: 2000 }).catch(() => {}); await p.waitForTimeout(500); };

  await session(async ({ p, idb, anchorIt, home, events }) => {
    await home();
    ok("with no anchor the loan is not asked about lump sums", (await txt(p, "home-loanlump")) === "");
    await anchorIt();
    const owedBefore = await owed(p);
    await home();
    ok("Home says one loan has a payment that is not an EMI", /^1 loan with a payment that is not an EMI/.test(await txt(p, "home-loanlump")), await txt(p, "home-loanlump"));
    await t(p, "home-loanlump").locator("button").click(); await p.waitForTimeout(900);
    ok("the card asks whether it is a part-payment of the loan", (await txt(p, "loanlump-ask")) === "Is this a part-payment of your Plot loan?", await txt(p, "loanlump-ask"));
    const rows = await txt(p, "loanlump-rows");
    ok("only the one-time 5,00,000 after the anchor is listed: not the EMIs, not the debit before the anchor", /5,00,000/.test(rows) && !/1,57,269/.test(rows) && !/3,00,000/.test(rows), rows);
    ok("it says what Yes does: counted provisionally, the balance and interest after it follow, net worth follows, a newer summary settles it", /provisionally/.test(await txt(p, "loanlump-why")) && /lower balance at the last known rate/.test(await txt(p, "loanlump-why")) && /net worth follows/.test(await txt(p, "loanlump-why")) && /newer loan summary/.test(await txt(p, "loanlump-why")), await txt(p, "loanlump-why"));
    ok("nothing is saved before the answer: no adjustment, no id on the debit", Object.keys((await idb("loanAdjustments")) || {}).length === 0 && !(await events()).some((e) => e.adjustmentId));
    await t(p, "loanlump-yes").click(); await p.waitForTimeout(1200); await closeDeck(p);
    const adj = Object.values((await idb("loanAdjustments")) || {});
    ok("Yes records one pending prepayment from the bank debit, on its date and for its amount", adj.length === 1 && adj[0].state === "pending" && adj[0].kind === "prepayment" && adj[0].source === "bankDebit" && adj[0].amount === 500000 && adj[0].effectiveDate === "2026-10-20" && adj[0].sourceRef === "lump", adj);
    const ev = await events();
    ok("the debit carries the adjustment's id; the other rows are untouched", ev.find((e) => e.id === "lump").adjustmentId === adj[0].id && ev.filter((e) => e.adjustmentId).length === 1);
    await home();
    ok("Home does not ask again", (await txt(p, "home-loanlump")) === "");
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(700);
    const dt = await body(p);
    ok("the Debt screen says it is counted provisionally, what it moves, and that a newer loan summary replaces it", /Provisional: counted because you confirmed it/.test(dt) && /₹5,00,000 paid on 20 Oct 2026, as a part-payment/.test(dt) && /worked out at the last known rate/.test(dt) && /Your lender's next loan summary replaces this/.test(dt), (dt.match(/Provisional:[^\n]*/) || ["none"])[0]);
    const owedAfter = await owed(p);
    const num = (x) => Number(String(x).replace(/[^0-9]/g, ""));
    ok("the outstanding on the Debt screen is now lower by about the part-payment (provisional)", !!owedBefore && !!owedAfter && num(owedBefore) - num(owedAfter) > 450000 && num(owedBefore) - num(owedAfter) < 600000, [owedBefore, owedAfter]);
    await p.click('button:has-text("Net Worth")').catch(() => {}); await p.waitForTimeout(800);
    const nw = await body(p);
    ok("Net worth's own figure carries the lower outstanding", new RegExp("Loans outstanding\\s*" + String(owedAfter).replace(/[₹]/g, "₹")).test(nw) || nw.includes(owedAfter), [owedAfter, (nw.match(/Loans outstanding[^\n]*/) || ["none"])[0]]);
    ok("Net worth follows it and says so: provisional, which payment, and that a newer loan summary replaces it", /Provisional: the loan figures above include ₹5,00,000 paid toward Plot loan on 20 Oct 2026 \(a part-payment\), which you confirmed/.test(nw) && /A newer loan summary replaces it/.test(nw) && !/Not counted above yet/.test(nw), (nw.match(/Provisional:[^\n]*/) || ["none"])[0]);
    // 738: Undo takes it back
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(700);
    const undoBtn = p.locator('[data-testid^="loan-provisional-undo-"]');
    ok("the Debt screen offers Undo beside the provisional part-payment", (await undoBtn.count()) === 1);
    await undoBtn.first().click(); await p.waitForTimeout(1200);
    ok("Undo removes the adjustment and the id on the debit, and marks the debit answered", Object.keys((await idb("loanAdjustments")) || {}).length === 0 && (await events()).find((e) => e.id === "lump").adjustmentDeclined === true && !(await events()).some((e) => e.adjustmentId));
    const dt2 = await body(p);
    ok("the provisional line is gone and the outstanding is back to the summary's figure", !/Provisional: counted/.test(dt2) && (await owed(p)) === owedBefore, [owedBefore, await owed(p)]);
    await home(); ok("Home does not ask about it again", (await txt(p, "home-loanlump")) === "");
  });

  await session(async ({ p, idb, anchorIt, home, events }) => {
    await anchorIt(); await home(); await t(p, "home-loanlump").locator("button").click(); await p.waitForTimeout(900);
    await t(p, "loanlump-no").click(); await p.waitForTimeout(1000); await closeDeck(p);
    ok("No records no adjustment", Object.keys((await idb("loanAdjustments")) || {}).length === 0);
    ok("it marks the debit answered so it is not asked again", (await events()).find((e) => e.id === "lump").adjustmentDeclined === true);
    await home(); ok("Home does not ask again", (await txt(p, "home-loanlump")) === "");
  });

  await session(async ({ p, idb, anchorIt, home, events }) => {
    await anchorIt(); await home(); await t(p, "home-loanlump").locator("button").click(); await p.waitForTimeout(900);
    await t(p, "loanlump-later").click(); await p.waitForTimeout(900); await closeDeck(p);
    ok("Not now writes nothing", Object.keys((await idb("loanAdjustments")) || {}).length === 0 && !(await events()).some((e) => e.adjustmentId || e.adjustmentDeclined));
    await home(); ok("and Home keeps asking", /^1 loan/.test(await txt(p, "home-loanlump")));
  });

  // ---- 731 step 5: a debit on an EMI's due date that is larger than the EMI (the summary prints 5 Jan 2027 next, so rows are due on the 5th)
  const big = [row("emi1", "2026-10-05", 157269, { emiPeriod: "2026-10" }), row("emi2", "2026-11-05", 157269, { emiPeriod: "2026-11" }), row("big", "2026-12-05", 200000)];
  names.big = "ACH D- HDFC LTD-EMI";
  await session(async ({ p, idb, anchorIt, home, events }) => {
    await anchorIt(); await p.click('button:has-text("Debt")'); await p.waitForTimeout(500); const owedBefore = await owed(p); await home();
    await t(p, "home-loanlump").locator("button").click(); await p.waitForTimeout(900);
    ok("a debit on the due date that is more than the EMI asks EMI plus a part-payment or a changed EMI", (await txt(p, "loanlump-ask")) === "Is this your Plot loan EMI plus a part-payment, or a changed EMI?" && /42,731 more/.test(await txt(p, "loanlump-rows")), [await txt(p, "loanlump-ask"), await txt(p, "loanlump-rows")]);
    ok("it offers the two readings and Neither, and says Yes is provisional and a changed EMI is cash only", (await t(p, "loanlump-yes").innerText()) === "EMI plus a part-payment" && (await t(p, "loanlump-changed").innerText()) === "A changed EMI" && /provisionally/.test(await txt(p, "loanlump-why")) && /cash only/.test(await txt(p, "loanlump-why")));
    await t(p, "loanlump-yes").click(); await p.waitForTimeout(1200); await closeDeck(p);
    const adj = Object.values((await idb("loanAdjustments")) || []); const ev = await events();
    ok("the extra 42,731 is the part-payment, the debit is tied to December", adj.length === 1 && adj[0].amount === 42731 && adj[0].effectiveDate === "2026-12-05" && ev.find((e) => e.id === "big").emiPeriod === "2026-12" && ev.find((e) => e.id === "big").adjustmentId === adj[0].id, [adj, ev.find((e) => e.id === "big")]);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(700);
    ok("the Debt screen counts it provisionally", /₹42,731 paid on 5 Dec 2026, as a part-payment/.test(await body(p)), (await body(p)).match(/Provisional:[^\n]*/));
  }, { transactions: big.concat([]) });
  await session(async ({ p, idb, anchorIt, home, events }) => {
    await anchorIt(); await home(); await t(p, "home-loanlump").locator("button").click(); await p.waitForTimeout(900);
    await t(p, "loanlump-changed").click(); await p.waitForTimeout(1200); await closeDeck(p);
    const ev = await events();
    ok("a changed EMI ties the debit to December and writes no adjustment", ev.find((e) => e.id === "big").emiPeriod === "2026-12" && !ev.find((e) => e.id === "big").adjustmentId && Object.keys((await idb("loanAdjustments")) || {}).length === 0);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(700); const dt = await body(p);
    ok("the Debt screen says the last EMI debit was 2,00,000, not the summary's 1,57,269, keeps the plan's EMI, shows the difference as cash only, and asks for a newer loan summary", /Your last EMI debit was ₹2,00,000, not the ₹1,57,269 your loan summary shows/.test(dt) && /cash only/.test(dt) && /share a newer loan summary/.test(dt) && !/Provisional:/.test(dt), (dt.match(/Your last EMI debit[^\n]*/) || ["none"])[0]);
  }, { transactions: big.concat([]) });
  // 740: a credit from the lender, confirmed as an additional disbursement, applies provisionally; Undo takes it back
  const credit = [txns[0], txns[2], { ...row("lend", "2026-11-12", 400000, { frequencyClass: "One-Time" }), direction: "credit", description: "NEFT HDFC LTD DISBURSEMENT", merchant: "NEFT HDFC LTD DISBURSEMENT" }];
  await session(async ({ p, idb, anchorIt, home, events }) => {
    await anchorIt(); const owedBefore = await owed(p);
    await home(); await t(p, "home-loanlump").locator("button").click(); await p.waitForTimeout(900);
    ok("the card asks whether it is an additional disbursement and says Yes is provisional", /Is this an additional disbursement on your Plot loan\?/.test(await txt(p, "loanlump-ask")) && /provisionally/.test(await txt(p, "loanlump-why")), [await txt(p, "loanlump-ask"), await txt(p, "loanlump-why")]);
    await t(p, "loanlump-yes").click(); await p.waitForTimeout(1200); await closeDeck(p);
    const adj = Object.values((await idb("loanAdjustments")) || {});
    ok("Yes records a pending disbursement from the bank credit", adj.length === 1 && adj[0].kind === "disbursement" && adj[0].state === "pending" && adj[0].source === "bankCredit" && adj[0].amount === 400000, adj);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(700);
    const dt = await body(p), owedAfter = await owed(p), num = (x) => Number(String(x).replace(/[^0-9]/g, ""));
    ok("the Debt screen says it is counted provisionally as an additional disbursement, and the outstanding is higher by about that amount", /₹4,00,000 received from the lender on 12 Nov 2026, as an additional disbursement/.test(dt) && num(owedAfter) - num(owedBefore) > 350000 && num(owedAfter) - num(owedBefore) < 450000, [owedBefore, owedAfter, (dt.match(/Provisional:[^\n]*/) || ["none"])[0]]);
    await p.click('button:has-text("Net Worth")').catch(() => {}); await p.waitForTimeout(800);
    ok("Net worth follows it and says so", /received from the lender on Plot loan on 12 Nov 2026 \(an additional disbursement\), which you confirmed/.test(await body(p)), ((await body(p)).match(/Provisional:[^\n]*/) || ["none"])[0]);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(700);
    await p.locator('[data-testid^="loan-provisional-undo-"]').first().click(); await p.waitForTimeout(1200);
    ok("Undo removes it and the outstanding returns to the summary's figure", Object.keys((await idb("loanAdjustments")) || {}).length === 0 && (await owed(p)) === owedBefore, [owedBefore, await owed(p)]);
  }, { transactions: credit });
  await session(async ({ p, idb, anchorIt, home, events }) => {
    await anchorIt(); await home(); await t(p, "home-loanlump").locator("button").click(); await p.waitForTimeout(900);
    ok("a debit of 90 percent or more of the outstanding asks whether the loan is closing", /closing payment of your Plot loan/.test(await txt(p, "loanlump-ask")), await txt(p, "loanlump-ask"));
    await t(p, "loanlump-yes").click(); await p.waitForTimeout(1200); await closeDeck(p);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(700);
    const o = await owed(p); ok("the balance falls to about nothing, provisionally", !!o && Number(o.replace(/[^0-9]/g, "")) < 400000 && /₹1,30,00,000 paid on [^\n]*as a part-payment/.test(await body(p)), [o, (await body(p)).match(/Provisional:[^\n]*/)]);
  }, { transactions: [row("emi1", "2026-10-05", 157269, { emiPeriod: "2026-10" }), row("emi2", "2026-11-05", 157269, { emiPeriod: "2026-11" }), row("big", "2026-12-02", 13000000, { frequencyClass: "One-Time" })] });
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
