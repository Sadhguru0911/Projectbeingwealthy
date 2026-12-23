// V5.7 step 5 (backlog 646, 651): an FD receipt dropped on Upload is read by its own reader, lands on Other Investments with its terms filled in,
// and the interest so far is worked out from the printed rate (principal and interest apart) and counted in net worth. Gemini stubbed.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const F = await import("../src/model/fdTerms.js");
  const today = new Date().toISOString().slice(0, 10);
  const yearAgo = (Number(today.slice(0, 4)) - 1) + today.slice(4);
  const maturity = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) + 5, +today.slice(8, 10))).toISOString().slice(0, 10);
  const expected = F.accrue({ depositDate: yearAgo, maturityDate: maturity, ratePercent: 7, interestMode: "cumulative", compounding: "quarterly" }, 100000, today);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1600 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const data = { accounts: [{ id: "accB", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: today, balance: 50000 }] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  let asked = { classify: 0, fd: 0 };
  await p.route("**/generativelanguage.googleapis.com/**", async (route) => {
    const sent = route.request().postData() || ""; let out;
    if (/fixed deposit or recurring deposit receipt, advice or statement/.test(sent)) { asked.fd++; out = { bank: "Alpha Bank", depositType: "fixed", principal: 100000, ratePercent: 7, interestMode: "cumulative", compounding: "quarterly", depositDate: yearAgo, maturityDate: maturity, tenure: "18 months", currency: "INR", evidence: "Fixed deposit receipt" }; }
    else { asked.classify++; out = { documentCategory: "fd_receipt", confidence: "high", institution: "Alpha Bank" }; }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
  });
  await ctx.addInitScript(() => { window.__BW_FAKE_PDF = { numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 40, height: 40 }), render: () => ({ promise: Promise.resolve() }), getTextContent: async () => ({ items: [] }) }) }; });
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
    localStorage.setItem("being-wealthy:geminiApiKey", JSON.stringify("test-key")); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const body = () => p.evaluate(() => document.body.innerText);
  const f = path.join(os.tmpdir(), "fd-sample.pdf"); fs.writeFileSync(f, "%PDF-1.4\n%fake\n");

  await p.click('button:has-text("Upload")'); await p.waitForTimeout(400);
  await p.setInputFiles('.bw-dropzone input[type=file]', f); await p.waitForTimeout(2000);
  ok("the receipt is classified, then read by the FD reader (not the generic one)", asked.classify === 1 && asked.fd === 1, asked);
  ok("it lands on Other Investments with the FD terms panel and the note naming the file", await p.isVisible('[data-testid="oi-read-banner"]') && await p.isVisible('[data-testid="fd-terms"]'));
  ok("the printed terms are filled in", (await p.inputValue('[data-testid="fd-rate"]')) === "7" && (await p.inputValue('[data-testid="fd-mode"]')) === "cumulative" && (await p.inputValue('[data-testid="fd-compounding"]')) === "quarterly"
    && (await p.inputValue('[data-testid="fd-deposit-date"]')) === yearAgo && (await p.inputValue('[data-testid="fd-maturity-date"]')) === maturity);
  ok("the type is Fixed or recurring deposit", /Fixed or recurring deposit/.test(await p.evaluate(() => { const s = [...document.querySelectorAll("#bw-oi-form select")]; return s.map((x) => x.options[x.selectedIndex].text).join("|"); })));
  let d = await saved();
  ok("nothing is saved before Add entry", d.otherInvestments.length === 0 && d.accounts.length === 1);
  await p.click('button:has-text("Add entry")'); await p.waitForTimeout(600);
  d = await saved();
  const acct = d.accounts.find((a) => a.type === "otherInvestment");
  ok("the account is an FD and carries its maturity date", acct && acct.assetSubtype === "FD" && acct.maturityDate === maturity, acct);
  const e = d.otherInvestments[0];
  ok("the entry is the receipt as printed: principal, deposit date, its terms, interest to be worked out", e && e.asOfDate === yearAgo && e.investedValue === 100000 && e.currentValue === 100000 /* on the deposit day: the principal */ && e.terms && e.terms.accrues === true && e.terms.ratePercent === 7 && e.terms.interestMode === "cumulative", e);
  const t = await body();
  ok("the card shows principal and interest apart, with the rate and the compounding", await p.isVisible('[data-testid="fd-breakdown-' + acct.id + '"]') && /Principal/.test(t) && /interest so far/.test(t) && /7%/.test(t) && /compounded quarterly/.test(t) && /Matures/.test(t), t.slice(0, 900));
  const fmt = (n) => n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  ok("the interest so far is what the pure module gives for today", expected.interest > 7000 && new RegExp(fmt(expected.interest).replace(/,/g, ",?")).test(t.replace(/\s/g, "")) || t.includes(fmt(Math.round(expected.interest))), [expected, t.slice(0, 600)]);
  // Net worth counts the worked-out value, not the receipt's principal.
  await p.click('button:has-text("Net Worth")'); await p.waitForTimeout(800);
  const nw = (await body()).replace(/\s/g, "");
  ok("net worth counts principal plus interest so far", nw.includes(fmt(150000 + expected.interest)) || nw.includes(fmt(150000 + Math.round(expected.interest))) || nw.includes(fmt(Math.round(expected.total)) ), [expected.total, nw.slice(0, 1400)]);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
