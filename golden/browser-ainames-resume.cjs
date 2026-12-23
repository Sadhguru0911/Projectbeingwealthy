// #162: reading names carries on where it stopped (names kept), and a garbled Gemini answer is retried instead of stopping the run.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p); p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 150)); });
  const rows = Array.from({ length: 60 }, (_, i) => ({ id: "t" + (i + 1), date: "2026-09-01", description: `UPI/8000000000${String(i).padStart(2, "0")}/SHOP NUMBER${i}/x@ybl/y/z`, amount: 10, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", merchant: "UPI SHOP NUMBER" + i, merchantLocked: true, category: "Food" }));
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], transactions: rows, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  let calls = 0, mode = "garble-then-500"; const asked = [];
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    calls++; const text = JSON.parse(route.request().postData()).contents[0].parts[0].text; const lines = text.split("Descriptions:")[1].split("\n").filter((l) => /^\d+\. /.test(l)); lines.forEach((l) => asked.push(l.replace(/^\d+\. /, "")));
    if (mode === "garble-then-500" && calls === 1) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '[{"i":1,"aiMerchant":"Shop Number0" "counterpartyType":"merchant"}' }] } }] }) });
    if (mode === "garble-then-500" && calls >= 4) return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { message: "boom" } }) });
    const out = lines.map((l) => ({ i: Number(l.split(".")[0]), aiMerchant: (l.match(/SHOP NUMBER\d+/) || [null])[0].replace(/^(.)(.*)$/, (m, a, c) => a + c.toLowerCase()), counterpartyType: "merchant" }));
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
  });
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('[data-testid="ai-names-open"]'); await p.click('[data-testid="ai-migration-start"]');
  await p.waitForFunction(() => /Stopped/.test(document.querySelector('[data-testid="ai-migration"]').innerText), null, { timeout: 20000 });
  const t1 = await p.textContent('[data-testid="ai-migration"]');
  ok("a garbled answer did not stop it; a real request error did, saying nothing was changed and names are kept", /Stopped: boom/.test(t1) && /Nothing was changed/.test(t1) && /already read and kept/.test(t1), t1.slice(0, 300));
  const kept = Number((t1.match(/(\d+) of 60 descriptions already read/) || [])[1]);
  ok("some names were kept (the first batches finished)", kept >= 25 && kept < 60, kept);
  mode = "fine"; const before = asked.length; await p.click('[data-testid="ai-migration-start"]');
  await p.waitForSelector('[data-testid="ai-migration-summary"]', { timeout: 20000 });
  const again = asked.slice(before);
  ok("carrying on asks only for the rest (nothing asked twice)", again.length === 60 - kept, [again.length, 60 - kept]);
  const sum = await p.textContent('[data-testid="ai-migration-summary"]');
  ok("the preview covers all 60 rows", /60\s*rows get a new name/.test(sum), sum);
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
