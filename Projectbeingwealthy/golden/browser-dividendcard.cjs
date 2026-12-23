// Version 2 step V5.3b.4a (backlog 493): the dividend confirm card and the dividend remark on rows.
// A credit the statement reader calls interest while the plain parser reads a dividend payout (and one the reader calls a dividend that the parser cannot read)
// becomes a card in the review deck: "Is this a dividend?", with the company name the reader suggested for the person to check.
// Checked in a real browser:
//  - a row that prints a dividend tag gets the readable remark on it when the app opens; a row that prints none does not;
//  - two credits the readers agree on are not asked about; the two that disagree are two cards, the larger first;
//  - the card shows the reason, the printed tag and the suggested name; an answer files the rows, keeps the confirmed name, leaves the key alone,
//    and the payer's rule follows the answer; the next card is asked; after both, nothing is asked, also after a reload.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const praj = (tag) => `200801 NACH CR IW: 20260209MA00030001110 PRAJ ${tag} UTIB01864000028604 560036003`;
  const itc = "6687496 NACH CR IW: 20260211MA00430000070 ITC LIMITED HDFC04813000023611 560036003";
  const newgen = "NACH CR OW 20260301 NEWGEN SOFTWARE TECH LTD";
  const filed = { category: "Income", subCategory: "Dividend", frequencyClass: "Irregular", purpose: "Personal", direction: "credit", accountId: "acc1", importBatchId: "b1", aiRegime: true };
  const tx = (id, n, description, key, name, amount, extra) => ({ id, date: ago(n), description, merchant: name, aiKey: key, aiMerchant: key, amount, ...filed, ...extra });
  const data = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(60), periodEnd: ago(1), transactionCount: 5 }], lastKnownBalance: 1000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(60) }],
    transactions: [
      tx("d1", 40, praj("FNL 2025 2026"), "PRAJ", "Praj", 2700, { aiIncomeKind: "interest", aiDisplayName: "Praj Industries Limited" }),
      tx("d2", 30, itc, "ITC", "Itc", 5000, { aiIncomeKind: "dividend", aiDisplayName: "ITC Limited" }),
      tx("d3", 20, praj("INT DIV 26 27"), "PRAJ", "Praj", 1000, { aiIncomeKind: "interest", aiDisplayName: "Praj Industries Limited" }),
      tx("d4", 10, newgen, "NEWGEN", "Newgen", 500, { aiIncomeKind: "dividend", aiDisplayName: "Newgen Software Technologies Limited" }),
      { id: "x1", date: ago(5), description: "UPI/1/ SWIGGY /x@y/1/", merchant: "Swiggy", aiKey: "SWIGGY", amount: 300, direction: "debit", category: "Expense", subCategory: "Eating Out", frequencyClass: "Irregular", control: "Flexible", necessity: "Lifestyle", purpose: "Personal", accountId: "acc1", importBatchId: "b1", aiRegime: true },
    ],
    rules: [], merchantAliases: [{ id: "mg1", canonical: "Dividends", type: "category", variants: ["Praj", "Itc", "Newgen"] }, { id: "mg2", canonical: "Food", type: "category", variants: ["Swiggy"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.waitForTimeout(1200);
  const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));
  const row = (s, id) => s.transactions.find((t) => t.id === id) || {};
  let s = await store();
  ok("the remark is written on a row that prints a tag", (row(s, "d1").parts || {}).remark === "Final dividend 2025-26" && (row(s, "d3").parts || {}).remark === "Interim dividend 2026-27", [row(s, "d1").parts, row(s, "d3").parts]);
  ok("and not on a row that prints none", !row(s, "d2").parts && !row(s, "x1").parts, [row(s, "d2").parts, row(s, "x1").parts]);
  ok("matching is untouched: the key and the labels are as they were", row(s, "d1").aiKey === "PRAJ" && row(s, "d1").subCategory === "Dividend" && row(s, "d2").subCategory === "Dividend");

  { const T = await nav.allText(p); ok("Home counts two merchants to finish: the two the readers disagree on", /Finish sorting 2 merchants/.test(T), T.slice(T.indexOf("SORTING") - 50, T.indexOf("SORTING") + 200)); }
  await p.click('button:has-text("Review")'); await p.waitForTimeout(900);
  const first = await p.textContent(".mname");
  ok("the first card is the larger total, Praj", /Praj/.test(first), first);
  { const T = await nav.allText(p);
    ok("it asks whether this is a dividend, with the reason", /Is this a dividend\?/.test(T) && /reads as a dividend payout, but the statement reader thinks it is interest/.test(T));
    ok("it shows the tag the newest line prints", /Printed tag:\s*Interim dividend 2026-27/.test(T), T.slice(T.indexOf("Is this a dividend") - 100, T.indexOf("Is this a dividend") + 400)); }
  ok("the suggested company name is filled in to check", (await p.inputValue('[data-testid="dividend-name"]')) === "Praj Industries Limited");
  ok("the three answers are offered", (await p.$$eval(".qcard .chip", (b) => b.map((x) => x.textContent))).join("|") === "Dividend|Interest|Something else");
  await p.fill('[data-testid="dividend-name"]', "Praj Industries Ltd"); await p.click('.qcard .chip:has-text("Interest")'); await p.waitForTimeout(1500);
  s = await store();
  ok("both Praj credits are filed Interest and marked as the person's answer", ["d1", "d3"].every((id) => row(s, id).subCategory === "Interest" && row(s, id).category === "Income" && row(s, id).incomeKindConfirmed === "interest" && row(s, id).handEdited === true), ["d1", "d3"].map((id) => row(s, id)));
  ok("they keep the confirmed name, and the key and the shown name are unchanged", ["d1", "d3"].every((id) => row(s, id).confirmedName === "Praj Industries Ltd" && row(s, id).aiKey === "PRAJ" && row(s, id).merchant === "Praj"));
  ok("the other credits are as they were", row(s, "d2").subCategory === "Dividend" && !row(s, "d2").incomeKindConfirmed && !row(s, "d4").incomeKindConfirmed);
  { const r = (s.rules || []).find((x) => x.pattern === "praj"); ok("the payer's rule follows the answer", !!r && r.category === "Income" && r.subCategory === "Interest" && r.source === "learned", s.rules); }
  ok("the next card is asked: Newgen, with its suggested name", /Newgen/.test((await p.textContent(".mname")) || "") && (await p.inputValue('[data-testid="dividend-name"]')) === "Newgen Software Technologies Limited");
  { const T = await nav.allText(p); ok("its reason says the line is not in the usual dividend format", /not in the usual dividend format/.test(T)); }
  await p.click('.qcard .chip:has-text("Dividend")'); await p.waitForTimeout(1500);
  s = await store();
  ok("Newgen is confirmed a dividend with the suggested name", row(s, "d4").incomeKindConfirmed === "dividend" && row(s, "d4").subCategory === "Dividend" && row(s, "d4").confirmedName === "Newgen Software Technologies Limited", row(s, "d4"));
  await p.reload(); await p.waitForTimeout(3000); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  { const T = await nav.allText(p); ok("after a reload nothing is asked", !/Finish sorting/.test(T), T.slice(T.indexOf("SORTING") - 50, T.indexOf("SORTING") + 200)); }
  await p.click('button:has-text("Review")'); await p.waitForTimeout(700);
  await p.click('button:has-text("By transaction")').catch(() => {}); await p.waitForTimeout(400);
  await p.click('text=Show all transactions').catch(() => {}); await p.waitForTimeout(600);
  { const parts = await p.locator('[data-testid="txn-parts"]').allInnerTexts();
    ok("the transaction detail shows the confirmed company name and the written remark", parts.some((x) => /Company\s*Praj Industries Ltd/.test(x) && /Final dividend 2025-26/.test(x)), parts); }
  await ctx.close(); await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
