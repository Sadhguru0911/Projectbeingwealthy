// Long-term outlook in Ask (backlog #184): needs the age from the profile; then "Will my money last?" is answered by the app (Instant), with the assumptions shown.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, merchant: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", merchantLocked: true, ...extra });
  const E = (id, date) => row(id, date, "RENT", 60000, { category: "Expense", subCategory: "Household", control: "Committed" });
  const S = (id, date) => row(id, date, "DIVIDEND", 20000, { direction: "credit", category: "Income", subCategory: "Dividend", frequencyClass: "Recurring" });
  const snap = (acc, v, name) => ({ id: "s" + acc, accountId: acc, asOfDate: "2026-09-30", totalCurrentValue: v, totalInvestedValue: v, holdings: [{ instrumentKey: name, instrumentName: name, currentValue: v, investedValue: v }] });
  const base = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }, { id: "acc2", institution: "Protean", nickname: "Protean", type: "mutualFund", uploadHistory: [] }, { id: "acc3", institution: "Groww", nickname: "Groww", type: "mutualFund", uploadHistory: [] }],
    transactions: ["06", "07", "08", "09"].flatMap((m, i) => [E("e" + i, "2026-" + m + "-05"), S("s" + i, "2026-" + m + "-01")]),
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 100000, holdingSnapshots: [snap("acc2", 1000000, "NPS Tier I"), snap("acc3", 20000000, "Flexi Cap Fund")], goals: [], debtSchedules: [], otherInvestments: [],
    household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const withAge = { ...base, profileQA: { answers: { P01: { value: { dob: "1985-01-01" }, source: "asked", at: "2026-10-01T00:00:00Z" }, P02: { value: { age: 60 }, source: "asked", at: "2026-10-01T00:00:00Z" } }, state: {} } };
  let which = process.env.CASE || "age";
  await ctx.addInitScript(([d, d2]) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(location.hash === "#noage" ? d : d2)); localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, [base, withAge]);
  const calls = [];
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    const text = JSON.parse(route.request().postData() || "{}").contents[0].parts[0].text; calls.push(text);
    const out = /Money Coach/.test(text) ? { recommendation: "Lower returns shorten how long the money lasts.", why: "Compare the cases in the data.", impact: ["The stress case runs out earlier"] } : { answer: "x", evidence: [], insight: "x" };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }] }) });
  });
  const open = async () => { await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await p.click('[data-testid="primary-nav"] button:has-text("Ask")'); await p.waitForSelector('[data-testid="ask-input"]'); await p.click('[data-testid="ask-comp-projection"]'); await p.waitForSelector('[data-testid="ask-starters"]'); };
  await open();
  const q = p.locator('[data-testid="ask-starters"] [data-testid="ask-q"]', { hasText: "Will my money last" });
  ok("the long-term questions are in the picker", (await q.count()) === 1);
  ok("it is marked Instant", (await p.locator('[data-testid="ask-starters"] > div', { hasText: "Will my money last" }).locator('[data-testid="ask-kind"]').textContent()) === "Instant");
  await q.click(); await p.waitForSelector('[data-testid="ask-instant"]', { timeout: 8000 });
  const t = await p.textContent('[data-testid="ask-instant"]');
  ok("the app answers it itself, leading with the answer", /Long-term outlook\s*On the base case your money (lasts beyond age 90|runs out at age \d+)\./.test(t), t.slice(0, 160));
  ok("it starts from cash plus market money that is not locked, and shows the NPS as locked", /Starting point: ₹2,00,00,000/.test(t.replace(/\s+/g, " ")) || /Starting point: ₹2,0\d,\d\d,\d\d\d/.test(t), t.slice(0, 600));
  ok("the assumptions are stated", /Assumed: 8% inflation, 12-15% a year on growing money, 7-8% on cash and emergency money/.test(t), t.slice(-500));
  ok("a stress case with lower returns is shown", /stress \(8% growth, 6% emergency\)/.test(t));
  await p.click('[data-testid="ask-new"], button:has-text("New chat")').catch(() => {}); await p.waitForTimeout(500);
  if (!(await p.$('[data-testid="ask-starters"]'))) await p.click('[data-testid="ask-comp-projection"]').catch(() => {});
  const w = p.locator('[data-testid="ask-starters"] [data-testid="ask-q"]', { hasText: "returns are lower" });
  ok("the what-if question is marked AI", (await p.locator('[data-testid="ask-starters"] > div', { hasText: "returns are lower" }).locator('[data-testid="ask-kind"]').textContent()) === "AI");
  await w.click(); await p.waitForFunction(() => !document.body.innerText.includes("Thinking…"), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(800);
  const sent = calls.filter((c) => /DATA PROVIDED/.test(c)).pop() || "";
  ok("the AI is given the outlook with all four cases and the assumptions, as the only data", /"component": "projection"/.test(sent) && /"stress"/.test(sent) && /"inflation_percent": 8/.test(sent) && /Money Coach/.test(sent), sent.slice(0, 200));
  ok("it is not sent the birth date", !/1985-01-01/.test(sent));
  ok("the answer is shown", /Lower returns shorten how long the money lasts/.test(await p.evaluate(() => document.body.innerText)));
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
