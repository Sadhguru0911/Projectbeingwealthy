// Version 2 step V5.1e (backlog 352): the app holds one store and saves it through the storage layer,
// with the old-format copy written beside it. Checked here in a real browser:
//  - a first load from the old-format copy builds the store and saves it, stamped;
//  - the next load reads the store (proved by deleting the old copy first);
//  - an old-format copy that differs from its stamp wins (a rollback, or a seeded file);
//  - a version 2 backup restores, and a damaged one is refused before anything is replaced;
//  - in demo mode nothing is written under the real data's names;
//  - in a browser that opens IndexedDB, the store goes there and not into localStorage.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const os = require("os");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const { importV1Backup } = await import("../src/model/importV1.js");
  const { buildBackupV2 } = await import("../src/model/backupV2.js");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const tx = (id, n, d, amount) => ({ id, date: ago(n), description: d, merchant: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", category: "Expense", subCategory: "Food" });
  const dataFor = (nick) => ({ accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: nick, type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(40), periodEnd: ago(1), transactionCount: 2 }], lastKnownBalance: 1000, balanceHistory: [{ date: ago(1), balance: 1000, importBatchId: "b1" }] }],
    transactions: [tx("t1", 5, "Swiggy", 250), tx("t2", 3, "Zomato", 300)], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] });
  const file = "file://" + path.join(__dirname, "appharness/index.html");

  async function open(seed, extraInit, url) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      if (x.seed) localStorage.setItem(x.prefix + "appData", JSON.stringify(x.seed));
      localStorage.setItem(x.prefix + "experience", JSON.stringify("new")); localStorage.setItem(x.prefix + "hasSeenTutorial", "true");
      if (x.demo) localStorage.setItem("being-wealthy-demo-active", "1"); }, { seed, prefix: extraInit && extraInit.demo ? "being-wealthy-demo:" : "being-wealthy:", demo: !!(extraInit && extraInit.demo) });
    if (url && url.startsWith("https://bw.test")) await p.route("https://bw.test/**", (route) => route.fulfill({ path: path.join(__dirname, "appharness", route.request().url().split("/").pop() || "index.html") }));
    await p.goto(url || file); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    return p;
  }
  const keys = (p, prefix) => p.evaluate((pre) => Object.keys(localStorage).filter((k) => k.startsWith(pre)), prefix);
  // The store lives in IndexedDB wherever the browser opens it (a file page included), one record per collection.
  const idbKeys = (p, db) => p.evaluate((name) => new Promise((res) => { const r = indexedDB.open(name); r.onerror = () => res([]); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) { d.close(); return res([]); } const q = d.transaction("collections").objectStore("collections").getAllKeys(); q.onsuccess = () => { d.close(); res(q.result); }; q.onerror = () => { d.close(); res([]); }; }; }), db);
  const idbGet = (p, db, key) => p.evaluate(({ name, k }) => new Promise((res) => { const r = indexedDB.open(name); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; const q = d.transaction("collections").objectStore("collections").get(k); q.onsuccess = () => { d.close(); res(q.result === undefined ? null : q.result); }; q.onerror = () => { d.close(); res(null); }; }; }), { name: db, k: key });
  const DB = "being-wealthy-model", DEMO_DB = "being-wealthy-demo-model";
  const get = (p, k) => p.evaluate((key) => { const v = localStorage.getItem(key); return v == null ? null : JSON.parse(v); }, k);
  const accountsText = async (p) => { await p.click('button:has-text("Accounts")'); await p.waitForTimeout(600); return p.evaluate(() => document.body.innerText); };

  /* ---- first load from the old-format copy, then the store ---- */
  {
    // Served from a real origin, as the app is: on a file page Chromium sometimes gives the reloaded page empty storage (the seeded copy comes back and the stamp is gone), which made this block fail about 4 runs in 10 (backlog 491).
    const p = await open(dataFor("Alpha Bank"), null, "https://bw.test/index.html");
    await p.waitForTimeout(1500);
    const model = await idbKeys(p, DB);
    ok("the first load saved the store, one record per collection", model.includes("events") && model.includes("accounts") && model.includes("app"), model);
    const events = await idbGet(p, DB, "events");
    ok("both transactions are in the store as events", events && Object.keys(events).length === 2, events && Object.keys(events));
    const blob = await get(p, "being-wealthy:appData"); const stamp = await get(p, "being-wealthy:storeStamp");
    ok("the old-format copy is still written, with the same stamp as the store", blob && stamp && blob.storeStamp === stamp, { stamp, blobStamp: blob && blob.storeStamp });
    ok("the old-format copy still holds the lists in the old shape", blob.transactions.length === 2 && blob.accounts[0].nickname === "Alpha Bank" && Array.isArray(blob.accounts[0].uploadHistory), blob && Object.keys(blob));
    ok("the transactions are not changed by the round trip", JSON.stringify(blob.transactions.map((t) => [t.id, t.amount, t.description, t.category])) === JSON.stringify([["t1", 250, "Swiggy", "Expense"], ["t2", 300, "Zomato", "Expense"]]), blob.transactions);

    // delete the old-format copy: the next load can only have come from the store
    await p.evaluate(() => localStorage.removeItem("being-wealthy:appData"));
    await p.reload(); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1000 }).catch(() => {});
    const t = await accountsText(p);
    ok("with the old copy gone, the account still loads: it came from the store", /Alpha Bank/.test(t), t.slice(0, 400));

    // a copy that no longer matches its stamp wins: it is what the person last had
    const renamed = dataFor("Beta Bank");
    await p.evaluate((d) => localStorage.setItem("being-wealthy:appData", JSON.stringify({ ...d, storeStamp: JSON.parse(localStorage.getItem("being-wealthy:storeStamp")) })), renamed);
    await p.reload(); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1000 }).catch(() => {});
    const t2 = await accountsText(p);
    ok("an old-format copy that differs from its stamp wins over the store", /Beta Bank/.test(t2) && !/Alpha Bank/.test(t2), t2.slice(0, 400));
    await p.waitForTimeout(1500);
    const ev2 = await idbGet(p, DB, "accounts");
    ok("and the store is rewritten to match it", ev2 && Object.values(ev2).some((a) => a.nickname === "Beta Bank"), ev2);
    await p.context().close();
  }

  /* ---- a version 2 backup restores; a damaged one is refused ---- */
  {
    const p = await open(dataFor("Alpha Bank"));
    const payload = { beingWealthyBackup: true, version: 1, exportedAt: "2026-10-01T00:00:00.000Z", data: dataFor("Restored Bank") };
    const { store } = importV1Backup(payload, { residue: true });
    const good = path.join(os.tmpdir(), "bw-v2-good.json"); fs.writeFileSync(good, JSON.stringify(buildBackupV2(store, "2026-10-28T00:00:00.000Z")));
    await p.setInputFiles('input[type="file"][accept="application/json"]', good); await p.waitForTimeout(500);
    const asks = await p.evaluate(() => document.body.innerText);
    ok("a version 2 file asks to restore, like any other", /Restore this backup\?/.test(asks), asks.slice(0, 300));
    await p.click('button:has-text("Yes, restore")'); await p.waitForTimeout(2000);
    const accts = await idbGet(p, DB, "accounts");
    ok("the version 2 file's store replaced what was there", accts && Object.values(accts).length === 1 && Object.values(accts)[0].nickname === "Restored Bank", accts);
    const blob = await get(p, "being-wealthy:appData");
    ok("and the old-format copy follows it", blob && blob.accounts[0].nickname === "Restored Bank" && blob.transactions.length === 2, blob && blob.accounts);

    const damaged = JSON.parse(fs.readFileSync(good, "utf8")); damaged.store.events.t1.direction = "sideways";
    const bad = path.join(os.tmpdir(), "bw-v2-bad.json"); fs.writeFileSync(bad, JSON.stringify(damaged));
    await p.setInputFiles('input[type="file"][accept="application/json"]', bad); await p.waitForTimeout(600);
    const t = await p.evaluate(() => document.body.innerText);
    ok("a damaged version 2 file is refused with the reason, and nothing asks to replace anything", /has a problem and was not restored/.test(t) && /t1/.test(t) && !/Yes, restore/.test(t), t.slice(0, 500));
    const after = await get(p, "being-wealthy:appData");
    ok("what was there is untouched", after && after.accounts[0].nickname === "Restored Bank");
    await p.context().close();
  }

  /* ---- demo mode never writes under the real data's names ---- */
  {
    const p = await open(dataFor("Demo Bank"), { demo: true });
    await p.waitForTimeout(1500);
    const real = await idbKeys(p, DB); const demo = await idbKeys(p, DEMO_DB);
    const realLs = await keys(p, "being-wealthy:model:");
    ok("in demo mode the store is saved under the demo's own names", demo.length > 0, demo);
    ok("and nothing is saved under the real names", real.length === 0 && realLs.length === 0, { real, realLs });
    await p.context().close();
  }

  /* ---- where IndexedDB opens, the store goes there ---- */
  {
    const p = await open(dataFor("Alpha Bank"), null, "https://bw.test/index.html");
    await p.waitForTimeout(1500);
    const dbs = await idbKeys(p, DB);
    const model = await keys(p, "being-wealthy:model:");
    ok("the store is in IndexedDB", dbs.includes("events"), dbs);
    ok("and not in localStorage", model.length === 0, model);
    await p.evaluate(() => localStorage.removeItem("being-wealthy:appData"));
    await p.reload(); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1000 }).catch(() => {});
    const t = await accountsText(p);
    ok("the next load reads it back from IndexedDB, with the old copy deleted", /Alpha Bank/.test(t), t.slice(0, 300));
    await p.context().close();
  }

  await b.close();
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
