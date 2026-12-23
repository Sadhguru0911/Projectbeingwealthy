// Backlog 621 (25 Nov 2026): tagging a merchant in Review, By merchant (bulk) writes on every row what it writes on the rule: Necessary / Lifestyle, How often, Control.
// Before the fix the rows got only the category, frequency and purpose, and being marked hand-edited the open-time tidy-up could not fill the rest.
// Real App in a real browser. Names and amounts are made up for the test.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1500, height: 1400 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const mk = new Date().toISOString().slice(0, 7), day = (d) => mk + "-" + String(d).padStart(2, "0");
  const row = (id, d, key, amount) => ({ id, date: day(d), description: `UPI/${key}/${id}`, merchant: key, aiKey: key, aiMerchant: key, amount, accountId: "main", direction: "debit", importBatchId: "b1", aiRegime: true });
  const data = { accounts: [{ id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [] }],
    transactions: [row("t1", 2, "ZZ TEST SHOP", 300), row("t2", 3, "ZZ TEST SHOP", 250), row("t3", 4, "ZZ OTHER", 90)], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('button:has-text("Review")'); await p.waitForTimeout(900);
  await p.click("text=Open the full Review table instead").catch(() => {}); await p.waitForTimeout(800);
  await p.click('button:has-text("By merchant")').catch(() => {}); await p.waitForTimeout(600);
  const tagRow = async (needle, cat, nec, freqClass) => {
    const tr = await p.evaluateHandle((n) => [...document.querySelectorAll("tbody tr")].find((r) => r.innerText.toUpperCase().includes(n)), needle);
    const el = tr.asElement(); const sels = await el.$$("select"); await sels[0].selectOption(cat); await p.waitForTimeout(300);
    const s2 = await el.$$("select");
    if (nec) await (await el.$('select[aria-label="Necessity"]')).selectOption(nec);
    if (freqClass) { for (const s of s2) { const vals = await s.evaluate((e) => [...e.options].map((o) => o.value)); if (vals.includes("One-Time")) await s.selectOption(freqClass); } }
    await (await el.$('button:has-text("Apply")')).click(); await p.waitForTimeout(1000);
  };
  const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  await tagRow("ZZ TEST SHOP", "Expense", "Necessary", "Recurring");
  let s = await store(); const rows = (id) => s.transactions.find((t) => t.id === id) || {}, rule = s.rules.find((r) => r.pattern === "zz test shop") || {};
  ok("the rule carries Necessary, Recurring and Committed", rule.necessity === "Necessary" && rule.frequencyClass === "Recurring" && rule.control === "Committed", rule);
  ok("every row of the merchant carries the same necessity, How often class and control as the rule", ["t1", "t2"].every((id) => rows(id).necessity === "Necessary" && rows(id).frequencyClass === "Recurring" && rows(id).control === "Committed"), [rows("t1"), rows("t2")]);
  ok("the rows still follow the rule and are the person's own filing", ["t1", "t2"].every((id) => rows(id).matchedRuleId === rule.id && rows(id).handEdited === true));
  ok("another merchant is untouched", !rows("t3").category && !rows("t3").necessity);
  await tagRow("ZZ OTHER", "Expense", "Lifestyle", "Irregular");
  s = await store();
  ok("a Lifestyle, Irregular merchant gets Lifestyle, Irregular and Flexible on its row", rows("t3").necessity === "Lifestyle" && rows("t3").frequencyClass === "Irregular" && rows("t3").control === "Flexible", rows("t3"));
  console.log(fail ? `\n${fail} FAILED` : "\nALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
