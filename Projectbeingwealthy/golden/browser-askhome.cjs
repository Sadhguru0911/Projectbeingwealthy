// Backlog #42 (step 3): the Home Ask bar (and chips / Why? links) go through the same Ask pipeline when a Gemini key is saved;
// without a key the scripted answer stays, labelled as worked out on the device. Gemini is mocked.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const row = (id, date, d, amt, cat, sub) => ({ id, date, description: d, merchant: d, amount: amt, accountId: "acc1", direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, purpose: "Personal", importBatchId: "b1", merchantLocked: true });
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [row("t1", "2026-08-03", "ZOMATO", 4000, "Expense", "Food"), row("t2", "2026-09-03", "ZOMATO", 9000, "Expense", "Food"), row("t3", "2026-08-01", "SALARY", 80000, "Income", "Salary"), row("t4", "2026-09-01", "SALARY", 80000, "Income", "Salary")],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], chatThreads: [], savedPrompts: [] };
  async function open(withKey) {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message); });
    await ctx.addInitScript(([d, k]) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); if (k) localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, [data, withKey]);
    const calls = [];
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
      const text = JSON.parse(route.request().postData() || "{}").contents[0].parts[0].text; calls.push(text);
      const out = /^Sort a question/.test(text) ? { intent: "none" } : { answer: "Over {{months_of_history}} months your cash has been steady.", evidence: ["Nothing unusual"], insight: "Steady." };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }] }) });
    });
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    return { p, calls };
  }
  let { p, calls } = await open(true);
  await p.click(".askbar"); await p.fill(".askpanel input", "Will my cash get tight in November?"); await p.click(".askpanel .btn");
  await p.waitForSelector('[data-testid="ask-input"]', { timeout: 8000 }); await p.waitForFunction(() => /steady/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
  let body = await p.evaluate(() => document.body.innerText);
  ok("with a key, the Home bar opens the Ask screen and the question is answered by the AI", /Will my cash get tight in November\?/.test(body) && /Over 2 months your cash has been steady/.test(body), body.slice(-300));
  ok("a question outside the ten kinds, asked from Home, is answered from the core facts (not redirected)", !/I can answer questions about/.test(body) && calls.some((c) => /CORE FACTS only/.test(c)), calls.map((c) => c.slice(0, 40)));
  await p.context().close();
  ({ p, calls } = await open(false));
  await p.click(".askbar"); await p.fill(".askpanel input", "where does my money go"); await p.click(".askpanel .btn"); await p.waitForTimeout(800);
  ok("without a key, the scripted answer stays, labelled, and nothing is sent", (await p.isVisible('[data-testid="ask-fallback-note"]')) && /device/.test(await p.textContent('[data-testid="ask-fallback-note"]')) && calls.length === 0 && !(await p.$('[data-testid="ask-input"]')));
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
