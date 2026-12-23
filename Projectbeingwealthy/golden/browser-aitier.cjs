// Backlog 624, step 4 (28 Nov 2026): the three-tier check on the AI's name. A close name is still the key; a name that is not in the line is never the key and is listed with its reason in Review.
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
    transactions: [ai("t1", 2, "ZZ TEST SHOP", 300),
      { ...ai("t2", 3, "TATAPOWER", 90), description: "NACH CR IW:\n20260710MA00010008747\nTATAPOWERDIV10072026\nHDFC0054100000918", merchant: "IW MA TATAPOWERDIV" },
      { id: "t3", date: day(4), description: "UPI/605624527991/ZZ REAL PAYEE/zz@ybl/YESB0YESUPI/123/PAY", merchant: "Zz Real Payee", aiMerchant: "Blinkit Invented", amount: 410, accountId: "main", direction: "debit", importBatchId: "b1", aiRegime: true }],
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
  ok("an exact name is the key, source ai read", keys[row("t1").matchKeyId] && keys[row("t1").matchKeyId].text === "ZZ TEST SHOP" && keys[row("t1").matchKeyId].source === "ai read", keys[row("t1").matchKeyId]);
  ok("a close name (stuck to its neighbours) is still the key, source ai read, and carries no reason", keys[row("t2").matchKeyId] && keys[row("t2").matchKeyId].text === "TATAPOWER" && keys[row("t2").matchKeyId].source === "ai read" && !row("t2").keyReason, [keys[row("t2").matchKeyId], row("t2").keyReason]);
  ok("a name that is not in the line is not the key: the key is the bank text, with the reason", keys[row("t3").matchKeyId] && keys[row("t3").matchKeyId].source === "bank text" && !/BLINKIT/i.test(keys[row("t3").matchKeyId].text) && row("t3").keyReason === "AI name failed the check", [keys[row("t3").matchKeyId], row("t3").keyReason]);
  await p.click('button:has-text("By transaction")').catch(() => {}); await p.waitForTimeout(500);
  await p.click('button:has-text("Show all")').catch(() => {}); await p.waitForTimeout(600);
  const lines = await p.$$eval('[data-testid="txn-match-key"]', (els) => els.map((e) => e.innerText));
  ok("Review shows the reason on the Match key line of the failed row only", lines.length === 3 && lines.filter((l) => /AI name failed the check/.test(l)).length === 1 && lines.some((l) => /Match key:\s*TATAPOWER\s*\(ai read\)/.test(l)), lines);
  const filt = await p.$('[data-testid="review-key-filter"]');
  ok("Review has the Match key filter, listing the reason with its count", !!filt && /AI name failed the check \(1\)/.test(await p.$eval('[data-testid="review-key-filter"]', (e) => e.innerText)));
  if (filt) { await p.selectOption('[data-testid="review-key-filter"]', "AI name failed the check"); await p.waitForTimeout(400); }
  const filtered = await p.$$eval('[data-testid="txn-match-key"]', (els) => els.map((e) => e.innerText));
  ok("choosing the reason lists only that row", filtered.length === 1 && /AI name failed the check/.test(filtered[0]), filtered);
  const before = JSON.stringify([row("t2").matchKeyId, row("t3").matchKeyId, row("t3").keyReason]);
  await open(); s = await store();
  ok("after a reload the keys and the reason are unchanged", JSON.stringify([row("t2").matchKeyId, row("t3").matchKeyId, row("t3").keyReason]) === before);
  console.log(fail ? `\n${fail} FAILED` : "\nALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
