// Backlog 632, 386 (V5.4a, 30 Nov 2026): "Is this the same fund?". A holding whose name was reworded between two snapshots of one account (the real case: the Protean NPS funds) is asked
// about once on Home. Yes: the new snapshot's line takes the old key (the name stays as printed) and the answer is remembered. No: remembered, never asked again. Not now: asked again.
// A remembered Yes is applied silently to a later statement. Names and amounts are made up.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 900)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const fil = { category: "Expense", subCategory: "Fees", purpose: "Personal", group: "Fees", necessity: "Necessary", control: "Flexible", frequencyClass: "Irregular", frequency: null };
  const txn = { id: "t3", date: ago(5), description: "Bill payment", merchant: "Bill Payment", amount: 400, accountId: "acc1", direction: "debit", purpose: "Personal", category: "Expense", subCategory: "Fees", matchedRuleId: "r2", aiRegime: true, labelSource: "engine", frequencyClass: "Irregular", control: "Flexible", necessity: "Necessary", importBatchId: "b1", parts: { counterpartyName: "Bill payment" } };
  const ln = (name, units, extra) => ({ name, amc: "Alpha Pension Fund", units, currentValue: units * 50, investedValue: units * 40, avgCost: null, currentPrice: 50, isin: "", folioNumber: "", sectorOrCategory: "", status: "", instrumentKey: "name:" + name.toLowerCase() + "|alpha pension fund", keyReliable: false, ...extra });
  const snap = (id, n, lines) => ({ id, accountId: "acc2", asOfDate: ago(n), importedAt: Date.now(), batchId: "hb" + id, instrumentType: "NPS", totalCurrentValue: lines.reduce((s, l) => s + l.currentValue, 0), totalInvestedValue: lines.reduce((s, l) => s + l.investedValue, 0), reconciled: true, holdings: lines });
  const OLD = [ln("ALPHA PENSION FUND SCHEME E - TIER I", 1000), ln("ALPHA PENSION FUND SCHEME C - TIER I", 500)];
  const NEW = [ln("NPS TRUST A/C ALPHA PENSION FUND SCHEME E - TIER I DIRECT", 999), ln("NPS TRUST A/C ALPHA PENSION FUND SCHEME C - TIER I DIRECT", 499.5)];
  const accounts = [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(60), periodEnd: ago(1), transactionCount: 1 }], lastKnownBalance: 1000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(60) },
    { id: "acc2", institution: "Alpha Pension", nickname: "Alpha NPS", type: "mutualFund", assetSubtype: "NPS", uploadHistory: [] }];
  const base = { accounts, transactions: [txn], rules: [{ id: "r2", pattern: "BILL PAYMENT", source: "learned", priority: 1012, matchMode: "equals", ...fil }],
    merchantAliases: [{ id: "mg1", canonical: "Fees", type: "category", variants: ["Bill Payment", "BILL PAYMENT"] }], budgets: {}, cashBuffer: 0, goals: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  async function open(seed, label, steps) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));
    // Seed once, after the first load, then reload: an init script that seeds "when not seeded yet" can run again on a later reload, find nothing, and overwrite what the app saved.
    await p.goto(file); await p.waitForTimeout(800);
    await p.evaluate((x) => { localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, seed);
    await p.reload(); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click("text=Act", { timeout: 2000 }).catch(() => {}); await p.waitForTimeout(600);
    const r = await steps(p, store); await ctx.close(); return r;
  }
  async function reloadKeep(p) {
    await p.waitForTimeout(2500); await p.reload(); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1000 }).catch(() => {}); await p.click("text=Act", { timeout: 2000 }).catch(() => {}); await p.waitForTimeout(600);
  }
  const noteOf = (p) => p.locator('[data-testid="home-fundname"]').innerText({ timeout: 1500 }).catch(() => "");
  const keysOf = (s, id) => s.holdingSnapshots.find((x) => x.id === id).holdings.map((h) => h.instrumentKey);

  // 1. Yes to both
  await open({ ...base, holdingSnapshots: [snap("s1", 150, OLD), snap("s2", 10, NEW)] }, "Yes", async (p, store) => {
    const note = await noteOf(p);
    ok("Yes case: Home says two fund names may be the same fund", /^2 fund names that may be the same fund/.test(note), note);
    await p.click('[data-testid="home-fundname"] button'); await p.waitForTimeout(700);
    const ask = await p.locator('[data-testid="fundname-ask"]').innerText().catch(() => ""), why = await p.locator('[data-testid="fundname-why"]').innerText().catch(() => ""), rows = await p.locator('[data-testid="fundname-rows"]').innerText().catch(() => "");
    ok("the card asks 'Is this the same fund?', shows both names with units, and says the units are almost the same", ask === "Is this the same fund?" && /almost the same/.test(why) && /ALPHA PENSION FUND SCHEME E/.test(rows) && /NPS TRUST A\/C ALPHA PENSION FUND SCHEME E/.test(rows) && /1,000 units/.test(rows) && /999 units/.test(rows), [ask, why, rows]);
    ok("the card has Yes, No and Not now", await p.locator('[data-testid="fundname-yes"]').count() === 1 && await p.locator('[data-testid="fundname-no"]').count() === 1 && await p.locator('[data-testid="fundname-later"]').count() === 1);
    await p.click('[data-testid="fundname-yes"]'); await p.waitForTimeout(900);
    await p.click('[data-testid="fundname-yes"]'); await p.waitForTimeout(1500);
    const s = await store();
    ok("Yes to both: the new snapshot's lines carry the old keys, the old snapshot is unchanged", JSON.stringify(keysOf(s, "s2")) === JSON.stringify(keysOf(s, "s1")) && JSON.stringify(keysOf(s, "s1")) === JSON.stringify(OLD.map((l) => l.instrumentKey)), [keysOf(s, "s1"), keysOf(s, "s2")]);
    ok("the names stay as each statement printed them; units and values are untouched", s.holdingSnapshots.find((x) => x.id === "s2").holdings.every((h, i) => h.name === NEW[i].name && h.units === NEW[i].units && h.currentValue === NEW[i].currentValue));
    ok("both answers are remembered", Object.keys((s.merchantLinks || {}).fundLinks.sameAs).length === 2, s.merchantLinks);
    await reloadKeep(p);
    { const n = await noteOf(p); const s2 = await store(); ok("after a reload nothing is asked again", n === "", [n, Object.keys((s2.merchantLinks || {}).fundLinks || {}), (s2.merchantLinks.fundLinks || {}).sameAs, keysOf(s2, "s2")]); }
  });
  // 2. No to one, Not now to the other
  await open({ ...base, holdingSnapshots: [snap("s1", 150, OLD), snap("s2", 10, NEW)] }, "No", async (p, store) => {
    await p.click('[data-testid="home-fundname"] button'); await p.waitForTimeout(700);
    await p.click('[data-testid="fundname-no"]'); await p.waitForTimeout(900);
    await p.click('[data-testid="fundname-later"]'); await p.waitForTimeout(1500);
    const s = await store();
    ok("No: nothing is rewritten and the answer is remembered; Not now records nothing", JSON.stringify(keysOf(s, "s2")) === JSON.stringify(NEW.map((l) => l.instrumentKey)) && Object.keys(s.merchantLinks.fundLinks.notSame).length === 1 && Object.keys(s.merchantLinks.fundLinks.sameAs).length === 0, s.merchantLinks);
    await reloadKeep(p);
    const note = await noteOf(p);
    ok("after a reload only the one left with Not now is asked", /^1 fund name that may be the same fund/.test(note), note);
  });
  // 3. a remembered Yes is applied silently to a later statement that prints the new names
  const same = {}; NEW.forEach((l, i) => { same["acc2|" + l.instrumentKey.toLowerCase()] = OLD[i].instrumentKey; });
  await open({ ...base, merchantLinks: { groups: [], notSame: [], later: {}, shortNames: {}, printedKeys: {}, fundLinks: { sameAs: same, notSame: {} } }, holdingSnapshots: [snap("s1", 150, OLD), snap("s3", 5, NEW)] }, "Later", async (p, store) => {
    await p.waitForTimeout(800);
    const s = await store();
    ok("a later statement printing the remembered new names takes the old keys on open, with no question", JSON.stringify(keysOf(s, "s3")) === JSON.stringify(OLD.map((l) => l.instrumentKey)) && (await noteOf(p)) === "", [keysOf(s, "s3"), await noteOf(p)]);
  });
  // 4. ISIN-keyed funds and single snapshots are never asked
  await open({ ...base, holdingSnapshots: [snap("s1", 150, [ln("Gamma Equity Fund", 10, { isin: "INE0000001", instrumentKey: "isin:INE0000001", keyReliable: true })]), snap("s2", 10, [ln("Gamma Equity Fund Direct", 10, { isin: "INE0000001", instrumentKey: "isin:INE0000001", keyReliable: true })])] }, "ISIN", async (p) => {
    ok("a fund whose ISIN is the same in both statements is never asked about", (await noteOf(p)) === "");
  });
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
