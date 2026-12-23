// #239: parts of a bank description. Shown under the description in Review; read in batches with a stubbed Gemini; nothing else changes.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const A = "2606-151648875000 SACHIN GUPTA HDFC BANK LTD SCBLN52026061500714729 NEFT HDFC0000523 SAMEER GUPTA 9986034872";
  const B = "Recd:IMPS/621013026661/SAMEER GUP/KKBK/X8824/Samee";
  const base = { accountId: "acc1", purpose: "Personal", category: "Transfer", subCategory: "External", importBatchId: "b1", counterpartyType: "person" };
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [{ id: "a", date: "2026-07-15", description: A, amount: 800000, direction: "debit", merchant: "SACHIN GUPTA", ...base,
      partsRead: true, parts: { counterpartyName: "SACHIN GUPTA", counterpartyBank: "HDFC BANK LTD", mode: "NEFT", senderName: "SAMEER GUPTA" }, partsCut: [], partsDropped: ["ifsc"] },
      { id: "b", date: "2026-07-29", description: B, amount: 500000, direction: "credit", merchant: "SAMEER GUP", ...base, subCategory: "Self" }],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  let asked = 0, sentText = "";
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    asked++; sentText = route.request().postData() || "";
    const body = [{ i: 1, counterpartyName: "SAMEER GUP", ifsc: "KKBK", mode: "IMPS", reference: "621013026661", account: "X8824", remark: "Samee", counterpartyBank: "Kotak Mahindra Bank", cutShort: ["counterpartyName", "remark"] }];
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) });
  });
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
    localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('button:has-text("Review")'); await p.waitForTimeout(700);
  await p.click('button:has-text("By transaction")').catch(() => {}); await p.waitForTimeout(400);
  await p.click('button:has-text("See in Review")', { timeout: 1500 }).catch(() => {}); await p.waitForTimeout(600); await p.click('button:has-text("By transaction")').catch(() => {}); await p.waitForTimeout(400);
  await p.fill('input[placeholder^="Search description"]', ""); await p.check('#showAll'); await p.waitForTimeout(400); await p.waitForTimeout(500);
  ok("only the row that has been read shows a parts block", (await p.locator('[data-testid="txn-parts"]').count()) === 1);
  const t1 = await p.locator('[data-testid="txn-parts"]').first().innerText();
  ok("parts are shown with their labels", /Counterparty\s+SACHIN GUPTA/.test(t1) && /Bank\s+HDFC BANK LTD/.test(t1) && /Sender\s+SAMEER GUPTA/.test(t1), t1);
  ok("a part not found in the text is reported, not shown", /Not found in the text, left out: IFSC/.test(t1), t1);
  await p.uncheck('#showParts'); await p.waitForTimeout(300);
  ok("Show parts off hides them", (await p.locator('[data-testid="txn-parts"]').count()) === 0);
  await p.check('#showParts');
  const before = (await saved()).transactions.find((t) => t.id === "b");
  await p.click('[data-testid="parts-open"]'); await p.waitForTimeout(300);
  ok("the reader says how many are read", /1 of 2 transactions read/.test(await p.locator('[data-testid="parts-count"]').innerText()));
  await p.click('[data-testid="parts-start"]'); await p.waitForSelector('[data-testid="parts-done"]', { timeout: 8000 });
  ok("only the unread description was sent, with no amount", asked === 1 && sentText.includes("SAMEER GUP/KKBK") && !sentText.includes("SACHIN GUPTA HDFC") && !/500000/.test(sentText), { asked });
  await p.click('button:has-text("Close")'); await p.waitForTimeout(500);
  const t2 = await p.locator('[data-testid="txn-parts"]').nth(1).innerText().catch(() => "");
  ok("the second row now shows its parts, cut-short marked", /Counterparty\s+SAMEER GUP \(cut short\)/.test(t2) && /Remark\s+Samee \(cut short\)/.test(t2) && /KKBK/.test(t2), t2);
  ok("a bank name Gemini added from its own knowledge is left out", !/Kotak Mahindra Bank/.test(t2) && /left out: Bank/.test(t2), t2);
  const s = await saved(); const r = s.transactions.find((t) => t.id === "b");
  ok("category and merchant are unchanged by reading parts", r.category === "Transfer" && r.subCategory === "Self" && r.merchant === before.merchant && r.matchedRuleId === before.matchedRuleId, r);
  console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
