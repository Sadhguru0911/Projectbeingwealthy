// Backlog 431 and 365 (version 2 step V5.3): no row is left naming a rule that no longer exists, and a rule that names a group is linked to it by id.
//   1  a person's saved rows that name a rule that is not there let go of it at load, keep their label, and Re-apply leaves them alone
//   2  deleting a rule on the Rules tab: the rows it labelled stop naming it and keep their label
//   3  confirming one way of filing a merchant (Conflicts): the rows now name the rule that was made, not the ones that went
//   4  renaming a group carries the new name to the rule by the id the rule holds; deleting the group lets the link go
// Real App in a real browser; the saved copies are read back (the rules' group link is read from the model store in IndexedDB).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const full = { accountId: "acc1", direction: "debit", purpose: "Personal", category: "Expense", frequencyClass: "Irregular", control: "Flexible", importBatchId: "b1" };
  const rule = (id, pattern, sub, extra) => ({ id, pattern, category: "Expense", subCategory: sub, frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", source: "learned", priority: 1000 + pattern.length, ...extra });
  const base = (o) => ({ accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"], merchantAliases: [], ...o });
  const idbOf = (p) => (key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) { d.close(); return res(null); } const q = d.transaction("collections").objectStore("collections").get(k); q.onsuccess = () => { d.close(); res(q.result ? (q.result.value !== undefined ? q.result.value : q.result) : null); }; q.onerror = () => { d.close(); res(null); }; }; }), key);
  const open = async (data) => {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
    const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
    return { ctx, p, saved, idb: idbOf(p) };
  };
  const tx = (id, desc, extra) => ({ id, date: "2026-09-02", description: desc, amount: 100, merchant: desc.toUpperCase(), ...full, ...extra });

  /* ---- 1: load ---- */
  console.log("--- 1: rows that name a rule that is not there");
  {
    const { ctx, p, saved } = await open(base({
      transactions: [tx("t1", "SWIGGY ORDER ONE", { subCategory: "Food", matchedRuleId: "rs" }), tx("t2", "ZEPTO ORDER ONE", { subCategory: "Household", matchedRuleId: "ghost" }), tx("t3", "ZEPTO ORDER TWO", { subCategory: "Household", matchedRuleId: "ghost" })],
      rules: [rule("rs", "swiggy", "Food")] }));
    let d = await saved();
    const by = (id) => d.transactions.find((t) => t.id === id);
    ok("a row that named a rule that is not there lets go of it", by("t2").matchedRuleId == null && by("t3").matchedRuleId == null, [by("t2").matchedRuleId, by("t3").matchedRuleId]);
    ok("and keeps its label", by("t2").category === "Expense" && by("t2").subCategory === "Household", by("t2"));
    ok("a row that names a rule that is there still does", by("t1").matchedRuleId === "rs", by("t1"));
    await p.click('button:has-text("Rules")'); await p.waitForTimeout(500);
    await p.click('button:has-text("Re-apply rules to existing data")'); await p.click('button:has-text("Yes, re-apply")'); await p.waitForTimeout(800);
    d = await saved();
    ok("Re-apply rules does not clear its label", by("t2").category === "Expense" && by("t2").subCategory === "Household" && by("t3").subCategory === "Household", [by("t2").category, by("t2").subCategory]);
    await ctx.close();
  }

  /* ---- 2: delete a rule ---- */
  console.log("--- 2: delete a rule");
  {
    const { ctx, p, saved } = await open(base({
      transactions: [tx("t1", "SWIGGY ORDER ONE", { subCategory: "Food", matchedRuleId: "rs" }), tx("t2", "ZOMATO ORDER", { subCategory: "Food", matchedRuleId: "rz" })],
      rules: [rule("rs", "swiggy", "Food"), rule("rz", "zomato", "Food")] }));
    await p.click('button:has-text("Rules")'); await p.waitForTimeout(600);
    await p.click('tr:has-text("swiggy") button >> nth=1'); await p.waitForTimeout(500);
    const d = await saved();
    const by = (id) => d.transactions.find((t) => t.id === id);
    ok("the rule is gone", d.rules.length === 1 && d.rules[0].id === "rz", d.rules.map((r) => r.id));
    ok("the row it labelled stops naming it", by("t1").matchedRuleId == null, by("t1"));
    ok("and keeps its label", by("t1").category === "Expense" && by("t1").subCategory === "Food");
    ok("a row labelled by another rule is untouched", by("t2").matchedRuleId === "rz");
    await ctx.close();
  }

  /* ---- 3: confirm one way of filing a merchant ---- */
  console.log("--- 3: confirm a merchant");
  {
    const { ctx, p, saved } = await open(base({
      transactions: [tx("a", "UPI/700000000001/ RAJU STORES /RAJU@OKSBI /SBIN0001/ 1/GROCERY/", { merchant: "RAJU STORES", subCategory: "Household", matchedRuleId: "r0" }),
        tx("b", "UPI/700000000002/ RAJU STORES /RAJU@OKSBI /SBIN0001/ 1/MILK/", { merchant: "RAJU STORES", subCategory: "Household", matchedRuleId: "r0" }),
        tx("c", "UPI/700000000003/ RAJU STORES /RAJU@OKSBI /SBIN0001/ 1/GIFT/", { merchant: "RAJU STORES", subCategory: "Personal", handEdited: true })],
      rules: [rule("r0", "raju", "Household")] }));
    await p.click('button:has-text("Review")'); await p.waitForTimeout(800);
    await p.click('text=Open the full Review table instead', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500);
    await p.waitForSelector('[data-testid="conflicts-tab"]', { timeout: 8000 }).catch(() => {});
    await p.click('[data-testid="conflicts-tab"]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500);
    ok("the merchant is flagged as filed two ways", !!(await p.$('[data-testid="conflicts"] [data-conflict]')));
    await p.click('[data-testid="conflicts"] button:has-text("Expense / Household")'); await p.waitForTimeout(700);
    const d = await saved();
    const ids = new Set(d.rules.map((r) => r.id));
    ok("every row now names a rule that exists", d.transactions.every((t) => !t.matchedRuleId || ids.has(t.matchedRuleId)), d.transactions.map((t) => t.id + ":" + t.matchedRuleId));
    ok("the three rows name the rule that was made", new Set(d.transactions.map((t) => t.matchedRuleId)).size === 1 && !!d.transactions[0].matchedRuleId, d.transactions.map((t) => t.matchedRuleId));
    ok("the rules are the one that was made", d.rules.length === 1 && d.rules[0].id !== "r0", d.rules.map((r) => r.id + ":" + r.pattern));
    ok("the three rows agree", d.transactions.every((t) => t.subCategory === "Household"), d.transactions.map((t) => t.subCategory));
    await ctx.close();
  }

  /* ---- 4: group link ---- */
  console.log("--- 4: a rule and its group");
  {
    const { ctx, p, saved, idb } = await open(base({
      transactions: [tx("t1", "TECHSHOP ONE", { subCategory: "Personal", matchedRuleId: "rt" })],
      rules: [rule("rt", "techshop", "Personal", { group: "Tech" })],
      merchantAliases: [{ id: "g1", canonical: "Tech", type: "category", variants: ["TECHSHOP ONE"] }] }));
    const link = async () => { await p.waitForTimeout(1200); const rs = Object.values((await idb("rules")) || {}); const r = rs.find((x) => x.id === "rt"); return r && r.classification; };
    let c = await link();
    ok("on load the rule holds the id of the group it names", c && c.groupId === "g1" && c.group === "Tech", c);
    await p.click('button:has-text("Rules")'); await p.waitForTimeout(500);
    await p.click('button:has-text("Spending groups")'); await p.waitForTimeout(600);
    const input = p.locator('input.bw-select-inline').first();
    await input.fill("Technology"); await input.blur(); await p.waitForTimeout(500);
    c = await link();
    ok("a rename reaches the rule, which keeps the same link", c && c.group === "Technology" && c.groupId === "g1", c);
    ok("the lists the screens read show the new name and no id", (await saved()).rules[0].group === "Technology" && !("groupId" in (await saved()).rules[0]));
    await p.click('[data-testid="delete-group"]'); await p.waitForTimeout(500);
    c = await link();
    const d = await saved();
    ok("deleting the group: the rule forgets it, name and link", c && c.groupId == null && c.group == null && d.rules[0].group == null, c);
    await ctx.close();
  }
  console.log(fail ? "\nFAILED " + fail : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
