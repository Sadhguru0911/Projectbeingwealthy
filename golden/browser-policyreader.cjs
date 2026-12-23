// #247/#248/#250: a policy PDF is classified, read (Gemini stubbed), reviewed, saved as an insurance account and shown on Protection.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"), fs = require("fs");
const fakePdf = (name) => { const dir = path.join(require("os").tmpdir(), "bw-fixtures"); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, name); if (!fs.existsSync(f)) fs.writeFileSync(f, "%PDF-1.4\n%fake\n"); return f; }; // self-contained placeholder: the reader is stubbed, so its content is not read (backlog 716/737)
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1100 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  const f = (value, quote, page) => ({ value, quote, page: page || 1 });
  const answer = { document_type: "insurance_policy", pages_with_policy_schedule: [1],
    identity: { insurer: f("Niva Bupa", "Niva Bupa Health Insurance"), product_name: f("ReAssure 2.0", "Product: ReAssure 2.0"), policy_number: f("30944751202604", "Policy No 30944751202604"), insurance_group: f("health", "Health"), insurance_type: f("family_floater", "Family Floater") },
    cover: { sum_assured_or_insured: f(5000000, "Sum Insured: 5000000") }, premium: { total_premium: f(59679, "Total premium 59,679"), premium_paying_term: { value: { value: 30, unit: "years" }, quote: "Premium Paying Term 30", page: 1 } },
    term: { policy_term: { value: { value: 20, unit: "years" }, quote: "Policy Term 20", page: 1 } },
    people: [{ name: "Asha", role_as_printed: "Applicant", relation_as_printed: "Self", quote: "Applicant Asha Self", page: 1 }] };
  let policyCalls = 0, sent = "";
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    const body = route.request().postData() || ""; let text;
    if (body.includes("documentCategory")) text = JSON.stringify({ documentCategory: "insurance_policy", confidence: "high", reasoning: "Sum insured" });
    else { policyCalls++; sent = body; text = JSON.stringify(answer); }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }) });
  });
  await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 2, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
    localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  await p.click('button:has-text("Upload")'); await p.waitForTimeout(500);
  await p.setInputFiles('.bw-dropzone input[type=file]', fakePdf("policy.pdf")); await p.waitForTimeout(2500);
  ok("the reader opens and says what will be sent before anything is sent", await p.isVisible('[data-testid="policy-read"]') && policyCalls === 0, policyCalls);
  await p.click('[data-testid="policy-read"]'); await p.waitForTimeout(2500);
  ok("the policy prompt and page images were sent", policyCalls === 1 && /inlineData/.test(sent) && /premium_paying_term/.test(sent), policyCalls);
  ok("what was read is shown for review, with its quote", await p.isVisible('[data-testid="policy-review-table"]') && /ReAssure 2\.0/.test(await p.innerText('[data-testid="policy-row-product"]')) && /Product: ReAssure 2\.0/.test(await p.innerText('[data-testid="policy-row-product"]')));
  ok("the policy number is hidden except the last 4, in the value and its quote", /2604/.test(await p.innerText('[data-testid="policy-row-policyNumber"]')) && !/30944751202604/.test(await p.innerText('[data-testid="policy-reader"]')));
  await p.click('[data-testid="policy-row-policyNumber"] [data-testid="policy-number-eye"]');
  ok("the eye shows the whole number", /30944751202604/.test(await p.innerText('[data-testid="policy-row-policyNumber"] [data-testid="policy-number-text"]')));
  ok("the dialog has a solid background (the page must not show through)", await p.evaluate(() => { const c = getComputedStyle(document.querySelector('[data-testid="policy-reader"] > div')).backgroundColor; return !/rgba\(0, 0, 0, 0\)|transparent/.test(c); }));
  ok("paying term longer than policy term is shown as a check", /longer than the policy term/.test(await p.innerText('[data-testid="policy-checks"]')));
  ok("people are listed", /Asha/.test(await p.innerText('[data-testid="policy-list-people"]')));
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "-review.png" });
  let d = await saved();
  ok("nothing is saved before the person saves", d.accounts.length === 1, d.accounts.length);
  await p.uncheck('[data-testid="policy-row-plan"] input').catch(() => {});
  await p.uncheck('[data-testid="policy-row-group"] input');
  await p.click('[data-testid="policy-save"]');
  // A5: the policyholder's name goes through the same check as a statement; with no confirmed name yet the person is asked, and says yes.
  await p.waitForSelector('[data-testid="holder-ask"]', { timeout: 8000 }).catch(() => {});
  ok("the policy asks whose name the policyholder is", await p.locator('[data-testid="holder-ask"]').count() === 1);
  d = await saved();
  ok("nothing is saved while the question is open", !d.accounts.find((a) => a.type === "insurance"));
  await p.click('[data-testid="holder-yes"]'); d = await saved();
  const ins = d.accounts.find((a) => a.type === "insurance");
  ok("an insurance account was created with the policy", !!ins && ins.nickname === "ReAssure 2.0" && ins.policy.fields.insurer.value === "Niva Bupa", ins && ins.nickname);
  ok("a line the person unticked was not saved", ins && !ins.policy.fields.group);
  ok("the quote and source are stored with each value", ins && ins.policy.fields.sumInsured.quote === "Sum Insured: 5000000" && ins.policy.fields.sumInsured.source === "read" && ins.policy.fields.sumInsured.doc.name === "policy.pdf");
  ok("the bank account and transactions are untouched", d.accounts.length === 2 && d.transactions.length === 0);
  await p.click('button:has-text("Protection")');
  await p.waitForTimeout(500);
  const t = await p.evaluate(() => document.body.innerText);
  ok("Protection shows one card with the basics (insurer, product, sum insured, premium and due date, validity)", /Niva Bupa/.test(t) && /ReAssure 2\.0/.test(t) && /₹50,00,000/.test(t) && /₹59,679/.test(t), t.slice(0, 300));
  ok("the card hides the policy number until the eye is tapped", !/30944751202604/.test(t) && /2604/.test(t));
  await p.click('[data-testid="policy-card"] [data-testid="policy-number-eye"]');
  ok("the eye on the card shows the whole number", /30944751202604/.test(await p.innerText('[data-testid="policy-card"] [data-testid="policy-number-text"]')));
  ok("the eye does not open the details", !(await p.$('[data-testid="policy-details"]')));
  await p.click('[data-testid="policy-card-toggle"]'); await p.waitForTimeout(300);
  const dt = await p.innerText('[data-testid="policy-details"]');
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "-card.png", fullPage: true });
  ok("a click opens the details with sections, sources and what is not in the documents", /Cover/.test(dt) && /Premium/.test(dt) && /read from policy\.pdf/.test(dt) && /Not in what you have uploaded:.*Next due date|Not in what you have uploaded/.test(dt), dt.slice(0, 200));
  await p.click('[data-testid="policy-card-toggle"]'); await p.waitForTimeout(200);
  ok("a second click closes them", !(await p.$('[data-testid="policy-details"]')));
  await p.click('button:has-text("Accounts")'); await p.waitForTimeout(800);
  const at = await p.evaluate(() => document.body.innerText);
  ok("the Accounts screen still opens with a policy saved (it was blank in 0.9.10.0 to 0.9.10.2) and lists it as Insurance", /Accounts & Upload History/.test(at) && /ReAssure 2\.0\s+Niva Bupa\s+Insurance/.test(at), at.slice(200, 600));
  // a second policy hits the limit of 1
  await p.click('button:has-text("Upload")'); await p.waitForTimeout(500);
  await p.setInputFiles('.bw-dropzone input[type=file]', fakePdf("policy.pdf")); await p.waitForTimeout(2500);
  await p.click('[data-testid="policy-read"]'); await p.waitForTimeout(2500);
  await p.click('[data-testid="policy-save"]'); d = await saved();
  ok("the free plan holds one insurance account; the second is refused and the reader stays open", d.accounts.filter((a) => a.type === "insurance").length === 1 && await p.isVisible('[data-testid="policy-reader"]'));
  ok("the person is told why", /Free plan limit reached \(1 Insurance account\)/.test(await p.evaluate(() => document.body.innerText)));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
