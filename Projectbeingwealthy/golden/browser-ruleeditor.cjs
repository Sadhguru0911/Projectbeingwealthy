// Version 2 step V5.3b.4 (RULE_MATCH_MODEL.md section 14.2): the rule editor shows the match as three labelled fields (counterparty text, remark text,
// contains or equals) in a book on the Match model, and says on its Save button how many rows the save would change.
// Checked in a real browser:
//  - the editor shows the three fields filled from the rule; the Rules table shows the mode;
//  - changing the mode gives the count of rows that would change, and saving makes the rule typed and re-files those rows;
//  - changing only the classification leaves the rule's source and match alone;
//  - a remark-only rule gets a counterparty text and so becomes a text + remark rule (the two forms are one editor);
//  - a match with neither text cannot be saved;
//  - a book with no rule on the Match model keeps the single Pattern box.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const upi = (name, remark) => `UPI/603748734965/ ${name} /X@OKSBI /IOBA0000050/ 005001000047635/${remark}/ 603748734965/INDIAN OVERSEAS BANK/`;
  const tx = (id, n, description, aiKey, extra) => ({ id, date: ago(n), description, merchant: aiKey, aiKey, aiMerchant: aiKey, amount: 100, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", ...extra });
  const filed = { category: "Expense", frequencyClass: "Recurring", frequency: "Monthly", control: "Mandatory" };
  const rule = (id, pattern, o) => ({ id, pattern, source: "learned", priority: pattern.length + 1000, category: "Expense", subCategory: "Utilities", frequencyClass: "Recurring", frequency: "Monthly", control: "Mandatory", purpose: "Personal", ...o });
  const base = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(40), periodEnd: ago(1), transactionCount: 5 }], lastKnownBalance: 1000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(40) }],
    merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const onModel = { ...base,
    transactions: [
      tx("t1", 5, "NEFT/BESCOM", "BESCOM", { ...filed, subCategory: "Utilities", matchedRuleId: "rBescom" }),
      tx("t2", 4, "NEFT/BESCOM BILL", "BESCOM BILL", { category: "Expense", subCategory: "Other", frequencyClass: "Irregular", control: "Flexible", handEdited: true }),
      tx("t3", 3, upi("ARIJIT PAUL", "RAPIDO COMMUNITE"), "ARIJIT PAUL", { ...filed, subCategory: "Transport", matchedRuleId: "rComm" }),
      tx("t4", 2, upi("ARIJIT PAUL", "LUNCH"), "ARIJIT PAUL", { ...filed, subCategory: "Family", matchedRuleId: "rArijit" }),
      tx("t5", 1, "NEFT/BESCOM BILL", "BESCOM BILL", {}),
    ],
    rules: [
      rule("rBescom", "bescom", { matchMode: "equals" }),
      rule("rArijit", "arijit paul", { matchMode: "equals", subCategory: "Family" }),
      rule("rComm", "communite", { scope: "remark", remarkKey: "COMMUNITE", matchMode: "contains", subCategory: "Transport" }),
    ] };
  const legacy = { ...base,
    transactions: [tx("t1", 5, "NEFT/BESCOM", "BESCOM", { ...filed, subCategory: "Utilities", matchedRuleId: "rBescom" })],
    rules: [rule("rBescom", "bescom")] };

  async function open(data) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('button:has-text("Rules")'); await p.waitForTimeout(700);
    return { ctx, p };
  }
  const store = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));

  // ---- a book on the Match model
  { const { ctx, p } = await open(onModel);
    const edit = async (text) => { await p.click(`tr:has-text("${text}") [data-testid="edit-rule"]`); await p.waitForTimeout(400); };
    const saveBtn = () => p.textContent('[data-testid="rule-save"]');
    const impact = async () => (await p.textContent('[data-testid="rule-impact"]')) || "";
    ok("the Rules table shows the rule's mode", /equals/.test((await p.textContent('tr:has-text("bescom")')) || ""));

    // 1. the three fields, filled from the rule
    await edit("bescom");
    ok("the editor shows the three labelled fields", !!(await p.$('[aria-label="Counterparty text"]')) && !!(await p.$('[aria-label="Remark text"]')) && !!(await p.$('[aria-label="Match mode"]')) && !(await p.$('[aria-label="Pattern"]')));
    ok("they hold the rule's counterparty text, no remark, and equals", (await p.inputValue('[aria-label="Counterparty text"]')) === "bescom" && (await p.inputValue('[aria-label="Remark text"]')) === "" && (await p.inputValue('[aria-label="Match mode"]')) === "equals");
    ok("with nothing changed the Save button says no rows change", /Save · 0 rows change/.test(await saveBtn()), await saveBtn());

    // 2. equals -> contains reaches the unlabelled BESCOM BILL row
    await p.selectOption('[aria-label="Match mode"]', "contains"); await p.waitForTimeout(300);
    ok("contains would reach one more row: the Save button says 1 row changes", /Save · 1 row change/.test(await saveBtn()), await saveBtn());
    ok("the line under it says what happens", /1 row keep this rule/.test(await impact()) || /1 row keeps/.test(await impact()) || /keep this rule/.test(await impact()), await impact());
    ok("and that one row starts following it; the hand-edited row is never touched", /1 row start following it/.test(await impact()) && !/2 rows start/.test(await impact()), await impact());
    await p.click('[data-testid="rule-save"]'); await p.waitForTimeout(1200);
    let s = await store(p); let r = s.rules.find((x) => x.id === "rBescom");
    ok("saving changed the match: contains, and the rule is now typed", r.matchMode === "contains" && r.source === "user", r);
    ok("the unlabelled row now follows the rule", (s.transactions.find((t) => t.id === "t5") || {}).matchedRuleId === "rBescom", s.transactions.find((t) => t.id === "t5"));
    ok("the hand-edited row is as it was", (s.transactions.find((t) => t.id === "t2") || {}).subCategory === "Other", s.transactions.find((t) => t.id === "t2"));

    // 3. only the classification: the source and the match stay
    await edit("arijit paul");
    await p.selectOption('[data-testid="rule-editor"] [aria-label="Necessity"]', "Lifestyle"); await p.waitForTimeout(300);
    await p.click('[data-testid="rule-save"]'); await p.waitForTimeout(1200);
    s = await store(p); r = s.rules.find((x) => x.id === "rArijit");
    ok("a change to the classification alone leaves the source and the match", r.source === "learned" && r.matchMode === "equals" && r.pattern === "arijit paul" && !r.matchRemark && r.control === "Flexible", r);

    // 4. a match needs a text
    await edit("communite");
    ok("a remark-only rule shows its words in the remark field and nothing in the counterparty field", (await p.inputValue('[aria-label="Counterparty text"]')) === "" && (await p.inputValue('[aria-label="Remark text"]')) === "communite");
    await p.fill('[aria-label="Remark text"]', ""); await p.waitForTimeout(200);
    ok("with neither text filled in the Save button is off", await p.isDisabled('[data-testid="rule-save"]'));

    // 5. one form: a counterparty text turns the remark rule into text + remark
    await p.fill('[aria-label="Remark text"]', "Communite"); await p.fill('[aria-label="Counterparty text"]', "Arijit Paul"); await p.waitForTimeout(300);
    ok("the count is there for this edit too", /Save · \d+ rows? change/.test(await saveBtn()), await saveBtn());
    await p.click('[data-testid="rule-save"]'); await p.waitForTimeout(1200);
    s = await store(p); r = s.rules.find((x) => x.id === "rComm");
    ok("the remark rule became a counterparty rule with a remark", r.pattern === "arijit paul" && r.matchRemark === "communite" && !r.scope && !r.remarkKey && r.matchMode === "contains" && r.source === "user", r);
    ok("the Rules table shows both texts", /Remark:\s*communite/i.test((await p.textContent('tr:has-text("arijit paul")')) || ""), await p.textContent('tr:has-text("arijit paul")'));
    await ctx.close(); }

  // ---- a book that is not on the Match model keeps the one Pattern box
  { const { ctx, p } = await open(legacy);
    await p.click('tr:has-text("bescom") [data-testid="edit-rule"]'); await p.waitForTimeout(400);
    ok("a book with no rule on the Match model keeps the single Pattern box", !!(await p.$('[aria-label="Pattern"]')) && !(await p.$('[aria-label="Counterparty text"]')));
    await p.fill('[aria-label="Pattern"]', "bescom bill"); await p.click('[data-testid="rule-save"]'); await p.waitForTimeout(1000);
    const s = await store(p); const r = s.rules.find((x) => x.id === "rBescom");
    ok("and saving there writes no Match model field", r.pattern === "bescom bill" && !r.matchMode && !r.matchRemark, r);
    await ctx.close(); }

  // ---- optional: the real book, migrated (BW_REAL_BACKUP = a backup written by tools/migrateBackup.mjs; never committed)
  if (process.env.BW_REAL_BACKUP) {
    const real = JSON.parse(require("fs").readFileSync(process.env.BW_REAL_BACKUP, "utf8")).data;
    const { ctx, p } = await open(real); await p.waitForTimeout(3000);
    const FIELDS = ["category", "subCategory", "frequencyClass", "frequency", "control", "purpose", "linkedAccountId", "matchedRuleId"];
    const before = (await store(p)).transactions;
    // the rule on equals that follows the most rows, so the count is not trivially zero
    const pick = await p.evaluate(() => { let best = -1, n = -1; [...document.querySelectorAll("table tbody tr")].forEach((tr, i) => { const m = tr.querySelector('[data-testid="rule-mode"]'); const c = Number((tr.children[2] || {}).textContent); if (m && m.textContent === "equals" && c > n) { n = c; best = i; } }); return best; });
    const row = p.locator("table tbody tr").nth(pick);
    ok("the real book has a rule on the Match model with a mode to edit", pick >= 0 && (await row.count()) === 1);
    await row.locator('[data-testid="edit-rule"]').click(); await p.waitForTimeout(500);
    ok("the real book's editor shows the three fields", !!(await p.$('[aria-label="Counterparty text"]')) && !!(await p.$('[aria-label="Remark text"]')) && !!(await p.$('[aria-label="Match mode"]')));
    await p.selectOption('[aria-label="Match mode"]', "contains"); await p.waitForTimeout(600);
    const label = (await p.textContent('[data-testid="rule-save"]')) || ""; const said = Number((label.match(/(\d+) rows? change/) || [])[1]);
    console.log("     the editor said:", label, "|", ((await p.textContent('[data-testid="rule-impact"]')) || "").slice(0, 200));
    await p.click('[data-testid="rule-save"]'); await p.waitForTimeout(1800);
    const after = (await store(p)).transactions; const byId = new Map(before.map((t) => [t.id, t]));
    const did = after.filter((t) => { const o = byId.get(t.id) || {}; return FIELDS.some((f) => (o[f] == null ? null : o[f]) !== (t[f] == null ? null : t[f])); }).length;
    ok("the count on the Save button is the number of rows that really changed", said === did, { said, did });
    await ctx.close();
  }

  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
