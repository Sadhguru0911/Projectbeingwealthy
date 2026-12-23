/** Home card coverage lines (backlog 662). Run: node src/model/coverageLines.test.cjs */
(async () => {
  const assert = require("assert");
  const { coverageLines } = await import("./coverageLines.js");
  const V = await import("./coverageView.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const r = (nickname, type, lastUpdated, pastLimit) => ({ nickname, type, group: type === "bank" || type === "creditCard" ? "statements" : type === "demat" ? "holdings" : "valued", lastUpdated, pastLimit });
  const L = (rows) => coverageLines({ rows }, "2026-12-01");

  t("cash line counts bank accounts only and names the oldest", () => {
    const l = L([r("AU", "bank", "2026-10-02", true), r("Fresh", "bank", "2026-11-26", false), r("Card", "creditCard", "2026-09-01", true), r("Zerodha", "demat", "2026-08-15", true)]);
    assert.strictEqual(l.cash.text, "From 2 bank accounts, the oldest as of 2 Oct (AU). 1 needs a fresh look"); assert.strictEqual(l.cash.warn, true);
  });
  t("net worth line covers banks, cards, holdings and other investments, oldest first", () => {
    const l = L([r("AU", "bank", "2026-10-02", true), r("Card", "creditCard", "2026-11-20", false), r("Zerodha", "demat", "2026-08-15", true), r("Gold", "otherInvestment", "2026-04-01", true)]);
    assert.strictEqual(l.networth.text, "From 4 accounts, the oldest as of 1 Apr (Gold). 3 need a fresh look");
  });
  t("nothing is late: a plain line, no warning", () => {
    const l = L([r("A", "bank", "2026-11-26", false)]);
    assert.strictEqual(l.cash.text, "From 1 bank account, the oldest as of 26 Nov (A)"); assert.strictEqual(l.cash.warn, false);
  });
  t("a date from another year carries its year", () => assert.strictEqual(L([r("A", "bank", "2025-12-30", true)]).cash.text, "From 1 bank account, the oldest as of 30 Dec 2025 (A). 1 needs a fresh look"));
  t("accounts with nothing on file: said so, as a warning; no accounts: no line", () => {
    assert.deepStrictEqual(L([r("A", "bank", null, false)]).cash, { text: "Nothing on file yet for 1 bank account", warn: true });
    assert.strictEqual(L([]).cash, null); assert.strictEqual(L([]).networth, null);
  });
  t("loans and policies do not count in the net worth line", () => {
    const view = V.coverageView({ accounts: [{ id: "p", type: "insurance", nickname: "P", policy: { fields: { endOrRenewal: { value: "2027-02-21" } } } }, { id: "l", type: "debt", nickname: "L" }] }, "2026-12-01");
    assert.strictEqual(coverageLines(view, "2026-12-01").networth, null);
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
