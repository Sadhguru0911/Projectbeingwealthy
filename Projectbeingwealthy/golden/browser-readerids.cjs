// Version 2 step V5.2b (backlog 450, 451): the readers carry every number a statement prints onto the account it becomes.
// Demat/mutual fund (DP id, client id), ULIP (policy number), NPS (PRAN) and loan schedules (loan account number), PDFs read by the AI (mocked here).
// The review step shows what was read masked with an eye; Details on the new account shows it masked; the prompts ask for the numbers and never for the name.
// Real App in a real browser; the store is read back from IndexedDB. Numbers here are made up for the test.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const seed = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], lastKnownBalance: 1000, balanceHistory: [] }],
    transactions: [{ id: "t1", date: "2026-09-01", description: "Swiggy", merchant: "Swiggy", amount: 250, accountId: "acc1", direction: "debit", purpose: "Personal", category: "Expense", subCategory: "Food" }],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const pdf = path.join("/tmp", "readerids.pdf"); fs.writeFileSync(pdf, "%PDF-1.4\n%test\n");
  const holding = (name) => ({ name, isin: "INE000A01010", folioNumber: "", amc: "", sectorOrCategory: "Large", units: 10, avgCost: 100, currentPrice: 120, investedValue: 1000, currentValue: 1200, status: "" });
  const hold = { institution: "Test Broker", asOfDate: "2026-10-01", totalInvestedValue: 1000, totalCurrentValue: 1200, isComplete: true, holdings: [holding("Alpha Ltd")] };
  const periods = [{ period: "2026-01", openingBalance: 100000, emi: 5000, principal: 4000, interest: 1000, closingBalance: 96000 }, { period: "2026-02", openingBalance: 96000, emi: 5000, principal: 4050, interest: 950, closingBalance: 91950 }];
  const cases = [
    { name: "demat", category: "equity_holding", kind: "holdings", reply: { ...hold, documentType: "equity_holding", statementDpId: "IN30009512", statementClientId: "12345678" },
      want: { dpId: "IN30009512", clientId: "12345678" }, absent: ["policyNumber", "pran"], button: /^Import 1 holdings/ },
    { name: "mutual fund", category: "mutual_fund_holding", kind: "holdings", reply: { ...hold, documentType: "mutual_fund_holding", statementDpId: "IN30009512", statementClientId: "12345678", statementPolicyNumber: "30944751202604" },
      want: { dpId: "IN30009512", clientId: "12345678" }, absent: ["policyNumber", "pran"], button: /^Import 1 holdings/ },
    { name: "ULIP", category: "ulip_holding", kind: "holdings", reply: { ...hold, documentType: "ulip_holding", statementPolicyNumber: "30944751202604", statementDpId: "IN30009512" },
      want: { policyNumber: "30944751202604" }, absent: ["dpId", "clientId", "pran"], button: /^Import 1 holdings/ },
    { name: "NPS", category: "nps_holding", kind: "holdings", reply: { ...hold, documentType: "nps_holding", statementPran: "110012345678", statementPolicyNumber: "30944751202604" },
      want: { pran: "110012345678" }, absent: ["dpId", "policyNumber"], button: /^Import 1 holdings/ },
    { name: "loan schedule", category: "debt_schedule", kind: "debt", reply: { institution: "Test Lender", loanType: "Home Loan", originalPrincipal: 100000, interestRate: 9, statementLoanAccountNumber: "LAN00998877", isComplete: true, periods },
      want: { loanAccountNumber: "LAN00998877" }, absent: ["dpId", "pran"], button: /^Import 2 periods/ },
    { name: "loan schedule printing no number", category: "debt_schedule", kind: "debt", reply: { institution: "Test Lender", loanType: "Home Loan", isComplete: true, periods },
      want: {}, absent: ["loanAccountNumber"], button: /^Import 2 periods/, none: true },
  ];
  const idbOf = (p) => (key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) { d.close(); return res(null); } const q = d.transaction("collections").objectStore("collections").get(k); q.onsuccess = () => { d.close(); res(q.result ? (q.result.value !== undefined ? q.result.value : q.result) : null); }; q.onerror = () => { d.close(); res(null); }; }; }), key);
  // the app hides the digits before the last four and keeps any letters (IN30009512 shows as IN••••9512)
  const mask = (v) => v.slice(0, -4).replace(/\d/g, "•") + v.slice(-4);

  for (const c of cases) {
    console.log("--- " + c.name);
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    let sentRead = "";
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const body = route.request().postData() || ""; let text;
      if (/documentCategory/.test(body)) text = JSON.stringify({ documentCategory: c.category, institution: c.reply.institution, confidence: "high", reasoning: "headers" });
      else { sentRead = body; text = JSON.stringify(c.reply); }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }) });
    });
    await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, seed);
    await p.goto(file); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    const idb = idbOf(p);
    await p.click('button:has-text("Upload")'); await p.waitForTimeout(500);
    await p.setInputFiles('.bw-dropzone input[type=file]', pdf); await p.waitForTimeout(3500);

    ok(c.name + ": the reading prompt asks for the numbers this reader can hold", c.kind === "holdings" ? /statementDpId/.test(sentRead) && /statementPolicyNumber/.test(sentRead) && /statementPran/.test(sentRead) : /statementLoanAccountNumber/.test(sentRead), sentRead.slice(0, 200));
    ok(c.name + ": it tells the reader to leave the holder's name and address out", /Do not include the (account holder's|borrower's) name or address/.test(sentRead));
    if (c.none) {
      ok(c.name + ": nothing printed means no number on the review", !(await p.$('[data-testid="id-value-read-loanAccountNumber"]')));
    } else {
      ok(c.name + ": the review shows what was read", await p.isVisible('[data-testid="read-numbers"]'));
      for (const k of Object.keys(c.want)) {
        const v = c.want[k];
        ok(c.name + ": " + k + " is masked on the review", (await p.textContent(`[data-testid="id-value-read-${k}"]`)).trim() === mask(v) && !(await p.innerText('[data-testid="read-numbers"]')).includes(v), await p.textContent(`[data-testid="id-value-read-${k}"]`));
        await p.click(`[data-testid="id-eye-read-${k}"]`);
        ok(c.name + ": the eye shows " + k + " whole", (await p.textContent(`[data-testid="id-value-read-${k}"]`)).trim() === v);
        await p.click(`[data-testid="id-eye-read-${k}"]`);
      }
      for (const k of c.absent) ok(c.name + ": " + k + " is not shown for this kind of statement", !(await p.$(`[data-testid="id-value-read-${k}"]`)));
    }
    // import
    const labels = await p.$$eval("button", (bs) => bs.map((x) => x.innerText.trim()));
    const label = labels.find((l) => c.button.test(l));
    ok(c.name + ": there is an import button", !!label, labels.slice(0, 40));
    if (label) {
      // a loan schedule no longer asks when its EMI is charged (731, 8 Dec): the due date is the one rule, so Import is open
      await p.click(`button:has-text("${label}")`); await p.waitForTimeout(1800);
      const accts = Object.values((await idb("accounts")) || {}).filter((a) => a.id !== "acc1");
      ok(c.name + ": one new account was made", accts.length === 1, accts.map((a) => a.id));
      const a = accts[0] || {}; const ids = a.identifiers || {};
      for (const k of Object.keys(c.want)) ok(c.name + ": " + k + " is kept whole on the new account", ids[k] === c.want[k], ids);
      for (const k of c.absent) ok(c.name + ": no " + k + " on the account", ids[k] === undefined, ids);
      if (!c.none && a.id) {
        await p.click('button:has-text("Accounts")'); await p.waitForTimeout(800);
        await p.click(`[data-testid="account-details-${a.id}"]`); await p.waitForTimeout(400);
        const t = await p.evaluate(() => document.body.innerText);
        for (const k of Object.keys(c.want)) {
          ok(c.name + ": Details shows " + k + " masked", (await p.textContent(`[data-testid="id-value-${k}"]`)).trim() === mask(c.want[k]) && !t.includes(c.want[k]), await p.textContent(`[data-testid="id-value-${k}"]`));
        }
      }
    }
    await ctx.close();
  }
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
