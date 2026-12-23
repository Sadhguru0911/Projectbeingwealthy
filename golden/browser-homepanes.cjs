// Backlog #172: Home in four panes (See / Understand / Act / Explore). Tabs on every width, swipe on touch, arrow keys, deep links, one primary nav
// (Home, Ask), header buttons in a Settings menu, detail screens reached through Explore and a way back. The classic layout is unchanged.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const T = (id, date) => row(id, date, "NEFT SELF TRANSFER TO RAMESH KUMAR " + id, 20000, { merchant: "RAMESH KUMAR", category: "Transfer", subCategory: "Self", frequencyClass: "Recurring", frequency: "Monthly" });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [T("t1", "2026-06-10"), T("t2", "2026-07-10"), T("t3", "2026-08-10"), E("e1", "2026-06-05"), E("e2", "2026-07-05"), E("e3", "2026-08-05"), E("e4", "2026-09-05")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  const open = async (viewport, experience, hash) => {
    const ctx = await b.newContext({ viewport, hasTouch: viewport.width < 600 }); const p = await ctx.newPage(); p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 200)); });
    await ctx.addInitScript(([d, ex]) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify(ex)); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, [data, experience]);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html") + (hash || "")); await p.waitForTimeout(2500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); return p;
  };
  const active = (p) => p.evaluate(() => { const t = document.querySelector('[role="tab"][aria-selected="true"][data-testid^="pane-tab-"]'); return t ? t.getAttribute("data-testid").replace("pane-tab-", "") : null; });
  const txt = (p) => p.evaluate(() => document.body.innerText);

  const p = await open({ width: 1100, height: 900 }, "new");
  ok("three tabs are visible on Home: See, Understand, Act", JSON.stringify(await p.$$eval('[role="tablist"] [role="tab"]', (e) => e.map((x) => x.textContent.replace(/\d+$/, "").trim()))) === JSON.stringify(["See", "Understand", "Act"]));
  ok("it opens on See, with the cash figure and net worth, and nothing from the other panes", (await active(p)) === "see" && /Your money/i.test(await txt(p)) && /net worth/i.test(await txt(p)) && !/Next steps|Your patterns/i.test(await txt(p)));
  const head = async (id) => { await p.click('[data-testid="pane-tab-' + id + '"]'); await p.waitForTimeout(250); return [await p.textContent('[data-testid="pane-title"]'), await p.textContent('[data-testid="pane-question"]')]; };
  ok("each pane names itself and its question in the header", JSON.stringify([await head("see"), await head("understand"), await head("act")]) === JSON.stringify([["Where you stand", "Where does my money stand today?"], ["Why it looks this way", "Why does it look like this, and how sure are we?"], ["What to do next", "What should I do about it?"]]));
  await p.click('[data-testid="pane-tab-see"]');
  ok("Act carries a count badge", Number(await p.textContent('[data-testid="act-badge"]')) >= 1);
  ok("the main navigation is Home, Explore and Ask", JSON.stringify(await p.$$eval('[data-testid="primary-nav"] button', (e) => e.map((x) => x.textContent.trim()))) === JSON.stringify(["Home", "Explore", "Ask"]));
  ok("header buttons are inside a Settings menu, closed at first", !(await p.isVisible('button:has-text("Restore")')) && await p.isVisible('[data-testid="settings-btn"]'));
  await p.click('[data-testid="settings-btn"]'); ok("Settings shows Backup, Restore, About Us, Take a tour and Classic view", await p.isVisible('button:has-text("Restore")') && await p.isVisible('button:has-text("About Us")') && await p.isVisible('button:has-text("Classic view")') && await p.isVisible('button:has-text("Backup")') && await p.isVisible('button:has-text("Take a tour")'));
  await p.click('[data-testid="settings-btn"]'); await p.waitForTimeout(200);
  await p.click('[data-testid="pane-tab-understand"]'); ok("Understand holds the cash math and how the forecast was worked out", (await active(p)) === "understand" && /Cash math|How sure are we/i.test(await txt(p)) && !!(await p.$('[data-testid="card-assume"]')));
  await p.click('[data-testid="pane-tab-act"]'); ok("Act holds Do this next, what the app sees, and the alerts and questions", /Do this next/i.test(await txt(p)) && /What the app sees/i.test(await txt(p)) && /Alerts and Questions/i.test(await txt(p)) && !/Your patterns/i.test(await txt(p)));
  await p.focus('[data-testid="pane-tab-act"]'); await p.keyboard.press("ArrowRight"); await p.waitForTimeout(300);
  ok("the right arrow key stops at Act (there is no tab after it)", (await active(p)) === "act");
  await p.click('[data-testid="primary-nav"] button:has-text("Explore")'); await p.waitForTimeout(400);
  const ex = await p.$$eval('[data-testid^="explore-"]', (e) => e.map((x) => x.getAttribute("data-testid").replace("explore-", "")).filter((x) => x !== "tiles"));
  ok("the top bar is Home, Explore and Ask", JSON.stringify(await p.$$eval('[data-testid="primary-nav"] button', (e) => e.map((x) => x.textContent.trim()))) === JSON.stringify(["Home", "Explore", "Ask"]));
  ok("Explore opens its own screen with the detail screens and a Your data tile; no Ask tile and no data options yet", JSON.stringify(ex) === JSON.stringify(["cashflow", "networth", "investments", "debt", "protection", "goals", "yourdata"]) && !!(await p.$('[data-testid="explore-tiles"]')) && !(await p.$('[data-testid="yourdata-tiles"]')) && !(await p.$('[data-testid="pane-tab-see"]')), ex);
  const sizes = await p.$$eval('[data-testid="explore-tiles"] button', (e) => e.map((x) => Math.round(x.getBoundingClientRect().width) + "x" + Math.round(x.getBoundingClientRect().height)));
  ok("all Explore buttons, Your data included, are the same size", new Set(sizes).size === 1, sizes);
  await p.click('[data-testid="explore-yourdata"]'); await p.waitForTimeout(400);
  const yd = await p.$$eval('[data-testid="yourdata-tiles"] button', (e) => e.map((x) => x.getAttribute("data-testid").replace("explore-", "")));
  ok("Your data opens upload, review, rules, accounts, recurring and coverage under it", JSON.stringify(yd) === JSON.stringify(["upload", "review", "rules", "accounts", "recurring", "coverage"]), yd);
  const sizes2 = await p.$$eval('[data-testid="yourdata-tiles"] button', (e) => e.map((x) => Math.round(x.getBoundingClientRect().width) + "x" + Math.round(x.getBoundingClientRect().height)));
  ok("all Your data buttons are the same size as the Explore ones", new Set(sizes2).size === 1 && sizes2[0] === sizes[0], [sizes, sizes2]);
  await p.click('[data-testid="explore-rules"]'); await p.waitForTimeout(600);
  ok("a tile opens its screen, with a way back that names where it came from", await p.isVisible('[data-testid="back-home"]') && /Rules/.test(await txt(p)) && /Explore/.test(await p.textContent('[data-testid="back-home"]')));
  await p.click('[data-testid="back-home"]'); await p.waitForTimeout(500);
  ok("back lands on Explore with Your data still open", !!(await p.$('[data-testid="yourdata-tiles"]')));
  await p.click('[data-testid="primary-nav"] button:has-text("Home")'); await p.waitForTimeout(400);
  ok("Home has only See, Understand and Act", JSON.stringify(await p.$$eval('[role="tablist"] [role="tab"]', (e) => e.map((x) => x.textContent.replace(/\d+$/, "").trim()))) === JSON.stringify(["See", "Understand", "Act"]));
  await p.click('[data-testid="primary-nav"] button:has-text("Ask")'); await p.waitForTimeout(600);
  ok("Ask is one screen with an Explain / Decide switch", await p.isVisible('[data-testid="ask-mode-analyst"]') && await p.isVisible('[data-testid="ask-mode-cfo"]') && /Ask about your money/.test(await txt(p)) && !/Money Coach|Analyst/.test(await p.textContent('[data-testid="primary-nav"]')));
  await p.close();

  const d = await open({ width: 1100, height: 900 }, "new", "#home/act"); ok("a link #home/act opens on Act", (await active(d)) === "act", await active(d)); await d.close();

  const m = await open({ width: 390, height: 800 }, "new");
  const boxes = await m.$$eval('[role="tablist"] [role="tab"]', (e) => e.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }));
  ok("on a phone all three tab labels are on screen at once, no sideways scroll", boxes.length === 3 && boxes.every(([l, r]) => l >= 0 && r <= 390) && (await m.evaluate(() => document.documentElement.scrollWidth <= 391)), boxes);
  const swipe = (dx) => m.evaluate((dx) => { const el = document.querySelector('[role="tabpanel"]'); const mk = (type, x) => new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === "touchend" ? [] : [new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 })], changedTouches: [new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 })] });
    el.dispatchEvent(mk("touchstart", 200)); el.dispatchEvent(mk("touchend", 200 + dx)); }, dx);
  await swipe(-120); await m.waitForTimeout(300); ok("swiping left moves to the next pane (See to Understand)", (await active(m)) === "understand", await active(m));
  await swipe(120); await m.waitForTimeout(300); ok("swiping right goes back", (await active(m)) === "see", await active(m));
  await swipe(20); await m.waitForTimeout(300); ok("a small movement does nothing", (await active(m)) === "see");
  await m.close();

  const c = await open({ width: 1100, height: 900 }, "classic");
  ok("the classic layout is unchanged: its own navigation, no panes", !!(await c.$('button:has-text("Cash Flow")')) && !(await c.$('[data-testid="pane-tab-see"]')) && !(await c.$('[data-testid="settings-btn"]')));
  await c.close();
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
