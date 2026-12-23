// Version 2 step V4 (backlog 379, 380): Net Worth says what its figures stand on.
// Seeded to mirror a real situation — one account current, one read a month ago,
// and a card whose statement ends mid-month so the days after it are covered by
// nothing. Before this panel the screen showed one confident total and said none
// of that.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } else console.log("ok  :", l); };

  const upload = (batchId, from, to, stmtDate, open, close) => ({
    batchId, importedAt: 1788179262602, periodStart: from, periodEnd: to,
    extractedPeriodStart: from, extractedPeriodEnd: to, statementDate: stmtDate,
    transactionCount: 1, openingBalance: open, closingBalance: close,
  });

  const data = {
    accounts: [
      { id: "acc_cur", institution: "Current Bank", nickname: "Current Bank", type: "bank", lastKnownBalance: 10000,
        balanceHistory: [{ asOfDate: "2026-09-30", balance: 10000, importBatchId: "u1" }],
        uploadHistory: [upload("u1", "2026-09-01", "2026-09-30", "2026-09-30", 9000, 10000)] },
      { id: "acc_old", institution: "Quiet Bank", nickname: "Quiet Bank", type: "bank", lastKnownBalance: 50000,
        balanceHistory: [{ asOfDate: "2026-07-31", balance: 50000, importBatchId: "u2" }],
        uploadHistory: [upload("u2", "2026-07-01", "2026-07-31", "2026-07-31", 48000, 50000)] },
      { id: "acc_card", institution: "Some Card", nickname: "Some Card", type: "creditCard", lastKnownBalance: 7000,
        balanceHistory: [{ asOfDate: "2026-09-24", balance: 7000, importBatchId: "u3" }],
        uploadHistory: [upload("u3", "2026-08-25", "2026-09-24", "2026-09-25", 6000, 7000)] },
    ],
    transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0,
    holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], chatThreads: [], savedPrompts: [],
  };

  const ctx = await b.newContext({ viewport: { width: 1280, height: 1400 } });
  const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  // The panel measures age against today, so the clock is pinned.
  await ctx.addInitScript(() => {
    const FIXED = new Date("2026-09-30T06:00:00Z").getTime();
    const R = Date;
    // eslint-disable-next-line no-global-assign
    Date = class extends R { constructor(...a) { super(...(a.length ? a : [FIXED])); } static now() { return FIXED; } };
    Date.UTC = R.UTC; Date.parse = R.parse;
  });
  await ctx.addInitScript((x) => {
    if (localStorage.getItem("seeded")) return;
    localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(x));
    localStorage.setItem("being-wealthy:experience", JSON.stringify("new"));
    localStorage.setItem("being-wealthy:hasSeenTutorial", "true");
  }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html"));
  await p.waitForTimeout(3000);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('button:has-text("Net Worth")');
  await p.waitForTimeout(1200);

  const panel = p.locator('[data-testid="asof-panel"]');
  ok("the panel is on the Net Worth screen", await panel.count() === 1);

  const chip = (await p.locator('[data-testid="asof-chip"]').textContent().catch(() => "")) || "";
  ok("it says how many accounts are current", /1 of 3 accounts current/.test(chip), chip);

  const lede = (await p.locator('[data-testid="asof-lede"]').textContent().catch(() => "")) || "";
  ok("it says the total is as at the dates shown, not today", /as at the dates below, not at 30 Sep 2026/.test(lede), lede);
  ok("and it names the oldest reading it leaned on", /oldest reading it uses is from 31 Jul 2026, 61 days old/.test(lede), lede);

  const cur = (await p.locator('[data-testid="asof-row-acc_cur"]').textContent().catch(() => "")) || "";
  ok("the current account shows its date and no age", /30 Sep 2026/.test(cur) && !/days old/.test(cur), cur);

  const old = (await p.locator('[data-testid="asof-row-acc_old"]').textContent().catch(() => "")) || "";
  ok("the account read two months ago shows its date and its age", /31 Jul 2026/.test(old) && /61 days old/.test(old), old);

  const card = (await p.locator('[data-testid="asof-row-acc_card"]').textContent().catch(() => "")) || "";
  ok("the card names the days no statement covers", /no statement covers 25 Sep 2026 to 30 Sep 2026/.test(card), card);
  ok("the card's figure is shown as owed", /-/.test(card) && /7,000/.test(card), card);

  ok("and there is a way to go and add the missing statements",
    await p.locator('[data-testid="asof-panel"] button:has-text("Add the missing statements")').count() === 1);

  // The panel must not change the totals the screen already showed.
  const body = await p.locator(".bw-panel").first().textContent();
  ok("the existing net worth total is untouched (10,000 + 50,000 - 7,000)", /53,000/.test(body.replace(/\s+/g, "")), body.slice(0, 200));

  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
