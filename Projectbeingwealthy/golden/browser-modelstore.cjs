// Backlog 357 (version 2 step V2): the IndexedDB adapter against a REAL IndexedDB.
// The unit tests drive the localStorage adapter and the chooser with stand-ins; a
// stand-in for IndexedDB would only test the stand-in, so the real store is checked
// here: a store saves and reloads, only what changed is rewritten, the data survives
// a page reload, and a browser with IndexedDB taken away falls back to localStorage
// and still saves.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "modelharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const page = path.join(__dirname, "modelharness/index.html");

  async function open(ctx) {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    // IndexedDB needs a real origin: a file:// page gets an opaque one in Chromium.
    await p.route("https://bw.test/**", (route) => route.fulfill({ path: page.replace("index.html", route.request().url().split("/").pop() || "index.html") }));
    await p.goto("https://bw.test/index.html");
    await p.waitForFunction(() => !!window.BW, null, { timeout: 10000 });
    return p;
  }

  const ctx = await b.newContext();
  let p = await open(ctx);

  // A store with one account and one event, saved through whichever adapter the
  // chooser picks, which in a normal browser is IndexedDB.
  const chosen = await p.evaluate(async () => {
    const { openBrowserStorage } = window.BW.browserStorage;
    const r = await openBrowserStorage({});
    window.__a = r.adapter;
    return { name: r.name, durable: r.durable, fallbackReason: r.fallbackReason };
  });
  ok("a normal browser uses IndexedDB", chosen.name === "indexeddb" && chosen.durable === true && chosen.fallbackReason === null, chosen);

  const saved = await p.evaluate(async () => {
    const St = window.BW.store, I = window.BW.storageInterface;
    let s = St.addAccount(St.emptyStore(), { id: "bank1", type: "bank", nickname: "Savings" }).store;
    s = St.addPosition(s, { accountId: "bank1", asOf: "2026-03-31", value: 1000 }, { documentId: "d1", sourceType: "document" }).store;
    s = St.addEvents(s, [{ accountId: "bank1", date: "2026-04-05", amount: 500, direction: "in", counterparty: "Salary" }], { documentId: "d1", sourceType: "document" }).store;
    const w = await I.saveStore(window.__a, s);
    window.__s = s;
    return { ok: w.ok, failed: w.failed };
  });
  ok("a whole store saves with nothing failing", saved.ok === true && saved.failed.length === 0, saved);

  const reloaded = await p.evaluate(async () => {
    const I = window.BW.storageInterface;
    const back = await I.loadStore(window.__a);
    return { same: JSON.stringify(back) === JSON.stringify(window.__s), events: Object.keys(back.events).length };
  });
  ok("it loads back identical to what was saved", reloaded.same === true && reloaded.events === 1, reloaded);

  const keys = await p.evaluate(async () => (await window.__a.listCollections()).sort());
  ok("each collection is a key of its own, not one combined blob", keys.includes("events") && keys.includes("accounts") && !keys.includes("appData"), keys);

  const changed = await p.evaluate(async () => {
    const St = window.BW.store, I = window.BW.storageInterface;
    const after = St.addEvents(window.__s, [{ accountId: "bank1", date: "2026-04-06", amount: 20, direction: "out", counterparty: "Tea" }], { documentId: "d1", sourceType: "document" }).store;
    const r = await I.saveChanged(window.__a, window.__s, after);
    window.__s = after;
    return { written: r.written, skippedAccounts: r.skipped.includes("accounts") };
  });
  ok("adding one event rewrites events and nothing else", changed.written.length === 1 && changed.written[0] === "events" && changed.skippedAccounts, changed);

  // The real point of IndexedDB over a variable: it is still there after a reload.
  await p.close();
  p = await open(ctx);
  const survived = await p.evaluate(async () => {
    const { openBrowserStorage } = window.BW.browserStorage;
    const { adapter } = await openBrowserStorage({});
    const back = await window.BW.storageInterface.loadStore(adapter);
    return { events: Object.keys(back.events).length, accounts: Object.keys(back.accounts).length, balance: window.BW.selectors.balanceOn(back, "bank1", "2026-04-30").value };
  });
  ok("the data is still there after the page is closed and opened again", survived.events === 2 && survived.accounts === 1, survived);
  ok("and the selectors read it back correctly (1000 + 500 - 20)", survived.balance === 1480, survived);

  // A browser where IndexedDB cannot be opened must keep working on localStorage.
  const fellBack = await p.evaluate(async () => {
    const { openBrowserStorage } = window.BW.browserStorage;
    const dead = { open() { throw new Error("IndexedDB is disabled"); } };
    const r = await openBrowserStorage({ indexedDB: dead });
    const wrote = await r.adapter.putCollection("events", { e9: { id: "e9" } });
    const read = await r.adapter.getCollection("events");
    return { name: r.name, durable: r.durable, reason: r.fallbackReason, wrote, read: !!(read && read.e9) };
  });
  ok("with IndexedDB unavailable it falls back to localStorage and still saves", fellBack.name === "localstorage" && fellBack.wrote === true && fellBack.read === true, fellBack);
  ok("and the smaller limit is stated rather than passed over", fellBack.durable === true && /5 million characters/.test(fellBack.reason || ""), fellBack);

  const persist = await p.evaluate(async () => window.BW.browserStorage.requestPersistentStorage());
  ok("persistent storage is asked for and the browser's own answer is reported", typeof persist.granted === "boolean" && ("asked" in persist), persist);

  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
