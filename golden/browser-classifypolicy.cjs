// #246: the document classifier knows an insurance policy. Gemini is stubbed. Checks what is sent (the category and its description),
// and what the person sees when a policy is dropped (plain message; nothing is imported or changed).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], transactions: [],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  let category = "insurance_policy", sent = "", asked = 0;
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    asked++; sent = route.request().postData() || "";
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ documentCategory: category, confidence: "high", reasoning: "Sum assured and nominee" }) }] } }] }) });
  });
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
    localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const before = await saved();
  const f = path.join(os.tmpdir(), "policy-sample.csv"); fs.writeFileSync(f, "Policy Number,Sum Assured,Premium,Nominee\nXXXX1234,5000000,24000,Spouse\n");
  await p.click('button:has-text("Upload")'); await p.waitForTimeout(500);
  await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(1500);
  const body = await p.evaluate(() => document.body.innerText);
  ok("Gemini was asked once", asked === 1, asked);
  ok("the category list sent to Gemini includes insurance_policy and says what it is", /insurance_policy/.test(sent) && /sum assured or sum insured/.test(sent) && /not 'ulip_holding'/.test(sent));
  ok("the ULIP fund statement description says it is not the policy document", /not the policy document/.test(sent));
  ok("the request still lists the other categories", ["bank_statement", "credit_card_statement", "equity_holding", "mutual_fund_holding", "nps_holding", "ulip_holding", "debt_schedule", "other_investment_statement", "unknown"].every((c) => sent.includes(c)));
  ok("a policy opens the policy reader, which says what will be sent", /Insurance policy/.test(body) && /sends the pages of/.test(body) && await p.isVisible('[data-testid="policy-read"]'), body.slice(0, 300));
  ok("it is shown as an insurance policy, not as unknown", /Insurance policy/.test(body) && !/Couldn.t confidently identify/.test(body));
  await p.click('[data-testid="policy-read"]'); await p.waitForTimeout(400);
  ok("a spreadsheet is not read as a policy; the person is told to upload the PDF and nothing more is sent", /upload the PDF of the policy/.test(await p.evaluate(() => document.body.innerText)) && asked === 1, asked);
  const after = await saved();
  ok("nothing was imported or changed", JSON.stringify(after.transactions) === JSON.stringify(before.transactions) && after.accounts.length === before.accounts.length);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
