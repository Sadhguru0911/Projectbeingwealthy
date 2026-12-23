// V5.7 step 8 (backlog 647, 659): a brokerage statement in dollars (Fidelity-shaped, made-up names and numbers) dropped on Upload is read by the holdings reader as MARKET holdings.
// Only a $ sign is printed, so the app asks which currency; the rate for the statement date is looked up (Gemini with Google Search, stubbed) or typed; nothing is converted or saved before
// the person confirms; the saved holdings are in rupees and keep the printed figures, the rate, its date and its source. Net Worth counts the rupee value.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const RATE = 89.9198, r2 = (x) => Math.round(x * 100) / 100;
  const holdingsAnswer = {
    documentType: "equity_holding", institution: "Example Brokerage", asOfDate: "2025-12-31", totalInvestedValue: null, totalCurrentValue: 7056.72, isComplete: true,
    currencyCode: null, currencyPrinted: "$", statementDpId: null, statementClientId: null,
    holdings: [
      { name: "EXAMPLE GOVERNMENT MONEY MARKET", ticker: "EXMMX", holdingKind: "core", units: 24.72, currentPrice: 1, currentValue: 24.72, investedValue: null, avgCost: null, isin: null },
      { name: "EXAMPLE HOLDINGS INC COM USD0.01", ticker: "EXH", holdingKind: "stock", units: 8, currentPrice: 879, currentValue: 7032, investedValue: 1163.22, avgCost: null, isin: null },
    ],
  };
  let rateMode = "search"; const sent = { classify: 0, read: 0, rate: 0, rateBodies: [] };
  async function open() {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1800 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const body = route.request().postData() || ""; let parts, extra = {};
      if (/RATE_DATE:/.test(body) && !/responseSchema/.test(body)) {
        sent.rate++; sent.rateBodies.push(body);
        if (rateMode === "refused" && /google_search/.test(body)) return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { message: "tool not supported" } }) });
        parts = [{ text: "RATE: " + RATE + "\nRATE_DATE: 2025-12-31\nKIND: FBIL reference rate\nSOURCE: FBIL" }];
        if (rateMode === "search") extra = { groundingMetadata: { groundingChunks: [{ web: { uri: "https://www.fbil.org.in/", title: "fbil.org.in" } }] } };
      } else if (/documentCategory/.test(body)) { sent.classify++; parts = [{ text: JSON.stringify({ documentCategory: "equity_holding", confidence: "high", reasoning: "brokerage statement" }) }]; }
      else { sent.read++; parts = [{ text: JSON.stringify(holdingsAnswer) }]; }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts }, ...extra }] }) });
    });
    await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
    const today = new Date().toISOString().slice(0, 10);
    const data = { accounts: [{ id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 50000 }] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true };
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
    return p;
  }
  const drop = async (p, name) => { const f = path.join(os.tmpdir(), name); fs.writeFileSync(f, "%PDF-1.4\n%brokerage\n"); await p.click('button:has-text("Upload")'); await p.waitForTimeout(400); await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2600); };
  const saved = async (p) => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const T = (p, id) => p.locator('[data-testid="' + id + '"]'); const body = (p) => p.evaluate(() => document.body.innerText);

  // ---- A: a lookup that finds a page, then the person confirms ----
  let p = await open();
  await drop(p, "brokerage-a.pdf");
  ok("the file is classified as a holdings statement and read once", sent.classify === 1 && sent.read === 1, sent);
  ok("only a $ sign is printed, so the card asks which currency and offers dollars without choosing one", await T(p, "fx-ask").count() === 1 && /\$ sign/.test(await T(p, "fx-ask").innerText()) && await T(p, "fx-ask-USD").count() === 1 && await T(p, "fx-ask-CAD").count() === 1);
  ok("there is no review table and no Import button yet, and nothing is saved", await p.locator('button:has-text("Import 2 holdings")').count() === 0 && (await saved(p)).accounts.length === 1 && (await saved(p)).holdingSnapshots.length === 0);
  await T(p, "fx-ask-USD").click(); await p.waitForTimeout(400);
  ok("after the choice the card shows the figures as printed, in USD, with the total as printed", /USD\)/.test(await T(p, "fx-title").innerText()) && /USD 7,032/.test(await T(p, "fx-printed").innerText()) && /USD 7,056.72/.test(await T(p, "fx-printed-total").innerText()), await T(p, "fx-printed").innerText());
  ok("Use this rate is not available until there is a rate", await T(p, "fx-confirm").isDisabled());
  await T(p, "fx-lookup").click(); await p.waitForTimeout(900);
  ok("one search call went out, with the code and the date only: no name, ticker or amount of any holding", sent.rate === 1 && /google_search/.test(sent.rateBodies[0]) && /1 USD on 2025-12-31/.test(sent.rateBodies[0]) && !/EXAMPLE|EXH|7032|7056|Brokerage/.test(sent.rateBodies[0]), sent.rateBodies[0] && sent.rateBodies[0].slice(0, 300));
  ok("the rate, its day and its source are on the card; it is not marked as an estimate", (await T(p, "fx-rate-input").inputValue()) === String(RATE) && (await T(p, "fx-rate-date").inputValue()) === "2025-12-31" && /FBIL reference rate/.test(await T(p, "fx-source").innerText()) && /fbil\.org\.in/.test(await T(p, "fx-source").innerText()) && await T(p, "fx-estimate-warning").count() === 0);
  ok("the rupee total at that rate is shown before anything is converted", /6,34,5(38|39)/.test(await T(p, "fx-rupee-total").innerText()), await T(p, "fx-rupee-total").innerText());
  ok("still nothing is saved", (await saved(p)).holdingSnapshots.length === 0);
  await T(p, "fx-confirm").click(); await p.waitForTimeout(700);
  ok("confirming shows the review table in rupees with the note saying how it was converted, and the Import button", await T(p, "fx-note").count() === 1 && new RegExp("USD at " + RATE + " rupees for 2025-12-31").test(await T(p, "fx-note").innerText()) && await p.locator('button:has-text("Import 2 holdings")').count() === 1 && /6,32,31[56]/.test((await body(p)).replace(/\s/g, "")), (await body(p)).slice(0, 600));
  await p.click('button:has-text("Import 2 holdings")'); await p.waitForTimeout(1800);
  const d = await saved(p);
  const acct = d.accounts.find((a) => a.institution === "Example Brokerage"); const snap = (d.holdingSnapshots || [])[0];
  ok("a demat account and one snapshot dated the statement's day were saved", acct && acct.type === "demat" && snap && snap.asOfDate === "2025-12-31" && snap.holdings.length === 2, [acct, snap && snap.asOfDate]);
  const gs = snap && snap.holdings.find((h) => h.ticker === "EXH"), mm = snap && snap.holdings.find((h) => h.ticker === "EXMMX");
  ok("the stock is kept in rupees at the confirmed rate, with its units, and its ticker and kind", gs && gs.currentValue === r2(7032 * RATE) && gs.investedValue === r2(1163.22 * RATE) && gs.units === 8 && gs.holdingKind === "stock", gs);
  ok("it keeps the printed figures, the rate, the day, how it was got and from where", gs && gs.fx && gs.fx.currency === "USD" && gs.fx.rate === RATE && gs.fx.rateDate === "2025-12-31" && gs.fx.by === "search" && gs.fx.kind === "FBIL reference rate" && gs.fx.printed.currentValue === 7032 && gs.fx.printed.investedValue === 1163.22 && gs.fx.printed.currentPrice === 879, gs && gs.fx);
  ok("the core money market line is a holding too, with no invested value invented", mm && mm.currentValue === r2(24.72 * RATE) && mm.holdingKind === "core" && (mm.investedValue == null), mm);
  ok("the snapshot total is the sum of the rupee lines", Math.abs(snap.totalCurrentValue - (r2(24.72 * RATE) + r2(7032 * RATE))) < 0.011, snap.totalCurrentValue);
  ok("the par value in the stock's name did not become the currency", !/USD0\.01/.test(String(acct.nickname)) && gs.fx.currency === "USD");
  await p.click('button:has-text("Net Worth")'); await p.waitForTimeout(900);
  ok("Net Worth counts the rupee value (bank 50,000 + about 6,34,539 = 6,84,539), never the 7,056 dollars", /6,84,53(8|9)/.test((await body(p)).replace(/\s/g, "")) && !/7,056/.test(await body(p)), (await body(p)).slice(0, 500));
  await p.context().close();

  // ---- B: search refused: the rate is labelled an AI estimate; the person types her own and it is kept as hers ----
  rateMode = "refused"; p = await open();
  await drop(p, "brokerage-b.pdf"); await T(p, "fx-ask-USD").click(); await p.waitForTimeout(300);
  await T(p, "fx-lookup").click(); await p.waitForTimeout(1200);
  ok("search was refused once and asked again without it", sent.rateBodies.filter((x) => /google_search/.test(x)).length === 2 && sent.rateBodies.filter((x) => !/google_search/.test(x)).length === 1, sent.rate);
  ok("the rate is labelled Estimated by AI, please check, and is not saved or used until the person clicks", await T(p, "fx-estimate-warning").count() === 1 && /Estimated by AI, please check/.test(await T(p, "fx-estimate-warning").innerText()) && !(await T(p, "fx-confirm").isDisabled()) && (await saved(p)).holdingSnapshots.length === 0);
  await T(p, "fx-rate-input").fill("90"); await p.waitForTimeout(200);
  ok("typing a rate changes its label to a rate typed by her, and the AI warning goes", /typed/.test(await T(p, "fx-source").innerText()) && await T(p, "fx-estimate-warning").count() === 0);
  await T(p, "fx-rate-date").fill("2026-01-05"); await p.waitForTimeout(200);
  ok("a rate dated after the statement is refused with the reason", await T(p, "fx-confirm").isDisabled() && /after the statement date/.test(await T(p, "fx-problems").innerText()));
  await T(p, "fx-rate-date").fill("2025-12-31"); await T(p, "fx-confirm").click(); await p.waitForTimeout(500);
  await T(p, "fx-change").click(); await p.waitForTimeout(400);
  ok("Change rate goes back to the card with the figures as printed, nothing saved", await T(p, "fx-card").count() === 1 && /USD 7,032/.test(await T(p, "fx-printed").innerText()) && (await saved(p)).holdingSnapshots.length === 0);
  await T(p, "fx-confirm").click(); await p.waitForTimeout(400); await p.click('button:has-text("Import 2 holdings")'); await p.waitForTimeout(1800);
  const d2 = await saved(p); const h2 = d2.holdingSnapshots[0].holdings.find((h) => h.ticker === "EXH");
  ok("the saved holding is at her rate 90 and records that she typed it", h2 && h2.currentValue === 632880 && h2.fx.rate === 90 && h2.fx.by === "typed" && h2.fx.source === "you", h2 && h2.fx);
  await p.context().close();
  await b.close();
  console.log(fail ? `\n${fail} FAILED` : "\nall passed"); process.exit(fail ? 1 : 0);
})();
