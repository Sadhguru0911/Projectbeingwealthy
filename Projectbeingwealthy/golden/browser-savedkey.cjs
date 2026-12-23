// Backlog 620, step 2 (25 Nov 2026): the app matches a row by the Match key SAVED on it, not by a key worked out again from its AI name.
// A row whose saved key differs from its AI name is the proof: a rule on the saved text files it; a rule on the AI name does not.
// Real App in a real browser. Names and amounts are made up for the test.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1500, height: 1400 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const mk = new Date().toISOString().slice(0, 7), day = (d) => mk + "-" + String(d).padStart(2, "0");
  const row = (id, d, key, amount, extra = {}) => ({ id, date: day(d), description: `UPI/${key}/${id}`, merchant: key, aiKey: key, aiMerchant: key, amount, accountId: "main", direction: "debit", importBatchId: "b1", aiRegime: true, ...extra });
  const rule = (id, pattern, extra = {}) => ({ id, pattern, matchMode: "equals", category: "Expense", subCategory: "Household", necessity: "Necessary", source: "typed", priority: 1000 + pattern.length, purpose: "Personal", ...extra });
  const data = { accounts: [{ id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [] }],
    // t1's saved key differs from its AI name: only the saved one may match. t2 has the same AI name and no saved key.
    transactions: [row("t1", 2, "ZZ SHOP", 300, { matchKeyId: "mk_user_created_zz_chosen" }), row("t2", 3, "ZZ SHOP", 250), row("t3", 4, "ZZ NAMED", 90, { matchKeyId: "mk_user_created_zz_other" })],
    matchKeys: { mk_user_created_zz_chosen: { id: "mk_user_created_zz_chosen", text: "ZZ CHOSEN", source: "user created" }, mk_user_created_zz_other: { id: "mk_user_created_zz_other", text: "ZZ OTHER KEY", source: "user created" } },
    rules: [rule("r1", "zz chosen"), rule("r2", "zz named")], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const s = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); const t = (id) => s.transactions.find((x) => x.id === id) || {};
  ok("a rule on the saved key text files the row", t("t1").category === "Expense" && t("t1").matchedRuleId === "r1", t("t1"));
  ok("a rule on the row's AI name alone does not: the saved key is what is read", !t("t3").category && !t("t3").matchedRuleId, t("t3"));
  ok("a row with no saved key is still matched as before (by its AI name, which no rule names here)", !t("t2").category);
  ok("the saved keys are kept as they were (never rewritten by matching)", t("t1").matchKeyId === "mk_user_created_zz_chosen" && t("t3").matchKeyId === "mk_user_created_zz_other" && s.matchKeys.mk_user_created_zz_chosen.text === "ZZ CHOSEN", s.matchKeys);
  ok("a row without one is given its key", !!t("t2").matchKeyId && s.matchKeys[t("t2").matchKeyId] && s.matchKeys[t("t2").matchKeyId].text === "ZZ SHOP", t("t2"));
  console.log(fail ? `\n${fail} FAILED` : "\nALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
