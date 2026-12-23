// Group E learners (16 Oct): Rohan in the real app. The rise in everyday spending and the growing share of the largest holding show as Home cards, in plain words, without advice.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs"); const { build } = require("./personas/rohan.cjs");
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const data = build({ emergency: "goal" }).data;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1600 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(4500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await nav.openPane(p, "act"); const txt = await p.innerText("body");
  ok("Home says everyday spending has been above its usual range for 3 months", /Your everyday spending has been above its usual range for 3 months/.test(txt), txt.slice(0, 300));
  ok("it gives the typical amount, the usual range and the latest typical amount", /typically about ₹[\d,]+ a month\. Each of the latest 3 months was higher than ₹[\d,]+ \(your usual range\), typically about ₹[\d,]+, up \d+%/.test(txt));
  ok("it does not call the trip month the start of it or tell him what to do", !/trip/i.test(txt.split("Your everyday spending")[1] ? txt.split("Your everyday spending")[1].slice(0, 500) : "") && !/you should|cut back/i.test(txt));
  const laneOfCard = (re) => p.evaluate((src) => { const r = new RegExp(src); const el = [...document.querySelectorAll('[data-testid="pane-act"] [data-lane]')].find((e) => r.test(e.innerText)); return el ? [el.getAttribute("data-lane"), el.getAttribute("data-stance")] : null; }, re.source);
  ok("the spending card sits in lane B (threatening), flagged", JSON.stringify(await laneOfCard(/everyday spending/)) === '["B","flagged"]', await laneOfCard(/everyday spending/));
  const unplaced = await p.evaluate(() => [...document.querySelectorAll('[data-testid="pane-act"] .hv2-kicker')].filter((k) => k.textContent === "Next steps" || k.textContent === "Worth your attention").flatMap((k) => [...k.parentElement.children].filter((c) => c !== k && c.tagName === "DIV" && !c.hasAttribute("data-lane")).map((c) => c.innerText.slice(0, 60))));
  ok("every Act item is placed in a lane", unplaced.length === 0, unplaced);
  ok("months of cover that are steady are not called falling", !/months of cover have been falling/.test(txt));
  ok("no commitment is called new, ended or gone up", !/A new recurring payment|A new regular income|stopped appearing|have gone up|has gone up/.test(txt));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
