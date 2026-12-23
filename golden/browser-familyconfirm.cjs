// #272 step 3: people a policy named are asked on Home, one at a time, with the policy's own wording; a yes or a relation is kept in the profile and counts in the household.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); const nav = require("./home-nav.cjs"); nav.install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  const S = (id, date) => row(id, date, "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const people = [
    { name: "Sameer Gupta", role: "policyholder", role_as_printed: "Policyholder Name", relation_as_printed: "Applicant", age: 48 },
    { name: "Ankita Agrawal", role: "insured", role_as_printed: "Insured Person", relation_as_printed: "Spouse", age: 39 },
    { name: "Aarav Gupta", role: "insured", role_as_printed: "Insured Person", relation_as_printed: "Son", age: 6 },
    { name: "Asha Rao", role: "nominee", role_as_printed: "Nominee Name", relation_as_printed: "Aunt" },
  ];
  const pol = { id: "acc2", institution: "Niva Bupa", nickname: "ReAssure 2.0", type: "insurance", uploadHistory: [], policy: { fields: { insurer: { value: "Niva Bupa" }, start: { value: "2026-03-31" } }, checks: [], docs: [{ name: "p.pdf", at: "2026-10-14" }], savedAt: "2026-10-14", lists: { people } } };
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }, pol],
    transactions: [E("e1", "2026-06-05"), E("e2", "2026-07-05"), E("e3", "2026-08-05"), E("e4", "2026-09-05"), S("s1", "2026-06-01"), S("s2", "2026-07-01"), S("s3", "2026-08-01"), S("s4", "2026-09-01")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [],
    household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await nav.openPane(p, "act");
  const text = () => p.evaluate(() => document.body.innerText);
  const store = async () => { await p.waitForTimeout(900); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  let t = await text();
  ok("one person is asked, with the policy's own wording", (await p.$$('[data-testid="family-card"]')).length === 1 && /Named on your Niva Bupa policy as "(Spouse|Son|Aunt)"/.test(t), t.slice(0, 200));
  // answer until none left: spouse yes, son yes (children was not ticked), aunt: Someone else
  for (let i = 0; i < 4; i++) {
    t = await text(); if (!(await p.$('[data-testid="family-card"]'))) break;
    if (/Is Ankita Agrawal your partner or spouse\?/.test(t)) await p.click('[data-testid="family-yes"]');
    else if (/Is Aarav Gupta your child\?/.test(t)) { ok("the doubt is said plainly: children not in the household answer yet", /does not include children yet/.test(t)); await p.click('[data-testid="family-yes"]'); }
    else if (/How is Asha Rao related to you\?/.test(t)) { ok("no yes button when the relation is unknown", !(await p.$('[data-testid="family-yes"]'))); await p.click('[data-testid="family-other"]'); }
    else { ok("an unexpected card: " + JSON.stringify((t.match(/(Is|How is|Who is) [^\n]*\?\n[^\n]*/g) || []).slice(0, 4)), false); break; }
    await p.waitForTimeout(700);
  }
  const d = await store(); const A = d.profileQA.answers;
  ok("all three are confirmed in the profile, none left with a doubt", ["Ankita Agrawal", "Aarav Gupta", "Asha Rao"].every((n) => Object.values(A).some((v) => v.value && v.value.name === n && v.value.confirmed === true && !v.value.doubt && v.source === "confirmed")), Object.keys(A));
  ok("Asha is kept as someone else, the son as a child", Object.values(A).some((v) => v.value && v.value.name === "Asha Rao" && v.value.relation === "other") && Object.values(A).some((v) => v.value && v.value.name === "Aarav Gupta" && v.value.relation === "children"));
  ok("no card is left on Home", !(await p.$('[data-testid="family-card"]')));
  ok("the household answer the person gave is untouched", d.household.partner === true && d.householdAnswered === true && d.household.children !== true, d.household);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
