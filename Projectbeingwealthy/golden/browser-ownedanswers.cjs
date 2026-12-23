// A3b (data format 3; backlog 768, 769): what the person answered is the person's. Family and names answers are people in the book and still answers on the screens;
// the card answers are in the book (a book that had them under their own key takes them in once); all of it survives a reload.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); const nav = require("./home-nav.cjs"); nav.install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const idbGet = (key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) { d.close(); return res(null); } const q = d.transaction("collections").objectStore("collections").get(k); q.onsuccess = () => { d.close(); res(q.result === undefined ? null : q.result); }; q.onerror = () => { d.close(); res(null); }; }; }), key);
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  const S = (id, date) => row(id, date, "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const fam = (relation, name, age) => ({ value: { relation, name, age: { age, at: "2026-03-31" }, placeholder: false, from: { accountId: "acc1" }, confirmed: true, doubt: null, printed: null }, source: "confirmed", at: "2026-10-22T12:00:00.000Z" });
  const answers = { "F:p-ankita": fam("partner", "Ankita Agrawal", 39), "F:p-aarav": fam("children", "Aarav Gupta", 6),
    "F:h-parents": { value: { relation: "parents", name: null, age: null, placeholder: true, from: null, confirmed: true }, source: "asked", at: "2026-10-01T00:00:00.000Z" },
    "N:names": { value: { names: ["Sameer Gupta"], candidates: [] }, source: "policy", at: "2026-10-22T12:02:31.843Z" } };
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [E("e1", "2026-06-05"), E("e2", "2026-07-05"), E("e3", "2026-08-05"), S("s1", "2026-06-01"), S("s2", "2026-07-01"), S("s3", "2026-08-01")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [],
    household: { me: true, partner: true, children: true, parents: true }, householdAnswered: true, priority: "home", priorities: ["home"], profileQA: { answers, state: {} },
    chatThreads: [{ id: "c1", title: "Hello" }], yearlyAnswers: { y2026: { x: 1 } }, freeCashSnoozeUntil: "2026-12-31" };
  await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(x.d)); localStorage.setItem("being-wealthy:cardAnswers", JSON.stringify(x.a)); // the card answers the old way: under their own key
    localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, { d: data, a: [{ key: "k-swiggy", category: "Expense", subCategory: "Food", group: "Swiggy" }] });
  const open = async () => { await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3200); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await p.waitForTimeout(1500); };
  const blob = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  await open();
  let people = await idbGet("people"), app = await idbGet("app");
  const pv = people ? Object.values(people) : [];
  ok("the book is in the current data format", (await idbGet("schemaVersion")) === 3, await idbGet("schemaVersion"));
  ok("Ankita and Aarav are people in the book, with their relation and age", pv.some((x) => x.name === "Ankita Agrawal" && x.relation === "partner" && x.age === 39) && pv.some((x) => x.name === "Aarav Gupta" && x.relation === "child" && x.age === 6), pv.map((x) => x.name));
  const me = pv.find((x) => x.relation === "self");
  ok("'me' is named from the person's own answer", me && me.name === "Sameer Gupta" && me.names && me.names[0].state === "confirmed", me);
  const kept = app && app.profileQA && app.profileQA.byOwner && app.profileQA.byOwner.self && app.profileQA.byOwner.self.answers || {};
  ok("only the household tick stays an answer; no family person and no names answer is held twice", Object.keys(kept).every((k) => k === "F:h-parents"), Object.keys(kept));
  const owned = (k) => app && app[k] && app[k].byOwner && app[k].byOwner.self;
  ok("chats, yearly answers and the snooze are the person's", Array.isArray(owned("chatThreads")) && owned("chatThreads")[0].id === "c1" && owned("yearlyAnswers") && owned("yearlyAnswers").y2026 && owned("freeCashSnoozeUntil") === "2026-12-31", app && Object.keys(app));
  ok("the card answers saved under their own key are now in the book, once", Array.isArray(owned("cardAnswers")) && owned("cardAnswers").length === 1 && owned("cardAnswers")[0].key === "k-swiggy", app && app.cardAnswers);
  let bl = await blob();
  ok("the old-format copy beside the book still reads the answers as before", bl.profileQA.answers["F:p-ankita"] && bl.profileQA.answers["F:p-ankita"].value.relation === "partner" && bl.profileQA.answers["N:names"].value.names[0] === "Sameer Gupta" && bl.profileQA.answers["F:h-parents"].value.placeholder === true, Object.keys(bl.profileQA.answers));
  ok("and carries the card answers", Array.isArray(bl.cardAnswers) && bl.cardAnswers.length === 1, bl.cardAnswers);
  await nav.openPane(p, "act");
  const t0 = await p.evaluate(() => document.body.innerText);
  ok("Home shows no family question, since both people are already confirmed", !(await p.$('[data-testid="family-card"]')), t0.slice(0, 120));
  await p.reload(); await p.waitForTimeout(3500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await p.waitForTimeout(1500);
  people = await idbGet("people"); app = await idbGet("app");
  ok("after a reload nothing is doubled or lost", Object.values(people).filter((x) => x.relation !== "self").length === 2 && app.cardAnswers.byOwner.self.length === 1 && Object.keys(app.profileQA.byOwner.self.answers).length === 1, [Object.keys(people), app.cardAnswers]);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
