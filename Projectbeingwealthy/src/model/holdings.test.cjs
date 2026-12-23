/** Tests for the corrected Holding and the readings that belong to it
 *  (backlog 386, 387). Run: node src/model/holdings.test.cjs
 *
 *  The shape being checked: Instrument is the security and carries no amounts,
 *  dates or folio; Holding is your stake and carries no amounts; a Position is the
 *  dated reading and is the only one of the three that carries units and value. */
(async () => {
  const assert = require("assert");
  const S = await import("./schema.js");
  const St = await import("./store.js");
  const Q = await import("./selectors.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const has = (problems, text) => problems.some((p) => p.includes(text));
  const doc = { documentId: "snap1", sourceType: "document" };

  t("a holding carries identity and no amounts", () => {
    assert.deepStrictEqual(S.validateHolding({ id: "h1", accountId: "d1", instrumentId: "i1", folio: "6024927", status: "open" }), []);
    ["units", "value", "investedValue"].forEach((k) => {
      assert.ok(has(S.validateHolding({ id: "h1", accountId: "d1", instrumentId: "i1", [k]: 100 }), "belongs on a dated position"), k + " should be refused");
    });
    assert.ok(has(S.validateHolding({ id: "h1", accountId: "d1", instrumentId: "i1", status: "sold" }), "status must be one of"));
  });

  t("the same fund in a second folio is a second holding", () => {
    let s = St.addAccount(St.emptyStore(), { id: "mf1", type: "mutualFund" }).store;
    s = St.addInstrument(s, { id: "i1", name: "Some Fund" }).store;
    s = St.addHolding(s, { accountId: "mf1", instrumentId: "i1", folio: "6024927" }).store;
    s = St.addHolding(s, { accountId: "mf1", instrumentId: "i1", folio: "9911223" }).store;
    assert.strictEqual(Object.keys(s.holdings).length, 2);
    // ...and the same folio uploaded twice is still one holding.
    s = St.addHolding(s, { accountId: "mf1", instrumentId: "i1", folio: "6024927" }).store;
    assert.strictEqual(Object.keys(s.holdings).length, 2);
  });

  t("one security held in two accounts is two holdings, not one record with two stakes", () => {
    // ISIN INE074A01025 really is held in both Kotak Neo and Zerodha in a real backup.
    let s = St.addAccount(St.emptyStore(), { id: "kotakneo", type: "demat" }).store;
    s = St.addAccount(s, { id: "zerodha", type: "demat" }).store;
    s = St.addInstrument(s, { id: "INE074A01025", name: "Some Ltd" }).store;
    s = St.addHolding(s, { accountId: "kotakneo", instrumentId: "INE074A01025" }).store;
    s = St.addHolding(s, { accountId: "zerodha", instrumentId: "INE074A01025" }).store;
    assert.strictEqual(Object.keys(s.holdings).length, 2);
    assert.strictEqual(Object.keys(s.instruments).length, 1);
  });

  t("an instrument carries no folio and no amounts, and may carry other names it has appeared under", () => {
    assert.deepStrictEqual(S.validateInstrument({ id: "i1", name: "Scheme E Tier I", aliases: ["nps trust a/c icici pension fund scheme e - tier i direct"] }), []);
    assert.ok(has(S.validateInstrument({ id: "i1", name: "x", aliases: "one name" }), "aliases must be a list"));
  });

  t("a rewording is recorded as an alias, so the holding survives it", () => {
    // The real case: the same three NPS schemes came back under new names between
    // the March and August readings, and without this they look like new holdings.
    let s = St.addInstrument(St.emptyStore(), { id: "i1", name: "icici prudential pension fund scheme e - tier i" }).store;
    const r = St.addInstrumentAlias(s, "i1", "nps trust a/c icici pension fund scheme e - tier i direct");
    assert.deepStrictEqual(r.problems, []);
    assert.deepStrictEqual(r.store.instruments.i1.aliases, ["nps trust a/c icici pension fund scheme e - tier i direct"]);
    // Adding it twice does not duplicate it.
    assert.strictEqual(St.addInstrumentAlias(r.store, "i1", "nps trust a/c icici pension fund scheme e - tier i direct").store.instruments.i1.aliases.length, 1);
    assert.ok(has(St.addInstrumentAlias(s, "nope", "x").problems, "no instrument with id"));
    assert.ok(has(St.addInstrumentAlias(s, "i1", "  ").problems, "an alias must be a name"));
  });

  t("units belong to a holding's reading and are meaningless on an account's", () => {
    const base = { id: "p1", accountId: "mf1", asOf: "2026-08-31", value: 1000, sourceType: "typed" };
    assert.deepStrictEqual(S.validatePosition({ ...base, holdingId: "h1", units: 13749.8953, investedValue: 800 }), []);
    assert.ok(has(S.validatePosition({ ...base, units: 100 }), "units of a whole account mean nothing"));
    assert.ok(has(S.validatePosition({ ...base, holdingId: "h1", units: "lots" }), "units must be a number"));
    assert.ok(has(S.validatePosition({ ...base, investedValue: -1 }), "invested value must be a number and never negative"));
  });

  t("a position says how good its claim is, and absent means not recorded", () => {
    const base = { id: "p1", accountId: "b1", asOf: "2026-08-31", value: 1000, sourceType: "typed" };
    S.POSITION_STATES.forEach((st) => assert.deepStrictEqual(S.validatePosition({ ...base, state: st }), [], st));
    assert.deepStrictEqual(S.validatePosition(base), []); // no state at all is fine
    assert.ok(has(S.validatePosition({ ...base, state: "trusted" }), "position state must be one of"));
  });

  t("a contractual balance from a schedule is a source of its own", () => {
    assert.ok(S.SOURCE_TYPES.includes("schedule"));
    assert.deepStrictEqual(S.validatePosition({ id: "p1", accountId: "loan1", asOf: "2041-03-05", value: 250000, sourceType: "schedule" }), []);
  });

  t("one snapshot gives one reading per holding, not one that overwrites the rest", () => {
    let s = St.addAccount(St.emptyStore(), { id: "mf1", type: "mutualFund" }).store;
    ["a", "b", "c"].forEach((k) => {
      s = St.addInstrument(s, { id: k, name: "Scheme " + k }).store;
      s = St.addHolding(s, { accountId: "mf1", instrumentId: k }).store;
    });
    Object.keys(s.holdings).forEach((hid, i) => {
      s = St.addPosition(s, { accountId: "mf1", holdingId: hid, asOf: "2026-08-31", value: 1000 * (i + 1), units: 10 * (i + 1) }, doc).store;
    });
    assert.strictEqual(Object.keys(s.positions).length, 3);
    // ...plus the account total the same snapshot printed, which is a fourth reading.
    s = St.addPosition(s, { accountId: "mf1", asOf: "2026-08-31", value: 6000 }, doc).store;
    assert.strictEqual(Object.keys(s.positions).length, 4);
  });

  t("a holding's reading is never counted as the account's own balance", () => {
    // Without the guard, a demat account with 50 holdings would look like it had
    // 51 balance readings, and the latest holding line would become the account's
    // balance. This is the check that stops net worth being nonsense.
    let s = St.addAccount(St.emptyStore(), { id: "mf1", type: "mutualFund" }).store;
    s = St.addInstrument(s, { id: "i1", name: "Some Fund" }).store;
    const hid = St.addHolding(s, { accountId: "mf1", instrumentId: "i1" }).added[0].id;
    s = St.addHolding(s, { accountId: "mf1", instrumentId: "i1" }).store;
    s = St.addPosition(s, { accountId: "mf1", holdingId: hid, asOf: "2026-08-31", value: 1000, units: 10 }, doc).store;
    s = St.addPosition(s, { accountId: "mf1", asOf: "2026-08-31", value: 6000 }, doc).store;

    assert.strictEqual(Q.positionsOf(s, "mf1").length, 1, "only the account-level reading");
    assert.strictEqual(Q.positionsOf(s, "mf1")[0].value, 6000);
    assert.strictEqual(Q.holdingPositionsOf(s, hid).length, 1);
    assert.strictEqual(Q.holdingPositionsOf(s, hid)[0].units, 10);
    assert.strictEqual(Q.balanceOn(s, "mf1", "2026-09-30").value, 6000);
    assert.strictEqual(Q.netWorthOn(s, "2026-09-30").value, 6000);
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
