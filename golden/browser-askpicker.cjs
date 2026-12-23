// Backlog #176 (step 6): component chips, starter questions marked Instant/AI, Browse all and the sentence builder. Everything picked is already a cell: no placing call.
// (older header) step 3: free text the rules cannot place goes to a small AI step that places it on the catalogue; the app checks it.
// Instant answers need no AI; AI answers are written from packs; "Based on" chips, Add more and the AI's own "need more" suggestions re-ask. Gemini is mocked.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); await ctx.clock.setFixedTime(new Date("2026-10-15T10:00:00")); /* the data is Aug and Sep, so this was written in October 2026 (backlog 676) */ const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message); });
  const row = (id, date, d, amt, cat, sub) => ({ id, date, description: d, merchant: d, amount: amt, accountId: "acc1", direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, purpose: "Personal", frequencyClass: cat === "Income" ? "Recurring" : "Irregular", control: null, ...(cat === "Expense" ? { necessity: "Lifestyle" } : {}), importBatchId: "b1", merchantLocked: true });
  const data = { accounts: [{ id: "acc2", institution: "Zerodha", nickname: "Zerodha", type: "demat", uploadHistory: [] }, { id: "acc3", institution: "Protean", nickname: "Protean", type: "mutualFund", uploadHistory: [] }, { id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", lastKnownBalance: 50000, balanceHistory: [{ asOfDate: "2026-09-03", balance: 50000 }], uploadHistory: [] }],
    transactions: [row("t1", "2026-08-03", "ZOMATO", 4000, "Expense", "Food"), row("t2", "2026-09-03", "ZOMATO", 9000, "Expense", "Food"), row("t3", "2026-08-01", "SALARY", 80000, "Income", "Salary"), row("t4", "2026-09-01", "SALARY", 80000, "Income", "Salary")],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [{ id: "h1", accountId: "acc2", asOfDate: "2026-09-02", totalCurrentValue: 5000000, totalInvestedValue: 4000000, holdings: [] }, { id: "h2", accountId: "acc3", asOfDate: "2026-09-03", totalCurrentValue: 1700000, totalInvestedValue: 900000, holdings: [] }], goals: [], debtSchedules: [], otherInvestments: [], chatThreads: [], savedPrompts: [] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  const calls = [];
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    const text = JSON.parse(route.request().postData() || "{}").contents[0].parts[0].text; calls.push(text);
    let out;
    if (/^Place a question/.test(text)) {
      const q = (/Question: (.*)/.exec(text) || [])[1] || "";
      if (/portfolio/.test(q)) out = { cells: [{ component: "invest", lens: "trend" }], voice: "explain" };
      else if (/trend/.test(q)) out = { cells: [{ component: "spending", period: "last_3_months", lens: "trend", category: "lifestyle" }], voice: "explain" };
      else if (/why/.test(q)) out = { cells: [{ component: "spending", period: "last_3_months", lens: "why_changed", category: "Lifestyle" }], voice: "explain" };
      else if (/wise/.test(q)) out = { cells: [{ component: "income", lens: "total" }, { component: "spending", lens: "what_if" }], voice: "decide" };
      else out = { cells: [], voice: "explain", needs_user: "Nothing here matches." };
    } else {
      const after = text.split("DATA PROVIDED (the only")[1] || ""; const nPacks = (after.match(/"component": "/g) || []).length;
      if (/Money Coach/.test(text)) out = { recommendation: "Based on your numbers, it is a judgement call.", why: "See the packs.", impact: ["Nothing unusual"] };
      else if (/INVENT/.test((/User's question: (.*)/.exec(text) || [])[1] || "")) out = { answer: "Food was ₹77,777.", evidence: ["₹66,666"], insight: "Because." };
      else out = { answer: "Food was ₹9,000 in September.", evidence: ["Up from ₹4,000 in August"], insight: "Steady.", need_more: nPacks === 1 ? [{ component: "income", lens: "trend", reason: "to compare with what came in" }, { component: "invest", reason: "not built" }] : null };
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }] }) });
  });
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('[data-testid="primary-nav"] button:has-text("Ask")'); await p.waitForSelector('[data-testid="ask-input"]');
  const ask = async (q) => { const n = calls.length; await p.fill('[data-testid="ask-input"]', q); await p.click('[data-testid="ask-send"]'); await p.waitForFunction(() => !document.body.innerText.includes("Thinking…"), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(700); return calls.slice(n); };
  const nextQ = () => p.click('button:has-text("New chat")');

  const click = async (sel) => { const n = calls.length; await p.click(sel); await p.waitForFunction(() => !document.body.innerText.includes("Thinking…"), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(700); return calls.slice(n); };
  ok("the picker is on the empty state, with every component as a chip", (await p.$$('[data-testid^="ask-comp-"]')).length === 14);
  ok("suggestions come from the data: spending is up, so its questions are offered first with the reason", /Spending is up \d+%/.test(await p.textContent('[data-testid="ask-suggested"]')));
  await p.click('[data-testid="ask-comp-spending"]');
  const firstQ = await p.$eval('[data-testid="ask-starters"] > div', (e) => e.textContent);
  ok("in a component, the signalled question leads", /Spending is up/.test(firstQ), firstQ);
  const trend = p.locator('[data-testid="ask-starters"] [data-testid="ask-q"]', { hasText: "trended" });
  ok("a question with a category slot waits for the category", await trend.isDisabled());
  ok("each starter is marked Instant or AI", (await p.$$eval('[data-testid="ask-starters"] [data-testid="ask-kind"]', (e) => e.map((x) => x.textContent))).every((t) => t === "Instant" || t === "AI"));
  await p.locator('[data-testid="ask-starters"] > div', { hasText: "trended" }).locator("select").first().selectOption("Lifestyle");
  let c = await click('[data-testid="ask-starters"] [data-testid="ask-q"]:has-text("trended")');
  ok("an Instant starter answers with no API call at all", c.length === 0 && /Sep 2026: ₹9,000/.test(await p.textContent('[data-testid="ask-instant"]')), c.length);
  await p.click('button:has-text("New chat")');
  await p.click('[data-testid="ask-comp-income"]');
  c = await click('[data-testid="ask-starters"] [data-testid="ask-q"]:has-text("steady")');
  ok("Income starter: Instant, no call", c.length === 0 && !!(await p.$('[data-testid="ask-instant"]')));
  await p.click('button:has-text("New chat")');
  await p.click('[data-testid="ask-comp-spending"]');
  const whyRow = p.locator('[data-testid="ask-starters"] > div', { hasText: "Why did" });
  await whyRow.locator("select").first().selectOption("Lifestyle");
  ok("a Why starter is marked AI", (await whyRow.locator('[data-testid="ask-kind"]').textContent()) === "AI");
  c = await click('[data-testid="ask-starters"] [data-testid="ask-q"]:has-text("Why did")');
  ok("an AI starter makes exactly one call, the answer (no placing step), with the pack", c.length === 1 && !/^Place a question/.test(c[0]) && /"component": "spending"/.test(c[0].split("DATA PROVIDED (the only")[1]) && /Financial Analyst/.test(c[0]));
  await p.click('button:has-text("New chat")');
  await p.click('button:has-text("New chat")');
  await p.click('[data-testid="ask-comp-cash"]');
  const aff = p.locator('[data-testid="ask-starters"] > div', { hasText: "Can I afford" });
  ok("an amount question waits for the amount", await aff.locator('[data-testid="ask-q"]').isDisabled());
  await aff.locator('[data-testid="ask-q-amount"]').fill("20000");
  ok("the question shows the amount, and is marked AI", /₹20,000/.test(await aff.locator('[data-testid="ask-q"]').textContent()) && (await aff.locator('[data-testid="ask-kind"]').textContent()) === "AI");
  c = await click('[data-testid="ask-starters"] > div:has-text("Can I afford") [data-testid="ask-q"]');
  ok("it goes to the AI as a Decide question with the typed amount, no placing step", c.length >= 1 && !/^Place a question/.test(c[0]) && /Money Coach/.test(c[0]) && /User's question: Can I afford ₹20,000 now\?/.test(c[0]) && /"component": "cash"/.test(c[0].split("DATA PROVIDED (the only")[1]), c.length);
  await p.click('button:has-text("New chat")');
  await p.click('[data-testid="ask-comp-networth"]');
  c = await click('[data-testid="ask-starters"] [data-testid="ask-q"]:has-text("moved")');
  const nwPrompt = c[0] || "";
  ok("investments in the core facts add up across every account (₹67,00,000), not just the last statement saved", /"invested"[\s\S]{0,120}"value": 6700000/.test(nwPrompt), (nwPrompt.match(/"invested"[\s\S]{0,120}/) || [""])[0]);
  await p.click('button:has-text("New chat")');
  await p.click('[data-testid="ask-browse"]');
  const rows = await p.$$('[data-testid="ask-browse-list"] [data-testid="ask-q"]');
  ok("Browse all lists every question", rows.length === 39, rows.length);
  const goals = p.locator('[data-testid="ask-browse-list"] [data-testid="ask-q"]', { hasText: "goals set" });
  ok("a question the data cannot answer is greyed, with the reason", (await goals.isDisabled()) && /Goals: no goal set/.test(await p.textContent('[data-testid="ask-browse-list"]')));
  await p.selectOption('[data-testid="ask-builder-comp"]', "savings");
  c = await click('[data-testid="ask-builder-go"]');
  ok("sentence builder: Savings, Instant, no call, sentence in the thread", c.length === 0 && /I want to ask about Savings/.test(await p.evaluate(() => document.body.innerText)));
  await p.click('button:has-text("New chat")');
  await p.selectOption('[data-testid="ask-builder-comp"]', "goals");
  ok("builder: an unusable component cannot be asked", await p.isDisabled('[data-testid="ask-builder-go"]'));
  await p.selectOption('[data-testid="ask-builder-comp"]', "spending"); await p.selectOption('[data-testid="ask-builder-lens"]', "why_changed");
  c = await click('[data-testid="ask-builder-go"]');
  ok("builder: an AI lens goes to the AI with one call", c.length >= 1 && c.every((x) => !/^Place a question/.test(x)) && /Financial Analyst/.test(c[0]), c.length);
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
