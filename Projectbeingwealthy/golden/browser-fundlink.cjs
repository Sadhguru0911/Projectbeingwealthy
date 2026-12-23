// U1/U2: a policy and the fund account made from its ULIP statement: asked once by insurer, linked by the person, value shown from the statement; no and unlink are remembered.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"), fs = require("fs");
const fakePdf = (name) => { const dir = path.join(require("os").tmpdir(), "bw-fixtures"); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, name); if (!fs.existsSync(f)) fs.writeFileSync(f, "%PDF-1.4\n%fake\n"); return f; }; // self-contained placeholder: the reader is stubbed, so its content is not read (backlog 716/737)
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1100 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const pol = { fields: { insurer: { value: "Tata AIA Life Insurance Company Limited", quote: "Tata AIA", page: 1, source: "read" }, product: { value: "Whole Life Plan", quote: "Whole Life Plan", page: 1, source: "read" }, policyNumber: { value: "U123456789", quote: "Policy No U123456789", page: 1, source: "read" }, sumInsured: { value: 5000000, quote: "5000000", page: 1, source: "read" } }, lists: {}, checks: [], docs: [{ name: "policy.pdf", at: "2026-12-14" }], savedAt: "2026-12-14" };
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] },
      { id: "fund1", institution: "Tata AIA Life Insurance", nickname: "Tata AIA Life Insurance", type: "mutualFund", uploadHistory: [{ batchId: "b9", importedAt: 1788762601581, snapshotId: "s9", asOfDate: "2026-09-03", holdingCount: 1 }] },
      { id: "pol1", institution: "Tata AIA Life Insurance Company Limited", nickname: "Whole Life Plan", type: "insurance", uploadHistory: [], policy: pol }],
    transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0,
    holdingSnapshots: [{ id: "s9", accountId: "fund1", batchId: "b9", asOfDate: "2026-09-03", importedAt: 1788762601581, instrumentType: "MutualFund", totalCurrentValue: 2233088.27, totalInvestedValue: 224489.38, reconciled: true,
      holdings: [{ name: "Large Cap Equity Fund (ULIF 017)", currentValue: 2233088.27, units: 100, investedValue: 224489.38, instrumentKey: "name:large cap equity fund (ulif 017)|", isin: "", folioNumber: "", amc: "", sectorOrCategory: "" }] }],
    goals: [], debtSchedules: [], otherInvestments: [] };
  const f = (value, quote, page) => ({ value, quote, page: page || 1 });
  const answer = { document_type: "insurance_policy", pages_with_policy_schedule: [1],
    identity: { insurer: f("Niva Bupa", "Niva Bupa Health Insurance"), product_name: f("ReAssure 2.0", "Product: ReAssure 2.0"), policy_number: f("30944751202604", "Policy No 30944751202604"), insurance_group: f("health", "Health"), insurance_type: f("family_floater", "Family Floater") },
    cover: { sum_assured_or_insured: f(5000000, "Sum Insured: 5000000") }, premium: { total_premium: f(59679, "Total premium 59,679"), premium_paying_term: { value: { value: 30, unit: "years" }, quote: "Premium Paying Term 30", page: 1 } },
    term: { policy_term: { value: { value: 20, unit: "years" }, quote: "Policy Term 20", page: 1 } },
    people: [{ name: "Asha", role_as_printed: "Applicant", relation_as_printed: "Self", quote: "Applicant Asha Self", page: 1 }] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  await p.click('button:has-text("Protection")'); await p.waitForTimeout(800);
  let t = await p.innerText('[data-testid="fund-link"]');
  ok("the policy asks whether the one investment account at its insurer is its fund account, saying what yes does", /Is this the fund account for this policy/.test(t) && /Tata AIA Life Insurance/.test(t) && /22,33,088/.test(t) && /3 Sep 2026|2026-09-03/.test(t) && /number is saved/.test(t), t);
  let d = await saved();
  ok("nothing is changed before the person answers", !d.accounts.find((a) => a.id === "fund1").identifiers);
  await p.click('[data-testid="fund-link-yes"]'); d = await saved();
  ok("yes saves the policy's number on the fund account and nothing else on it", d.accounts.find((a) => a.id === "fund1").identifiers.policyNumber === "U123456789" && d.accounts.length === 3);
  t = await p.innerText('[data-testid="fund-link"]');
  ok("the card shows the fund value from the statement, with its date, and says it is counted once, under investments", /22,33,088/.test(t) && /As of 3 Sep 2026|as of 3 Sep 2026/.test(t) && /counted once/.test(t) && /You linked these/.test(t), t);
  await p.reload(); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await p.click('button:has-text("Protection")'); await p.waitForTimeout(800);
  ok("after a reload it is still linked, with nothing asked", await p.locator('[data-testid="fund-link"][data-state="linked"]').count() === 1 && await p.locator('[data-testid="fund-link-yes"]').count() === 0);
  await p.click('[data-testid="fund-link-undo"]'); d = await saved();
  ok("unlink takes the number off again and the account is not offered again", !d.accounts.find((a) => a.id === "fund1").identifiers && await p.locator('[data-testid="fund-link"]').count() === 0);
  await b.close(); console.log(fail ? "FAILED" : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
