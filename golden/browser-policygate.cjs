// A5 (D13): a policy in another person's name is not added; the policyholder's name goes through the same check as a statement.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"), fs = require("fs");
const fakePdf = (name) => { const dir = path.join(require("os").tmpdir(), "bw-fixtures"); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, name); if (!fs.existsSync(f)) fs.writeFileSync(f, "%PDF-1.4\n%fake\n"); return f; }; // self-contained placeholder: the reader is stubbed, so its content is not read (backlog 716/737)
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1100 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const data = { profileQA: { answers: { "N:names": { value: { names: ["Mr. Sameer Gupta", "SAMEER GUPTA"], candidates: [] }, source: "confirmed", at: "2026-10-22T12:02:31.843Z" } }, state: {} }, accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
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
  await p.click('[data-testid="policy-read"]'); await p.waitForTimeout(2500);
  await p.click('[data-testid="policy-save"]'); await p.waitForTimeout(1000);
  const t = await p.innerText('[data-testid="holder-ask"]');
  ok("a policy in another name stops: not yours, not added", /Asha/.test(t) && /not yours/.test(t) && /policy has not been added/.test(t), t.slice(0, 200));
  await p.click('[data-testid="holder-dismiss"]'); const d = await saved();
  ok("Not now: no insurance account and the book is unchanged", !d.accounts.find((a) => a.type === "insurance") && d.accounts.length === 1);
  ok("it says it was not added", /Not added: the policy is in another person/.test(await p.innerText("body")));
  await b.close(); console.log(fail ? "FAILED" : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
