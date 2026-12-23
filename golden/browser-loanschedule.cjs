// Loan schedule reading (backlog 668, 669; 3 Dec): a PHOTO of a loan schedule dropped on Upload is identified as a loan schedule, read with the
// new fields, keyed by From Date (21 instalments in 21 different months, the two disbursements kept apart), flagged where a row does not add up,
// and saved with its terms. The rows are what Gemini really returned for a flat scan of an HDFC page (range periods, 7 cells slightly off). Gemini stubbed.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  let fail = 0;
  async function run(sc) {
  console.log("--- " + (sc.shape ? "rows that print only " + ({ due: "a due date", number: "an instalment number", month: "a month" })[sc.shape] : sc.printed ? "the document states it in words" : sc.rates ? "a rate on every row" : "no rate on the rows, nothing stated"));
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1600 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const today = new Date().toISOString().slice(0, 10);
  const data = { accounts: [{ id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 50000 }] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const R = [
    ["01-JAN-22 to 31-JAN-22",8766210,77260,28360,48950,8729850],
    ["01-FEB-22 to 28-FEB-22",8729850,77260,28518,48742,8701332],
    ["01-MAR-22 to 31-MAR-22",8701332,0,0,0,13080437],
    ["01-MAR-22 to 31-MAR-22",13080437,115398,42355,73073,13038081],
    ["01-APR-22 to 30-APR-22",13038081,115398,42592,72796,12995489],
    ["01-MAY-22 to 01-MAY-22",12995489,0,0,0,15185041],
    ["01-MAY-22 to 31-MAY-22",15185041,133954,49171,84783,15135870],
    ["01-JUN-22 to 30-JUN-22",15135870,133954,49445,84509,15086425],
    ["01-JUL-22 to 31-JUL-22",15086425,133954,38407,95547,15048018],
    ["01-AUG-22 to 31-AUG-22",15048018,133954,38650,95304,15009368],
    ["01-SEP-22 to 30-SEP-22",15009368,133954,38895,95059,14970473],
    ["01-OCT-22 to 31-OCT-22",14970473,133954,26666,107288,14943807],
    ["01-NOV-22 to 30-NOV-22",14943807,133954,26857,107097,14916950],
    ["01-DEC-22 to 31-DEC-22",14916950,133954,27049,106905,14889901],
    ["01-JAN-23 to 31-JAN-23",14889901,133954,22900,111054,14867001],
    ["01-FEB-23 to 28-FEB-23",14867001,133954,23071,110883,14843930],
    ["01-MAR-23 to 31-MAR-23",14843930,133954,23243,110711,14820687],
    ["01-APR-23 to 30-APR-23",14820687,133954,20329,113625,14800358],
    ["01-MAY-23 to 31-MAY-23",14800358,133954,20485,113469,14779873],
    ["01-JUN-23 to 30-JUN-23",14779873,133954,20642,113312,14759231],
    ["01-JUL-23 to 31-JUL-23",14759231,133954,20800,113154,14738431],
    ["01-AUG-23 to 31-AUG-23",14738431,133954,20959,112995,14717472],
    ["01-SEP-23 to 30-SEP-23",14717472,133954,21120,112836,14696352],
  ];
  const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  let nth = 0;
  // what another lender prints instead of a From and To range (backlog 678): only a due date (the 5th of the month after), only the instalment number, or only a month
  const shapeRow = (a) => {
    const [d, m, y] = a[0].split(" to ")[0].split("-"), mi = MON.indexOf(m), full = 2000 + +y, isAdj = a[2] === 0;
    const nextY = mi === 11 ? full + 1 : full, nextM = (mi + 1) % 12 + 1, pad = (n) => String(n).padStart(2, "0");
    const base = { openingBalance: a[1], emi: a[2], principal: a[3], interest: a[4], closingBalance: a[5] };
    if (sc.shape === "due") return isAdj ? { period: `${d}-${m}-${y}`, dueDate: `${full}-${pad(mi + 1)}-10`, ...base } : { period: `05-${MON[nextM - 1]}-${nextY}`, dueDate: `${nextY}-${pad(nextM)}-05`, ...base };
    if (sc.shape === "number") return isAdj ? { period: "adjustment", dueDate: `${full}-${pad(mi + 1)}-10`, ...base } : { period: String(++nth), instalmentNumber: nth, ...base };
    return { period: `${m[0]}${m.slice(1).toLowerCase()} ${full}`, ...base };
  };
  const periods = R.map((a) => (sc.shape ? shapeRow(a) : { period: a[0], openingBalance: a[1], emi: a[2], principal: a[3], interest: a[4], closingBalance: a[5] }));
  // the rate that applied from each row's start month (the page's ROI column)
  const rateOf = (txt) => { const [, m, y] = txt.split(" to ")[0].split("-"); const at = (yy, mm) => yy * 12 + mm; const ym = at(2000 + +y, ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"].indexOf(m));
    return ym < at(2022, 6) ? 6.7 : ym < at(2022, 9) ? 7.6 : ym < at(2023, 0) ? 8.6 : ym < at(2023, 3) ? 8.95 : 9.2; };
  const extract = { institution: "HDFC BANK", loanType: "Home Loan", originalPrincipal: 16900000, interestRate: 9.2, originalTermMonths: 180, currentEmi: 157269, rateType: "floating", productCode: "576 - RESIDENT PLOT PURCHASE LOAN", documentDate: "2023-12-08", statementLoanAccountNumber: "669423827", isComplete: false, periods };
  let asked = { classify: 0, extract: 0 }, sentType = null, sentPrompt = "";
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    const sent = route.request().postData() || ""; let out;
    if (/You are looking at page images of a LOAN AMORTIZATION SCHEDULE/.test(sent)) { asked.extract++; sentPrompt = sent; sentType = (sent.match(/"mimeType":"([^"]+)"/) || [])[1]; out = { ...extract, ...(sc.printed ? { emiMode: "advance", emiModeText: "EMI in advance" } : {}), periods: periods.map((x, i) => (sc.rates ? { ...x, rate: rateOf(R[i][0]) } : x)) }; }
    else { asked.classify++; out = { documentCategory: "debt_schedule", confidence: "high", institution: "HDFC BANK" }; }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
  });
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
    localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const body = () => p.evaluate(() => document.body.innerText);
  // a 1x1 jpeg: the model is stubbed, the app only needs a real image file
  const f = path.join(os.tmpdir(), "schedule-photo.jpg");
  fs.writeFileSync(f, Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64"));

  await p.click('button:has-text("Upload")'); await p.waitForTimeout(400);
  await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2500);
  ok("the photo is classified, then read by the loan reader", asked.classify === 1 && asked.extract === 1, asked);
  ok("it was sent as a jpeg, not as a png", sentType === "image/jpeg", sentType);
  ok("the prompt asks for from and to dates, the adjustment column, rate and the loan summary", /fromDate and toDate/.test(sentPrompt) && /instalmentNumber/.test(sentPrompt) && /only a month/.test(sentPrompt) && /Prep \/ Adj \/ Disb/.test(sentPrompt) && /currentEmi/.test(sentPrompt) && /digit by digit/.test(sentPrompt) && /Due Date or EMI Date/.test(sentPrompt) && /emiMode/.test(sentPrompt) && /firstEmiDate/.test(sentPrompt));
  let t = await body();
  ok("the terms are shown for checking", /loan amount/.test(t) && /169,00,000|1,69,00,000/.test(t) && /180 months/.test(t) && /current EMI/.test(t) && /2023-12-08/.test(t), t.slice(0, 600));
  ok("the two disbursements are listed apart from the instalments", /Disbursements and prepayments/.test(t) && (sc.shape ? /2022-03 disbursement/.test(t) && /2022-05 disbursement/.test(t) : /2022-03-01 disbursement/.test(t) && /2022-05-01 disbursement/.test(t)));
  if (sc.shape === "number") {
    ok("the schedule numbers its rows and prints no dates, so the first EMI date is asked for", await p.isVisible('[data-testid="firstemi-card"]'));
    ok("Import waits for that date", await p.isDisabled('button:has-text("Import 21 periods")'));
    await p.fill('[data-testid="firstemi-date"]', "2022-02-05"); await p.waitForTimeout(300);
    ok("once it is given the question goes", !(await p.isVisible('[data-testid="firstemi-card"]')));
  }
  ok("21 instalments, not 12 and not 23", await p.isVisible('button:has-text("Import 21 periods")'));
  if (sc.shape) { t = await body(); ok("the rows are shown with the month they were placed in", sc.shape === "due" || sc.shape === "number" ? /2022-02 \(due 2022-02-05\)/.test(t) : /2022-01/.test(t), t.slice(0, 700)); }
  // (icons are stubbed in this harness, so the banner is what shows the flags)
  ok("the 3 rows whose own arithmetic fails are counted, and no gap is reported between rows (disbursements are counted in the chain)", /3 periods don't reconcile internally/.test(t) && !/gap/.test(t), t.slice(0, 900));
  // one rule, no timing setting (8 Dec): the import never asks how the EMI is charged and never shows a timing note, whatever the document says
  ok("no timing question and no timing note is shown, and Import is open", !(await p.isVisible('[data-testid="timing-card"]')) && !(await p.isVisible('[data-testid="timing-note"]')) && !(await p.isDisabled('button:has-text("Import 21 periods")')), (await body()).slice(0, 300));
  await p.click('button:has-text("Import 21 periods")'); await p.waitForTimeout(600);
  const d = await saved();
  const s = d.debtSchedules[0] || {};
  ok("one schedule saved with 21 instalments in 21 different months", d.debtSchedules.length === 1 && s.entries.length === 21 && new Set(s.entries.map((e) => e.period)).size === 21, s.entries && s.entries.length);
  if (!sc.shape) ok("each instalment keeps its from and to date", s.entries[0].period === "2022-01" && s.entries[0].fromDate === "2022-01-01" && s.entries[0].toDate === "2022-01-31");
  else {
    ok("every instalment has its month (a printed due date or numbered row: the month it falls due, 2022-02 to 2023-10; a printed month: 2022-01 to 2023-09), and no From or To date is made up", s.entries[0].period === (sc.shape === "month" ? "2022-01" : "2022-02") && s.entries[20].period === (sc.shape === "month" ? "2023-09" : "2023-10") && s.entries.every((e) => e.fromDate === undefined && e.toDate === undefined), s.entries.slice(0, 2));
    ok("a printed due date or instalment number is kept as printed", sc.shape === "due" ? (s.entries[0].dueDate === "2022-02-05" && s.entries[20].dueDate === "2023-10-05") : sc.shape === "number" ? (s.entries[0].instalmentNumber === 1 && s.entries[20].instalmentNumber === 21 && s.terms.firstEmiDate === "2022-02-05") : s.entries.every((e) => e.dueDate === undefined), s.entries[0]);
  }
  ok("the disbursements are saved beside the instalments, with the sign", Array.isArray(s.adjustments) && s.adjustments.length === 2 && s.adjustments[0].amount === 4379105 && s.adjustments[0].kind === "disbursement", s.adjustments);
  ok("the terms are saved", s.terms && s.terms.sanctionedAmount === 16900000 && s.terms.originalTermMonths === 180 && s.terms.currentEmi === 157269 && s.terms.documentDate === "2023-12-08", s.terms);
  ok("no payment timing is saved with the schedule (the due date is the one rule)", s.paymentTiming === undefined && s.timingBasis === undefined, [s.paymentTiming, s.timingBasis]);
  ok("no due date is invented from a printed month; a due-date or numbered row has the one it was given or counted from the first EMI date", sc.shape === "due" || sc.shape === "number" ? s.entries.every((e) => e.dueDate) : s.entries.every((e) => e.dueDate === undefined));
  ok("the loan number is kept on the account, the address and names are not stored anywhere", JSON.stringify(d).includes("669423827") && !/AGRAWAL|VAISHNAVI|KASAVANAHALLI/i.test(JSON.stringify(d)));
  await b.close();
  }
  await run({ rates: true });
  await run({ rates: false });
  await run({ rates: false, printed: true });
  await run({ rates: true, shape: "due" });
  await run({ rates: true, shape: "number" });
  await run({ rates: true, shape: "month" });
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
