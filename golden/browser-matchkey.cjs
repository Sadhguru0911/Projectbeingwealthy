// Backlog 620, step 1 (25 Nov 2026): every row carries its Match key, written once on open, shown read-only in Review, kept in the saved data and the backup.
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
  const ai = (id, d, key, amount) => ({ id, date: day(d), description: `UPI/${key}/${id}`, merchant: key, aiKey: key, aiMerchant: key, amount, accountId: "main", direction: "debit", importBatchId: "b1", aiRegime: true });
  const data = { accounts: [{ id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [] }],
    transactions: [ai("t1", 2, "ZZ TEST SHOP", 300), ai("t2", 3, "ZZ TEST SHOP", 250), ai("t3", 4, "ZZ OTHER", 90),
      { id: "t4", date: day(5), description: "ATM WDL ZZ BRANCH 1", merchant: "Atm Wdl Zz Branch", amount: 500, accountId: "main", direction: "debit", importBatchId: "b1" },
      { ...ai("t5", 6, "ZZ TEST SHOP", 120), description: "UPI/605624527991/ZZ TEST SHOP/zz@ybl/YESB0YESUPI/123/FOOD/605624527991/Bengaluru" }],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  const open = async () => {
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('button:has-text("Review")'); await p.waitForTimeout(900);
    await p.click("text=Open the full Review table instead").catch(() => {}); await p.waitForTimeout(800);
  };
  const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  await open();
  let s = await store(); const row = (id) => s.transactions.find((t) => t.id === id) || {}, keys = s.matchKeys || {};
  ok("every row has a Match key", ["t1", "t2", "t3", "t4", "t5"].every((id) => row(id).matchKeyId && keys[row(id).matchKeyId]), s.transactions.map((t) => t.matchKeyId));
  ok("two rows with the same name share one key", row("t1").matchKeyId === row("t2").matchKeyId && row("t1").matchKeyId !== row("t3").matchKeyId);
  ok("a row the AI named is source ai read, with the key text the matcher reads", keys[row("t1").matchKeyId].source === "ai read" && keys[row("t1").matchKeyId].text === "ZZ TEST SHOP", keys[row("t1").matchKeyId]);
  ok("a row with no AI name falls back to the merchant name, source bank text", keys[row("t4").matchKeyId].source === "bank text" && /ATM WDL/i.test(keys[row("t4").matchKeyId].text), keys[row("t4").matchKeyId]);
  const payee = Object.values(keys).filter((k) => k.role === "payee"), remark = Object.values(keys).filter((k) => k.role === "remark");
  ok("each key is recorded once (3 payee keys for 5 rows, one remark key)", payee.length === 3 && remark.length === 1 && Object.keys(keys).length === 4, Object.keys(keys));
  ok("a row with a remark has a remark key (role remark, source bank text, the remark as printed); a row without one is marked checked (remarkKeyId is the empty string)", row("t5").remarkKeyId && keys[row("t5").remarkKeyId] && keys[row("t5").remarkKeyId].role === "remark" && keys[row("t5").remarkKeyId].source === "bank text" && keys[row("t5").remarkKeyId].text === "FOOD" && ["t1", "t2", "t3", "t4"].every((id) => row(id).remarkKeyId === ""), keys[row("t5").remarkKeyId]);
  ok("nothing else on the rows changed (no category, rule or name written)", s.transactions.every((t) => !t.category && !t.matchedRuleId) && row("t1").merchant === "ZZ TEST SHOP" && row("t1").aiKey === "ZZ TEST SHOP");
  await p.click('button:has-text("By transaction")').catch(() => {}); await p.waitForTimeout(500);
  await p.click('button:has-text("Show all")').catch(() => {}); await p.waitForTimeout(600);
  const lines = await p.$$eval('[data-testid="txn-match-key"]', (els) => els.map((e) => e.innerText));
  ok("Review shows a read-only Match key line under each description", lines.length === 5 && lines.some((l) => /Match key:\s*ZZ TEST SHOP\s*\(ai read\)/.test(l)) && lines.some((l) => /\(bank text/.test(l)), lines);
  ok("the row with no AI name carries its reason, shown on the Match key line", row("t4").keyReason === "no name printed" && ["t1", "t2", "t3", "t5"].every((id) => !row(id).keyReason) && lines.some((l) => /\(bank text: no name printed\)/.test(l)), [row("t4").keyReason, lines]);
  const filt = await p.$('[data-testid="review-key-filter"]');
  ok("Review has a Match key filter because a row has a reason", !!filt);
  await p.click('button:has-text("Show all")').catch(() => {}); await p.waitForTimeout(300);
  if (filt) { await p.selectOption('[data-testid="review-key-filter"]', "any"); await p.waitForTimeout(400); }
  const filtered = await p.$$eval('[data-testid="txn-match-key"]', (els) => els.map((e) => e.innerText));
  ok("choosing it lists only the rows with no AI-read name, with the count in the option", filtered.length === 1 && /ATM WDL/i.test(filtered[0]) && /No AI-read name \(1\)/.test(await p.$eval('[data-testid="review-key-filter"]', (e) => e.innerText)), filtered);
  if (filt) { await p.selectOption('[data-testid="review-key-filter"]', "all"); await p.waitForTimeout(300); }
  ok("the line is text, not an input", (await p.$$('[data-testid="txn-match-key"] input, [data-testid="txn-match-key"] select')).length === 0);
  const before = JSON.stringify([row("t1").matchKeyId, row("t4").matchKeyId, Object.keys(keys).sort()]);
  await open(); s = await store();
  ok("after a reload the keys are unchanged (written once)", JSON.stringify([row("t1").matchKeyId, row("t4").matchKeyId, Object.keys(s.matchKeys || {}).sort()]) === before);
  console.log(fail ? `\n${fail} FAILED` : "\nALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
