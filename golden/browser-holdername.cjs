// #272 step 4, changed by A5 (14 Dec 2026): the account holder's name printed on a statement is read by the document check and asked at upload, before anything is imported; yes makes it the person's name and goes on, no keeps it out and says the app holds one person's accounts.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  const S = (id, date) => row(id, date, "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [E("e1", "2026-06-05"), E("e2", "2026-07-05"), E("e3", "2026-08-05"), E("e4", "2026-09-05"), S("s1", "2026-06-01"), S("s2", "2026-07-01"), S("s3", "2026-08-01"), S("s4", "2026-09-01")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [],
    household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"], profileQA: { answers: { P01: { value: { age: 45 }, source: "asked", at: "2026-10-01T00:00:00Z" }, P02: { value: { age: 60 }, source: "asked", at: "2026-10-01T00:00:00Z" } }, state: {} } };
  async function run(answerYes) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    let sent = "";
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => { const body = route.request().postData() || ""; if (/documentCategory/.test(body)) sent = body;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ documentCategory: "bank_statement", institution: "HDFC Bank", accountHolderName: "SAMEER GUPTA", confidence: "high", reasoning: "Narration column" }) }] } }] }) }); });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    const f = path.join(os.tmpdir(), "stmt.csv"); fs.writeFileSync(f, "Date,Narration,Debit,Credit\n01/10/2026,UPI SHOP,100,\n");
    await p.click('button:has-text("Upload")'); await p.waitForTimeout(500);
    await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(1500);
    ok("the document check asks for the holder's name", /accountHolderName/.test(sent), sent.slice(0, 120));
    const ask = await p.$('[data-testid="holder-ask"]');
    const t = await p.evaluate(() => document.body.innerText);
    ok("the upload asks whether the name is theirs, before importing", !!ask && /is in the name of SAMEER GUPTA\. Is that you\?/.test(t), t.slice(0, 160));
    await p.click(answerYes ? '[data-testid="holder-yes"]' : '[data-testid="holder-no"]'); await p.waitForTimeout(1200);
    if (!answerYes) {
      const t2 = await p.evaluate(() => document.body.innerText);
      ok("no: it says this is not their account and that one person's accounts are held", /SAMEER GUPTA.s account, not yours/.test(t2) && /holds one person.s accounts/.test(t2) && !!(await p.$('[data-testid="holder-dismiss"]')), t2.slice(0, 200));
    }
    const d = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
    const v = d.profileQA.answers["N:names"].value;
    ok(answerYes ? "yes: the name is kept as the person's" : "no: the name is kept out and not asked again", answerYes ? v.names[0] === "SAMEER GUPTA" && v.candidates.length === 0 : v.names.length === 0 && v.rejected[0] === "SAMEER GUPTA" && v.candidates.length === 0, v);
    ok("the old Home card is not left waiting", !(await p.$('[data-testid="name-card"]')));
    if (answerYes) ok("yes: the upload goes on (the ask is gone)", !(await p.$('[data-testid="holder-ask"]')));
    await ctx.close();
  }
  await run(true); await run(false);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
