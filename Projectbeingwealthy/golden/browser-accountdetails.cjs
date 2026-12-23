// Version 2 step V5.2a (backlog 441): the account's own numbers on the Accounts screen (masked, an eye to show the whole,
// typed / corrected / removed, saved only on Save), the number on the review step, and the question asked when a statement's
// number does not fit its account. Real App in a real browser; the store is read back from IndexedDB.
// Numbers here are made up for the test.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path"); const fs = require("fs");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const NUM = "50100123456789", OTHER = "50100999999999", POLICY_NO = "30944751202604";
  const seed = { accounts: [
      { id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], lastKnownBalance: 1000, balanceHistory: [] },
      { id: "acc2", institution: "Beta Institution", nickname: "Beta Bank", type: "bank", uploadHistory: [], lastKnownBalance: 500, balanceHistory: [], identifiers: { accountNumber: NUM } },
      { id: "pol1", institution: "Niva Bupa", nickname: "ReAssure 2.0", type: "insurance", uploadHistory: [], policy: { fields: { insurer: { value: "Niva Bupa" }, policyNumber: { value: POLICY_NO, quote: "Policy No. " + POLICY_NO, page: 1, source: "read" } } } },
    ],
    transactions: [{ id: "t1", date: "2026-09-01", description: "Swiggy", merchant: "Swiggy", amount: 250, accountId: "acc1", direction: "debit", purpose: "Personal", category: "Expense", subCategory: "Food" }],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  async function open(seedData) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 }, acceptDownloads: true }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, seedData);
    await p.goto(file); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    return p;
  }
  const idbOf = (p) => (key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) { d.close(); return res(null); } const q = d.transaction("collections").objectStore("collections").get(k); q.onsuccess = () => { d.close(); res(q.result === undefined ? null : q.result); }; q.onerror = () => { d.close(); res(null); }; }; }), key);
  const textOf = (p) => () => p.evaluate(() => document.body.innerText);
  const csv = (name, num, from, to, rows) => { const f = path.join("/tmp", name); fs.writeFileSync(f, ["Example Bank Statement", "Account No," + num, "IFSC Code,HDFC0001234", "Customer ID,123456789", `Statement Period,${from} to ${to}`, "", "Date,Description,Debit,Credit,Balance", ...rows].join("\n")); return f; };

  const p = await open(seed); const idb = idbOf(p), text = textOf(p);
  const acct = async (id) => ((await idb("accounts")) || {})[id];

  /* ---- the Accounts screen ---- */
  await p.click('button:has-text("Accounts")'); await p.waitForTimeout(800);
  ok("an account with no number shows a dash, one with a number shows it masked", (await p.textContent('[data-testid="account-number-acc1"]')).trim() === "—" && (await p.textContent('[data-testid="account-number-acc2"]')).trim() === "••••••••••6789");
  await p.click('[data-testid="account-details-acc1"]'); await p.waitForTimeout(300);
  ok("Details lists a bank account's account number, IFSC and customer id, all not recorded", (await text()).includes("Account number") && /IFSC/.test(await text()) && (await p.$$('text=Not recorded')).length === 3);

  // a number that cannot be one is not saved, and says why
  await p.click('[data-testid="id-edit-accountNumber"]'); await p.fill('[data-testid="id-input-accountNumber"]', "12"); await p.click('[data-testid="id-save-accountNumber"]'); await p.waitForTimeout(300);
  ok("a number with fewer than four digits is refused with a reason", /at least four digits/.test(await text()));
  ok("and nothing was saved", !(await acct("acc1")).identifiers);
  // typed, then saved only on Save
  await p.fill('[data-testid="id-input-accountNumber"]', OTHER); await p.waitForTimeout(500);
  ok("typing alone saves nothing", !(await acct("acc1")).identifiers);
  await p.click('[data-testid="id-save-accountNumber"]'); await p.waitForTimeout(900);
  ok("Save keeps the whole number on the account", (await acct("acc1")).identifiers && (await acct("acc1")).identifiers.accountNumber === OTHER, await acct("acc1"));
  ok("it is shown masked, with only the last four", (await p.textContent('[data-testid="id-value-accountNumber"]')).trim() === "••••••••••9999" && !(await text()).includes(OTHER));
  ok("and masked in the table", (await p.textContent('[data-testid="account-number-acc1"]')).trim() === "••••••••••9999");
  // the eye shows it for this view only
  await p.click('[data-testid="id-eye-accountNumber"]');
  ok("the eye shows the whole number", (await p.textContent('[data-testid="id-value-accountNumber"]')).trim() === OTHER);
  await p.click('[data-testid="id-eye-accountNumber"]');
  ok("pressing it again hides it", (await p.textContent('[data-testid="id-value-accountNumber"]')).trim() === "••••••••••9999");
  await p.click('[data-testid="id-eye-accountNumber"]');
  await p.click('[data-testid="account-details-acc1"]'); await p.waitForTimeout(200); await p.click('[data-testid="account-details-acc1"]'); await p.waitForTimeout(300);
  ok("closing the details and opening them again shows it masked", (await p.textContent('[data-testid="id-value-accountNumber"]')).trim() === "••••••••••9999");
  await p.click('[data-testid="id-eye-accountNumber"]');
  await p.click('button:has-text("Upload")'); await p.waitForTimeout(400); await p.click('button:has-text("Accounts")'); await p.waitForTimeout(500); await p.click('[data-testid="account-details-acc1"]'); await p.waitForTimeout(300);
  ok("leaving the screen and coming back shows it masked", (await p.textContent('[data-testid="id-value-accountNumber"]')).trim() === "••••••••••9999");

  // an IFSC has a fixed shape and is kept in capitals
  await p.click('[data-testid="id-edit-ifsc"]'); await p.fill('[data-testid="id-input-ifsc"]', "hdfc12"); await p.click('[data-testid="id-save-ifsc"]'); await p.waitForTimeout(300);
  ok("an IFSC of the wrong shape is refused", /four letters, a zero/.test(await text()));
  await p.fill('[data-testid="id-input-ifsc"]', "hdfc0001234"); await p.click('[data-testid="id-save-ifsc"]'); await p.waitForTimeout(900);
  ok("a right one is kept in capitals", (await acct("acc1")).identifiers.ifsc === "HDFC0001234" && (await acct("acc1")).identifiers.accountNumber === OTHER, await acct("acc1"));

  /* ---- an insurance row shows the policy's number, read from the policy ---- */
  ok("the Number column shows the policy number masked", (await p.textContent('[data-testid="account-number-pol1"]')).trim() === "••••••••••2604");
  await p.click('[data-testid="account-details-pol1"]'); await p.waitForTimeout(300);
  ok("Details on the policy shows the policy number masked, with an eye, and nothing to type", (await p.textContent('[data-testid="policy-number-text"]')).trim() === "••••••••••2604" && (await p.$('[data-testid="policy-details-number"]')) !== null && (await p.$('[data-testid="id-edit-accountNumber"]')) === null && !/no numbers to keep/.test(await text()));
  await p.click('[data-testid="policy-number-eye"]');
  ok("the eye shows the whole policy number", (await p.textContent('[data-testid="policy-number-text"]')).trim() === POLICY_NO);
  await p.click('[data-testid="account-details-pol1"]'); await p.waitForTimeout(200); await p.click('[data-testid="account-details-pol1"]'); await p.waitForTimeout(300);
  ok("closing and opening it again shows it masked", (await p.textContent('[data-testid="policy-number-text"]')).trim() === "••••••••••2604");
  ok("the number was read from the policy, not copied onto the account", !(await acct("pol1")).identifiers, await acct("pol1"));

  /* ---- the backup holds the whole number, and a restore brings it back ---- */
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('button:has-text("Backup")')]);
  const backup = "/tmp/bw-accountdetails-backup.json"; await dl.saveAs(backup);
  ok("the backup file holds the whole number", fs.readFileSync(backup, "utf8").includes(OTHER));
  ok("and the Back up message says so", /includes your full account numbers/.test(await text()));
  await p.context().close();
  const q = await open({ ...seed, accounts: [{ id: "accX", institution: "Other", nickname: "Other Bank", type: "bank", uploadHistory: [], lastKnownBalance: 1, balanceHistory: [] }] });
  await q.setInputFiles('input[type="file"][accept="application/json"]', backup); await q.waitForTimeout(500);
  await q.click('button:has-text("Yes, restore")'); await q.waitForTimeout(1800);
  const back = ((await idbOf(q)("accounts")) || {}).acc1;
  ok("a restore brings the typed number and IFSC back", back && back.identifiers && back.identifiers.accountNumber === OTHER && back.identifiers.ifsc === "HDFC0001234", back);
  await q.context().close();

  /* ---- the question asked when a statement's number does not fit ---- */
  const r = await open({ ...seed, accounts: [{ ...seed.accounts[0], identifiers: { accountNumber: OTHER } }, seed.accounts[1]] });
  const ridb = idbOf(r), rtext = textOf(r);
  // Backlog 676: the "Imported N transactions" toast can be overwritten within the same moment by "Updated N transactions to match your rules" (a library rule applied to the new rows), so either one means the import happened.
  // After an import the library question deck can open over the page (backlog 579); "Not now" puts it away without answering, so the screens behind it can be clicked.
  const closeDeck = async () => { await r.locator('[data-testid="libreview-later"]').first().click({ timeout: 1500 }).catch(() => {}); await r.waitForTimeout(500); };
  const evCount = async () => Object.keys((await ridb("events")) || {}).length;
  async function pickAndLoad(account, file) {
    await r.click('button:has-text("Upload")'); await r.waitForTimeout(600);
    await r.selectOption("select >> nth=0", { label: account }, { timeout: 4000 });
    await r.setInputFiles('input[accept=".csv"]', file); await r.waitForTimeout(900);
  }
  const nov = csv("bw-ad-nov.csv", NUM, "01/11/2026", "30/11/2026", ['2026-11-02,"UPI-SWIGGY-swiggy@axisbank-111111",250.00,,9750.00', '2026-11-09,"UPI-ZOMATO-zomato@hdfcbank-222222",300.00,,9450.00']);
  await pickAndLoad("Alpha Bank (Alpha Institution)", nov);
  ok("the review step shows the number the file printed, masked", (await r.textContent('[data-testid="review-number"]')).includes("••••••••••6789") && !(await rtext()).includes(NUM));
  await r.click('[data-testid="id-eye-review"]');
  ok("and the eye shows it", (await r.textContent('[data-testid="review-number"]')).includes(NUM));
  ok("the IFSC and the customer id it printed are listed too, masked, each with its own eye", (await r.textContent('[data-testid="review-ifsc"]')).includes("HDFC•••1234") && (await r.textContent('[data-testid="review-customerId"]')).includes("•••••6789") && !(await rtext()).includes("HDFC0001234") && !/(^|\D)123456789(\D|$)/.test(await rtext()));
  await r.click('[data-testid="id-eye-review-ifsc"]');
  ok("the eye on the IFSC shows only the IFSC", (await r.textContent('[data-testid="review-ifsc"]')).includes("HDFC0001234") && (await r.textContent('[data-testid="review-customerId"]')).includes("•••••6789"));
  const before = await evCount();
  await r.click('button:has-text("Import transactions")'); await r.waitForTimeout(1200);
  const asked = await rtext();
  ok("a statement whose number differs from its account's asks first", (await r.$('[data-testid="number-ask"]')) !== null && /Import it into "Alpha Bank" anyway\?/.test(asked), asked.slice(0, 500));
  const askText = await r.textContent('[data-testid="number-ask"]'); // (the eye on the review line was pressed above, so the page itself shows the whole number; the question must not)
  ok("the question names the account that does match, with numbers masked", /matches your account "Beta Bank"/.test(askText) && !askText.includes(NUM) && !askText.includes(OTHER), askText);
  await r.waitForTimeout(800);
  ok("nothing was saved while it was asked", (await evCount()) === before && !/Imported 2 transactions/.test(asked));
  await r.click('[data-testid="number-ask-no"]'); await r.waitForTimeout(300);
  ok("'Don't import' closes the question and saves nothing", (await r.$('[data-testid="number-ask"]')) === null && (await evCount()) === before);
  await r.click('button:has-text("Import transactions")'); await r.waitForTimeout(800);
  await r.click('[data-testid="number-ask-yes"]'); await r.waitForTimeout(1800);
  ok("'Import anyway' imports the statement", /Imported 2 transactions into Alpha Bank|Updated 2 transaction/.test(await rtext()), (await rtext()).slice(0, 300));
  ok("and the account keeps its own number, not the statement's", ((await ridb("accounts")) || {}).acc1.identifiers.accountNumber === OTHER);
  ok("and none of that statement's other numbers are put on it either", !((await ridb("accounts")) || {}).acc1.identifiers.ifsc && !((await ridb("accounts")) || {}).acc1.identifiers.customerId, ((await ridb("accounts")) || {}).acc1);
  ok("the events are in the store", (await evCount()) === before + 2);

  // the number is not recorded when the person was asked and imported anyway; and a number that fits asks nothing
  await closeDeck(); await r.click('button:has-text("Accounts")'); await r.waitForTimeout(600); await r.click('[data-testid="account-details-acc1"]'); await r.waitForTimeout(300);
  await r.click('[data-testid="id-edit-accountNumber"]'); await r.click('[data-testid="id-remove-accountNumber"]'); await r.waitForTimeout(900);
  ok("Remove takes the number off the account", !((await ridb("accounts")) || {}).acc1.identifiers || !((await ridb("accounts")) || {}).acc1.identifiers.accountNumber, ((await ridb("accounts")) || {}).acc1);
  const dec = csv("bw-ad-dec.csv", NUM, "01/12/2026", "31/12/2026", ['2026-12-02,"UPI-SWIGGY-swiggy@axisbank-333333",100.00,,9350.00']);
  await pickAndLoad("Alpha Bank (Alpha Institution)", dec);
  await r.click('button:has-text("Import transactions")'); await r.waitForTimeout(1200);
  ok("an account with no number is asked when another account holds the statement's", (await r.$('[data-testid="number-ask"]')) !== null && /matches your account "Beta Bank", not "Alpha Bank"/.test(await rtext()), (await rtext()).slice(0, 400));
  await r.click('[data-testid="number-ask-yes"]'); await r.waitForTimeout(1800);
  const a1 = ((await ridb("accounts")) || {}).acc1;
  ok("imported anyway, and the doubtful number is not put on this account", /Imported 1 transactions into Alpha Bank|Updated 1 transaction/.test(await rtext()) && (!a1.identifiers || !a1.identifiers.accountNumber), a1);
  // a masked number that agrees with the account asks nothing
  await closeDeck(); await r.click('button:has-text("Accounts")'); await r.waitForTimeout(600); await r.click('[data-testid="account-details-acc1"]'); await r.waitForTimeout(300);
  await r.click('[data-testid="id-edit-accountNumber"]'); await r.fill('[data-testid="id-input-accountNumber"]', "XXXXXXXXXX6789"); await r.click('[data-testid="id-save-accountNumber"]'); await r.waitForTimeout(900);
  const jan = csv("bw-ad-jan.csv", NUM, "01/01/2027", "31/01/2027", ['2027-01-04,"UPI-SWIGGY-swiggy@axisbank-444444",100.00,,9250.00']);
  await pickAndLoad("Alpha Bank (Alpha Institution)", jan);
  await r.click('button:has-text("Import transactions")'); await r.waitForTimeout(1500);
  ok("a number that agrees (shown masked on the account, whole on the statement) imports with no question", (await r.$('[data-testid="number-ask"]')) === null && /Imported 1 transactions into Alpha Bank|Updated 1 transaction/.test(await rtext()), (await rtext()).slice(0, 300));
  await r.waitForTimeout(800);
  const a2 = ((await ridb("accounts")) || {}).acc1;
  ok("and the statement's IFSC and customer id are kept on the account, the number the person typed untouched", a2.identifiers.ifsc === "HDFC0001234" && a2.identifiers.customerId === "123456789" && a2.identifiers.accountNumber === "XXXXXXXXXX6789", a2);
  await closeDeck(); await r.click('button:has-text("Accounts")'); await r.waitForTimeout(600); await r.click('[data-testid="account-details-acc1"]'); await r.waitForTimeout(300);
  ok("Details lists the customer id too, masked", (await r.textContent('[data-testid="id-value-customerId"]')).trim() === "•••••6789");

  await b.close();
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
