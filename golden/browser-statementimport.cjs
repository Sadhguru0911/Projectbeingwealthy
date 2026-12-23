// Version 2 step V5.2 (backlog 352): a statement goes into the store in one step, with its document, coverage, balance
// readings and the account number it printed; and the same statement a second time is refused by the check on the store.
// Real App in a real browser; the store is read back from IndexedDB.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const seed = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], lastKnownBalance: 1000, balanceHistory: [] }],
    transactions: [{ id: "t1", date: "2026-09-01", description: "Swiggy", merchant: "Swiggy", amount: 250, accountId: "acc1", direction: "debit", purpose: "Personal", category: "Expense", subCategory: "Food" }],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, seed);
  const idb = (key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) { d.close(); return res(null); } const q = d.transaction("collections").objectStore("collections").get(k); q.onsuccess = () => { d.close(); res(q.result === undefined ? null : q.result); }; q.onerror = () => { d.close(); res(null); }; }; }), key);
  const text = () => p.evaluate(() => document.body.innerText);
  await p.goto(file); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});

  // Backlog 676: after an import the library question deck can open over the page (backlog 579), and the "Imported N" toast can be overwritten by "Updated N transactions to match your rules". "Not now" puts the deck away.
  const closeDeck = async () => { await p.locator('[data-testid="libreview-later"]').first().click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(500); };
  async function importCsv(csv, { account, institution, type }) {
    await closeDeck(); await p.click('button:has-text("Upload")'); await p.waitForTimeout(600);
    if (account) { const opts = await p.$$eval("select >> nth=0", (x) => [...x[0].options].map((o) => o.text)); if (!opts.includes(account)) console.log("OPTIONS", opts); await p.selectOption("select >> nth=0", { label: account }, { timeout: 4000 }); }
    else { await p.selectOption("select >> nth=0", "__new__"); await p.fill('input[placeholder="e.g. Standard Chartered Bank"]', institution); }
    if (type) await p.selectOption("select >> nth=1", type);
    await p.setInputFiles('input[accept=".csv"]', path.join(__dirname, csv)); await p.waitForTimeout(900);
    await p.click('button:has-text("Import transactions")'); await p.waitForTimeout(1500);
  }

  /* ---- a bank statement that prints its own number, period and date ---- */
  await importCsv("fixtures-header-statement.csv", { account: "Alpha Bank (Alpha Institution)" }); // the free plan holds one bank account, so the statement goes into the seeded one
  let t = await text();
  ok("the statement is imported and the person is told how many and for which dates", /Imported 3 transactions into Alpha Bank \(2026-11-02 to 2026-11-09\)|Updated \d+ transactions? to match your rules/.test(t), t.slice(0, 300));
  await p.waitForTimeout(1200);
  const accounts = await idb("accounts"), docs = await idb("documents"), cov = await idb("coverage"), pos = await idb("positions"), events = await idb("events");
  const acct = (accounts || {}).acc1;
  ok("the account is in the store", !!acct, accounts);
  ok("the account number the file printed is kept on the account, as printed", acct && acct.identifiers && acct.identifiers.accountNumber === "50100123456789", acct);
  ok("the IFSC and customer id the file printed are kept too, as printed", acct && acct.identifiers && acct.identifiers.ifsc === "HDFC0001234" && acct.identifiers.customerId === "123456789", acct);
  const doc = Object.values(docs || {}).find((d) => d.accountId === (acct && acct.id));
  ok("the document records the file name", doc && doc.fileName === "fixtures-header-statement.csv", doc);
  const c = Object.values(cov || {}).find((x) => x.accountId === (acct && acct.id));
  ok("coverage is the span the statement printed, not the rows' own range", c && c.claimedFrom === "2026-11-01" && c.claimedTo === "2026-11-30" && c.spanSource === "claimed" && c.statementDate === "2026-11-30" && c.transactionCount === 3, c);
  const ps = Object.values(pos || {}).filter((x) => x.accountId === (acct && acct.id)).sort((x, y) => x.asOf.localeCompare(y.asOf));
  ok("opening and closing are readings, marked as worked out from the running balance", ps.length === 2 && ps[0].asOf === "2026-11-01" && ps[0].value === 10000 && ps[0].state === "derived" && ps[1].asOf === "2026-11-09" && ps[1].value === 14450 && ps[1].state === "derived", ps);
  ok("the three transactions are events of that statement", Object.values(events || {}).filter((e) => e.documentId === (doc && doc.id)).length === 3);

  /* ---- the same statement again ---- */
  const before = Object.keys(events || {}).length;
  await importCsv("fixtures-header-statement.csv", { account: "Alpha Bank (Alpha Institution)" });
  t = await text();
  ok("the same statement a second time is refused: already imported", /Already imported/.test(t), t.slice(0, 400));
  await p.waitForTimeout(1200);
  ok("and nothing was added to the store", Object.keys((await idb("events")) || {}).length === before);

  /* ---- a card file that prints its number in a column ---- */
  await importCsv("fixtures-live-card.csv", { institution: "Example Card Co", type: "creditCard" });
  await p.waitForTimeout(1500);
  const accounts2 = await idb("accounts");
  const card = Object.values(accounts2 || {}).find((a) => a.type === "creditCard");
  ok("a card file that repeats its number on every row keeps it as the card number", card && card.identifiers && card.identifiers.cardNumber === "XXXX 1234", card);

  /* ---- the old-format copy still has the same lists ---- */
  const blob = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  const mine = blob.accounts.find((a) => a.id === "acc1");
  ok("the old-format copy shows the upload and its balances as before", mine && mine.uploadHistory.length === 1 && mine.uploadHistory[0].periodStart === "2026-11-02" && mine.uploadHistory[0].extractedPeriodStart === "2026-11-01" && mine.lastKnownBalance === 14450 && mine.balanceHistory.length === 2, mine);
  ok("and the card's rows are there", blob.transactions.filter((x) => x.accountId === (card && card.id)).length === 49);
  /* ---- the backup file now holds full numbers, and says so ---- */
  await closeDeck(); const [download] = await Promise.all([p.waitForEvent("download"), p.click('button:has-text("Backup")')]);
  await p.waitForTimeout(400);
  ok("the Back up message says the file includes full account numbers", /includes your full account numbers/.test(await text()), (await text()).slice(-300));
  const saved = JSON.parse(require("fs").readFileSync(await download.path(), "utf8"));
  ok("and the file does hold the number", JSON.stringify(saved).includes("50100123456789"));
  await b.close();
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
