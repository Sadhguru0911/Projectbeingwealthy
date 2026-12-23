/** V5.7 step 1 (backlog 661): the list of kinds and the stale-value check. Run: node src/model/investmentKinds.test.cjs */
(async () => {
  const assert = require("assert");
  const K = await import("./investmentKinds.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  t("the four ids the app has always used are all there, unchanged", () => {
    for (const id of ["PF", "Gold", "Property", "Other"]) assert.ok(K.isKnownKind(id), id);
  });
  t("ids are unique and every kind answers all four questions", () => {
    const ids = K.INVESTMENT_KINDS.map((k) => k.id); assert.strictEqual(new Set(ids).size, ids.length);
    for (const k of K.INVESTMENT_KINDS) {
      assert.ok(k.label, k.id); assert.ok(["typed", "printed"].includes(k.valueKnownBy), k.id);
      assert.ok(Array.isArray(k.events), k.id); assert.strictEqual(k.netWorth, true, k.id);
      assert.ok(["liquid", "illiquid", "locked"].includes(k.liquidity), k.id);
      assert.ok(k.staleAfterDays === null || (Number.isInteger(k.staleAfterDays) && k.staleAfterDays > 0), k.id);
    }
  });
  t("every kind counts in net worth (decided 1 Dec); only PF is flagged as keeping a pension balance apart", () => {
    assert.ok(K.INVESTMENT_KINDS.every((k) => k.netWorth === true));
    assert.deepStrictEqual(K.INVESTMENT_KINDS.filter((k) => k.pensionApart).map((k) => k.id), ["PF"]);
  });
  t("a typed kind names no document; a printed kind names the document it is read from", () => {
    for (const k of K.INVESTMENT_KINDS) assert.strictEqual(k.valueKnownBy === "printed", !!k.document, k.id);
  });
  t("an unknown or missing kind reads as Other, so an old account still has answers", () => {
    assert.strictEqual(K.kindOf("Nonsense").id, "Other"); assert.strictEqual(K.kindOf(undefined).id, "Other"); assert.strictEqual(K.kindOf("FD").id, "FD");
    assert.strictEqual(K.isKnownKind("Nonsense"), false);
  });
  t("a flat bought long ago is illiquid and a locked deposit is locked", () => {
    assert.strictEqual(K.kindOf("Property").liquidity, "illiquid"); assert.strictEqual(K.kindOf("DepositPaid").liquidity, "locked");
  });
  t("a value is stale only after its kind's number of days", () => {
    assert.strictEqual(K.valueAge("Gold", "2026-06-04", "2026-12-01").ageDays, 180);
    assert.strictEqual(K.valueAge("Gold", "2026-06-04", "2026-12-01").limitDays, 180);
    assert.strictEqual(K.valueAge("Gold", "2026-06-04", "2026-12-01").stale, false);   // exactly 180 days: not yet
    assert.strictEqual(K.valueAge("Gold", "2026-06-03", "2026-12-01").stale, true);    // 181 days
    assert.strictEqual(K.valueAge("MoneyLent", "2026-08-01", "2026-12-01").stale, true);
    assert.strictEqual(K.valueAge("Property", "2026-08-01", "2026-12-01").stale, false);
  });
  t("an FD is never aged by days (its maturity card asks); no value or a bad date is never stale", () => {
    assert.strictEqual(K.valueAge("FD", "2020-01-01", "2026-12-01").stale, false);
    assert.strictEqual(K.valueAge("Gold", null, "2026-12-01").stale, false);
    assert.strictEqual(K.valueAge("Gold", "not a date", "2026-12-01").stale, false);
    assert.strictEqual(K.valueAge("Gold", "2026-06-01", undefined).ageDays, null);
  });
  t("the age is counted in whole calendar days, across a month end and a leap day", () => {
    assert.strictEqual(K.valueAge("Gold", "2028-02-28", "2028-03-01").ageDays, 2);
    assert.strictEqual(K.valueAge("Gold", "2026-11-30", "2026-12-01").ageDays, 1);
    assert.strictEqual(K.valueAge("Gold", "2026-12-01T10:00:00", "2026-12-01").ageDays, 0);
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
