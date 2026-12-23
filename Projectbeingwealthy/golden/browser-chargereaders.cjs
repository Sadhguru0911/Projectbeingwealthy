// Backlog 636 (V5.4a step 2): the expense a "charges" answer writes sits on an NPS account, so no screen may read it as money that left the bank. The same book and the same imported statement are
// run twice, answering No (nothing written) and Yes (one expense written), and what each screen prints is compared. Gemini is stubbed. Names and amounts are made up.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process");
const nav = require("./home-nav.cjs"); const path = require("path"), fs = require("fs"), os = require("os");
if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
const NOW = new Date("2026-10-20T08:00:00Z").getTime(); // the test pins the clock: Home's month figures depend on the day of the month (backlog 715/737)
const ago = (n) => new Date(NOW - n * 86400000).toISOString().slice(0, 10);
const mk = (id, n, desc, amt, dir, extra) => ({ id, date: ago(n), description: desc, merchant: desc, amount: amt, accountId: "acc1", direction: dir, purpose: "Personal", category: dir === "credit" ? "Income" : "Expense", subCategory: null, frequencyClass: "Irregular", control: "Flexible", necessity: "Lifestyle", importBatchId: "b1", labelSource: "engine", parts: { counterpartyName: desc }, ...extra });
const rows = []; for (let m = 0; m < 5; m++) { rows.push(mk("sal" + m, 5 + m * 30, "Acme Salary", 100000, "credit", { frequencyClass: "Recurring", frequency: "Monthly", subCategory: "Salary" })); rows.push(mk("rent" + m, 8 + m * 30, "Rent Owner", 30000, "debit", { frequencyClass: "Recurring", frequency: "Monthly", control: "Fixed", necessity: "Necessary" })); rows.push(mk("g" + m, 12 + m * 30, "Grocer", 8000, "debit")); }
const ln = (name, units, price) => ({ name, amc: "", units, currentValue: units * price, investedValue: units * 40, currentPrice: price, isin: "", folioNumber: "", instrumentKey: "name:" + name.toLowerCase() + "|", keyReliable: false });
const s1 = { id: "s1", accountId: "acc2", asOfDate: ago(150), importedAt: NOW, batchId: "hbs1", instrumentType: "MutualFund", totalCurrentValue: 100000 * 50 + 50000 * 40, totalInvestedValue: 150000 * 40, reconciled: true, holdings: [ln("ALPHA PENSION FUND SCHEME E - TIER I", 100000, 50), ln("ALPHA PENSION FUND SCHEME C - TIER I", 50000, 40)] };
const seed = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: NOW, periodStart: ago(160), periodEnd: ago(1), transactionCount: rows.length }], lastKnownBalance: 400000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(160), balanceHistory: [{ asOfDate: ago(1), balance: 400000 }] },
  { id: "acc2", institution: "Alpha Pension", nickname: "Alpha NPS", type: "mutualFund", uploadHistory: [] }],
  transactions: rows, rules: [], merchantAliases: [{ id: "mg_bc", canonical: "Bank Charges", type: "category", variants: [] }], budgets: {}, cashBuffer: 0, goals: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"], holdingSnapshots: [s1] };
const csv = "Scheme Name,Units,NAV,Invested Value,Current Value\nALPHA PENSION FUND SCHEME E - TIER I,99000,60,3960000,5940000\nALPHA PENSION FUND SCHEME C - TIER I,49500,41,1980000,2029500\n";
const f = path.join(os.tmpdir(), "alpha-nps-readers.csv"); fs.writeFileSync(f, csv);
async function run(b, answer) {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 1100 } }); await ctx.clock.install({ time: NOW }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => console.log("PAGE ERROR:", e.message.slice(0, 200)));
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => { const body = route.request().postData() || ""; const text = /documentCategory/.test(body) ? { documentCategory: "nps_holding", confidence: "high", reasoning: "x" } : { documentType: "nps_holding", institution: "Alpha Pension", headerRowIndex: 0, skipRowIndices: [], columnMapping: { instrumentName: "Scheme Name", units: "Units", currentPrice: "NAV", investedValue: "Invested Value", currentValue: "Current Value" }, statementTotals: { asOfDate: ago(10), totalInvestedValue: 5940000, totalCurrentValue: 7969500 } }; await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(text) }] } }] }) }); });
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(800);
  await p.evaluate((x) => { localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, seed);
  await p.reload(); await p.waitForTimeout(2800); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('button:has-text("Upload")'); await p.waitForTimeout(500); await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2500);
  const sel = p.locator("select").filter({ has: p.locator('option[value="__new__"]') }).first(); if (await sel.count()) await sel.selectOption("acc2");
  await p.click('button:has-text("Parse full file")'); await p.waitForTimeout(800); await p.click('button:has-text("Import 2 holdings")'); await p.waitForTimeout(1500);
  const why = await p.locator('[data-testid="fundname-ask"], [data-testid="charge-ask"]').first().innerText().catch(() => "NONE");
  // two same-fund cards might precede; this seed keeps the funds' names, so the charge card is first
  const ch = await p.locator('[data-testid="charge-why"]').innerText().catch(() => "NONE");
  await p.click('[data-testid="' + answer + '"]'); await p.waitForTimeout(1800);
  const out = {}; for (const t of ["Home", "Cash Flow", "Net Worth", "Recurring", "Accounts", "Investments", "Review"]) { await p.click('button:has-text("' + t + '")').catch(() => {}); await p.waitForTimeout(900); out[t] = await nav.allText(p); }
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  await ctx.close(); return { out, ch, ask: why, txCount: saved.transactions.length };
}
(async () => {
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const no = await run(b, "charge-no"), yes = await run(b, "charge-yes");
  const lines = (t) => t.split("\n").map((x) => x.trim()).filter(Boolean);
  const after = (t, label) => { const l = lines(t); const i = l.indexOf(label); return i < 0 ? null : l[i + 1]; };
  ok("the card is the charge card and names an estimate of the units fallen times the newer price (99,000 less 1,000 units x 60, and 500 x 41 = 80,500)", /Did charges take/.test(no.ask) && /about ₹80,500/.test(no.ch), [no.ask, no.ch.slice(0, 200)]);
  ok("No writes nothing; Yes writes one expense", no.txCount === 15 && yes.txCount === 16, [no.txCount, yes.txCount]);
  ok("Home, Net Worth, Recurring, Investments and Review print exactly the same either way", ["Home", "Net Worth", "Recurring", "Investments", "Review"].every((k) => JSON.stringify(lines(no.out[k])) === JSON.stringify(lines(yes.out[k]))), ["Home", "Net Worth", "Recurring", "Investments", "Review"].filter((k) => JSON.stringify(lines(no.out[k])) !== JSON.stringify(lines(yes.out[k]))));
  const cn = no.out["Cash Flow"], cy = yes.out["Cash Flow"];
  ok("Cash Flow: net change in cash is the same (the bank was not touched) and so is the cash held in the bank accounts", after(cn, "NET CHANGE IN CASH") === after(cy, "NET CHANGE IN CASH") && lines(cn).includes("Cash (bank accounts) — ₹1,90,000") && lines(cy).includes("Cash (bank accounts) — ₹1,90,000"), [after(cn, "NET CHANGE IN CASH"), after(cy, "NET CHANGE IN CASH")]);
  ok("Cash Flow: expenses and savings do count the charge (it is a cost): expenses 1,90,000 to 2,70,500", after(cn, "− EXPENSES") === "₹1,90,000" && after(cy, "− EXPENSES") === "₹2,70,500", [after(cn, "− EXPENSES"), after(cy, "− EXPENSES")]);
  ok("Cash Flow: it sits on its own line, taken from an investment, not under bank cash or the credit card", lines(cy).includes("Taken from an investment (units cancelled) — ₹80,500") && !lines(cn).some((x) => /Taken from an investment/.test(x)));
  ok("it is filed as Bank Charges, One-Time", lines(cy).includes("One-Time") && lines(cy).some((x) => /^Bank Charges\s+₹80,500/.test(x)));
  console.log(fail ? fail + " FAILED" : "all passed"); await b.close(); process.exit(fail ? 1 : 0);
})();
