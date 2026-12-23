// Backlog #42 (step 2): one Ask screen. Free text is routed (rules, then a small AI step), the voice is Explain or Decide (auto, or the person's choice),
// numbers are checked, and "What was sent" shows the real prompts. Gemini is mocked.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message); });
  const row = (id, date, d, amt, cat, sub) => ({ id, date, description: d, merchant: d, amount: amt, accountId: "acc1", direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, purpose: "Personal", importBatchId: "b1", merchantLocked: true });
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [row("t1", "2026-08-03", "ZOMATO", 4000, "Expense", "Food"), row("t2", "2026-09-03", "ZOMATO", 9000, "Expense", "Food"), row("t3", "2026-08-01", "SALARY", 80000, "Income", "Salary"), row("t4", "2026-09-01", "SALARY", 80000, "Income", "Salary")],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], chatThreads: [], savedPrompts: [{ id: "sp1", persona: "cfo", name: "My saved check", template: "Can I afford to spend [amount] right now?", category: "My prompts", createdAt: 1 }] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  const calls = [];
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    const text = JSON.parse(route.request().postData() || "{}").contents[0].parts[0].text; calls.push(text);
    let out;
    if (/^Place a question/.test(text)) out = /working hard/.test(text) ? { cells: [{ component: "savings", period: "last_3_months", lens: "what_is_it" }], voice: "explain" } : { cells: [], voice: "explain", needs_user: "That is not about your money." };
    else if (/Money Coach/.test(text)) out = { recommendation: "You have {{months_of_history}} months of history.", why: "Based on your data.", impact: [/User's question:[^\n]*50,000/.test(text) ? "You asked about ₹50,000" : "Nothing unusual"] };
    else if (/User's question:[^\n]*INVENT/.test(text)) out = { answer: "You spent ₹99,999 on food.", evidence: ["₹88,888"], insight: "Because." };
    else if (!/expenseChange/.test(text)) out = { answer: "Here is the picture over {{months_of_history}} months.", evidence: ["Nothing unusual"], insight: "Steady." };
    else out = { answer: "Spending moved from ₹4,000 to ₹9,000.", evidence: ["Food: ₹9,000"], insight: "Food drove it, over {{months_of_history}} months." };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }] }) });
  });
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('[data-testid="primary-nav"] button:has-text("Ask")'); await p.waitForSelector('[data-testid="ask-input"]');
  const personaCalls = () => calls.filter((c) => !/^Place a question/.test(c));
  const ask = async (q) => { const n = calls.length; await p.fill('[data-testid="ask-input"]', q); await p.click('[data-testid="ask-send"]'); await p.waitForFunction((k) => !document.body.innerText.includes("Thinking…"), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(600); return calls.slice(n); };

  let c = await ask("Why did my expenses go up?");
  ok("a plain question is sorted by rules: no router call, one Explain prompt", c.length === 1 && /Financial Analyst/.test(c[0]) && /CORE FACTS/.test(c[0]) && /expenseChange/.test(c[0]), c.map((x) => x.slice(0, 60)));
  let body = await p.evaluate(() => document.body.innerText);
  ok("the answer is shown, a reference was filled in, voice is Explain", /Spending moved from ₹4,000 to ₹9,000/.test(body) && /over 2 months/.test(body) && /Explain ·/.test(body), body.slice(-400));
  ok("a verified answer carries no warning", !(await p.$('[data-testid="ask-unverified"]')));
  await p.click('[data-testid="ask-sent-toggle"]');
  const sent = await p.textContent('[data-testid="ask-sent"]');
  ok("What was sent shows the real prompt and says rules did the sorting", /Sorted on this device by rules/.test(sent) && sent.includes(c[0].slice(0, 80)) && /DATA PROVIDED/.test(sent) && /\{\{metric_id\}\}/.test(sent), sent.slice(0, 200));

  await p.click('button:has-text("New chat")');
  c = await ask("Can I afford ₹50,000 for a phone?");
  ok("an affordability question is answered by the Money Coach (Decide)", c.length === 1 && /Money Coach/.test(c[0]) && /"requestedAmount"|50000/.test(c[0]) , c.map((x) => x.slice(0, 80)));
  body = await p.evaluate(() => document.body.innerText);
  ok("Decide voice and the reference filled", /Decide ·/.test(body) && /You have 2 months of history/.test(body));

  await p.click('button:has-text("New chat")');
  c = await ask("is my money working hard enough?");
  ok("rules cannot tell: one small AI step places it; the Instant answer needs no second call, and only the question and catalogue were sent", c.length === 1 && /^Place a question/.test(c[0]) && !/ZOMATO|9000|4000|80000/.test(c[0]) && /CATALOGUE/.test(c[0]), c.map((x) => x.slice(0, 60)));
  ok("the answer is worked out on the device and labelled Instant", !!(await p.$('[data-testid="ask-instant"]')) && /Instant/.test(await p.textContent('[data-testid="ask-instant"]')));
  await p.click('[data-testid="ask-sent-toggle"]'); const sent2 = await p.textContent('[data-testid="ask-sent"]');
  ok("What was sent shows the placing prompt and says nothing else was sent", /small AI step/.test(sent2) && /Place a question/.test(sent2) && /worked out on your device/.test(sent2));

  await p.click('button:has-text("New chat")');
  c = await ask("what is the capital of France?");
  ok("out of scope: placed as nothing, no answer call, the plain reason shown", c.length === 1 && /^Place a question/.test(c[0]) && /That is not about your money/.test(await p.textContent('[data-testid="ask-note"]')));

  await p.click('button:has-text("New chat")');
  await p.click('[data-testid="ask-mode-cfo"]');
  c = await ask("Why did my expenses go up?");
  ok("choosing Decide overrides the voice, data unchanged", c.length === 1 && /Money Coach/.test(c[0]) && /expenseChange/.test(c[0]));
  await p.click('[data-testid="ask-mode-auto"]');
  await p.click('[data-testid="ask-switch"]'); await p.waitForTimeout(1200);
  ok("the per-answer switch re-asks in the other voice", /Financial Analyst/.test(calls[calls.length - 1]), calls[calls.length - 1].slice(0, 60));

  await p.click('button:has-text("New chat")');
  c = await ask("why did my expenses go up INVENT");
  ok("an invented number is retried once, then shown with a visible warning", personaCalls().filter((x) => /User's question:[^\n]*INVENT/.test(x)).length === 2 && !!(await p.$('[data-testid="ask-unverified"]')) && /not in your data[\s\S]*99,999/.test(await p.textContent('[data-testid="ask-unverified"]')), [c.length, await p.textContent('[data-testid="ask-unverified"]').catch(() => null)]);

  await p.click('button:has-text("New chat")');
  const n0 = calls.length;
  await p.click('button:has-text("Prompts")'); await p.click('text=Am I investing consistently?'); await p.click('.bw-btn:has-text("Ask") >> nth=-1'); await p.waitForTimeout(1500);
  const cc = calls.slice(n0);
  ok("a built-in prompt skips the router and still works", cc.length === 1 && /Financial Analyst/.test(cc[0]) && /investing/.test(cc[0]), cc.map((x) => x.slice(0, 60)));
  await p.click('button:has-text("New chat")');
  await p.click('button:has-text("Prompts")'); const lib = await p.evaluate(() => document.body.innerText);
  ok("saved prompts are still listed", /My saved check/.test(lib));

  const st = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  ok("each answer remembers its voice and what was sent", st.chatThreads.length >= 5 && st.chatThreads.every((t) => t.messages.filter((m) => m.structured).every((m) => (m.persona === "cfo" || m.persona === "analyst") && m.sent && m.sent.prompt)));
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
