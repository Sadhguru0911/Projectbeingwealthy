// A5 (decisions D11 to D14, 14 Dec 2026): a statement is checked against the person's confirmed names before it is imported.
// The app holds one person's accounts. Own name: imported with a line saying so; partly their name: asked first; another name: not imported;
// joint account with the person in it: filed under them, the other holder kept as text on the account.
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
    household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"],
    profileQA: { answers: { "N:names": { value: { names: ["Mr. Sameer Gupta", "SAMEER GUPTA"], candidates: [] }, source: "confirmed", at: "2026-10-22T12:02:31.843Z" } }, state: {} } };
  const stmt = path.join(__dirname, "fixtures-header-statement.csv");
  async function open(holder, co) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p.route("**/generativelanguage.googleapis.com/**", async (route) => { const body = route.request().postData() || "";
      const out = /documentCategory/.test(body) ? { documentCategory: "bank_statement", institution: "HDFC Bank", accountHolderName: holder, coHolderNames: co || null, confidence: "high", reasoning: "headers" } : {};
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) }); });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
      localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('button:has-text("Upload")'); await p.waitForTimeout(500);
    const f = path.join(os.tmpdir(), "stmt.csv"); fs.writeFileSync(f, fs.readFileSync(stmt));
    await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(1800);
    return { ctx, p };
  }
  const blob = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  const text = (p) => p.evaluate(() => document.body.innerText);

  { // 1. the person's own name, on a joint account: filed under them, the other holder kept as text on the account
    const { ctx, p } = await open("ANKITA AGRAWAL", ["SAMEER GUPTA"]);
    const t = await text(p);
    ok("own name (as one of two holders): no question, the upload goes on", !(await p.$('[data-testid="holder-ask"]')) && /Account|ACCOUNT/.test(t), t.slice(0, 80));
    ok("it says it was filed under them, and why", /Filed under you, because the statement is in your name \(SAMEER GUPTA\)/.test(t), t.slice(0, 200));
    // (the names are put on the account once it exists: unit-tested in holderGate.test.cjs; the import itself is not driven here)
    const d = await blob(p);
    ok("the existing account is untouched, and nothing is guessed onto it", !(d.accounts.find((a) => a.id === "acc1").coHolderNames));
    await ctx.close();
  }
  { // 2. another person's name: not imported; Not now leaves the book as it was
    const { ctx, p } = await open("Mrs. Ankita Agrawal");
    const t = await text(p); const before = await blob(p);
    ok("another name: it says the account is not theirs and that one person's accounts are held", /Ankita Agrawal.s account, not yours/.test(t) && /one person.s accounts/.test(t) && !!(await p.$('[data-testid="holder-dismiss"]')), t.slice(0, 200));
    ok("and nothing has been imported or asked to be mapped", !/Import transactions/.test(t));
    await p.click('[data-testid="holder-dismiss"]'); await p.waitForTimeout(800);
    const t2 = await text(p); const after = await blob(p);
    ok("Not now: says it was not added; accounts, transactions and names unchanged", /Not added/.test(t2) && after.accounts.length === before.accounts.length && after.transactions.length === before.transactions.length && JSON.stringify(after.profileQA.answers["N:names"].value.names) === JSON.stringify(before.profileQA.answers["N:names"].value.names), [after.accounts.length, before.accounts.length]);
    await ctx.close();
  }
  { // 3. a relative sharing the surname: asked, 'someone else' offered first; 'It's mine' from the stop screen confirms the name and goes on
    const { ctx, p } = await open("Miss Shambhavi Agrawal Gupta");
    const t = await text(p);
    ok("shared surname: asked 'is that you?' before importing", !!(await p.$('[data-testid="holder-ask"][data-action="ask"]')) && /Shambhavi Agrawal Gupta. Is that you\?/.test(t), t.slice(0, 160));
    const yes = await (await p.$('[data-testid="holder-yes"]')).boundingBox(), no = await (await p.$('[data-testid="holder-no"]')).boundingBox();
    ok("'No, it's someone else' is offered first when only the surname is shared", no.x < yes.x, [no.x, yes.x]);
    await p.click('[data-testid="holder-no"]'); await p.waitForTimeout(800);
    ok("No leads to the stop screen", !!(await p.$('[data-testid="holder-ask"][data-action="block"]')));
    await p.click('[data-testid="holder-mine"]'); await p.waitForTimeout(1200);
    const d = await blob(p); const v = d.profileQA.answers["N:names"].value;
    ok("'It's mine (another name)' confirms the name and the upload goes on", v.names.includes("Miss Shambhavi Agrawal Gupta") && !(await p.$('[data-testid="holder-ask"]')) && /Import transactions/.test(await text(p)), v);
    await ctx.close();
  }
  { // 4. a first name shared (the same person after a new surname) leans 'me'
    const { ctx, p } = await open("Sameer Rao");
    const yes = await (await p.$('[data-testid="holder-yes"]')).boundingBox(), no = await (await p.$('[data-testid="holder-no"]')).boundingBox();
    ok("shared first name: 'Yes, that's me' is offered first", yes.x < no.x, [yes.x, no.x]);
    await ctx.close();
  }
  { // 5. no name printed: imported under the person, and it says so
    const { ctx, p } = await open(null);
    const t = await text(p);
    ok("no name printed: no question, a line says it is filed under them", !(await p.$('[data-testid="holder-ask"]')) && /No name is printed on this statement, so it is filed under you/.test(t), t.slice(0, 200));
    await ctx.close();
  }
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
