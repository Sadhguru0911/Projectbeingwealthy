// Backlog 366 (version 2 step V0): the backup file must carry everything the app saves.
// knowledgeStore, freeCashSnoozeUntil and cardAnswers were saved but never exported, so a
// restore silently lost dismissed/snoozed knowledge items and the review-card answers that
// feed labelling on later imports. Export must include them; restore must bring them back.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const data = (extra) => ({ accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], ...extra });
  const ANSWERS = [{ key: "k-swiggy", category: "Expense", subCategory: "Food", group: "Swiggy" }];
  async function open(d, answers) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 }, acceptDownloads: true }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); if (x.d) localStorage.setItem("being-wealthy:appData", JSON.stringify(x.d)); if (x.a) localStorage.setItem("being-wealthy:cardAnswers", JSON.stringify(x.a)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, { d, a: answers });
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    return p;
  }
  const saved = async (p) => { await p.waitForTimeout(1500); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const savedAnswers = (p) => p.evaluate(() => { const b = JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"); return b ? (b.cardAnswers || []) : null; }); // data format 3: the card answers are in the book (and in the old-format copy beside it)
  const mine = (v) => (v && v.byOwner ? v.byOwner.self : v); // a per-person setting in the backup's store

  // A dismissed knowledge item, in the store's real shape. Dismissals are kept
  // indefinitely, so this is exactly what a restore must not lose.
  const ID = "missing_object:account:test-bank";
  const ITEM = { id: ID, version: 1, family: "missing_object", type: "account", subject: { name: "Test Bank" },
    claim: { title: "t", description: "d" }, evidence: [], inference: { statement: "t", confidence: 0.9 },
    status: "dismissed", priority: { score: 0.5 }, action: null,
    userInteraction: { acknowledged: true, confirmed: null, dismissed: true },
    resolution: { state: "dismissed", resolvedBy: "user", resolvedAt: "2026-10-01", result: "dismissed" },
    source: { producer: "test", producerVersion: "1.0" }, fingerprint: "account:test-bank",
    createdAt: "2026-10-01", updatedAt: "2026-10-01", lastEvaluatedAt: "2026-10-01" };
  const KS = { schemaVersion: 1, items: { [ID]: ITEM } };
  const dismissed = (s) => s && s.items && s.items[ID] && s.items[ID].userInteraction.dismissed === true;
  let p = await open(data({ knowledgeStore: KS, freeCashSnoozeUntil: "2026-12-31" }), ANSWERS);
  let d = await saved(p);
  ok("seeded knowledge store is held", dismissed(d.knowledgeStore), d.knowledgeStore);
  ok("seeded snooze date is held", d.freeCashSnoozeUntil === "2026-12-31", d.freeCashSnoozeUntil);

  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('button:has-text("Backup")')]);
  const file = "/tmp/bw-full-backup.json"; await dl.saveAs(file); const bk = JSON.parse(fs.readFileSync(file, "utf8"));
  // Backlog 437, 759: the Back up button writes version 2, the model's store whole, with the card answers put inside it.
  ok("the backup file is version 2 and carries the data format", bk.version === 2 && bk.store && Number.isInteger(bk.store.schemaVersion), [bk.version, bk.store && bk.store.schemaVersion]);
  ok("backup carries the knowledge store", dismissed(mine(bk.store.app.knowledgeStore)), bk.store.app.knowledgeStore);
  ok("backup carries the snooze date", mine(bk.store.app.freeCashSnoozeUntil) === "2026-12-31", bk.store.app.freeCashSnoozeUntil);
  ok("backup carries the card answers", Array.isArray(mine(bk.store.app.cardAnswers)) && mine(bk.store.app.cardAnswers).length === 1 && mine(bk.store.app.cardAnswers)[0].key === "k-swiggy", bk.store.app.cardAnswers);
  await p.context().close();

  p = await open(data({}), null);
  d = await saved(p);
  ok("a fresh browser has no dismissed knowledge item", !dismissed(d && d.knowledgeStore), d && d.knowledgeStore);
  ok("a fresh browser has no card answers", !(await savedAnswers(p)) || (await savedAnswers(p)).length === 0, await savedAnswers(p));

  await p.setInputFiles('input[type="file"][accept="application/json"]', file); await p.waitForTimeout(500);
  await p.click('button:has-text("Yes, restore")'); d = await saved(p);
  ok("restore brings the knowledge store back", dismissed(d.knowledgeStore), d.knowledgeStore);
  ok("restore brings the snooze date back", d.freeCashSnoozeUntil === "2026-12-31", d.freeCashSnoozeUntil);
  const ca = await savedAnswers(p);
  ok("restore brings the card answers back", Array.isArray(ca) && ca.length === 1 && ca[0].key === "k-swiggy", ca);
  await p.context().close();

  // An older backup, taken before these fields were exported, must still restore cleanly
  // and must not carry the current browser's copies over onto someone else's data.
  p = await open(data({ knowledgeStore: KS, freeCashSnoozeUntil: "2026-12-31" }), ANSWERS);
  await saved(p);
  const old = { beingWealthyBackup: true, version: 1, exportedAt: "2026-10-01T00:00:00.000Z", data: data({}) }; // a version 1 file made before these fields were exported
  const oldFile = "/tmp/bw-old-backup.json"; fs.writeFileSync(oldFile, JSON.stringify(old));
  await p.setInputFiles('input[type="file"][accept="application/json"]', oldFile); await p.waitForTimeout(500);
  await p.click('button:has-text("Yes, restore")'); d = await saved(p);
  ok("an older backup restores with an empty knowledge store", !dismissed(d.knowledgeStore), d.knowledgeStore);
  ok("an older backup restores with no snooze date", !d.freeCashSnoozeUntil, d.freeCashSnoozeUntil);
  const ca2 = await savedAnswers(p);
  ok("an older backup restores with no card answers", Array.isArray(ca2) && ca2.length === 0, ca2);

  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
