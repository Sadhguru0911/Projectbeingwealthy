// Backlog 624, step 5 (28 Nov 2026): the printed-counterparty name as a card. A row the AI gave no name has the app's guess from the bank line as its key; when the bank printed a
// counterparty, Home asks once ("Name them that?"). Yes: the payments take the printed name as their key (source counterparty printed) and their rule takes the text, so their filing does
// not change. No: nothing changes and it is not asked again. A printed counterparty equal to the key only changes the label, with no card. Names and amounts are made up.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 900)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const row = (id, n, cp, extra) => ({ id, date: ago(n), description: cp, merchant: "Zz Guess", amount: 400, accountId: "acc1", direction: "debit", purpose: "Personal", category: "Expense", subCategory: "Fees", matchedRuleId: "r1", aiRegime: true, labelSource: "engine", frequencyClass: "Irregular", control: "Flexible", necessity: "Necessary", importBatchId: "b1", parts: { counterpartyName: cp }, ...extra });
  const fil = { category: "Expense", subCategory: "Fees", purpose: "Personal", group: "Fees", necessity: "Necessary", control: "Flexible", frequencyClass: "Irregular", frequency: null };
  const seed = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(60), periodEnd: ago(1), transactionCount: 3 }], lastKnownBalance: 1000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(60) }],
    transactions: [row("t1", 20, "Zz Tax Portal 77", { description: "IB: ZZ TAX PORTAL 77 0045400730" }), row("t2", 10, "Zz Tax Portal 77", { description: "IB: ZZ TAX PORTAL 77 0045458532" }),
      row("t3", 5, "Bill payment", { merchant: "Bill Payment", matchedRuleId: "r2", description: "Bill payment" })],
    rules: [{ id: "r1", pattern: "IB ZZ TAX", source: "learned", priority: 1009, matchMode: "equals", ...fil }, { id: "r2", pattern: "BILL PAYMENT", source: "learned", priority: 1012, matchMode: "equals", ...fil }],
    merchantAliases: [{ id: "mg1", canonical: "Fees", type: "category", variants: ["IB ZZ TAX", "Bill Payment", "BILL PAYMENT"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  async function book(answerTestId, label) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, seed);
    const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));
    await p.goto(file); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    let s = await store(); const t = (id) => s.transactions.find((x) => x.id === id) || {}, keys = () => s.matchKeys || {};
    ok(label + ": on open the row whose printed text equals its key is marked printed (label only) and the others keep the app's guess", t("t3").printedKey === true && keys()[t("t3").matchKeyId].source === "counterparty printed" && !t("t1").printedKey && keys()[t("t1").matchKeyId].source === "bank text" && keys()[t("t1").matchKeyId].text === "IB ZZ TAX", [t("t3"), t("t1")]);
    await p.click("text=Act", { timeout: 2000 }).catch(() => {}); await p.waitForTimeout(600);
    const note = await p.locator('[data-testid="home-printedname"]').innerText().catch(() => "");
    ok(label + ": Home says one name the bank printed is waiting (the label-only row is not asked)", note.startsWith("1 merchant name"), note);
    await p.click('[data-testid="home-printedname"] button'); await p.waitForTimeout(700);
    const ask = await p.locator('[data-testid="printedname-ask"]').innerText().catch(() => ""), why = await p.locator('[data-testid="printedname-why"]').innerText().catch(() => "");
    ok(label + ": the card shows the printed name and says what yes and no do", /Zz Tax Portal 77/.test(ask) && /IB ZZ TAX/.test(why) && /keep their filing/.test(why) && /won.t ask again/.test(why), [ask, why]);
    await p.click('[data-testid="' + answerTestId + '"]'); await p.waitForTimeout(1500);
    s = await store(); const out = { s, t, keys: keys(), rule: s.rules.find((r) => r.id === "r1"), links: s.merchantLinks };
    await p.waitForTimeout(500); await ctx.close(); return out;
  }
  { const r = await book("printedname-yes", "Yes");
    ok("Yes: both payments are marked and their key is the printed text, source counterparty printed, with no reason", ["t1", "t2"].every((id) => r.t(id).printedKey === true && r.keys[r.t(id).matchKeyId].text === "ZZ TAX PORTAL 77" && r.keys[r.t(id).matchKeyId].source === "counterparty printed" && !r.t(id).keyReason), [r.t("t1"), r.t("t2")]);
    ok("Yes: their rule takes the printed text and the payments keep the rule and the filing", r.rule.pattern === "ZZ TAX PORTAL 77" && ["t1", "t2"].every((id) => r.t(id).matchedRuleId === "r1" && r.t(id).category === "Expense" && r.t(id).subCategory === "Fees"), [r.rule, r.t("t1")]);
    ok("Yes: the answer is remembered, and the display name of the payments is untouched", r.links.printedKeys["ib zz tax|zz tax portal 77"] === "yes" && r.t("t1").merchant === "IB ZZ TAX", r.links); }
  { const r = await book("printedname-no", "No");
    ok("No: the key, the rule and the filing are exactly as they were, and the answer is remembered", ["t1", "t2"].every((id) => !r.t(id).printedKey && r.keys[r.t(id).matchKeyId].text === "IB ZZ TAX") && r.rule.pattern === "IB ZZ TAX" && r.links.printedKeys["ib zz tax|zz tax portal 77"] === "no", [r.t("t1"), r.rule, r.links]); }
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
