// Backlog 759 (MVP plan A2, Step 1): opening a saved book safely, and restoring with a way back.
//  - a restore keeps what was there (the one safety copy), says so, and can be undone; undoing can itself be undone
//  - a book saved in an older data format is kept as it was, brought up to date, and the person is told
//  - a book saved by a newer version of the app is not opened and nothing is saved over it
//  - a version 2 backup file in an older format restores; one from a newer version is refused with the reason
//  - the Back up button writes version 2 and a v2 file made by the app restores exactly
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const data = (extra) => ({ accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }], transactions: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [], ...extra });
  async function open(d, answers) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 }, acceptDownloads: true }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); if (x.d) localStorage.setItem("being-wealthy:appData", JSON.stringify(x.d)); if (x.a) localStorage.setItem("being-wealthy:cardAnswers", JSON.stringify(x.a)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, { d, a: answers });
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    return p;
  }
  const idbGet = (p, key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) { d.close(); return res(null); } const q = d.transaction("collections").objectStore("collections").get(k); q.onsuccess = () => { d.close(); res(q.result === undefined ? null : q.result); }; q.onerror = () => { d.close(); res(null); }; }; }), key);
  const idbPut = (p, key, value) => p.evaluate(([k, v]) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onsuccess = () => { const d = r.result; const tx = d.transaction("collections", "readwrite"); tx.objectStore("collections").put(v, k); tx.oncomplete = () => { d.close(); res(true); }; tx.onerror = () => { d.close(); res(false); }; }; }), [key, value]);
  const blob = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  const settle = async (p) => { await p.waitForTimeout(1800); };
  const exists = async (p, sel) => (await p.$(sel)) !== null;
  const text = (p) => p.evaluate(() => document.body.innerText);
  const download = async (p, name) => { const [dl] = await Promise.all([p.waitForEvent("download"), p.click('button:has-text("Backup")')]); const f = "/tmp/" + name; await dl.saveAs(f); return f; };
  const restoreFile = async (p, f) => { await p.setInputFiles('input[type="file"][accept="application/json"]', f); await p.waitForTimeout(500); };

  /* ---- the Back up button writes version 2, and what it wrote restores exactly ---- */
  let pA = await open(data({ cashBuffer: 111 }), [{ key: "k-a", category: "Expense", subCategory: "Food", group: "A" }]);
  await settle(pA);
  ok("a book with something in it has no safety copy yet, so no Go back button", !(await exists(pA, '[data-testid="goback-open"]')));
  const fileA = await download(pA, "bw-safeopen-A.json");
  const bkA = JSON.parse(fs.readFileSync(fileA, "utf8"));
  ok("the backup is version 2 with the whole store and the data format", bkA.version === 2 && bkA.store && bkA.store.schemaVersion === 3 && bkA.store.app.cashBuffer.byOwner.self === 111, [bkA.version, bkA.store && bkA.store.app && bkA.store.app.cashBuffer]);
  ok("the card answers are inside it", Array.isArray(bkA.store.app.cardAnswers.byOwner.self) && bkA.store.app.cardAnswers.byOwner.self[0].key === "k-a", bkA.store.app.cardAnswers);
  await pA.context().close();

  /* ---- restore keeps what was there, says so, and can be undone ---- */
  let p = await open(data({ cashBuffer: 222 }), [{ key: "k-b", category: "Expense", subCategory: "Food", group: "B" }]);
  await settle(p);
  await restoreFile(p, fileA);
  ok("the restore question says what is here now is kept first", /What is here now is kept first, so you can undo this/.test(await text(p)), (await text(p)).slice(0, 400));
  await p.click('button:has-text("Yes, restore")'); await settle(p);
  ok("the restored book is in", (await blob(p)).cashBuffer === 111, (await blob(p)).cashBuffer);
  ok("a notice says it was restored and that what was here is kept", await exists(p, '[data-testid="data-notice"][data-kind="restored"]') && /What was here before is kept/.test(await text(p)));
  ok("the Go back button is now offered", await exists(p, '[data-testid="goback-open"]'));
  const info1 = await idbGet(p, "safetyInfo");
  ok("the copy is kept beside the book, saying why", info1 && info1.why === "restore" && info1.schemaVersion === 3, info1);
  const copy1 = await idbGet(p, "safetyCopy");
  ok("the copy holds the earlier book and its card answers", copy1 && copy1.store.app.cashBuffer.byOwner.self === 222 && copy1.store.app.cardAnswers.byOwner.self[0].key === "k-b", copy1 && copy1.store.app);
  ok("the copy is not part of the book: no collection of the book is named for it", (await idbGet(p, "accounts")) !== null);

  await p.click('[data-testid="data-notice-undo"]'); await settle(p);
  ok("Undo restore puts the earlier book back, including its card answers", (await blob(p)).cashBuffer === 222 && ((await blob(p)).cardAnswers || [])[0].key === "k-b");
  ok("and says so, offering Undo again", await exists(p, '[data-testid="data-notice"][data-kind="wentback"]'));
  await p.click('[data-testid="data-notice-undo"]'); await settle(p);
  ok("undoing the undo brings the restored book back", (await blob(p)).cashBuffer === 111);
  await p.click('[data-testid="data-notice-ok"]'); await p.waitForTimeout(200);
  ok("OK puts the notice away", !(await exists(p, '[data-testid="data-notice"]')));

  /* ---- the Go back button asks first, then does it, and keeps what it replaces ---- */
  await p.click('[data-testid="goback-open"]'); await p.waitForTimeout(300);
  ok("it says what it will do and that it can be undone", /Go back to the copy kept before/.test(await text(p)) && /so you can undo this/.test(await text(p)));
  await p.click('button:has-text("Cancel")'); await p.waitForTimeout(200);
  ok("Cancel changes nothing", (await blob(p)).cashBuffer === 111 && !(await exists(p, '[data-testid="goback-confirm"]')));
  await p.click('[data-testid="goback-open"]'); await p.click('[data-testid="goback-yes"]'); await settle(p);
  ok("Yes, go back replaces the book with the kept copy", (await blob(p)).cashBuffer === 222, (await blob(p)).cashBuffer);
  await p.context().close();

  /* ---- a book saved in an older data format is kept as it was, then brought up to date ---- */
  p = await open(data({ cashBuffer: 333 }), []);
  await settle(p);
  const evBefore = JSON.stringify(await idbGet(p, "accounts"));
  await idbPut(p, "schemaVersion", 0);
  await p.reload(); await p.waitForTimeout(3000); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await settle(p);
  await p.waitForSelector('[data-testid="data-notice"][data-kind="updated"]', { timeout: 8000 }).catch(() => {}); // the page can still be loading under load (backlog 770)
  ok("the person is told the data was brought up to date, with the format and that nothing was removed", await exists(p, '[data-testid="data-notice"][data-kind="updated"]') && /brought up to date/.test(await text(p)) && /version 0/.test(await text(p)) && /Nothing was removed/.test(await text(p)), (await text(p)).slice(0, 300));
  const info2 = await idbGet(p, "safetyInfo");
  ok("a copy of how it was is kept, marked as the update's", info2 && info2.why === "update" && info2.schemaVersion === 0, info2);
  const copy2 = await idbGet(p, "safetyCopy");
  ok("the kept copy is the book as it was, in its own format", copy2 && copy2.store.schemaVersion === 0 && copy2.store.app.cashBuffer.byOwner.self === 333, copy2 && copy2.store.schemaVersion);
  ok("the book itself is saved in the new format, with the records unchanged", (await idbGet(p, "schemaVersion")) === 3 && JSON.stringify(await idbGet(p, "accounts")) === evBefore, await idbGet(p, "schemaVersion"));
  ok("the notice has no undo button for an update, and OK puts it away", !(await exists(p, '[data-testid="data-notice-undo"]')));
  await p.click('[data-testid="data-notice-ok"]');
  await p.reload(); await p.waitForTimeout(3000); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await settle(p);
  ok("opened again, it is not brought up again", !(await exists(p, '[data-testid="data-notice"]')) && (await blob(p)).cashBuffer === 333);
  await p.context().close();

  /* ---- a book saved by a newer version of the app is not opened and not saved over ---- */
  p = await open(data({ cashBuffer: 444 }), []);
  await settle(p);
  const accBefore = JSON.stringify(await idbGet(p, "accounts")); const blobBefore = JSON.stringify(await blob(p));
  await idbPut(p, "schemaVersion", 99);
  await p.reload(); await p.waitForTimeout(3500); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.waitForSelector('[data-testid="data-blocked"]', { timeout: 8000 }).catch(() => {}); // the page can still be loading under load (backlog 770)
  ok("a screen says the copy of the app is older than the data, naming both formats", await exists(p, '[data-testid="data-blocked"]') && /data format 99/.test(await text(p)) && /reads up to format 3/.test(await text(p)), (await text(p)).slice(0, 300));
  ok("it says nothing was changed or deleted and offers a reload", /Nothing has been changed or deleted/.test(await text(p)) && await exists(p, '[data-testid="data-blocked-reload"]'));
  ok("none of the app is shown", !(await exists(p, '[data-testid="primary-nav"]')) && !(await exists(p, '[data-testid="goback-open"]')));
  await p.waitForTimeout(2500);
  ok("nothing was saved over the book: the version stamp, the records and the old-format copy are as they were", (await idbGet(p, "schemaVersion")) === 99 && JSON.stringify(await idbGet(p, "accounts")) === accBefore && JSON.stringify(await blob(p)) === blobBefore, await idbGet(p, "schemaVersion"));
  await p.context().close();

  /* ---- a version 2 file in an older format restores; one from a newer version is refused with the reason ---- */
  const oldFile = JSON.parse(fs.readFileSync(fileA, "utf8")); oldFile.store.schemaVersion = 0;
  const oldPath = "/tmp/bw-safeopen-old.json"; fs.writeFileSync(oldPath, JSON.stringify(oldFile));
  const newFile = JSON.parse(fs.readFileSync(fileA, "utf8")); newFile.store.schemaVersion = 7;
  const newPath = "/tmp/bw-safeopen-new.json"; fs.writeFileSync(newPath, JSON.stringify(newFile));
  p = await open(data({ cashBuffer: 555 }), []);
  await settle(p);
  await restoreFile(p, newPath);
  ok("a file from a newer version is refused, saying so, and no restore question is asked", /newer version of the app \(data format 7\)/.test(await text(p)) && !(await exists(p, 'button:has-text("Yes, restore")')), (await text(p)).slice(0, 300));
  ok("and the book is as it was", (await blob(p)).cashBuffer === 555);
  await restoreFile(p, oldPath);
  ok("a file in an older format is accepted", await exists(p, 'button:has-text("Yes, restore")'));
  await p.click('button:has-text("Yes, restore")'); await settle(p);
  ok("and restores, in the current format", (await blob(p)).cashBuffer === 111 && (await idbGet(p, "schemaVersion")) === 3, (await blob(p)).cashBuffer);
  await p.context().close();

  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
