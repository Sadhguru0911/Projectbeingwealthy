// #278 / #279: Settings > Your profile lists the questions with answers, sources and statuses; answer, change, remove, confirm; stopped questions can be answered; Home offers "Stop asking" only from the third ask, after showing why.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1200 } }); const p = await ctx.newPage(); const nav = require("./home-nav.cjs"); nav.install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  const S = (id, date) => row(id, date, "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const at = "2026-10-01T00:00:00Z", A = (v, src) => ({ value: v, source: src || "asked", at });
  const snap = { id: "s1", accountId: "mf1", asOfDate: "2026-09-30", totalCurrentValue: 1000000, totalInvestedValue: 900000, holdings: [{ instrumentKey: "LIQ", instrumentName: "Parag Parikh Liquid Fund", currentValue: 1000000, investedValue: 900000 }] };
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }, { id: "mf1", institution: "AMC", nickname: "Liquid funds", type: "mutualFund", uploadHistory: [] }, { id: "nps1", institution: "Protean", nickname: "NPS Tier 1", type: "mutualFund", uploadHistory: [] }],
    transactions: [E("e1", "2026-06-05"), E("e2", "2026-07-05"), E("e3", "2026-08-05"), E("e4", "2026-09-05"), S("s1", "2026-06-01"), S("s2", "2026-07-01"), S("s3", "2026-08-01"), S("s4", "2026-09-01")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [snap], debtSchedules: [], otherInvestments: [], chatThreads: [],
    goals: [{ id: "g1", type: "retirement", name: "Retire", targetAmount: 1, targetDate: "2050-01-01", currentAmount: 0, monthlyContribution: 0 }],
    household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"], profileAt: { household: at, priorities: at },
    profileQA: { answers: { P01: A({ dob: "1985-03-02" }), P02: A({ age: 60 }), P03: A({ age: 90 }), P06: A({ age: 70 }), P32: A({ choice: "mix" }), P30: A({ choice: "hold" }), P31: A({ choice: "gt10" }), P35: A({ choice: "stayed" }), P41: A({ choice: "term" }), P42: A({ choice: "own" }), P24: A({ choices: ["none"] }), P23: A({ goalId: "g1" }), "P23:mf1": A({ goalId: "g1" }), "P34:LIQ": A({ choice: "fine" }), "P23:acc1": A({ choice: "none" }),
      "F:p-ankita-rao": A({ relation: "partner", name: "Ankita Rao", age: null, placeholder: false, from: null, confirmed: false, doubt: null, printed: "Spouse" }, "policy"),
      "N:names": A({ names: [], candidates: [{ name: "Rohit Rao", from: null }], rejected: [] }, "statement") },
      state: { P05: { never: true }, P45: { skips: 2, snoozeUntil: "2026-01-01T00:00:00.000Z" } } } };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const store = async () => (await p.waitForTimeout(1500), await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))));
  const T = (id) => '[data-testid="' + id + '"]';
  const status = (k) => p.getAttribute(T("prow-" + k), "data-status");
  const txt = (k) => p.innerText(T("pans-" + k));

  await p.click(T("settings-btn")); await p.click(T("profile-open")); await p.waitForTimeout(800);
  ok("the Profile screen opens from Settings", !!(await p.$(T("profile-screen"))));
  const secs = await p.$$eval('[data-testid^="psec-"]', (e) => e.map((x) => x.getAttribute("data-testid").slice(5)));
  ok("six sections", secs.join() === "about,goals,assets,risk,debt,talk", secs);
  ok("answers show with their words", (await txt("P01")) === "Born 2 Mar 1985" && (await txt("P02")) === "Age 60" && (await txt("P30")) === "Do nothing and wait" && (await txt("household")) === "Partner or spouse" && (await txt("priorities")).includes("Buying a home") && (await txt("cashBuffer")).includes("1,00,000"));
  ok("the account question worked out from the data is marked as such", (await status("P20:mf1")) === "worked_out" && /any time/.test(await txt("P20:mf1")), await txt("P20:mf1"));
  ok("a suggestion waits for the person's yes", (await status("P21:nps1")) === "waiting_confirm" && (await status("F:p-ankita-rao")) === "waiting_confirm" && (await status("N:names")) === "waiting_confirm");
  ok("a stopped question is listed", (await status("P05")) === "stopped");
  ok("a snoozed-twice question is listed as asking again later", ["snoozed", "waiting"].includes(await status("P45")), await status("P45"));

  // confirm a suggestion
  await p.click(T("popen-P21:nps1")); await p.click(T("peditor-P21:nps1") + " " + T("pq-yes")); await p.waitForTimeout(400);
  let d = await store();
  ok("Yes on a suggestion is stored as confirmed", d.profileQA.answers["P21:nps1"] && d.profileQA.answers["P21:nps1"].source === "confirmed" && d.profileQA.answers["P21:nps1"].value.untilAge === 60, d.profileQA.answers["P21:nps1"]);
  ok("and the row shows confirmed", (await status("P21:nps1")) === "confirmed");
  ok("there is no per-account emergency question", !(await p.$(T("prow-P22:mf1"))));
  ok("each row shows its question number", (await p.innerText(T("pnum-P01"))) === "P01" && (await p.innerText(T("pnum-household"))) === "P04" && (await p.innerText(T("pnum-priorities"))) === "P10" && (await p.innerText(T("pnum-cashBuffer"))) === "P15" && !(await p.$(T("pnum-N:names"))));
  // change
  await p.click(T("popen-P30")); await p.click(T("peditor-P30") + " " + T("pq-sell_some")); await p.waitForTimeout(400);
  d = await store(); ok("Change saves the new answer", d.profileQA.answers.P30.value.choice === "sell_some" && (await txt("P30")) === "Sell some", d.profileQA.answers.P30);
  // remove
  await p.click(T("premove-P30")); await p.waitForTimeout(400);
  d = await store(); ok("Remove takes the answer back", d.profileQA.answers.P30 === undefined && ["waiting", "not_yet"].includes(await status("P30")), [d.profileQA.answers.P30, await status("P30")]);
  // answer a stopped question
  await p.click(T("popen-P05")); await p.click(T("peditor-P05") + " " + T("pq-fixed")); await p.waitForTimeout(400);
  d = await store(); ok("a stopped question can be answered here, and the stop is cleared", d.profileQA.answers.P05.value.choice === "fixed" && !(d.profileQA.state || {}).P05, [d.profileQA.answers.P05, (d.profileQA.state || {}).P05]);
  // person and name
  await p.click(T("pperson-yes-p-ankita-rao")); await p.waitForTimeout(400);
  d = await store(); ok("confirming a person from a policy", d.profileQA.answers["F:p-ankita-rao"].value.confirmed === true && (await status("F:p-ankita-rao")) === "confirmed");
  await p.click(T("pperson-children-p-ankita-rao")); await p.waitForTimeout(400);
  d = await store(); ok("changing how a person is related", d.profileQA.answers["F:p-ankita-rao"].value.relation === "children", d.profileQA.answers["F:p-ankita-rao"].value);
  await p.click(T("pperson-partner-p-ankita-rao")); await p.waitForTimeout(300);
  await p.click(T("pname-yes-Rohit Rao")); await p.waitForTimeout(400);
  d = await store(); ok("confirming a name", d.profileQA.answers["N:names"].value.names.join() === "Rohit Rao" && (await status("N:names")) === "confirmed", d.profileQA.answers["N:names"].value);
  // older questions
  await p.click(T("popen-household")); await p.click(T("peditor-household") + ' button:has-text("Parents")'); await p.click(T("phh-save")); await p.waitForTimeout(400);
  d = await store(); ok("household ticks can be changed here", d.household.parents === true && (await txt("household")).includes("Parents"), d.household);
  await p.click(T("popen-cashBuffer")); await p.click(T("peditor-cashBuffer") + ' button:has-text("2,00,000")'); await p.waitForTimeout(400);
  d = await store(); ok("the cushion can be changed here", d.cashBuffer === 200000, d.cashBuffer);
  await p.click(T("popen-priorities")); await p.click(T("peditor-priorities") + ' button:has-text("Retirement")'); await p.click(T("pprio-save")); await p.waitForTimeout(400);
  d = await store(); ok("priorities can be changed here", d.priorities.includes("retire") && (await txt("priorities")).includes("Retirement"), d.priorities);

  // Home: Stop asking only from the third ask, with the reason first
  await p.click('[data-testid="primary-nav"] button:has-text("Home")'); await nav.openPane(p, "act"); await p.waitForTimeout(800);
  const cards = await p.$$eval('[data-testid^="pq-P"]', (els) => els.map((e) => e.getAttribute("data-testid").slice(3)));
  ok("a question skipped twice is back on Home", cards.includes("P45"), cards);
  const sel = T("pq-P45") + " ";
  ok("its card offers Stop asking", !!(await p.$(sel + T("pq-never"))));
  const others = cards.filter((c) => c !== "P45"); let offered = 0; for (const c of others) if (await p.$(T("pq-" + c) + " " + T("pq-never"))) offered++;
  ok("a question not yet skipped does not offer it", offered === 0, others);
  await p.click(sel + T("pq-never")); await p.waitForTimeout(300);
  const box = await p.innerText(sel + T("pq-stop-box"));
  ok("Stop asking first shows why the question is asked and where to answer it", /Why we ask:/.test(box) && /deductions/.test(box) && /Settings, under Your profile/.test(box), box);
  d = await store(); ok("nothing is stopped yet", !(d.profileQA.state.P45 || {}).never);
  await p.click(sel + T("pq-keep")); await p.waitForTimeout(300);
  ok("Keep asking closes the box", !(await p.$(sel + T("pq-stop-box"))) && !!(await p.$(sel + T("pq-never"))));
  await p.click(sel + T("pq-never")); await p.click(sel + T("pq-stop")); await p.waitForTimeout(500);
  d = await store(); ok("Stop asking stops it", (d.profileQA.state.P45 || {}).never === true, d.profileQA.state.P45);
  ok("and it leaves Home", !(await p.$(T("pq-P45"))));
  await p.click(T("settings-btn")); await p.click(T("profile-open")); await p.waitForTimeout(600);
  ok("a stopped question is listed on the Profile screen, ready to answer", (await status("P45")) === "stopped" && !!(await p.$(T("popen-P45"))));
  await p.click(T("popen-P45")); await p.click(T("peditor-P45") + " " + T("pq-new")); await p.waitForTimeout(400);
  d = await store(); ok("and answering it clears the stop", d.profileQA.answers.P45.value.choice === "new" && !(d.profileQA.state || {}).P45, [d.profileQA.answers.P45, (d.profileQA.state || {}).P45]);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
