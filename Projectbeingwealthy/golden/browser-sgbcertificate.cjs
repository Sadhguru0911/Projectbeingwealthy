// V5.7 step 6 (backlog 651): a gold bond certificate dropped on Upload is read by its own reader and lands on Other Investments with the printed terms filled in.
// It prints no value, so nothing is saved until the person gives a gold rate; then the entry is saved with its bond terms and counted in net worth. Gemini stubbed.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const today = new Date().toISOString().slice(0, 10);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1600 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const data = { accounts: [{ id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 50000 }] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  let asked = { classify: 0, sgb: 0 };
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    const sent = route.request().postData() || ""; let out;
    if (/sovereign gold bond certificate or holding statement that is not part of a demat account/.test(sent)) { asked.sgb++; out = { series: "SGB 2023-24 Series II", isin: "IN0020230101", units: 20, unit: "Grams", issuePricePerUnit: 5923, issueDate: "2023-09-11", maturityDate: "2031-09-11", ratePercent: 2.5, issuer: "Reserve Bank of India", currency: "INR", evidence: "Certificate of holding" }; }
    else { asked.classify++; out = { documentCategory: "sgb_certificate", confidence: "high" }; }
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
  const body = () => p.evaluate(() => document.body.innerText);
  const input = (label) => p.locator('label:has-text("' + label + '") + input');
  const f = path.join(os.tmpdir(), "sgb-sample.pdf"); fs.writeFileSync(f, "%PDF-1.4\n%fake\n");

  await p.click('button:has-text("Upload")'); await p.waitForTimeout(400);
  await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2000);
  ok("the certificate is classified, then read by the gold bond reader (not the generic one)", asked.classify === 1 && asked.sgb === 1, asked);
  ok("it lands on Other Investments with the bond terms panel and the note naming the file", await p.isVisible('[data-testid="oi-read-banner"]') && await p.isVisible('[data-testid="bond-terms"]'));
  ok("the type is Gold bond", /Gold bond/.test(await p.evaluate(() => { const s = [...document.querySelectorAll("#bw-oi-form select")]; return s.map((x) => x.options[x.selectedIndex].text).join("|"); })));
  ok("the printed terms are filled in", (await p.inputValue('[data-testid="bond-series"]')) === "SGB 2023-24 Series II" && (await p.inputValue('[data-testid="bond-isin"]')) === "IN0020230101"
    && (await p.inputValue('[data-testid="bond-issue-date"]')) === "2023-09-11" && (await p.inputValue('[data-testid="bond-maturity-date"]')) === "2031-09-11" && (await p.inputValue('[data-testid="bond-rate"]')) === "2.5");
  ok("grams and the issue price are filled in, the value is not", (await input("Units (optional)").inputValue()) === "20" && (await input("Unit of measure").inputValue()) === "grams" && (await input("Cost per unit (optional)").inputValue()) === "5923"
    && (await input("Current price per unit (optional)").inputValue()) === "" && (await input("Total current value (leave").inputValue()) === "");
  ok("the account is named after the series", (await input("Nickname").inputValue()) === "SGB 2023-24 Series II");
  ok("the note says the certificate gives no value and no rate is looked up", /gold rate per gram/.test(await p.innerText('[data-testid="oi-read-note"]')) && /does not look one up/.test(await p.innerText('[data-testid="oi-read-note"]')));
  await p.click('button:has-text("Add entry")'); await p.waitForTimeout(600);
  let d = await saved();
  ok("without a value nothing is saved (the app does not invent one)", d.otherInvestments.length === 0 && d.accounts.length === 1, d.otherInvestments);
  await input("Current price per unit (optional)").fill("6500");
  await p.click('button:has-text("Add entry")'); await p.waitForTimeout(600);
  d = await saved();
  const acct = d.accounts.find((a) => a.type === "otherInvestment");
  ok("the account is a gold bond named after the series, with no maturity date on the account (the value is re-checked on the gold bond's own shelf life, not at maturity)", acct && acct.assetSubtype === "GoldBond" && acct.nickname === "SGB 2023-24 Series II" && acct.maturityDate === undefined, acct);
  const e = d.otherInvestments[0];
  ok("the entry has 20 grams, the invested amount worked out from the issue price when the file was read, the value from the rate typed, and the bond terms", e && e.units === 20 && e.unitOfMeasure === "grams" && e.costPerUnit === 5923 && e.investedValue === 118460 && e.currentPerUnit === 6500 && e.currentValue === 130000
    && e.bond && e.bond.series === "SGB 2023-24 Series II" && e.bond.issueDate === "2023-09-11" && e.bond.maturityDate === "2031-09-11" && e.bond.ratePercent === 2.5 && e.bond.isin === "IN0020230101" && e.derived && e.derived.currentValue === true, e);
  const t = await body();
  ok("the card shows the series, issue and maturity dates and the interest, and the value", await p.isVisible('[data-testid="bond-line-' + acct.id + '"]') && /issued 2023-09-11/.test(t) && /matures 2031-09-11/.test(t) && /interest 2.5% a year/.test(t) && /1,30,000/.test(t), t.slice(0, 900));
  await p.click('button:has-text("Net Worth")'); await p.waitForTimeout(800);
  ok("net worth counts the bond (cash 50,000 plus 1,30,000)", (await body()).replace(/\s/g, "").includes("1,80,000"), (await body()).slice(0, 800));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
