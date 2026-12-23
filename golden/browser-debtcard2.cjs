// Backlog 750: several loans on the Debt screen: the table, the three tiles over all of them, and a card that opens from its row. Loans from saved schedules (no summary).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 800)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const sr = (period, open, emi, princ) => ({ period, openingBalance: open, emi, principal: princ, interest: emi - princ, closingBalance: open - princ });
  const s1 = { id: "d1", accountId: "loan1", importedAt: 1, entries: [sr("2026-11", 1000000, 40000, 30000), sr("2026-12", 970000, 40000, 30000), sr("2027-01", 940000, 40000, 30000), sr("2027-02", 910000, 40000, 30000), sr("2027-03", 880000, 40000, 30000)] };
  const s2 = { id: "d2", accountId: "loan2", importedAt: 1, entries: [sr("2026-12", 300000, 15000, 12000), sr("2027-01", 288000, 15000, 12000), sr("2027-02", 276000, 15000, 12000), sr("2027-03", 264000, 15000, 12000), sr("2027-04", 252000, 15000, 12000)] };
  const seed = { accounts: [
      { id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: "2026-12-01", balance: 900000 }] },
      { id: "loan1", institution: "HDFC Bank", nickname: "Home loan", type: "debt", loanType: "Home loan" },
      { id: "loan2", institution: "SBI", nickname: "Car loan", type: "debt", loanType: "Car loan" },
    ], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], debtSchedules: [s1, s2], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home" };
  const t = (p, id) => p.locator('[data-testid="' + id + '"]');
  const txt = (p, id) => t(p, id).first().innerText({ timeout: 1500 }).catch(() => "");
  const num = (s) => Number(String(s).replace(/[^\d]/g, ""));
  const ctx = await b.newContext({ viewport: { width: 1300, height: 1500 } });
  await ctx.clock.setFixedTime(new Date("2026-12-04T10:00:00"));
  const p = await ctx.newPage(); nav.install(p, { keepClosed: true });
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  await p.goto(file); await p.waitForTimeout(800);
  await p.evaluate((x) => { localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, seed);
  await p.reload(); await p.waitForTimeout(2800); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
  await p.click('button:has-text("Debt")'); await p.waitForTimeout(900);

  const rowText = async (id) => (await txt(p, "loan-table-row-" + id)).replace(/\s+/g, " ");
  ok("two loans: the table is there with a row each", (await t(p, "loan-table").count()) === 1 && (await t(p, "loan-table-row-loan1").count()) === 1 && (await t(p, "loan-table-row-loan2").count()) === 1);
  ok("the cards are closed until a row is tapped", (await t(p, "loan-terms-loan1").count()) === 0 && (await t(p, "loan-terms-loan2").count()) === 0);
  const r1 = await rowText("loan1"), r2 = await rowText("loan2");
  ok("each row says the loan, lender and EMI", /Home loan/.test(r1) && /HDFC Bank/.test(r1) && /40,000/.test(r1) && /Car loan/.test(r2) && /SBI/.test(r2) && /15,000/.test(r2), [r1, r2]);
  ok("each row says its last EMI in plain words", /Mar 2027/.test(r1) && /Apr 2027/.test(r2), [r1, r2]);
  ok("each row says what its figures come from", /Imported schedule/.test(r1) && /Imported schedule/.test(r2), [r1, r2]);
  const body = await p.evaluate(() => document.body.innerText);
  const owed1 = num((r1.match(/₹[\d,]+/) || ["0"])[0]), owed2 = num((r2.match(/₹[\d,]+/) || ["0"])[0]);
  const total = num((body.match(/Total still owed\s*(₹[\d,]+)/i) || ["", "0"])[1]);
  ok("top tile: total still owed is the sum of the rows", owed1 > 0 && owed2 > 0 && total === owed1 + owed2, [owed1, owed2, total]);
  ok("top tile: EMIs each month adds the two EMIs (₹55,000) and counts two loans", /EMIs each month\s*₹55,000/i.test(body) && /2 loans/.test(body), (body.match(/EMIs each month[^\n]*\n[^\n]*\n[^\n]*/i) || ["none"])[0]);
  ok("top tile: debt-free by is the later of the two last EMIs", /Debt-free by\s*Apr 2027/i.test(body), (body.match(/Debt-free by[^\n]*\n[^\n]*/i) || ["none"])[0]);

  await t(p, "loan-table-open-loan1").click(); await p.waitForTimeout(400);
  ok("tapping a row opens that loan's card and only that one", (await t(p, "loan-terms-loan1").count()) === 1 && (await t(p, "loan-terms-loan2").count()) === 0);
  const terms = await txt(p, "loan-terms-loan1");
  ok("its key terms: the EMI is shown, the rate and loan amount say they are not known (a schedule printed none)", /₹40,000/.test(terms) && /Interest rate\s*\n—\s*\nnot known/i.test(terms) && /Loan amount\s*\n—\s*\nnot known/i.test(terms), terms);
  ok("its schedule is on the card, from the saved schedule", (await p.locator('[data-testid="loan-card-schedule-loan1"] [data-testid="loancard-row"]').count()) >= 3);
  ok("it does not claim the figures are worked out from a lender's summary", /as printed in the imported schedule/i.test(await txt(p, "loan-card-schedule-note-loan1")));
  await t(p, "loan-table-open-loan2").click(); await p.waitForTimeout(400);
  ok("tapping the second opens it as well", (await t(p, "loan-terms-loan1").count()) === 1 && (await t(p, "loan-terms-loan2").count()) === 1);
  await t(p, "loan-table-open-loan1").click(); await p.waitForTimeout(400);
  ok("tapping an open row closes its card", (await t(p, "loan-terms-loan1").count()) === 0 && (await t(p, "loan-terms-loan2").count()) === 1);

  await b.close(); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
