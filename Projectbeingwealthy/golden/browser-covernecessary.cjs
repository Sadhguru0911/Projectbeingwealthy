// Version 5.3e step 5d (backlog 560): months of cover counts Necessary recurring bills and the average Necessary everyday spending; Lifestyle is not counted.
// Seeded: rent (Necessary, 30,000 a month), Netflix (Lifestyle, 650 a month), three Necessary everyday payments of 3,000 (one a month) and one Lifestyle everyday payment of 9,000.
// Expected essential spend: 30,000 + 9,000 over the months the book spans (4 or 5, worked out in the test from the dates); cash 4,00,000 + 1,00,000 emergency money = 5,00,000. Netflix and the Lifestyle payment are not counted.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1200 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const acct = { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: 400000, balanceHistory: [{ date: ago(1), asOfDate: ago(1), balance: 400000 }] };
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const S = (id, n) => row(id, ago(n), "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const R = (id, n) => row(id, ago(n), "RENT " + id, 30000, { merchant: "RENT", category: "Expense", subCategory: "Rent", frequencyClass: "Recurring", frequency: "Monthly" });
  const Y = (id, n) => row(id, ago(n), "HDFC LIFE PREMIUM", 24000, { merchant: "HDFC Life", category: "Expense", subCategory: "Insurance", frequencyClass: "Recurring", frequency: "Annual" });
  const H = (id, n) => row(id, ago(n), "SCHOOL FEES", 60000, { merchant: "School", category: "Expense", subCategory: "Education", frequencyClass: "Recurring", frequency: "Semi-Annual" });
  const N = (t) => ({ ...t, necessity: "Necessary", control: "Committed" }), L = (t) => ({ ...t, necessity: "Lifestyle", control: "Flexible" });
  const NF = (id, n) => row(id, ago(n), "NETFLIX " + id, 650, { merchant: "Netflix", category: "Expense", subCategory: "Personal", frequencyClass: "Recurring", frequency: "Monthly" });
  const V = (id, n) => row(id, ago(n), "VEG MARKET " + id, 3000, { merchant: "Veg Market", category: "Expense", subCategory: "Household", necessity: "Necessary", control: "Flexible" });
  const W = (id, n) => row(id, ago(n), "WINE SHOP " + id, 9000, { merchant: "Wine Shop", category: "Expense", subCategory: "Personal", necessity: "Lifestyle", control: "Flexible" });
  const snap = { id: "s1", accountId: "mf1", asOfDate: ago(2), totalCurrentValue: 100000, totalInvestedValue: 90000, holdings: [{ instrumentKey: "LIQ", instrumentName: "Some Liquid Fund", currentValue: 100000, investedValue: 90000 }] };
  const at = new Date().toISOString();
  const data = { accounts: [acct, { id: "mf1", institution: "AMC", nickname: "Liquid funds", type: "mutualFund", uploadHistory: [] }],
    transactions: [S("s1", 95), S("s2", 65), S("s3", 35), S("s4", 5), N(R("r1", 95)), N(R("r2", 65)), N(R("r3", 35)), N(R("r4", 5)), L(NF("n1", 95)), L(NF("n2", 65)), L(NF("n3", 35)), L(NF("n4", 5)), V("v1", 80), V("v2", 50), V("v3", 20), W("w1", 40)],
    goals: [{ id: "eg", type: "emergency", name: "Emergency fund", emergencyMonths: 6, yearsToGoal: 1, createdAt: new Date().toISOString(), assignedInstrumentKeys: ["LIQ"] }], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [snap], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"],
    profileQA: { answers: {}, state: {} } };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const T = (id) => '[data-testid="' + id + '"]';
  await nav.openPane(p, "see");
  const line = (await p.innerText(T("cover-line")).catch(() => "")) + " " + (await p.textContent(T("cover-detail")).catch(() => "")); // the headline plus the detail inside "What do these mean?" (backlog 795)
  const mi = (d) => +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1), span = mi(ago(5)) - mi(ago(95)) + 1, variable = Math.round(9000 / span), essential = 30000 + variable, months = Math.round((500000 / essential) * 10) / 10;
  const inr = (n) => "₹" + n.toLocaleString("en-IN");
  ok("Home counts the Necessary bill and the Necessary everyday spending, not Netflix or the Lifestyle payment", line.includes("about " + months + " months") && line.includes(inr(essential) + " a month") && /from 1 commitment /.test(line) && line.includes(inr(variable) + " of everyday Necessary spending"), [line, months, essential, variable]);
  ok("it says Lifestyle is not counted", /Lifestyle is not counted/.test(line), line);
  await b.close();
  console.log(fail ? fail + " FAILED" : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
