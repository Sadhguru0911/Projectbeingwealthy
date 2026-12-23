// Backlog 804 (G1, G2): the demo must open every screen at every step of Asha's story. Before this, Investments and
// Accounts went blank (a page error) once she added her investments, because her holding readings had no holdings list.
// Runs the REAL app through the demo, at one month and again with everything added, opens every Explore tile and every
// Your data tile, and fails on any page error or any screen that draws nothing.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 1000 } }); nav.install(p, { keepClosed: false });
  let fail = 0; const errs = []; p.on("pageerror", (e) => { errs.push(e.message); console.log("PAGE ERROR:", e.message.slice(0, 200)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const L = (sel) => p.locator(sel).first();
  // every tile of Explore (Review is left out: it opens a card flow that has its own tests); the helper's p.click goes Home > Explore > the tile
  const SCREENS = ["Cash Flow", "Net Worth", "Investments", "Debt", "Protection", "Goals", "Upload", "Rules", "Accounts", "Recurring", "Coverage"];
  const visitAll = async (stage) => {
    for (const name of SCREENS) {
      const before = errs.length;
      try {
        await p.click('button:has-text("' + name + '")'); await p.waitForTimeout(1200);
        const text = await p.evaluate(() => document.body.innerText);
        ok(stage + ": " + name + " opens with no page error", errs.length === before, errs.slice(before));
        ok(stage + ": " + name + " draws something", text.trim().length > 200, text.length);
        await p.click('button:has-text("Home")'); await p.waitForTimeout(400);
      } catch (e) { fail++; console.log("FAIL:", stage, name, String(e.message).slice(0, 160)); }
    }
  };
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(1000);
  await p.click('button:has-text("Explore")'); await p.waitForTimeout(2500);
  await p.click('button:has-text("Read Asha")'); await p.waitForSelector("h2:has-text('organised')", { timeout: 15000 }); await p.waitForTimeout(1300);
  await p.click("button.btn.big"); await p.waitForSelector(".qcard");
  for (let n = 0; n < 12 && (await p.$(".qcard")); n++) { if (/Toit/.test(await p.textContent(".mname"))) await p.click('.chips .chip:has-text("Eating out")'); else if (await p.$(".guess")) await p.click('button:has-text("Looks right")'); else await p.click(".chips .chip >> nth=0"); await p.waitForTimeout(250); }
  await p.waitForSelector(".snap"); await p.click('button:has-text("See what I know")'); await p.waitForSelector("#stepbtn");
  let payoff = await p.evaluate(() => document.body.innerText);
  await p.click("#stepbtn"); await p.waitForTimeout(150); payoff += await p.evaluate(() => document.body.innerText); await p.click("#stepbtn"); await p.waitForTimeout(150); payoff += await p.evaluate(() => document.body.innerText);
  const sip = /We noticed (?:a SIP|SIPs)[^.]*\./.exec(payoff);
  ok("backlog 804 G8: the payoff says what her SIP is (30,000), not 0", !!sip && /30,000/.test(sip[0]) && !/₹0\b/.test(sip[0]), sip && sip[0]);
  await p.click('button:has-text("Your dashboard is ready")'); await p.waitForTimeout(2500);
  await nav.openPane(p, "see");
  await visitAll("one month");
  await nav.openPane(p, "see");
  await p.click('button:has-text("Jump to six months")'); await p.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { const bt = await p.$('.hv2-btn:has-text("Asha adds")'); if (!bt) break; await bt.click(); await p.waitForTimeout(2500); }
  for (const l of ["Adds her credit card", "Adds her loan", "Adds her investments", "Sets a goal target"]) { const c = await p.$('button.hv2-chip:has-text("' + l + '")'); if (c) { await c.click(); await p.waitForTimeout(2500); } }
  const inv = await nav.allText(p);
  ok("the story has reached the investments step (Home says so)", /Investments|investments/.test(inv));
  await visitAll("full story");
  await p.click('button:has-text("Investments")'); await p.waitForTimeout(1500);
  const it = await p.evaluate(() => document.body.innerText);
  ok("Investments names her holdings", /Nifty 50 Index ETF/.test(it) && /Large Cap ETF/.test(it) && /Midcap 150 ETF/.test(it), it.slice(0, 200));
  await p.click('button:has-text("Accounts")'); await p.waitForTimeout(1500);
  ok("Accounts opens and names the demat account", /Demat|demat/.test(await p.evaluate(() => document.body.innerText)));
  ok("no page error at any point of the whole run", errs.length === 0, errs);
  console.log(fail ? "FAILED " + fail : "all passed"); await b.close(); process.exit(fail ? 1 : 0);
})();
