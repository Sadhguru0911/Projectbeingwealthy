// Backlog #162 (step 3): the "AI names" button moves stored rows to AI merchant names. Backup first, preview first, nothing changes until Apply;
// groups follow the row; categories/rules untouched; a name that would land in two groups leaves those rows alone. Gemini is mocked.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p); p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 150)); });
  const D = { swiggy1: "UPI/700000000001/SWIGGY LIMITED/swiggy@ybl/HDFC0000001/memo", swiggy2: "UPI/700000000002/SWIGGY INSTAMART/swiggy@ybl/HDFC0000001/memo", nach: "NACH CR IW: 2026MA0001 COAL INDIA LTD DIVIDEND", chq: "CHQ DEP 00123", zom: "UPI/700000000003/ZOMATO/zomato@ybl/x/y", zom2: "UPI/700000000004/ZOMATO ORDER/zomato@ybl/x/y" };
  const row = (id, d, merchant, extra) => ({ merchantLocked: true, id, date: "2026-09-0" + id.slice(1), description: d, amount: 100, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", merchant, category: "Food", subCategory: "Delivery", ...extra });
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [row("t1", D.swiggy1, "UPI SWIGGY LIMITED"), row("t2", D.swiggy2, "UPI SWIGGY INSTAMART"), row("t3", D.nach, "NACH CR IW 2026MA0001 COAL INDIA", { direction: "credit", category: "Income" }), row("t4", D.chq, "CHQ DEP"), row("t5", D.zom, "UPI ZOMATO"), row("t6", D.zom2, "UPI ZOMATO ORDER")],
    rules: [{ id: "r1", pattern: "swiggy", category: "Food", subCategory: "Delivery", source: "learned", priority: 1000 }],
    merchantAliases: [{ id: "g1", canonical: "Eating Out", type: "category", variants: ["UPI SWIGGY LIMITED", "UPI SWIGGY INSTAMART"] }, { id: "g2", canonical: "Zomato A", type: "category", variants: ["UPI ZOMATO"] }, { id: "g3", canonical: "Zomato B", type: "category", variants: ["UPI ZOMATO ORDER"] }],
    budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  const bodies = [];
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    const body = route.request().postData() || ""; bodies.push(body);
    const text = JSON.parse(body).contents[0].parts[0].text; const lines = text.split("\n").filter((l) => /^\d+\. /.test(l));
    const nameFor = (l) => /SWIGGY LIMITED/.test(l) ? ["Swiggy Limited", "merchant"] : /SWIGGY INSTAMART/.test(l) ? ["Swiggy Instamart", "merchant"] : /COAL INDIA/.test(l) ? ["Coal India Ltd", "merchant"] : /ZOMATO/.test(l) ? ["Zomato", "merchant"] : [null, "unclear"];
    const out = lines.map((l) => { const [n, t] = nameFor(l); return { i: Number(l.split(".")[0]), aiMerchant: n, counterpartyType: t }; });
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }] }) });
  });
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('[data-testid="ai-names-open"]'); await p.waitForSelector('[data-testid="ai-migration"]');
  const intro = await p.textContent('[data-testid="ai-migration"]');
  ok("the intro says what is sent and that nothing changes before the preview", /only the description text/i.test(intro) && /backup/i.test(intro), intro.slice(0, 200));
  const dl = p.waitForEvent("download", { timeout: 10000 }).catch(() => null);
  await p.click('[data-testid="ai-migration-start"]');
  ok("a backup is downloaded first", !!(await dl));
  await p.waitForSelector('[data-testid="ai-migration-summary"]', { timeout: 15000 });
  ok("only descriptions went to Gemini (no amounts, no account)", bodies.length >= 1 && bodies.every((x) => !/amount|acc1|Bank|2026-09/.test(JSON.parse(x).contents[0].parts[0].text.split("Descriptions:")[1])), bodies.length);
  const sum = await p.textContent('[data-testid="ai-migration-summary"]');
  ok("the preview counts: 3 renamed (Swiggy x2, Coal India), 1 unnamed, 2 left alone for two groups", /3\s*rows get a new name/.test(sum) && /1\s*have no name/.test(sum) && /2\s*are left alone/.test(sum), sum);
  const before = await saved();
  ok("nothing has changed yet", before.transactions.every((t) => !t.aiRegime && !t.aiKey));
  await p.click('[data-testid="ai-migration-apply"]'); await p.waitForSelector('[data-testid="ai-migration-done"]'); await p.waitForTimeout(1500);
  const s = await saved(); const T = (id) => s.transactions.find((t) => t.id === id);
  ok("Swiggy rows carry the AI key and name, categories untouched", T("t1").aiKey === "SWIGGY" && T("t1").merchant === "Swiggy" && T("t2").aiKey === "SWIGGY INSTAMART" && T("t1").category === "Food" && T("t1").subCategory === "Delivery", [T("t1").aiKey, T("t1").merchant]);
  ok("Coal India renamed, display name from the AI", T("t3").aiKey === "COAL INDIA" && T("t3").merchant === "Coal India", [T("t3").aiKey, T("t3").merchant]);
  ok("the group follows: new names joined Eating Out, old ones kept", (() => { const g = s.merchantAliases.find((x) => x.id === "g1"); return g.variants.includes("Swiggy") && g.variants.includes("Swiggy Instamart") && g.variants.includes("UPI SWIGGY LIMITED"); })(), s.merchantAliases);
  ok("the unreadable line keeps its old name but is on the new regime", T("t4").merchant === "CHQ DEP" && !T("t4").aiKey && T("t4").aiRegime === true);
  ok("two Zomato rows in different groups: left alone, groups not overwritten", !T("t5").aiKey && !T("t6").aiKey && T("t5").merchant === "UPI ZOMATO" && s.merchantAliases.find((x) => x.id === "g2").variants.length === 1 && s.merchantAliases.find((x) => x.id === "g3").variants.length === 1);
  await p.reload(); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const s2 = await saved(); const T2 = (id) => (s2.transactions.find((t) => t.id === id) || {});
  ok("after a reload the names are still the AI names (not reset to the parser's)", T2("t1").merchant === "Swiggy" && T2("t3").merchant === "Coal India" && T2("t1").aiKey === "SWIGGY", [T2("t1").merchant, T2("t3").merchant]);
  ok("rules are untouched", JSON.stringify(s.rules) === JSON.stringify(before.rules));
  ok("every row is on the new regime and the button is gone", s.transactions.every((t) => t.aiRegime) && !(await p.$('[data-testid="ai-names-open"]')));
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
