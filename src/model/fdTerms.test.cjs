/** V5.7 step 5 (backlog 646, 651): a fixed deposit's value through time. Run: node src/model/fdTerms.test.cjs */
(async () => {
  const assert = require("assert");
  const F = await import("./fdTerms.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const base = { depositDate: "2025-01-01", maturityDate: "2027-01-01", ratePercent: 7, interestMode: "cumulative", compounding: "quarterly" };

  t("on the deposit day the value is the principal and the interest is nothing", () => {
    const v = F.accrue(base, 100000, "2025-01-01"); assert.strictEqual(v.total, 100000); assert.strictEqual(v.interest, 0); assert.strictEqual(v.matured, false);
  });
  t("one year at 7 per cent compounded quarterly is 107,185.90", () => {
    const v = F.accrue(base, 100000, "2026-01-01"); assert.strictEqual(v.total, 107185.9); assert.strictEqual(v.interest, 7185.9); assert.strictEqual(v.principal, 100000);
    assert.strictEqual(v.derived, true); assert.strictEqual(v.compoundingUsed, "quarterly"); assert.strictEqual(v.compoundingAssumed, false);
  });
  t("part way through a quarter, whole quarters compound and the days left earn simple interest", () => {
    const v = F.accrue(base, 100000, "2025-07-16"); // two quarters then 15 days
    const expect = Math.round(100000 * Math.pow(1.0175, 2) * (1 + 0.07 * 15 / 365) * 100) / 100; assert.strictEqual(v.total, expect);
  });
  t("simple interest is on the principal only", () => {
    const v = F.accrue({ ...base, compounding: "simple" }, 100000, "2025-07-02"); assert.strictEqual(v.total, Math.round(100000 * (1 + 0.07 * 182 / 365) * 100) / 100);
  });
  t("monthly, half-yearly and yearly compounding use their own periods", () => {
    assert.strictEqual(F.accrue({ ...base, compounding: "yearly" }, 100000, "2026-01-01").total, 107000);
    assert.strictEqual(F.accrue({ ...base, compounding: "half-yearly" }, 100000, "2026-01-01").total, Math.round(100000 * 1.035 * 1.035 * 100) / 100);
    assert.strictEqual(F.accrue({ ...base, compounding: "monthly" }, 100000, "2026-01-01").total, Math.round(100000 * Math.pow(1 + 0.07 / 12, 12) * 100) / 100);
  });
  t("a receipt that does not print the compounding is worked out quarterly and says so", () => {
    const v = F.accrue({ ...base, compounding: null }, 100000, "2026-01-01"); assert.strictEqual(v.total, 107185.9); assert.strictEqual(v.compoundingUsed, "quarterly"); assert.strictEqual(v.compoundingAssumed, true);
  });
  t("a deposit that pays interest out holds only its principal", () => {
    const v = F.accrue({ ...base, interestMode: "payout" }, 100000, "2026-01-01"); assert.strictEqual(v.total, 100000); assert.strictEqual(v.interest, 0); assert.strictEqual(v.derived, false);
  });
  t("interest stops at maturity; with no printed maturity amount it is worked out to that day", () => {
    const at = F.accrue(base, 100000, "2027-01-01"), after = F.accrue(base, 100000, "2027-06-01");
    assert.strictEqual(at.matured, true); assert.strictEqual(after.total, at.total); assert.strictEqual(after.throughDate, "2027-01-01");
  });
  t("a printed maturity amount is the value from the maturity date on, and not derived", () => {
    const v = F.accrue({ ...base, maturityAmount: 114888 }, 100000, "2027-03-01"); assert.strictEqual(v.total, 114888); assert.strictEqual(v.interest, 14888); assert.strictEqual(v.derived, false);
    assert.strictEqual(F.accrue({ ...base, maturityAmount: 114888 }, 100000, "2026-06-01").derived, true); // before maturity the figure is still worked out
  });
  t("not enough to work out: no rate, no principal or no deposit date gives nothing", () => {
    assert.strictEqual(F.accrue({ ...base, ratePercent: null }, 100000, "2026-01-01"), null);
    assert.strictEqual(F.accrue(base, null, "2026-01-01"), null);
    assert.strictEqual(F.accrue({ ...base, depositDate: null }, 100000, "2026-01-01"), null);
    assert.strictEqual(F.accrue(null, 100000, "2026-01-01"), null);
  });
  t("a date before the deposit date gives no interest", () => { assert.strictEqual(F.accrue(base, 100000, "2024-12-01").interest, 0); });
  t("a deposit made on the 31st compounds on the last day of a shorter month", () => {
    const v = F.accrue({ ...base, depositDate: "2025-01-31", maturityDate: null }, 100000, "2025-04-30"); assert.strictEqual(v.total, 101750); // one full quarter on 30 April
  });

  const accounts = [{ id: "fd1", type: "otherInvestment", assetSubtype: "FD" }, { id: "g1", type: "otherInvestment", assetSubtype: "Gold" }];
  const terms = { ...base, accrues: true };
  const entries = [{ id: "e1", accountId: "fd1", asOfDate: "2025-01-01", investedValue: 100000, currentValue: 100000, terms }, { id: "e2", accountId: "g1", asOfDate: "2025-01-01", investedValue: 1, currentValue: 5 }];
  t("rolling adds one dated value for a deposit with terms and leaves everything else alone", () => {
    const out = F.rollFdEntries(accounts, entries, "2026-01-01");
    assert.strictEqual(out.length, 3); const r = out[2];
    assert.strictEqual(r.accountId, "fd1"); assert.strictEqual(r.asOfDate, "2026-01-01"); assert.strictEqual(r.currentValue, 107185.9); assert.strictEqual(r.investedValue, 100000); assert.strictEqual(r.interestSoFar, 7185.9);
    assert.strictEqual(entries.length, 2); // the input list is not changed
  });
  t("a newer typed value (no terms) wins: nothing is rolled from the older receipt", () => {
    const out = F.rollFdEntries(accounts, [...entries, { id: "e3", accountId: "fd1", asOfDate: "2025-09-01", investedValue: 100000, currentValue: 105000 }], "2026-01-01");
    assert.strictEqual(out.length, 3); assert.ok(!out.some((e) => e.virtual));
  });
  t("rolling to a date before a later entry uses what was known then", () => {
    const out = F.rollFdEntries(accounts, [...entries, { id: "e3", accountId: "fd1", asOfDate: "2025-09-01", investedValue: 100000, currentValue: 105000 }], "2025-06-01");
    const r = out.find((e) => e.virtual); assert.ok(r); assert.strictEqual(r.asOfDate, "2025-06-01");
  });
  t("nothing is rolled on the entry's own day or when no deposit has terms", () => {
    assert.strictEqual(F.rollFdEntries(accounts, entries, "2025-01-01").length, 2);
    assert.strictEqual(F.rollFdEntries(accounts, [{ id: "e", accountId: "fd1", asOfDate: "2025-01-01", investedValue: 1, currentValue: 1 }], "2026-01-01").length, 1);
  });
  t("fdValueOf: rolled when the newest entry has terms, as typed otherwise, nothing with no entry", () => {
    assert.strictEqual(F.fdValueOf(accounts[0], entries, "2026-01-01").total, 107185.9);
    assert.strictEqual(F.fdValueOf(accounts[0], entries, "2026-01-01").rolled, true);
    const typed = F.fdValueOf(accounts[0], [{ id: "x", accountId: "fd1", asOfDate: "2025-09-01", investedValue: 1, currentValue: 5 }], "2026-01-01"); assert.strictEqual(typed.total, 5); assert.strictEqual(typed.rolled, false);
    assert.strictEqual(F.fdValueOf(accounts[0], [], "2026-01-01"), null);
  });
  console.log(pass + " checks passed");
})();
