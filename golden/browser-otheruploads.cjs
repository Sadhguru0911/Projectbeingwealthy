// V5.7 step 4 (backlog 649, 650, 658): an other-investment file dropped on Upload is routed by the classifier. Sure -> read and handed to the
// Other Investments form pre-filled; unsure -> one three-way question; "neither" reads nothing. The panel has no upload button of its own.
// Real App in a real browser, Gemini stubbed; the saved copy is read back to prove nothing is saved until Add entry.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1400 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const data = { accounts: [{ id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  let classify = { documentCategory: "other_investment_statement", confidence: "high" }, secondLook = { documentCategory: "fd_receipt", confidence: "high" };
  const calls = { classify: 0, second: 0, extract: 0 };
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    const sent = route.request().postData() || ""; let out;
    if (/the person says is an investment that is not a market holding/.test(sent)) { calls.second++; out = secondLook; }
    else if (/fixed deposit or recurring deposit receipt, advice or statement/.test(sent)) { calls.extract++; out = { bank: "Alpha Bank", depositType: "fixed", principal: 100000, ratePercent: 7, interestMode: "cumulative", compounding: "quarterly", depositDate: "2026-01-10", maturityDate: "2027-07-10", currency: "INR" }; } // step 5: a fixed deposit receipt has its own reader
    else if (/PF \(provident fund\), Gold holding/.test(sent)) { calls.extract++; out = { institution: "Acme Trust", assetSubtype: "PF", asOfDate: "2026-11-20", currentValue: 123456, investedValue: 100000 }; }
    else { calls.classify++; out = classify; }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
  });
  await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
    localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const f = path.join(os.tmpdir(), "oi-sample.pdf"); fs.writeFileSync(f, "%PDF-1.4\n%fake\n");
  const drop = async () => { await p.click('button:has-text("Upload")'); await p.waitForTimeout(400); await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(1800); };
  const body = () => p.evaluate(() => document.body.innerText);

  // 1. Sure it is an other investment: no question, read, and the form is filled in.
  await drop();
  ok("sure: no question is asked", !(await p.isVisible('[data-testid="route-ask"]')));
  ok("sure: classified once, read once, no second look", calls.classify === 1 && calls.extract === 1 && calls.second === 0, calls);
  ok("sure: the person lands on Other Investments with a note saying where the figures came from", await p.isVisible('[data-testid="oi-read-banner"]') && /oi-sample\.pdf/.test(await body()));
  ok("sure: the value and date are filled in", (await p.evaluate(() => [...document.querySelectorAll("input")].map((i) => i.value))).includes("123456"), await p.evaluate(() => [...document.querySelectorAll("input")].map((i) => i.value)));
  let d = await saved();
  ok("sure: nothing is saved before Add entry", d.otherInvestments.length === 0 && d.accounts.length === 1, d.otherInvestments);
  ok("the panel has no upload button of its own, only a pointer to Upload", !/Or, upload a statement/.test(await body()) && !(await p.isVisible('text=Click to choose a PDF statement')));
  await p.click('button:has-text("Add entry")'); await p.waitForTimeout(500);
  d = await saved();
  ok("Add entry saves the entry with the date read", d.otherInvestments.length === 1 && d.otherInvestments[0].asOfDate === "2026-11-20" && d.otherInvestments[0].currentValue === 123456, d.otherInvestments);

  // 2. Unsure, answer "another investment": second look names the kind, then it is read.
  classify = { documentCategory: "equity_holding", confidence: "low" }; secondLook = { documentCategory: "fd_receipt", confidence: "high" };
  Object.assign(calls, { classify: 0, second: 0, extract: 0 });
  await drop();
  ok("unsure: the three-way question is shown and nothing has been read", await p.isVisible('[data-testid="route-ask"]') && calls.extract === 0, calls);
  ok("unsure: all three answers are offered", await p.isVisible('[data-testid="route-ask-market"]') && await p.isVisible('[data-testid="route-ask-other"]') && await p.isVisible('[data-testid="route-ask-neither"]'));
  await p.click('[data-testid="route-ask-other"]'); await p.waitForTimeout(1800);
  ok("another investment: a second look is taken, then it is read", calls.second === 1 && calls.extract === 1, calls);
  ok("another investment: the form is pre-filled with the banner", await p.isVisible('[data-testid="oi-read-banner"]'));
  d = await saved();
  ok("another investment: still only the one saved entry", d.otherInvestments.length === 1, d.otherInvestments);

  // 3. Unclear investment document, answer "neither": nothing read or saved.
  classify = { documentCategory: "investment_unclear", confidence: "medium" };
  Object.assign(calls, { classify: 0, second: 0, extract: 0 });
  await drop();
  ok("unclear: the question is shown", await p.isVisible('[data-testid="route-ask"]'), await body());
  await p.click('[data-testid="route-ask-neither"]'); await p.waitForTimeout(800);
  ok("neither: nothing is read and no question remains", calls.extract === 0 && calls.second === 0 && !(await p.isVisible('[data-testid="route-ask"]')), calls);
  d = await saved();
  ok("neither: nothing saved", d.otherInvestments.length === 1 && d.accounts.length === 2, d.accounts.length);

  // 4. Unclear, answer "market": goes to the holdings flow, no other-investment read.
  Object.assign(calls, { classify: 0, second: 0, extract: 0 });
  await drop();
  await p.click('[data-testid="route-ask-market"]'); await p.waitForTimeout(1000);
  ok("market: no other-investment read, question gone", calls.extract === 0 && calls.second === 0 && !(await p.isVisible('[data-testid="route-ask"]')), calls);

  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
