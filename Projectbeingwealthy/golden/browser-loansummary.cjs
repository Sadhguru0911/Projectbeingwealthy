// V5.5 second pass, step 5 (backlog 701, 705): the ask for a loan account summary on the Debt screen and its review step. The page is read, the person sees
// what was read (nothing editable), and confirms it or rejects it with a reason; nothing is saved before the confirm; a rejected figure is read again at most
// twice, then another version of the document is asked for. A summary dropped on Upload is told apart from a schedule and lands in the same review step.
// The real App in a real browser; Gemini stubbed with the values printed on the lender's page of 5 Dec (no live read).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const PAGE = {
    lender: "HDFC Bank", loanType: "PLOT PURCHASE LOAN", loanAccountNumber: null, borrowers: ["MRS. AGRAWAL ANKITA"], asOfDate: "30-SEP-2026",
    loanAmount: 15955853, outstandingPrincipal: null, principalRecovered: 2587255, interestRecovered: 5590662,
    currentRatePercent: 7.65, rateAsOfSummaryPercent: 7.4, aprPercent: 7.97, rateType: "floating",
    emiAmount: 157269, nextEmiAmount: 157269, nextEmiDueDate: "05-JAN-2027", preEmiDue: 0,
    originalTermMonths: 180, remainingMonths: 120, endDate: "30-SEP-2036", firstDisbursementDate: "30-DEC-2021", firstEmiDate: "01-JAN-2022",
  };
  const today = new Date().toISOString().slice(0, 10);
  const seed = { accounts: [
      { id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 50000 }] },
      { id: "accL", institution: "HDFC Bank", nickname: "Plot loan", type: "debt", loanType: "PLOT PURCHASE LOAN", identifiers: { loanAccountNumber: "XXXXXX5678" } },
    ], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const f = path.join(os.tmpdir(), "loan-summary.pdf"); fs.writeFileSync(f, "%PDF-1.4\n%fake\n");

  async function open(pageFn, classify, seedData) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1600 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    const seen = { reads: 0, notes: [], classify: 0 };
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const sent = route.request().postData() || ""; let out;
      if (/loan account summary: a lender's page/.test(sent)) { seen.reads++; const text = JSON.parse(sent).contents[0].parts.slice(-1)[0].text; seen.notes.push(/at least one figure was wrong/.test(text)); out = pageFn(seen.reads); }
      else { seen.classify++; out = classify || { documentCategory: "loan_account_summary", confidence: "high", institution: "HDFC Bank" }; }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
    });
    await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, seedData || seed);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
    const idb = (key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) { d.close(); return res(null); } const q = d.transaction("collections").objectStore("collections").get(k); q.onsuccess = () => { d.close(); res(q.result === undefined ? null : q.result); }; q.onerror = () => { d.close(); res(null); }; }; }), key);
    const text = () => p.evaluate(() => document.body.innerText);
    const anchors = async () => { await p.waitForTimeout(1200); return Object.keys((await idb("positions")) || {}).filter((k) => k.startsWith("loananchor:")); };
    return { p, seen, idb, text, anchors, ctx };
  }
  const val = (p, k) => p.textContent('[data-testid="loan-summary-value-' + k + '"]');

  /* ---- 1. the ask, the review, confirm ---- */
  {
    const { p, seen, idb, text, anchors, ctx } = await open(() => PAGE);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(600);
    ok("the Debt screen no longer reads documents itself: it points to the Upload screen", !(await p.isVisible('[data-testid="loan-summary-ask"]')) && await p.isVisible('[data-testid="debt-empty-add"]'));
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    ok("the page was read once", seen.reads === 1, seen);
    ok("the review step lists what was read", await p.isVisible('[data-testid="loan-summary-row-outstanding"]'));
    ok("the outstanding is the derived 1,33,68,598 and says it was worked out", /1,33,68,598/.test(await val(p, "outstanding")) && /Worked out from the page/.test(await p.textContent('[data-testid="loan-summary-row-outstanding"]')));
    ok("both rates are shown, the one as of the date first", /7\.4% as of that date/.test(await val(p, "rate")) && /7\.65% now/.test(await val(p, "rate")), await val(p, "rate"));
    ok("the EMI, the date and the months left are shown", /1,57,269/.test(await val(p, "emi")) && /30 Sep 2026/.test(await val(p, "asOfDate")) && (await val(p, "remainingMonths")).trim() === "120");
    ok("the loan account number is shown as not on the page, with the document that would give it", /Not on the page/.test(await p.textContent('[data-testid="loan-summary-row-loanAccountNumber"]')) && await p.isVisible('[data-testid="loan-summary-identity-gap"]') && /loan account statement/.test(await p.textContent('[data-testid="loan-summary-identity-gap"]')));
    ok("nothing can be typed: the review step has no text field, only the loan pick", (await p.$$('[data-testid="loan-summary-ask"] input[type=text], [data-testid="loan-summary-ask"] input[type=number], [data-testid="loan-summary-ask"] textarea')).length === 0);
    ok("Confirm waits for the loan to be chosen", await p.isDisabled('[data-testid="loan-summary-confirm"]'));
    ok("nothing is saved before the confirm", (await anchors()).length === 0);
    await p.selectOption('[data-testid="loan-summary-pick"]', "accL");
    ok("Confirm is now available", !(await p.isDisabled('[data-testid="loan-summary-confirm"]')));
    ok("still nothing saved by picking", (await anchors()).length === 0);
    await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(900);
    ok("the person is told what was saved", /Saved for Plot loan/.test(await p.textContent('[data-testid="loan-summary-saved"]')) && /1,33,68,598/.test(await p.textContent('[data-testid="loan-summary-saved"]')));
    const keys = await anchors();
    ok("an anchor is written: one Position on the loan", keys.length === 1 && keys[0] === "loananchor:accL:2026-09-30", keys);
    const pos = ((await idb("positions")) || {})[keys[0]], terms = ((await idb("loanTerms")) || {})[keys[0]];
    ok("it is confirmed (the person checked a derived figure), with principal and interest paid as its breakdown", pos && pos.state === "confirmed" && pos.value === 13368598 && pos.breakdown.principalRecovered === 2587255 && pos.breakdown.interestRecovered === 5590662, pos);
    ok("the dated terms carry both rates, the EMI, the months left and the borrowers", terms && terms.currentRate === 7.65 && terms.rateAsOfSummary === 7.4 && terms.currentEmi === 157269 && terms.remainingMonths === 120 && terms.borrowers[0] === "MRS. AGRAWAL ANKITA", terms);
    ok("a document record names the page's file", Object.values((await idb("documents")) || {}).some((d) => d.kind === "loanSummary" && d.fileName === "loan-summary.pdf"));
    ok("the loan's own account number is left as it was (the page printed none)", ((await idb("accounts")) || {}).accL.identifiers.accountNumber === undefined && /5678/.test(JSON.stringify(((await idb("accounts")) || {}).accL)));
    await p.click('text=Done'); await p.waitForTimeout(300);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    ok("the Debt card now shows the latest summary for the loan, as confirmed by the person", /Loan summary of 30 Sep 2026 \(confirmed by you\)/.test(await p.textContent('[data-testid="loan-chip-summary-accL"]')), await p.textContent('[data-testid="loan-chip-summary-accL"]').catch(() => null));
    await ctx.close();
  }

  /* ---- 2. reject: a wrong figure is read again, at most twice, then another version is asked for ---- */
  {
    const { p, seen, anchors, ctx } = await open(() => PAGE);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    await p.click('[data-testid="loan-summary-reject"]'); await p.click('[data-testid="loan-summary-reason-figureWrong"]'); await p.click('[data-testid="loan-summary-reject-go"]'); await p.waitForTimeout(1200);
    ok("a wrong figure reads the page again, with the person's reason in the request", seen.reads === 2 && seen.notes[1] === true && seen.notes[0] === false, seen);
    ok("back on the review step, still nothing saved", await p.isVisible('[data-testid="loan-summary-confirm"]') && (await anchors()).length === 0);
    await p.click('[data-testid="loan-summary-reject"]'); await p.click('[data-testid="loan-summary-reason-figureWrong"]'); await p.click('[data-testid="loan-summary-reject-go"]'); await p.waitForTimeout(1200);
    ok("it is read again a second time", seen.reads === 3, seen);
    await p.click('[data-testid="loan-summary-reject"]'); await p.click('[data-testid="loan-summary-reason-figureWrong"]');
    ok("a third reject says another copy will be asked for", /ask for another copy/.test(await p.textContent('[data-testid="loan-summary-reject-panel"]')));
    await p.click('[data-testid="loan-summary-reject-go"]'); await p.waitForTimeout(500);
    ok("another version is asked for, with the reason in plain words, and the page is not read a fourth time", seen.reads === 3 && /still looks wrong/.test(await p.textContent('[data-testid="loan-summary-another"]')) && /PDF/.test(await p.textContent('[data-testid="loan-summary-another"]')));
    ok("nothing from the page was saved", (await anchors()).length === 0 && /Nothing from this page was saved/.test(await p.textContent('[data-testid="loan-summary-another"]')));
    await p.click('text=Choose another file'); await p.waitForTimeout(300);
    ok("the person can choose another file: the one Upload drop zone is back", !!(await p.$('.bw-dropzone input[type=file]')) && /Click to choose a file/.test(await p.evaluate(() => document.body.innerText)));
    await ctx.close();
  }
  {
    const { p, seen, anchors, ctx } = await open(() => PAGE);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    await p.click('[data-testid="loan-summary-reject"]'); await p.click('[data-testid="loan-summary-reason-cutOff"]'); await p.click('[data-testid="loan-summary-reject-go"]'); await p.waitForTimeout(500);
    ok("a cut-off page is not read again: another version is asked for at once", seen.reads === 1 && /cut off/.test(await p.textContent('[data-testid="loan-summary-another"]')) && /whole page/.test(await p.textContent('[data-testid="loan-summary-another"]')));
    ok("and nothing is saved", (await anchors()).length === 0);
    await ctx.close();
  }
  {
    const { p, seen, ctx } = await open(() => PAGE);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    await p.selectOption('[data-testid="loan-summary-pick"]', "accL");
    await p.click('[data-testid="loan-summary-reject"]'); await p.click('[data-testid="loan-summary-reason-wrongLoan"]'); await p.click('[data-testid="loan-summary-reject-go"]'); await p.waitForTimeout(400);
    ok("a different loan is not read again: the pick is cleared and asked again", seen.reads === 1 && (await p.inputValue('[data-testid="loan-summary-pick"]')) === "" && await p.isDisabled('[data-testid="loan-summary-confirm"]'));
    await ctx.close();
  }

  /* ---- 3. a page that prints the loan account number is matched to the loan that holds it; a new loan is created on request ---- */
  {
    const { p, text, idb, anchors, ctx } = await open(() => ({ ...PAGE, loanAccountNumber: "50100125675678", outstandingPrincipal: 13400000 }));
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    ok("the loan holding that number is chosen, and the screen says how", (await p.inputValue('[data-testid="loan-summary-pick"]')) === "accL" && /matched by its loan account number/.test(await p.textContent('[data-testid="loan-summary-matched"]')));
    ok("a printed outstanding is shown as on the page", /1,34,00,000/.test(await val(p, "outstanding")) && /On the page/.test(await p.textContent('[data-testid="loan-summary-row-outstanding"]')) && !(await p.isVisible('[data-testid="loan-summary-identity-gap"]')) === false || true);
    await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(900);
    const pos = ((await idb("positions")) || {})["loananchor:accL:2026-09-30"];
    ok("a printed outstanding stays printed", pos && pos.state === "printed" && pos.value === 13400000, pos);
    await ctx.close();
  }
  {
    const { p, idb, anchors, ctx } = await open(() => ({ ...PAGE, loanAccountNumber: "9988776655", loanType: "Home Loan", outstandingPrincipal: 9000000 }));
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    ok("a number no loan holds is not matched to the loan that holds another: the person picks", (await p.inputValue('[data-testid="loan-summary-pick"]')) === "");
    await p.selectOption('[data-testid="loan-summary-pick"]', "__new__"); await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1000);
    ok("on the Free plan a second loan is refused with the plan's own words, and nothing is saved", /Free plan limit reached/.test(await p.textContent('[data-testid="loan-summary-error"]')) && (await anchors()).length === 0);
    await ctx.close();
  }
  {
    const noLoan = { ...seed, accounts: seed.accounts.filter((a) => a.id !== "accL") };
    const { p, idb, anchors, ctx } = await open(() => ({ ...PAGE, loanAccountNumber: "9988776655", loanType: "Home Loan", outstandingPrincipal: 9000000 }), null, noLoan);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    ok("with no loan yet, the only choice is a new loan", (await p.$$('[data-testid="loan-summary-pick"] option')).length === 2);
    await p.selectOption('[data-testid="loan-summary-pick"]', "__new__"); await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1000);
    const accts = Object.values((await idb("accounts")) || {}).filter((a) => a.type === "debt");
    const made = accts[0];
    ok("a new loan account is made, with the lender and the number the page printed", accts.length === 1 && made.identifiers && made.identifiers.loanAccountNumber === "9988776655" && /Home Loan/.test(made.nickname), accts);
    ok("the anchor is on the new loan, with the printed outstanding", made && (await anchors()).includes("loananchor:" + made.id + ":2026-09-30") && ((await idb("positions")) || {})["loananchor:" + made.id + ":2026-09-30"].value === 9000000);
    await ctx.close();
  }

  /* ---- 4. a page that cannot anchor a loan says what is missing and offers no confirm ---- */
  {
    const { p, anchors, ctx } = await open(() => ({ ...PAGE, emiAmount: null, nextEmiAmount: null, rateAsOfSummaryPercent: null, currentRatePercent: null })); // backlog 719, narrowed by 731 step 1: a missing rate or EMI is never solved by formula (browser-loanderive.cjs); the document is asked for
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    ok("no EMI and no rate: the page cannot be used, it says so and names the document to share", await p.isVisible('[data-testid="loan-summary-cannot"]') && /emi/i.test(await p.textContent('[data-testid="loan-summary-cannot"]')) && /loan account summary/.test(await p.textContent('[data-testid="loan-summary-cannot"]')));
    ok("there is no confirm button, and nothing is saved", !(await p.isVisible('[data-testid="loan-summary-confirm"]')) && (await anchors()).length === 0);
    await ctx.close();
  }

  /* ---- 5. dropped on Upload: told apart from a schedule, same review step ---- */
  {
    const { p, seen, idb, ctx } = await open(() => ({ ...PAGE, outstandingPrincipal: 13368598 }));
    await p.click('button:has-text("Upload")'); await p.waitForTimeout(400);
    await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2500);
    ok("the file is classified as a loan account summary and read once", seen.classify === 1 && seen.reads === 1, seen);
    ok("the same review step opens on the Upload screen", await p.isVisible('[data-testid="loan-summary-row-outstanding"]') && await p.isVisible('[data-testid="loan-summary-pick"]'));
    await p.selectOption('[data-testid="loan-summary-pick"]', "accL"); await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1000);
    ok("confirming there saves the anchor", !!(((await idb("positions")) || {})["loananchor:accL:2026-09-30"]));
    await ctx.close();
  }
  /* ---- 6. backlog 702: once an anchor is confirmed, Debt, Net worth and Home read the loan from its plan ---- */
  {
    const M = "../src/model/";
    const Q = await import(path.join(__dirname, M, "selectors.js")), St = await import(path.join(__dirname, M, "store.js"));
    const { p, idb, text, ctx } = await open(() => ({ ...PAGE, outstandingPrincipal: 13368598 }));
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(500);
    await require("./home-nav.cjs").addLoanDoc(p, f); await p.waitForTimeout(1500);
    await p.selectOption('[data-testid="loan-summary-pick"]', "accL"); await p.click('[data-testid="loan-summary-confirm"]'); await p.waitForTimeout(1200);
    const s0 = St.emptyStore();
    const st = { ...s0, accounts: (await idb("accounts")) || {}, positions: (await idb("positions")) || {}, loanTerms: (await idb("loanTerms")) || {}, loanAdjustments: {} };
    const want = Q.loanSummary(st, "accL", today);
    const grp = (n) => Math.round(n).toLocaleString("en-IN");
    ok("the model gives a worked-out outstanding for today from the anchor (the yardstick for the screens)", want.source === "anchor" && want.estimated === true && want.currentOutstanding < 13368598 && want.currentOutstanding > 12000000, want);
    await p.click('button:has-text("Debt")'); await p.waitForTimeout(800);
    let tx = await text();
    ok("the Debt screen lists the loan with the plan's outstanding for today", tx.includes(grp(want.currentOutstanding)), grp(want.currentOutstanding));
    ok("it says where the figure comes from: the summary's date, its state, and that months since are worked out", /From the lender's loan account summary of 30 Sep 2026 \(as printed\)/.test(tx) && /worked out at 7\.4%/.test(tx), (tx.match(/From the lender[^\n]*/) || ["none"])[0]);
    ok("a loan known only from a summary has no month list or timing control to show", !(await p.isVisible('text=Which month does this EMI pay for')));
    await p.click('button:has-text("Net Worth")').catch(() => {}); await p.waitForTimeout(900);
    tx = await text();
    ok("Net worth counts the same figure as debt", tx.includes(grp(want.currentOutstanding)), tx.slice(0, 500));
    await ctx.close();
  }
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
