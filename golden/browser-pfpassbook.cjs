// V5.7 step 7 (backlog 347, 348, 655, 656): a PPF statement and an EPF passbook dropped on Upload are read by the PF reader and land on Other Investments with their checks shown.
// Their entries are NON-CASH events kept on the entry: the transactions list is not touched, nothing reaches cash flow, and the PPF deposit points at the bank debit that paid it.
// The EPF pension (EPS) is a note on Net Worth and never in the total. Gemini stubbed.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const today = new Date().toISOString().slice(0, 10);
  const b = await chromium.launch();
  let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const bankDebit = { id: "tb1", date: "2024-04-09", description: "PPF DEPOSIT", amount: 50000, accountId: "accB", merchant: "PPF", category: "Investment", subCategory: "Add", direction: "debit", purpose: "Personal", frequencyClass: "Irregular", control: "Flexible", importBatchId: "b1" };
  const data = { accounts: [{ id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 50000 }] }], transactions: [bankDebit], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const ppfAnswer = {
    document_type: "ppf_statement", institution: "State Bank of India", account_number: "XXXX0001234", period_from: "2024-04-01", period_to: "2025-03-31",
    opening: { date: "2024-04-01", amount: 100000, quote: "Opening balance" },
    lines: [
      { date: "2024-04-10", particulars: "BY CASH DEPOSIT", credit: 50000, debit: null, balance: 150000, kind: "deposit" },
      { date: "2024-09-15", particulars: "WITHDRAWAL", credit: null, debit: 20000, balance: 130000, kind: "withdrawal" },
      { date: "2025-01-05", particulars: "BY TRANSFER SUBSCRIPTION", credit: 30000, debit: null, balance: 160000, kind: "deposit" },
      { date: "2025-03-31", particulars: "INTEREST 2024-25", credit: 11360.5, debit: null, balance: 171360.5, kind: "interest" },
    ],
    closing: { date: "2025-03-31", amount: 171360.5, quote: "Closing balance" },
  };
  const epfAnswer = JSON.parse(fs.readFileSync(path.join(__dirname, "../src/pf/fixtures/passbook_active_year_2023.json"), "utf8"));
  let mode = "ppf"; const asked = { classify: 0, epf: 0, ppf: 0 };
  // The free plan holds one investment account, so the EPF passbook is read in a second, fresh session.
  async function open() {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1800 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const sent = route.request().postData() || ""; let out;
      if (/EPF \(Employees' Provident Fund\) member passbook/.test(sent)) { asked.epf++; out = mode === "epf" ? epfAnswer : { document_type: "other" }; }
      else if (/PPF \(Public Provident Fund\) account statement or passbook/.test(sent)) { asked.ppf++; out = ppfAnswer; }
      else { asked.classify++; out = { documentCategory: "pf_passbook", confidence: "high" }; }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
    });
    await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
    return p;
  }
  let p = await open();
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const body = () => p.evaluate(() => document.body.innerText);
  const drop = async (name, bytes) => { const f = path.join(os.tmpdir(), name); fs.writeFileSync(f, "%PDF-1.4\n%" + bytes + "\n"); await p.click('button:has-text("Upload")'); await p.waitForTimeout(400); await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2200); };

  // ---- PPF ----
  await drop("ppf-sample.pdf", "ppf one");
  ok("the document is classified, the EPF reader says it is not an EPF passbook, then the PPF reader reads it", asked.classify === 1 && asked.epf === 1 && asked.ppf === 1, asked);
  ok("it lands on Other Investments with the read banner and the PF review block", await p.isVisible('[data-testid="oi-read-banner"]') && await p.isVisible('[data-testid="pf-draft"]'));
  ok("the review block says 4 entries and shows the checks passed, before anything is saved", /PPF read: 4 entries found/.test(await p.innerText('[data-testid="pf-draft"]')) && (await p.innerText('[data-testid="pf-check-balance"]')).startsWith("✓") && (await p.innerText('[data-testid="pf-check-running"]')).startsWith("✓"));
  ok("the type is PPF and the account is named after the institution", /PPF/.test(await p.evaluate(() => [...document.querySelectorAll("#bw-oi-form select")].map((x) => x.options[x.selectedIndex].text).join("|"))) && (await p.locator('label:has-text("Nickname") + input').inputValue()) === "State Bank of India PPF");
  ok("the value is the closing balance and the date is the printed one", (await p.locator('label:has-text("Total current value (leave") + input').inputValue()) === "171360.5" && (await p.locator('label:has-text("As of date") + input').inputValue()) === "2025-03-31");
  ok("a balance dated 31 March does not carry the 'interest is added once a year' note", !/once a year, on 31 March/.test(await body()));
  let d = await saved();
  ok("nothing is saved by the read itself", d.otherInvestments.length === 0 && d.accounts.length === 1);
  await p.click('button:has-text("Add entry")'); await p.waitForTimeout(600);
  d = await saved();
  const ppfAcct = d.accounts.find((a) => a.pfKind === "PPF");
  ok("the account is saved as a PPF with its number", ppfAcct && ppfAcct.assetSubtype === "PPF" && ppfAcct.accountNumber === "XXXX0001234" && ppfAcct.status === "active" && ppfAcct.nickname === "State Bank of India PPF", ppfAcct);
  const e1 = d.otherInvestments[0];
  ok("the entry holds the closing balance and four events, every one non-cash and classified", e1 && e1.currentValue === 171360.5 && e1.pf && e1.pf.events.length === 4 && e1.pf.events.every((x) => x.cash === false)
    && e1.pf.events.map((x) => x.category + "/" + x.subCategory).join() === "Investment/Add,Investment/Redemption,Investment/Add,Income/Interest", e1);
  ok("THE TRANSACTIONS LIST IS UNTOUCHED: the PF entries are not bank rows (no double count with the bank debit, none in cash flow)", d.transactions.length === 1 && d.transactions[0].id === "tb1" && d.transactions[0].amount === 50000 && d.transactions[0].accountId === "accB", d.transactions);
  const card = '[data-testid="pf-card-' + ppfAcct.id + '"]';
  ok("the PF card shows the balance, and the account number hidden except its last four", await p.isVisible(card) && /1,71,36[01]/.test(await p.innerText('[data-testid="pf-balance"]')) && /•+1234/.test(await p.innerText('[data-testid="pf-id-' + ppfAcct.id + '"]')) && !/XXXX0001234/.test(await p.innerText(card)));
  await p.click('[data-testid="pf-reveal-' + ppfAcct.id + '"]');
  ok("Show reveals the number", /XXXX0001234/.test(await p.innerText('[data-testid="pf-id-' + ppfAcct.id + '"]')));
  await p.click('[data-testid="pf-events-' + ppfAcct.id + '"] summary'); await p.waitForTimeout(300);
  ok("the first deposit says it was paid from the bank on the bank debit's date; the later deposit with no bank row says nothing", /paid from your bank on 2024-04-09/.test(await p.innerText(card)) && !(await p.isVisible('[data-testid="pf-bank-match-' + ppfAcct.id + '-2"]')));
  ok("the card says the entries are not bank transactions and not in cash flow", /not bank transactions and are not in your cash flow or savings/.test(await p.innerText(card)));

  // The same statement read again is not added twice.
  await drop("ppf-sample2.pdf", "ppf two");
  await p.click('button:has-text("Add entry")'); await p.waitForTimeout(600);
  d = await saved();
  ok("the same statement read again is not added a second time", d.otherInvestments.length === 1, d.otherInvestments.length);

  await p.click('button:has-text("Net Worth")'); await p.waitForTimeout(800);
  ok("net worth = bank 50,000 + PPF 1,71,360.5 (the PPF entries add nothing of their own)", /2,21,36[01]/.test((await body()).replace(/\s/g, "")), (await body()).slice(0, 500));
  await p.context().close();

  // ---- EPF (a fresh session: the free plan holds one investment account) ----
  mode = "epf"; p = await open();
  await drop("epf-sample.pdf", "epf one");
  ok("the EPF passbook is read by the EPF reader alone (the PPF reader is not asked again)", asked.epf === 3 && asked.ppf === 2, asked);
  ok("the review block says 8 entries and its checks passed", /EPF read: 8 entries found/.test(await p.innerText('[data-testid="pf-draft"]')) && (await p.innerText('[data-testid="pf-check-balance"]')).startsWith("✓") && (await p.innerText('[data-testid="pf-check-totals"]')).startsWith("✓"));
  ok("the value is employee + employer (1,62,086), not the pension", (await p.locator('label:has-text("Total current value (leave") + input').inputValue()) === "162086");
  await p.click('button:has-text("Add entry")'); await p.waitForTimeout(600);
  d = await saved();
  const epfAcct = d.accounts.find((a) => a.pfKind === "EPF");
  ok("the EPF account is saved with its member id, UAN and status, named after the employer", epfAcct && epfAcct.assetSubtype === "PF" && /^TESTX/.test(epfAcct.memberId) && epfAcct.uan === "100000000001" && epfAcct.status === "active" && epfAcct.nickname === "SAMPLE EMPLOYER PRIVATE LIMITED EPF", epfAcct);
  const e2 = d.otherInvestments.find((x) => epfAcct && x.accountId === epfAcct.id);
  ok("the entry has the three balances, the value is employee + employer, and eight non-cash contribution events", e2 && e2.currentValue === 162086 && e2.pf.balances.employee === 124737 && e2.pf.balances.employer === 37349 && e2.pf.balances.pension === 63750
    && e2.pf.events.length === 8 && e2.pf.events.every((x) => x.cash === false && x.kind === "contribution"), e2);
  ok("the transactions list is untouched", d.transactions.length === 1 && d.transactions[0].id === "tb1");
  const ecard = '[data-testid="pf-card-' + epfAcct.id + '"]';
  const t = await p.innerText(ecard);
  ok("the EPF card shows the three balances and says the pension is not in the value", /1,24,737/.test(t) && /37,349/.test(t) && /63,750/.test(t) && /not part of the value above or your net worth/.test(t), t);
  await p.click('[data-testid="pf-events-' + epfAcct.id + '"] summary'); await p.waitForTimeout(300);
  ok("EPF contributions never say they were paid from the bank (they have no bank side)", !/paid from your bank/.test(await p.innerText(ecard)));
  await p.click('button:has-text("Net Worth")'); await p.waitForTimeout(800);
  const nw = (await body()).replace(/\s/g, "");
  ok("net worth = bank 50,000 + EPF 1,62,086 = 2,12,086, and the pension (63,750) is NOT in it", /2,12,086/.test(nw) && !/2,75,836/.test(nw), nw.slice(0, 600));
  ok("the Net Worth screen shows the pension as a note outside the total", await p.isVisible('[data-testid="eps-note"]') && /63,750/.test(await p.innerText('[data-testid="eps-note"]')) && /Not counted above/.test(await p.innerText('[data-testid="eps-note"]')));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
