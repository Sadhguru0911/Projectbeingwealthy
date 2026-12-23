// Backlog 635, 634, 636 (V5.4a, 30 Nov 2026): the holdings import asks the "same fund?" and "charges?" questions right after the statement is saved, in the import screen;
// anything left with Not now is on Home. The book here holds NO transactions (backlog 634: Home used to show nothing for such a book). Gemini is stubbed. Names and amounts are made up.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 900)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const OLDD = ago(150), NEWD = ago(10);
  const ln = (name, units, price) => ({ name, amc: "Alpha Pension Fund", units, currentValue: units * price, investedValue: units * 40, avgCost: null, currentPrice: price, isin: "", folioNumber: "", sectorOrCategory: "", status: "", instrumentKey: "name:" + name.toLowerCase() + "|alpha pension fund", keyReliable: false });
  const OLD = [ln("ALPHA PENSION FUND SCHEME E - TIER I", 1000, 50), ln("ALPHA PENSION FUND SCHEME C - TIER I", 500, 40)];
  const s1 = { id: "s1", accountId: "acc2", asOfDate: OLDD, importedAt: Date.now(), batchId: "hbs1", instrumentType: "MutualFund", totalCurrentValue: 1000 * 50 + 500 * 40, totalInvestedValue: 1000 * 40 + 500 * 40, reconciled: true, holdings: OLD };
  const seed = { accounts: [{ id: "acc2", institution: "Alpha Pension", nickname: "Alpha NPS", type: "mutualFund", uploadHistory: [] }], transactions: [], rules: [],
    merchantAliases: [{ id: "mg_bc", canonical: "Bank Charges", type: "category", variants: ["Bank Fee"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [s1], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const csv = "Scheme Name,Units,NAV,Invested Value,Current Value\n"
    + "NPS TRUST A/C ALPHA PENSION FUND SCHEME E - TIER I DIRECT,999,60,39960,59940\nNPS TRUST A/C ALPHA PENSION FUND SCHEME C - TIER I DIRECT,499,41,19960,20459\n";
  const csvFile = path.join(os.tmpdir(), "alpha-nps-new.csv"); fs.writeFileSync(csvFile, csv);

  async function session(label, steps) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1100 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const body = route.request().postData() || "";
      const text = /documentCategory/.test(body)
        ? { documentCategory: "nps_holding", confidence: "high", reasoning: "Scheme names and units" }
        : { documentType: "nps_holding", institution: "Alpha Pension", headerRowIndex: 0, skipRowIndices: [], columnMapping: { instrumentName: "Scheme Name", units: "Units", currentPrice: "NAV", investedValue: "Invested Value", currentValue: "Current Value" }, statementTotals: { asOfDate: NEWD, totalInvestedValue: 59920, totalCurrentValue: 80399 } };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(text) }] } }] }) });
    });
    const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));
    await p.goto(file); await p.waitForTimeout(800);
    await p.evaluate((x) => { localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, seed);
    await p.reload(); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    const r = await steps(p, store); await ctx.close(); return r;
  }
  const importIt = async (p) => {
    await p.click('button:has-text("Upload")'); await p.waitForTimeout(500);
    await p.setInputFiles('.bw-dropzone input[type=file]', csvFile); await p.waitForTimeout(2500);
    const sel = p.locator("select").filter({ has: p.locator('option[value="__new__"]') }).first();
    if (await sel.count()) await sel.selectOption("acc2");
    await p.click('button:has-text("Parse full file")'); await p.waitForTimeout(800);
    await p.click('button:has-text("Import 2 holdings")'); await p.waitForTimeout(1500);
  };
  const goHome = async (p) => { await p.click('button:has-text("Home")'); await p.waitForTimeout(800); await nav.openPane(p, "act"); await p.waitForTimeout(500); };
  const t = (p, id) => p.locator('[data-testid="' + id + '"]');
  const txt = (p, id) => t(p, id).first().innerText({ timeout: 1500 }).catch(() => "");

  // 1. Yes, Yes, then the charge card, Yes
  await session("Yes", async (p, store) => {
    await importIt(p);
    ok("right after the import the screen asks, with two same-fund cards", await t(p, "import-cards").count() === 1 && await t(p, "fundname-yes").count() === 2, await p.evaluate(() => document.body.innerText.slice(0, 400)));
    ok("each says Is this the same fund?, shows both names and the unit change", (await txt(p, "fundname-ask")) === "Is this the same fund?" && /SCHEME E/.test(await txt(p, "fundname-rows")) && /units/.test(await txt(p, "fundname-rows")), await txt(p, "fundname-rows"));
    await t(p, "fundname-yes").first().click(); await p.waitForTimeout(900);
    ok("after the first Yes one same-fund card is left", await t(p, "fundname-yes").count() === 1);
    await t(p, "fundname-yes").first().click(); await p.waitForTimeout(1200);
    ok("with both answered the charge card follows, on the same screen", await t(p, "charge-ask").count() === 1 && (await txt(p, "charge-ask")) === "Did charges take these units?", await p.evaluate(() => document.body.innerText.slice(0, 500)));
    const why = await txt(p, "charge-why"), rows = await txt(p, "charge-rows");
    ok("it says NPS charges are taken as units, names the estimate (units fallen times the newer price), and how it will be filed", /NPS charges are taken by cancelling units/.test(why) && /estimate/.test(why) && /One-Time, Necessary and Personal/.test(why), why);
    ok("it lists the funds and the sum: 1 unit x 60 and 1 unit x 41 = 101 in all", /60/.test(rows) && /41/.test(rows) && /101/.test(why), [rows, why]);
    ok("it offers Yes file under Bank Charges, Yes choose the group, No, and Not now", /Bank Charges/.test(await t(p, "charge-yes").innerText()) && await t(p, "charge-own").count() === 1 && await t(p, "charge-no").count() === 1 && await t(p, "charge-later").count() === 1);
    await t(p, "charge-yes").click(); await p.waitForTimeout(1800);
    ok("with everything answered the import screen is back to its start", await t(p, "import-cards").count() === 0 && await p.locator(".bw-dropzone").count() === 1);
    const s = await store(); const row = (s.transactions || []).find((x) => /^chg_/.test(x.id));
    ok("one expense was written on the account: debit, Expense, One-Time, Necessary, Personal, dated the statement, an estimate of 101", !!row && s.transactions.length === 1 && row.accountId === "acc2" && row.direction === "debit" && row.category === "Expense" && row.frequencyClass === "One-Time" && row.necessity === "Necessary" && row.purpose === "Personal" && row.date === NEWD && row.estimate === true && Math.abs(row.amount - 101) < 0.01, row);
    ok("its merchant joined the Bank Charges group, which kept its other name", (() => { const g = s.merchantAliases.find((x) => x.canonical === "Bank Charges"); return g && g.variants.includes("NPS charges") && g.variants.includes("Bank Fee"); })(), s.merchantAliases);
    ok("the answers are remembered: both funds joined, the charge pair answered", Object.keys(s.merchantLinks.fundLinks.sameAs).length === 2 && s.merchantLinks.fundLinks.charges[["acc2", OLDD, NEWD].join("|")] === "yes", s.merchantLinks.fundLinks);
    ok("the new snapshot's lines carry the old keys (the funds are joined)", JSON.stringify(s.holdingSnapshots.find((x) => x.id !== "s1").holdings.map((h) => h.instrumentKey)) === JSON.stringify(OLD.map((l) => l.instrumentKey)));
    ok("the account now records the statement's kind (backlog 639): assetSubtype NPS", ((s.accounts || []).find((x) => x.id === "acc2") || {}).assetSubtype === "NPS", (s.accounts || []).map((x) => [x.id, x.assetSubtype]));
    await goHome(p);
    ok("Home has no holdings note left to answer", (await txt(p, "home-fundname")) === "" && (await txt(p, "home-charges")) === "");
  });

  // 2. Not now on the same-fund cards: the screen resets, Home keeps the note (a book with no transactions)
  await session("Later", async (p, store) => {
    await importIt(p);
    await t(p, "fundname-later").first().click(); await p.waitForTimeout(600); await t(p, "fundname-later").first().click(); await p.waitForTimeout(1500);
    ok("Not now on both closes the questions and the import screen is ready for the next file", await t(p, "import-cards").count() === 0 && await p.locator(".bw-dropzone").count() === 1);
    const s = await store();
    ok("nothing was answered or written", Object.keys(s.merchantLinks ? s.merchantLinks.fundLinks.sameAs : {}).length === 0 && s.transactions.length === 0 && s.holdingSnapshots.length === 2);
    await goHome(p);
    const note = await txt(p, "home-fundname");
    ok("Home still asks (this book has no transactions)", /^2 fund names that may be the same fund/.test(note), note);
    await p.click('[data-testid="home-fundname"] button'); await p.waitForTimeout(600);
    ok("and the card there is the same card", (await txt(p, "fundname-ask")) === "Is this the same fund?");
  });

  // 3. No to the charge card: remembered, nothing written; the note on Home is gone
  await session("No", async (p, store) => {
    await importIt(p);
    await t(p, "fundname-yes").first().click(); await p.waitForTimeout(800); await t(p, "fundname-yes").first().click(); await p.waitForTimeout(1200);
    await t(p, "charge-no").click(); await p.waitForTimeout(1500);
    const s = await store();
    ok("No: no expense, the answer is remembered", s.transactions.length === 0 && s.merchantLinks.fundLinks.charges[["acc2", OLDD, NEWD].join("|")] === "no", s.merchantLinks.fundLinks);
    await goHome(p);
    ok("and Home does not offer it again", (await txt(p, "home-charges")) === "");
  });

  // 4. "I'll choose the group": the expense is written with no group, the groups untouched
  await session("Own", async (p, store) => {
    await importIt(p);
    await t(p, "fundname-yes").first().click(); await p.waitForTimeout(800); await t(p, "fundname-yes").first().click(); await p.waitForTimeout(1200);
    await t(p, "charge-own").click(); await p.waitForTimeout(1500);
    const s = await store(); const row = (s.transactions || []).find((x) => /^chg_/.test(x.id));
    ok("Yes, choose the group: the expense exists and the Bank Charges group did not gain the merchant", !!row && !s.merchantAliases.find((g) => g.canonical === "Bank Charges").variants.includes("NPS charges"), [row, s.merchantAliases]);
  });
  // 5. Not now on the charge card: Home keeps it, and the card there writes the expense
  await session("ChargeLater", async (p, store) => {
    await importIt(p);
    await t(p, "fundname-yes").first().click(); await p.waitForTimeout(800); await t(p, "fundname-yes").first().click(); await p.waitForTimeout(1200);
    await t(p, "charge-later").click(); await p.waitForTimeout(1500);
    ok("Not now on the charge card closes the questions without writing anything", await t(p, "import-cards").count() === 0 && (await store()).transactions.length === 0);
    await goHome(p);
    const note = await txt(p, "home-charges");
    ok("Home says one fall in units may be charges", /^1 fall in units that may be charges/.test(note), note);
    await p.click('[data-testid="home-charges"] button'); await p.waitForTimeout(700);
    ok("the card there is the same card, with the same amount", (await txt(p, "charge-ask")) === "Did charges take these units?" && /about/.test(await txt(p, "charge-why")) && /101/.test(await txt(p, "charge-why")), await txt(p, "charge-why"));
    await t(p, "charge-yes").click(); await p.waitForTimeout(1500);
    const s = await store(); const row = (s.transactions || []).find((x) => /^chg_/.test(x.id));
    ok("Yes on Home writes the expense and files it under Bank Charges", !!row && Math.abs(row.amount - 101) < 0.01 && s.merchantAliases.find((g) => g.canonical === "Bank Charges").variants.includes("NPS charges"), row);
  });
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
