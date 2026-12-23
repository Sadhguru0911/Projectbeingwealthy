/** Tests for the model's reads (backlog 352 and 355, step V1).
 *  Run: node src/model/selectors.test.cjs */
(async () => {
  const assert = require("assert");
  const St = await import("./store.js");
  const Q = await import("./selectors.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const doc = { documentId: "doc1", sourceType: "document" };

  /** A bank account with a 31 March reading of 1,000 and April movements. */
  function bank() {
    let s = St.addAccount(St.emptyStore(), { id: "bank1", type: "bank" }).store;
    s = St.addPosition(s, { accountId: "bank1", asOf: "2026-03-31", value: 1000 }, doc).store;
    s = St.addEvents(s, [
      { accountId: "bank1", date: "2026-04-05", amount: 500, direction: "in", counterparty: "Salary" },
      { accountId: "bank1", date: "2026-04-20", amount: 200, direction: "out", counterparty: "Shop" },
    ], doc).store;
    return s;
  }

  t("events come back oldest first, and a range includes both end days", () => {
    const s = bank();
    assert.deepStrictEqual(Q.eventsOf(s, "bank1").map((e) => e.date), ["2026-04-05", "2026-04-20"]);
    assert.strictEqual(Q.eventsOf(s, "bank1", { from: "2026-04-05", to: "2026-04-05" }).length, 1);
    assert.strictEqual(Q.eventsOf(s, "bank1", { from: "2026-04-06", to: "2026-04-19" }).length, 0);
    assert.strictEqual(Q.eventsOf(s, "other").length, 0);
  });

  t("a balance is the latest reading plus what moved since", () => {
    const b = Q.balanceOn(bank(), "bank1", "2026-04-30");
    assert.strictEqual(b.value, 1300);
    assert.strictEqual(b.basis, "position+events");
    assert.strictEqual(b.eventsApplied, 2);
    assert.strictEqual(b.complete, true);
  });

  t("movements after the date asked for are not counted", () => {
    assert.strictEqual(Q.balanceOn(bank(), "bank1", "2026-04-10").value, 1500);
  });

  t("with no movements since, the reading itself is the balance and its date is reported", () => {
    const b = Q.balanceOn(bank(), "bank1", "2026-04-01");
    assert.strictEqual(b.value, 1000);
    assert.strictEqual(b.basis, "position");
    assert.strictEqual(b.asOf, "2026-03-31");
  });

  t("a movement on the reading's own day is already inside it and is not added again", () => {
    let s = St.addAccount(St.emptyStore(), { id: "bank1", type: "bank" }).store;
    s = St.addPosition(s, { accountId: "bank1", asOf: "2026-03-31", value: 1000 }, doc).store;
    s = St.addEvents(s, [{ accountId: "bank1", date: "2026-03-31", amount: 500, direction: "in" }], doc).store;
    assert.strictEqual(Q.balanceOn(s, "bank1", "2026-04-30").value, 1000);
  });

  t("with no reading on or before the date, the balance is null with the reason, never zero", () => {
    const b = Q.balanceOn(bank(), "bank1", "2026-01-01");
    assert.strictEqual(b.value, null);
    assert.ok(b.note.includes("no balance reading"));
    assert.strictEqual(Q.balanceOn(bank(), "nope", "2026-04-30").note, "no such account");
    assert.ok(Q.balanceOn(bank(), "bank1", "2026-02-31").note.includes("real calendar day"));
  });

  t("on a credit card a purchase increases what is owed and a payment reduces it", () => {
    let s = St.addAccount(St.emptyStore(), { id: "card1", type: "creditCard" }).store;
    s = St.addPosition(s, { accountId: "card1", asOf: "2026-03-31", value: 5000 }, doc).store;
    s = St.addEvents(s, [
      { accountId: "card1", date: "2026-04-02", amount: 1500, direction: "out", counterparty: "Shop" },
      { accountId: "card1", date: "2026-04-15", amount: 4000, direction: "in", counterparty: "Payment" },
    ], doc).store;
    assert.strictEqual(Q.balanceOn(s, "card1", "2026-04-30").value, 2500);
  });

  t("on a loan only principal reduces the balance; interest is a cost and does not", () => {
    let s = St.addAccount(St.emptyStore(), { id: "loan1", type: "debt" }).store;
    s = St.addPosition(s, { accountId: "loan1", asOf: "2026-03-31", value: 100000 }, doc).store;
    const r = St.addEvents(s, [
      { accountId: "loan1", date: "2026-04-05", amount: 3000, direction: "in", classification: { category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "bank1" } },
      { accountId: "loan1", date: "2026-04-05", amount: 7000, direction: "out", classification: { category: "Expense", subCategory: "Interest" } },
    ], doc);
    assert.deepStrictEqual(r.problems, []);
    const b = Q.balanceOn(r.store, "loan1", "2026-04-30");
    assert.strictEqual(b.value, 97000);
    assert.strictEqual(b.eventsApplied, 2);
  });

  t("an unclassified movement on a loan gives no balance at all, rather than a wrong one", () => {
    let s = St.addAccount(St.emptyStore(), { id: "loan1", type: "debt" }).store;
    s = St.addPosition(s, { accountId: "loan1", asOf: "2026-03-31", value: 100000 }, doc).store;
    s = St.addEvents(s, [{ accountId: "loan1", date: "2026-04-05", amount: 3000, direction: "in" }], doc).store;
    const b = Q.balanceOn(s, "loan1", "2026-04-30");
    assert.strictEqual(b.value, null);
    assert.strictEqual(b.unknownEvents, 1);
    assert.ok(b.note.includes("no classification"));
  });

  t("a market account's reading is not rolled forward, because growth between readings is not known", () => {
    let s = St.addAccount(St.emptyStore(), { id: "mf1", type: "mutualFund" }).store;
    s = St.addPosition(s, { accountId: "mf1", asOf: "2026-03-31", value: 50000 }, doc).store;
    s = St.addEvents(s, [{ accountId: "mf1", date: "2026-04-05", amount: 5000, direction: "in", classification: { category: "Investment", subCategory: "Add", linkedAccountId: "bank1" } }], doc).store;
    const b = Q.balanceOn(s, "mf1", "2026-04-30");
    assert.strictEqual(b.value, 50000);
    assert.strictEqual(b.basis, "position");
    assert.strictEqual(b.complete, false);
    assert.ok(b.note.includes("growth between readings is not known"));
  });

  t("interest credited is one figure across a bank account and a PF account, and no rate is computed", () => {
    let s = St.addAccount(St.emptyStore(), { id: "bank1", type: "bank" }).store;
    s = St.addAccount(s, { id: "pf1", type: "otherInvestment" }).store;
    s = St.addEvents(s, [
      { accountId: "bank1", date: "2026-06-30", amount: 412, direction: "in", classification: { category: "Income", subCategory: "Interest" } },
      { accountId: "bank1", date: "2026-09-30", amount: 388, direction: "in", classification: { category: "Income", subCategory: "Interest" } },
      { accountId: "bank1", date: "2026-07-01", amount: 9000, direction: "in", classification: { category: "Income", subCategory: "Salary" } },
      { accountId: "pf1", date: "2027-03-31", amount: 24000, direction: "in", classification: { category: "Income", subCategory: "Interest" } },
    ], doc).store;
    assert.strictEqual(Q.interestCredited(s, "bank1").amount, 800);
    assert.strictEqual(Q.interestCredited(s, "bank1").count, 2);
    assert.strictEqual(Q.interestCredited(s, "pf1").amount, 24000);
    assert.strictEqual(Q.interestCredited(s, "bank1", { from: "2026-07-01", to: "2026-12-31" }).amount, 388);
  });

  t("net worth is assets less liabilities on a date", () => {
    let s = bank();
    s = St.addAccount(s, { id: "card1", type: "creditCard" }).store;
    s = St.addPosition(s, { accountId: "card1", asOf: "2026-04-30", value: 2500 }, doc).store;
    const n = Q.netWorthOn(s, "2026-04-30");
    assert.strictEqual(n.assets, 1300);
    assert.strictEqual(n.liabilities, 2500);
    assert.strictEqual(n.value, -1200);
    assert.strictEqual(n.complete, true);
  });

  t("a policy holds no balance of its own, so it is skipped rather than counted", () => {
    let s = bank();
    s = St.addAccount(s, { id: "pol1", type: "insurance" }).store;
    s = St.addPosition(s, { accountId: "pol1", asOf: "2026-04-30", value: 999999 }, doc).store;
    const n = Q.netWorthOn(s, "2026-04-30");
    assert.strictEqual(n.value, 1300);
    assert.ok(n.skipped.some((x) => x.accountId === "pol1" && x.reason.includes("no balance of its own")));
  });

  t("an account whose balance is unknown is left out and named, and the total says it is not whole", () => {
    let s = bank();
    s = St.addAccount(s, { id: "bank2", type: "bank" }).store; // no reading at all
    const n = Q.netWorthOn(s, "2026-04-30");
    assert.strictEqual(n.value, 1300);
    assert.strictEqual(n.complete, false);
    assert.ok(n.missing.some((m) => m.accountId === "bank2"));
  });

  t("a closed account is skipped", () => {
    let s = bank();
    s = St.addAccount(s, { id: "old1", type: "bank", status: "closed" }).store;
    s = St.addPosition(s, { accountId: "old1", asOf: "2026-04-30", value: 7000 }, doc).store;
    assert.strictEqual(Q.netWorthOn(s, "2026-04-30").value, 1300);
  });

  t("the financial year runs April to March, as the law sets it", () => {
    assert.strictEqual(Q.fyOf("2026-04-01"), "2026-27");
    assert.strictEqual(Q.fyOf("2027-03-31"), "2026-27");
    assert.strictEqual(Q.fyOf("2026-03-31"), "2025-26");
    assert.strictEqual(Q.fyOf("2099-12-31"), "2099-00");
    assert.strictEqual(Q.fyOf("not a day"), null);
    assert.deepStrictEqual(Q.fyRange("2026-27"), { from: "2026-04-01", to: "2027-03-31" });
    assert.strictEqual(Q.fyRange("2026"), null);
  });

  t("a year's events group by financial year with money in, money out and interest", () => {
    let s = St.addAccount(St.emptyStore(), { id: "bank1", type: "bank" }).store;
    s = St.addEvents(s, [
      { accountId: "bank1", date: "2026-03-31", amount: 100, direction: "in", classification: { category: "Income", subCategory: "Interest" } },
      { accountId: "bank1", date: "2026-04-01", amount: 200, direction: "in", classification: { category: "Income", subCategory: "Interest" } },
      { accountId: "bank1", date: "2026-05-01", amount: 50, direction: "out" },
    ], doc).store;
    const y = Q.byFinancialYear(s, "bank1");
    assert.strictEqual(y["2025-26"].interest, 100);
    assert.strictEqual(y["2026-27"].interest, 200);
    assert.strictEqual(y["2026-27"].inward, 200);
    assert.strictEqual(y["2026-27"].outward, 50);
  });

  t("lots are matched oldest first, and what is left is what is still held", () => {
    let s = St.addAccount(St.emptyStore(), { id: "mf1", type: "mutualFund" }).store;
    s = St.addInstrument(s, { id: "f1", name: "Some Fund" }).store;
    s = St.addHolding(s, { id: "h1", accountId: "mf1", instrumentId: "f1" }).store;
    const add = (date, units, amount) => ({ accountId: "mf1", holdingId: "h1", date, units, amount, direction: "in", classification: { category: "Investment", subCategory: "Add", linkedAccountId: "bank1" } });
    const sell = (date, units, amount) => ({ accountId: "mf1", holdingId: "h1", date, units, amount, direction: "out", classification: { category: "Investment", subCategory: "Redemption", linkedAccountId: "bank1" } });
    s = St.addEvents(s, [add("2026-04-01", 100, 10000), add("2026-05-01", 50, 6000), sell("2026-06-01", 120, 15000)], doc).store;
    const r = Q.lotsOf(s, "h1");
    assert.strictEqual(r.lots.length, 2);
    assert.strictEqual(r.lots[0].unitsRemaining, 0);
    assert.strictEqual(r.lots[1].unitsRemaining, 30);
    assert.strictEqual(r.unitsHeld, 30);
    assert.strictEqual(r.lots[0].costPerUnit, 100);
    assert.deepStrictEqual(r.unmatchedRedemptions, []);
  });

  t("a redemption with no lot to match against is reported rather than ignored", () => {
    let s = St.addAccount(St.emptyStore(), { id: "mf1", type: "mutualFund" }).store;
    s = St.addHolding(s, { id: "h1", accountId: "mf1", instrumentId: "f1" }).store;
    s = St.addEvents(s, [{ accountId: "mf1", holdingId: "h1", date: "2026-06-01", units: 10, amount: 1200, direction: "out", classification: { category: "Investment", subCategory: "Redemption", linkedAccountId: "bank1" } }], doc).store;
    const r = Q.lotsOf(s, "h1");
    assert.strictEqual(r.unmatchedRedemptions.length, 1);
    assert.strictEqual(r.unitsHeld, 0);
  });

  t("a purchase with no quantity forms no lot: a lot is a quantity, not an amount", () => {
    let s = St.addAccount(St.emptyStore(), { id: "mf1", type: "mutualFund" }).store;
    s = St.addHolding(s, { id: "h1", accountId: "mf1", instrumentId: "f1" }).store;
    s = St.addEvents(s, [{ accountId: "mf1", holdingId: "h1", date: "2026-04-01", amount: 5000, direction: "in", classification: { category: "Investment", subCategory: "Add", linkedAccountId: "bank1" } }], doc).store;
    assert.strictEqual(Q.lotsOf(s, "h1").lots.length, 0);
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
