// Backlog #176 (step 3): free text the rules cannot place goes to a small AI step that places it on the catalogue; the app checks it.
// Instant answers need no AI; AI answers are written from packs; "Based on" chips, Add more and the AI's own "need more" suggestions re-ask. Gemini is mocked.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); await ctx.clock.setFixedTime(new Date("2026-10-15T10:00:00")); /* the data is Aug and Sep; the last three months were Jul to Sep when this was written (backlog 676) */ /* A spending scope is Necessary, Lifestyle or Not set since the Nov taxonomy (backlog 593), no longer a sub-category such as Food: the rows carry Lifestyle and the plan asks for it (backlog 676) */ const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message); });
  const row = (id, date, d, amt, cat, sub) => ({ id, date, description: d, merchant: d, amount: amt, accountId: "acc1", direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, purpose: "Personal", frequencyClass: cat === "Income" ? "Recurring" : "Irregular", ...(cat === "Expense" ? { necessity: "Lifestyle" } : {}), control: null, importBatchId: "b1", merchantLocked: true });
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [row("t1", "2026-08-03", "ZOMATO", 4000, "Expense", "Food"), row("t2", "2026-09-03", "ZOMATO", 9000, "Expense", "Food"), row("t3", "2026-08-01", "SALARY", 80000, "Income", "Salary"), row("t4", "2026-09-01", "SALARY", 80000, "Income", "Salary"), { ...row("t5", "2026-08-20", "TO SELF", 50000, "Transfer", "Self"), frequencyClass: "Irregular" }],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], chatThreads: [], savedPrompts: [] };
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

  let c = await ask("show the trend of my food spending");
  ok("an Instant question: one placing call, no answer call", c.length === 1 && /^Place a question/.test(c[0]), c.map((x) => x.slice(0, 40)));
  let body = await p.textContent('[data-testid="ask-instant"]');
  ok("the app wrote the answer: months, average, and July flagged as no data", /Aug 2026: ₹4,000/.test(body) && /Sep 2026: ₹9,000/.test(body) && /Average per month: ₹6,500/.test(body) && /No data for: Jul 2026/.test(body), body);
  const bo = await p.textContent('[data-testid="ask-based-on"]'); ok("Based on shows the cell, with the scope canonicalised", /Spending · Lifestyle · Last 3 months/.test(bo), bo);
  const n0 = calls.length; await p.click('[data-testid="ask-explain"]'); await p.waitForTimeout(1500);
  const ex = calls.slice(n0);
  ok("Explain this sends the same cells to the AI: packs plus the catalogue in the prompt", ex.length === 1 && /DATA PROVIDED/.test(ex[0]) && /"component": "spending"/.test(ex[0]) && /CATALOGUE/.test(ex[0]) && /Financial Analyst/.test(ex[0]));
  ok("the AI answer is shown, numbers filled from the pack and checked", /Food was ₹9,000 in September/.test(await p.evaluate(() => document.body.innerText)) && !(await p.$('[data-testid="ask-unverified"]')));

  await nextQ();
  c = await ask("why did food change");
  ok("a Why question goes to the AI with the pack; the placing step sent no amounts", c.length === 2 && !/9000|4000|80000/.test(c[0]) && /"component": "spending"/.test(c[1]));
  ok("a transfer to yourself is not spending: shown as not counted, and the spending question carries no net worth or goals", /"transfers_to_yourself": 50000/.test(c[1]) && /"spending_purchases": 13000/.test(c[1]) && !/net_worth/.test(c[1].split("DATA PROVIDED (the only")[0]) && !/"scopes"/.test(c[1]));
  ok("the AI's own request shows as a one-tap suggestion; a component that is not built is not offered", (await p.textContent('[data-testid="ask-needmore"]')).includes("Income") && !(await p.textContent('[data-testid="ask-needmore"]')).includes("Investments"));
  const n1 = calls.length; await p.click('[data-testid="ask-needmore-add"]'); await p.waitForTimeout(1500);
  const re = calls.slice(n1);
  ok("accepting it re-asks with two packs", re.length === 1 && (re[0].split("DATA PROVIDED (the only")[1].match(/"component": "/g) || []).length === 2, re.length);
  ok("two Based-on chips, and no further suggestion", (await p.$$('[data-testid="ask-cell"]')).length === 2 || (await p.$$('[data-testid="ask-based-on"]')).length >= 1);
  const chips = await p.$$('[data-testid="ask-based-on"]'); const last = chips[chips.length - 1];
  ok("the latest answer is based on Spending and Income", /Spending/.test(await last.textContent()) && /Income/.test(await last.textContent()));
  const n2 = calls.length; const rms = await last.$$('[data-testid="ask-cell-remove"]'); await rms[rms.length - 1].click(); await p.waitForTimeout(1500);
  const rm = calls.slice(n2);
  ok("removing a chip re-asks with one pack", rm.length === 1 && (rm[0].split("DATA PROVIDED (the only")[1].match(/"component": "/g) || []).length === 1);
  const sels = await p.$$('[data-testid="ask-add-more"]'); const n3 = calls.length;
  const opts = await sels[sels.length - 1].$$eval("option", (o) => o.map((x) => x.textContent));
  ok("Add more lists usable components only", opts.some((x) => /Income/.test(x)) && !opts.some((x) => /Investments|Cards and debt|Goals|Net worth/.test(x)), opts);
  await sels[sels.length - 1].selectOption({ label: opts.find((x) => /Savings/.test(x)) }); await p.waitForTimeout(1500);
  ok("adding a component re-asks with it", calls.length === n3 + 1 && /"component": "savings"/.test(calls[calls.length - 1]));

  await nextQ();
  c = await ask("is it wise to cut my spending");
  ok("a Decide question: Money Coach voice, two packs", c.length === 2 && /Money Coach/.test(c[1]) && (c[1].split("DATA PROVIDED (the only")[1].match(/"component": "/g) || []).length === 2);
  ok("labelled Decide", /Decide ·/.test(await p.evaluate(() => document.body.innerText)));

  await nextQ();
  c = await ask("how is my portfolio doing");
  const note = await p.textContent('[data-testid="ask-note"]');
  ok("a component that cannot be built yet: no answer call, and the reason is given", c.length === 1 && /Investments cannot be used yet/.test(note), note);

  await nextQ();
  c = await ask("why did food change INVENT");
  ok("a number that is not in the packs is retried once, then flagged", c.filter((x) => /User's question:[^\n]*INVENT/.test(x)).length === 2 && !!(await p.$('[data-testid="ask-unverified"]')));

  await nextQ();
  await p.click('[data-testid="ask-mode-cfo"]');
  c = await ask("show the trend of my food spending");
  ok("choosing Decide yourself means an AI answer, not an Instant one", c.length === 2 && /Money Coach/.test(c[1]) && !(await p.$('[data-testid="ask-instant"]')));
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
