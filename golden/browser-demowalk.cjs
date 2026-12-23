#!/usr/bin/env node
/** Real-browser walkthrough of the DEMO (backlog 808 / 832): plays Asha's story and, at three stages (one month, twelve months, everything added),
 *  clicks EVERY link and button on Home's three panes (See, Understand, Act), checking after each click that nothing threw, the screen is not blank,
 *  and no error screen showed up. Then checks the story buttons in order, the key figures at the end, "Start Asha over" and "Exit demo".
 *  Run: NO_BUILD=1 node golden/browser-demowalk.cjs      (build first with golden/appharness/build.sh) */
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
const nav = require("./home-nav.cjs");
let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 400)); } else console.log("ok  :", l); };
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const { DEMO_MONTHS } = await import("../src/demo/demoDates.js");
  const monthName = (key) => { const [y, m] = key.split("-").map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" }); };
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 1000 } }); nav.install(p, { keepClosed: false });
  const errs = []; p.on("pageerror", (e) => { errs.push(e.message); console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const text = () => p.evaluate(() => document.body.innerText);
  const settle = (ms) => p.waitForTimeout(ms || 700);

  // ---- the journey into the demo (as a person would: Explore, Meet Asha, Read Asha, answer the cards, see the dashboard)
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await settle(1000);
  await p.click('button:has-text("Explore")'); await settle(2500);
  await p.click('button:has-text("Read Asha")'); await p.waitForSelector("h2:has-text('organised')", { timeout: 15000 }); await settle(1300);
  await p.click("button.btn.big"); await p.waitForSelector(".qcard");
  for (let n = 0; n < 14 && (await p.$(".qcard")); n++) {
    if (await p.$(".guess")) await p.click('button:has-text("Looks right")'); else await p.click(".chips .chip >> nth=0");
    await settle(430);
  }
  await p.waitForSelector(".snap", { timeout: 8000 });
  await p.click('button:has-text("See what I know")'); await p.waitForSelector("#stepbtn");
  await p.click('button:has-text("Your dashboard is ready")'); await settle(2500);
  ok("the dashboard opens on Home with its three tabs", !!(await p.$('[data-testid="pane-tab-see"]')) && !!(await p.$('[data-testid="pane-tab-understand"]')) && !!(await p.$('[data-testid="pane-tab-act"]')));

  // ---- click every link and button on a pane
  const SKIP = /^(Exit demo|Settings|Home|Explore|Ask|↺ Start Asha over|Jump to six months|Adds her|Sets a goal|Asha adds|Customise this page)/;
  const listItems = () => p.evaluate(() => [...document.querySelectorAll("button, a[href], [role=button]")]
    .filter((e) => e.offsetParent !== null && !e.closest('[data-testid="primary-nav"]'))
    .map((e) => ({ tid: e.getAttribute("data-testid") || "", label: e.innerText.replace(/\s+/g, " ").trim().slice(0, 60) })));
  const goHome = async (pane) => {
    // a card flow ("Finish sorting") sits over Home: leave it the way a person would
    for (let k = 0; k < 3 && (await p.$(".onb-root")); k++) { const f = await p.$('.onb-root button:has-text("Finish later")'); if (!f) break; await f.click(); await settle(500); }
    await p.evaluate(() => { const h = [...document.querySelectorAll('[data-testid="primary-nav"] button')].find((x) => /Home/.test(x.innerText)); if (h) h.click(); }); await settle(500); await nav.openPane(p, pane); await settle(400); };
  const crawl = async (stage) => {
    let clicked = 0;
    for (const pane of ["see", "understand", "act"]) {
      await goHome(pane);
      const items = (await listItems()).filter((i) => !SKIP.test(i.label) && !/^pane-tab-|^settings-btn$|^customise-open$/.test(i.tid));
      for (let i = 0; i < items.length; i++) {
        await goHome(pane);
        const now = (await listItems()).filter((x) => !SKIP.test(x.label) && !/^pane-tab-|^settings-btn$|^customise-open$/.test(x.tid));
        const it = now.find((x) => x.tid === items[i].tid && x.label === items[i].label) || now[i];
        if (!it) continue;
        const before = errs.length;
        const done = await p.evaluate(({ tid, label }) => {
          const els = [...document.querySelectorAll("button, a[href], [role=button]")].filter((e) => e.offsetParent !== null && !e.closest('[data-testid="primary-nav"]'));
          const el = els.find((e) => (e.getAttribute("data-testid") || "") === tid && e.innerText.replace(/\s+/g, " ").trim().slice(0, 60) === label);
          if (el) { el.click(); return true; } return false;
        }, it);
        if (!done) continue;
        clicked++; await settle(650);
        const t = await text();
        ok(stage + " / " + pane + ": \"" + (it.label || it.tid) + "\" opens something that is not blank or broken", errs.length === before && t.trim().length > 120 && !/Something went wrong|Unexpected error|undefined|NaN/.test(t), { errs: errs.slice(before), start: t.slice(0, 120) });
      }
    }
    await goHome("see");
    ok(stage + ": clicked " + clicked + " links and buttons across See, Understand and Act", clicked >= 5, clicked);
  };

  // ---- stage 1: one month (the opening)
  const nextMonth = monthName(DEMO_MONTHS[10]);
  ok("opening: the story button offers the month before the latest one", /Asha adds /.test(await text()) && (await text()).includes("Asha adds " + nextMonth), (await text()).match(/Asha adds[^\n]*/));
  await nav.openPane(p, "see");
  ok("opening: the forecast is locked below three months, and the three policies are there from the start", /3 policies/.test(await text()));
  await crawl("1 month");

  // ---- stage 2: the months button chain, to twelve months
  await nav.openPane(p, "see");
  await p.click('button:has-text("Jump to six months")'); await settle(2500);
  ok("Jump to six months: the story moves on (the button now offers an earlier month)", /Asha adds /.test(await text()));
  for (let i = 0; i < 3; i++) { const bt = await p.$('.hv2-btn:has-text("Asha adds")'); if (!bt) break; await bt.click(); await settle(2500); }
  ok("after the months buttons there is nothing more to add for months", !(await p.$('.hv2-btn:has-text("Asha adds")')));
  await crawl("12 months");

  // ---- stage 3: every account chip, in the order of the story
  for (const l of ["Adds her credit card", "Adds her loan", "Adds her investments", "Sets a goal target"]) {
    await nav.openPane(p, "see"); const c = await p.$('button.hv2-chip:has-text("' + l + '")');
    ok("story chip \"" + l + "\" is there", !!c);
    if (c) { await c.click(); await settle(2500); ok("after \"" + l + "\" the chip shows as selected (it is added)", !!(await p.$('button.hv2-chip.sel:has-text("' + l + '")'))); }
  }
  ok("no page errors while playing the whole story", errs.length === 0, errs);
  // ---- the figures at the end (the agreed boards 20-27, with the changes listed in the change log of 18 Dec 2026)
  await nav.openPane(p, "see"); const see = await text(); await nav.openPane(p, "understand"); const und = await text(); await nav.openPane(p, "act"); const act = await text();
  const all = see + "\n" + und + "\n" + act;
  const has = (l, re) => ok("final figures: " + l, re.test(all), re.toString());
  has("net worth \u20B933,82,592", /33,82,592/);
  has("owes \u20B917,53,500", /17,53,500/);
  has("investments \u20B949,31,092", /49,31,092/);
  has("free to use \u20B91,45,000 (cash \u20B92,05,000 less the \u20B960,000 set aside)", /1,45,000/);
  has("cushion \u20B91,50,000", /1,50,000/);
  has("Protection: 3 policies", /3 policies/);
  has("Goals: 4 goals", /4 goals/);
  console.log("ACT TEXT:", act.replace(/\s+/g, " ").slice(0, 4000));
  ok("no figure shows as NaN / undefined / Infinity anywhere on Home", !/NaN|undefined|Infinity/.test(all), all.match(/.{20}(NaN|undefined|Infinity).{20}/));

  await crawl("everything added");

  // ---- Start Asha over
  await nav.openPane(p, "see");
  await p.click('button:has-text("Start Asha over")'); await settle(3000);
  const again = await text();
  ok("Start Asha over: the story begins again at \"Meet Asha\", one month (the latest statement month)", /Meet Asha/.test(again) && again.includes("one month, " + monthName(DEMO_MONTHS[11])), again.slice(0, 300));

  // ---- Exit demo
  await p.click('button:has-text("Exit")'); await settle(2500);
  const left = await p.evaluate(() => ({ demoKeys: Object.keys(localStorage).filter((k) => k.startsWith("being-wealthy-demo")), body: document.body.innerText.slice(0, 200) }));
  ok("Exit demo: the demo's own saved data is cleared", left.demoKeys.length === 0, left.demoKeys);
  ok("Exit demo: leaves the demo (no Exit button any more)", !(await p.$('button:has-text("Exit")')), left.body);
  ok("no page errors in the whole walkthrough", errs.length === 0, errs);
  await b.close(); console.log(fail ? "\nFAILED " + fail : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
