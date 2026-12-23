// Learners L16 and L28 (16 Oct): Rohan's life in the real app. Idle money and Emergency fund goal cash held in the bank each show as a Home card with one plain statement (no computed rate);
// nothing says lost or wasted; the goal form has the bank-cash field and a goal without cash shows no L28 card.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs"); const { build } = require("./personas/rohan.cjs");
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const run = async (variant) => {
    const data = build({ emergency: variant }).data; data.hasSeenTutorial = true;
    const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1400 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(4000);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await nav.openPane(p, "act"); const txt = await p.innerText("body");
    return { p, b, txt };
  };
  let r = await run("goal");
  ok("a goal with bank cash shows the Emergency cash card", /of your Emergency fund goal is held in the bank/.test(r.txt), r.txt.slice(0, 300));
  { const laneOfCard = (re) => r.p.evaluate((src) => { const r = new RegExp(src); const el = [...document.querySelectorAll('[data-testid="pane-act"] [data-lane]')].find((e) => r.test(e.innerText)); return el ? [el.getAttribute("data-lane"), el.getAttribute("data-stance")] : null; }, re.source);
    ok("the Emergency cash card sits in lane C (protecting), flagged", JSON.stringify(await laneOfCard(/of your Emergency fund goal is held in the bank/)) === '["C","flagged"]', await laneOfCard(/of your Emergency fund goal is held in the bank/)); }
  ok("it carries the one plain statement and no computed rate", /Idle cash can be deployed at a better rate of return than it earns sitting in the bank/.test(r.txt) && !/what the bank credits|your investments returned/.test(r.txt));
  ok("it never says lost, wasted or what to do", !/\blost\b|wasted|you should/i.test(r.txt));
  ok("the goal means the 'no Emergency fund goal' card is not shown", !/No Emergency fund goal is set/.test(r.txt));
  await r.p.click('button:has-text("Open goals")').catch(() => {}); await r.p.waitForTimeout(1200);
  await r.p.click('[data-testid="goal-tile"]').catch(() => {}); await r.p.waitForTimeout(600);
  const cardCash = await r.p.$('[data-testid="goal-card-emergency-cash"]');
  ok("the Emergency fund goal shows its bank cash field, holding the saved amount", !!cardCash && (await cardCash.inputValue()).replace(/[^0-9]/g, "") === "200000", cardCash && await cardCash.inputValue());
  await r.b.close();
  r = await run("none");
  ok("with no goal the Emergency cash card is not shown", !/held in the bank/.test(r.txt));
  ok("the 'no Emergency fund goal' card is shown", /No Emergency fund goal is set/.test(r.txt));
  ok("idle money is shown with the months it was free", /has been free to use at each of the last \d+ month-ends/.test(r.txt) || /free to use at every month-end/.test(r.txt), r.txt.slice(0, 400));
  // the creation form: an Emergency fund goal can be created with bank cash set aside, and it is saved on the goal
  await r.p.click('button:has-text("Open goals")').catch(() => {}); await r.p.waitForTimeout(800);
  await r.p.click('button:has-text("New goal")'); await r.p.waitForTimeout(300);
  await r.p.selectOption("select", "emergency"); await r.p.fill('input[placeholder*="Aanya"]', "Safety money");
  ok("the form asks for bank cash set aside for the goal", !!(await r.p.$('[data-testid="goal-emergency-cash"]')));
  await r.p.fill('[data-testid="goal-emergency-cash"]', "150000");
  for (let i = 0; i < 4 && !(await r.p.$('[data-testid="goal-create"]')); i++) { await r.p.click('button:has-text("Continue")'); await r.p.waitForTimeout(250); }
  await r.p.click('[data-testid="goal-create"]'); await r.p.waitForTimeout(600);
  const saved = await r.p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  const g = saved.goals.find((x) => x.name === "Safety money");
  ok("the goal is saved with its bank cash", g && g.type === "emergency" && g.emergencyCash === 150000, g);
  await r.b.close();
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
