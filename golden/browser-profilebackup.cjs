// #272 step 1: household ticks become family placeholders in the profile; the backup file carries the profile and a restore brings it back.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const data = (extra) => ({ accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], ...extra });
  async function open(d) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 }, acceptDownloads: true }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); if (x) localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, d);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    return p;
  }
  const saved = async (p) => { await p.waitForTimeout(1500); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  let p = await open(data({ household: { me: true, partner: true, children: true }, householdAnswered: true, profileQA: { answers: { P01: { value: { age: 50 }, source: "asked", at: "2026-10-01" } }, state: {} } }));
  let d = await saved(p);
  ok("ticks saved as placeholders in the profile", d.profileQA.answers["F:h-partner"] && d.profileQA.answers["F:h-children"] && d.profileQA.answers["F:h-children"].value.placeholder === true, Object.keys(d.profileQA.answers));
  ok("the age answer is untouched", d.profileQA.answers.P01.value.age === 50);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('button:has-text("Backup")')]);
  const file = "/tmp/bw-profile-backup.json"; await dl.saveAs(file); const bk = JSON.parse(fs.readFileSync(file, "utf8"));
  ok("backup carries the profile: answers, household, answered flag", bk.version === 2 && bk.store.app.profileQA.byOwner.self.answers.P01 && bk.store.app.profileQA.byOwner.self.answers["F:h-partner"] && bk.store.app.household.byOwner.self.partner === true && bk.store.app.householdAnswered.byOwner.self === true, bk.store && bk.store.app && Object.keys(bk.store.app));
  await p.context().close();
  p = await open(data({}));
  d = await saved(p);
  ok("a fresh browser has no profile answers", !d || !d.profileQA || !d.profileQA.answers || !d.profileQA.answers.P01, d && d.profileQA);
  await p.setInputFiles('input[type="file"][accept="application/json"]', file); await p.waitForTimeout(500);
  await p.click('button:has-text("Yes, restore")'); d = await saved(p);
  ok("restore brings the profile back", d.profileQA.answers.P01.value.age === 50 && d.profileQA.answers["F:h-children"] && d.household.children === true && d.householdAnswered === true, d.profileQA && Object.keys(d.profileQA.answers));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
