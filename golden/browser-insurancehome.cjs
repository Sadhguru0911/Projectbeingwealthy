// #266: a premium paid with no policy added shows inside the 'Want to make the picture richer?' card (not under Needs attention); once a policy of that insurer is saved it goes.

const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"), fs = require("fs");
const fakePdf = (name) => { const dir = path.join(require("os").tmpdir(), "bw-fixtures"); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, name); if (!fs.existsSync(f)) fs.writeFileSync(f, "%PDF-1.4\n%fake\n"); return f; }; // self-contained placeholder: the reader is stubbed, so its content is not read (backlog 716/737)
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const txt = () => require("./home-nav.cjs").allText(p);
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const T = (id, date) => row(id, date, "NIVA BUPA HEALTH INSURANCE PREMIUM " + id, 20000, { merchant: "Niva Bupa", category: "Expense", subCategory: "Personal", group: "Insurance Premium", frequencyClass: "Recurring", frequency: "Monthly" });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  await p.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 2, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => { const body = route.request().postData() || ""; const f = (value, quote) => ({ value, quote, page: 1 }); const text = JSON.stringify(body.includes("documentCategory") ? { documentCategory: "insurance_policy", confidence: "high", reasoning: "Sum insured" } : { document_type: "insurance_policy", identity: { insurer: f("Niva Bupa Health Insurance Co. Ltd.", "Niva Bupa Health Insurance Co. Ltd."), product_name: f("ReAssure 2.0", "Product: ReAssure 2.0") }, cover: { sum_assured_or_insured: f(5000000, "Sum Insured 5000000") } }); await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }) }); });
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [T("t1", "2026-06-10"), T("t2", "2026-07-10"), T("t3", "2026-08-10"), E("e1", "2026-06-05"), E("e2", "2026-07-05"), E("e3", "2026-08-05"), E("e4", "2026-09-05")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  let t = await txt();
  ok("the premium shows in the one 'richer' card as an Insurance row", /Want to make the picture richer\?/.test(t) && /Insurance/.test(t) && /premium payments? to Niva Bupa/.test(t), t.slice(0, 400));
  await require("./home-nav.cjs").openPane(p, "see");
  const att = await p.evaluate(() => document.body.innerText);
  ok("it is not under Needs attention", !/You appear to hold/.test(att));
  await require("./home-nav.cjs").openPane(p, "act");
  await p.click('button:has-text("Add another account")'); await p.waitForTimeout(800);
  await p.evaluate(() => localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")));
  const chooser = p.waitForEvent("filechooser"); await p.click('button:has-text("Choose a file")'); (await chooser).setFiles(fakePdf("policy.pdf"));
  await p.waitForTimeout(4000);
  if (await p.$('input[aria-label="Gemini API key"]')) { await p.fill('input[aria-label="Gemini API key"]', "test-key-123"); await p.click('button:has-text("Save and continue")'); await p.waitForTimeout(4000); }
  ok("a policy dropped there opens the policy reader (not a refusal)", await p.isVisible('[data-testid="policy-read"]'), (await p.evaluate(() => document.body.innerText)).slice(250, 1100));
  // #271: add the policy -> the Home item goes; delete the policy -> the item comes back by itself
  await p.click('[data-testid="policy-read"]'); await p.waitForTimeout(2500);
  await p.click('[data-testid="policy-save"]'); await p.waitForTimeout(1500);
  await p.click('button:has-text("Home")'); await p.waitForTimeout(800);
  ok("with the policy added, the Home item is gone", !/premium payments? to Niva Bupa/.test(await require("./home-nav.cjs").allText(p)));
  await p.click('button:has-text("Accounts")'); await p.waitForTimeout(800);
  const delBtn = await p.$('tr:has-text("Insurance") button:has-text("Delete")'); await delBtn.click(); await p.waitForTimeout(300);
  await p.click('tr:has-text("Insurance") button:has-text("Yes")').catch(async () => { await p.click('button:has-text("Delete"):visible >> nth=-1'); });
  await p.waitForTimeout(1500);
  ok("the policy account is deleted", !(await p.$('tr:has-text("Insurance")')));
  await p.click('button:has-text("Home")'); await p.waitForTimeout(1200);
  ok("after deleting the policy, the Home item comes back by itself", /premium payments? to Niva Bupa/.test(await require("./home-nav.cjs").allText(p)), (await require("./home-nav.cjs").allText(p)).slice(0, 200));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
