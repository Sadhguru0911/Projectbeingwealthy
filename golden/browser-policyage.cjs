// #252/#253: the person's age is read from their policy into the profile (P01), once, without being asked; an age the person gave is never replaced; the shared People list shows on Protection.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const pol = { fields: { insurer: { value: "Niva Bupa" }, product: { value: "ReAssure 2.0" }, start: { value: "2026-03-31" } }, checks: [], docs: [{ name: "p.pdf", at: "2026-10-14" }], savedAt: "2026-10-14",
    lists: { people: [{ name: "Sameer Gupta", role: "policyholder", role_as_printed: "Policyholder Name", relation_as_printed: "Applicant", age: 48 }, { name: "Ankita Agrawal", role: "insured", role_as_printed: "Insured Person", relation_as_printed: "Spouse", age: 39 }, { name: "Shambhavi", role: "insured", role_as_printed: "Insured Person", relation_as_printed: "Daughter", age: 6 }] } };
  const mk = (qa) => ({ accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }, { id: "acc2", institution: "Niva Bupa", nickname: "ReAssure 2.0", type: "insurance", uploadHistory: [], policy: pol }],
    transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], profileQA: qa });
  async function open(data) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    return p;
  }
  const saved = async (p) => { await p.waitForTimeout(1500); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  let p = await open(mk({ answers: {}, state: {} }));
  let d = await saved(p); const a = d.profileQA.answers.P01;
  ok("your age was saved in the profile from the policy: 48, dated at the policy start, source policy", !!a && a.value.age === 48 && a.at.startsWith("2026-03-31") && a.source === "policy", a);
  const pp = d.accounts.find((x) => x.type === "insurance").policy.lists.people;
  ok("the policy keeps no names, ages or relations, only references", pp.every((x) => x.name === undefined && x.age === undefined && x.relation_as_printed === undefined && x.personId), pp);
  ok("the spouse and child are in the profile as family records, unconfirmed, from the policy", Object.keys(d.profileQA.answers).filter((k) => k.startsWith("F:")).length >= 2 && Object.values(d.profileQA.answers).filter((v) => v.value && v.value.name).every((v) => v.value.confirmed === false && v.source === "policy"), Object.keys(d.profileQA.answers));
  ok("your name is kept as a name you appear under", d.profileQA.answers["N:names"] && d.profileQA.answers["N:names"].value.names[0] === "Sameer Gupta", d.profileQA.answers["N:names"]);
  await p.click('button:has-text("Protection")'); await p.waitForTimeout(600);
  const t = await p.evaluate(() => document.body.innerText);
  ok("Protection lists the people: you with your age, the spouse and the child", /Sameer Gupta · You/.test(t) && /age 48 as of 31 Mar 2026/.test(t) && /Ankita Agrawal · Partner or spouse/.test(t) && /Shambhavi · Child/.test(t), t.slice(-500));
  ok("a family member's age was not used as yours", d.profileQA.answers.P01.value.age !== 39 && d.profileQA.answers.P01.value.age !== 6);
  await p.context().close();
  p = await open(mk({ answers: { P01: { value: { age: 50 }, source: "asked", at: "2026-10-01" } }, state: {} }));
  d = await saved(p);
  ok("an age the person gave is never replaced", d.profileQA.answers.P01.value.age === 50 && d.profileQA.answers.P01.source === "asked", d.profileQA.answers.P01);
  await p.context().close();
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
