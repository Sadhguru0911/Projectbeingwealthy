/** Tests for V1c: coverage-aware balances, staleness, months and the seventh
 *  identity (backlog 379, 380, 381, 388). Run: node src/model/coverage.test.cjs
 *
 *  Several cases are taken from a real backup, because the point of this work is
 *  that the app stops stating figures for days it has no data for. */
(async () => {
  const assert = require("assert");
  const St = await import("./store.js");
  const Q = await import("./selectors.js");
  const R = await import("./reconcile.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const doc = (id) => ({ documentId: id, sourceType: "document" });

  /* ---------------- spans and gaps ---------------- */

  t("the claimed span is the authority; the rows are only a fallback", () => {
    assert.deepStrictEqual(Q.spanOf({ claimedFrom: "2026-01-01", claimedTo: "2026-01-31", observedFrom: "2026-01-02", observedTo: "2026-01-29" }),
      { from: "2026-01-01", to: "2026-01-31" });
    assert.deepStrictEqual(Q.spanOf({ observedFrom: "2026-01-02", observedTo: "2026-01-29" }), { from: "2026-01-02", to: "2026-01-29" });
    assert.strictEqual(Q.spanOf({}), null);
  });

  function withCoverage(spans, type) {
    let s = St.addAccount(St.emptyStore(), { id: "a1", type: type || "bank" }).store;
    spans.forEach(([from, to], i) => {
      s = St.addCoverage(s, { accountId: "a1", claimedFrom: from, claimedTo: to }, { documentId: "d" + i }).store;
    });
    return s;
  }

  t("touching spans merge, so a run of monthly statements is one stretch", () => {
    const s = withCoverage([["2026-01-01", "2026-01-31"], ["2026-02-01", "2026-02-28"], ["2026-03-01", "2026-03-31"]]);
    assert.deepStrictEqual(Q.coveredSpansOf(s, "a1"), [{ from: "2026-01-01", to: "2026-03-31" }]);
    assert.deepStrictEqual(Q.coverageGaps(s, "a1", "2026-01-01", "2026-03-31"), []);
  });

  t("a missing month shows as a gap, named by its dates", () => {
    const s = withCoverage([["2026-01-01", "2026-01-31"], ["2026-03-01", "2026-03-31"]]);
    assert.deepStrictEqual(Q.coverageGaps(s, "a1", "2026-01-01", "2026-03-31"), [{ from: "2026-02-01", to: "2026-02-28" }]);
  });

  t("an account with no coverage records at all gives null, which is not the same as covered", () => {
    const s = St.addAccount(St.emptyStore(), { id: "a1", type: "bank" }).store;
    assert.strictEqual(Q.coverageGaps(s, "a1", "2026-01-01", "2026-01-31"), null);
    assert.strictEqual(Q.coverageKnownFor(s, "a1"), false);
  });

  /* ---------------- the real card case ---------------- */

  t("a card balance is refused for the week after its last statement", () => {
    // Scapia bills 25th to 24th. The statement closing 24 Aug is real; 25-31 Aug
    // is covered by nothing, so the 31 Aug balance cannot be stated even though
    // there are no rows in that week.
    let s = St.addAccount(St.emptyStore(), { id: "card1", type: "creditCard" }).store;
    s = St.addCoverage(s, { accountId: "card1", claimedFrom: "2026-07-25", claimedTo: "2026-08-24" }, doc("aug")).store;
    s = St.addPosition(s, { accountId: "card1", asOf: "2026-08-24", value: 72101.28 }, doc("aug")).store;

    const b = Q.balanceOn(s, "card1", "2026-08-31");
    // The reading is real and is returned; what is refused is calling it the
    // balance ON the 31st. The date, the age and the uncovered week come with it.
    assert.strictEqual(b.value, 72101.28);
    assert.strictEqual(b.asOf, "2026-08-24");
    assert.strictEqual(b.complete, false);
    assert.deepStrictEqual(b.uncovered, [{ from: "2026-08-25", to: "2026-08-31" }]);
    assert.ok(b.note.includes("as at 2026-08-24"), b.note);
    assert.ok(b.note.includes("not established"));
    assert.strictEqual(b.ageDays, 7);
    assert.strictEqual(b.coverageKnown, true);
    // ...and on the statement's own closing day it answers normally.
    assert.strictEqual(Q.balanceOn(s, "card1", "2026-08-24").value, 72101.28);
  });

  t("once the next statement arrives the same question is answered", () => {
    let s = St.addAccount(St.emptyStore(), { id: "card1", type: "creditCard" }).store;
    s = St.addCoverage(s, { accountId: "card1", claimedFrom: "2026-07-25", claimedTo: "2026-08-24" }, doc("aug")).store;
    s = St.addPosition(s, { accountId: "card1", asOf: "2026-08-24", value: 72101.28 }, doc("aug")).store;
    s = St.addCoverage(s, { accountId: "card1", claimedFrom: "2026-08-25", claimedTo: "2026-09-24" }, doc("sep")).store;
    s = St.addEvents(s, [{ accountId: "card1", date: "2026-08-28", amount: 2000, direction: "out", counterparty: "Shop" }], doc("sep")).store;
    const b = Q.balanceOn(s, "card1", "2026-08-31");
    assert.strictEqual(b.value, 74101.28);
    assert.strictEqual(b.ageDays, 0);
    assert.strictEqual(b.complete, true);
    assert.strictEqual(b.uncovered, undefined);
  });

  t("an account the app knows no coverage for is answered as before, and says so", () => {
    let s = St.addAccount(St.emptyStore(), { id: "b1", type: "bank" }).store;
    s = St.addPosition(s, { accountId: "b1", asOf: "2026-08-31", value: 1000 }, doc("x")).store;
    const b = Q.balanceOn(s, "b1", "2026-09-30");
    assert.strictEqual(b.value, 1000);
    assert.strictEqual(b.coverageKnown, false);
  });

  /* ---------------- staleness ---------------- */

  t("a reading older than the date asked reports its own date and its age", () => {
    let s = St.addAccount(St.emptyStore(), { id: "z1", type: "demat" }).store;
    s = St.addPosition(s, { accountId: "z1", asOf: "2026-09-02", value: 22487928.49 }, doc("snap")).store;
    const b = Q.balanceOn(s, "z1", "2026-09-30");
    assert.strictEqual(b.value, 22487928.49);
    assert.strictEqual(b.asOf, "2026-09-02");
    assert.strictEqual(b.asked, "2026-09-30");
    assert.strictEqual(b.ageDays, 28);
  });

  t("net worth names the oldest reading it leaned on and every account not current", () => {
    // The real spread: bank current to 30 Sep, two holdings read 28 Aug and 2 Sep.
    let s = St.addAccount(St.emptyStore(), { id: "sc", type: "bank" }).store;
    s = St.addAccount(s, { id: "kneo", type: "demat" }).store;
    s = St.addAccount(s, { id: "zer", type: "demat" }).store;
    s = St.addPosition(s, { accountId: "sc", asOf: "2026-09-30", value: 134180.51 }, doc("sc")).store;
    s = St.addPosition(s, { accountId: "kneo", asOf: "2026-08-28", value: 5928274.75 }, doc("k")).store;
    s = St.addPosition(s, { accountId: "zer", asOf: "2026-09-02", value: 22487928.49 }, doc("z")).store;

    const n = Q.netWorthOn(s, "2026-09-30");
    assert.strictEqual(Math.round(n.value * 100) / 100, 28550383.75);
    assert.strictEqual(n.oldestAsOf, "2026-08-28");
    assert.strictEqual(n.oldestAgeDays, 33);
    assert.deepStrictEqual(n.notCurrent.map((x) => x.accountId).sort(), ["kneo", "zer"]);
    assert.strictEqual(n.notCurrent.find((x) => x.accountId === "zer").ageDays, 28);
    // The bank is current, so it is not listed.
    assert.ok(!n.notCurrent.some((x) => x.accountId === "sc"));
  });

  /* ---------------- months ---------------- */

  t("a month is the calendar, worked out and not stored", () => {
    assert.strictEqual(Q.monthOf("2026-03-28"), "2026-03");
    assert.strictEqual(Q.monthOf("not a day"), null);
    assert.deepStrictEqual(Q.monthRange("2026-02"), { from: "2026-02-01", to: "2026-02-28" });
    assert.deepStrictEqual(Q.monthRange("2024-02"), { from: "2024-02-01", to: "2024-02-29" });
    assert.strictEqual(Q.monthRange("2026-13"), null);
    assert.deepStrictEqual(Q.monthsBetween("2026-11", "2027-02"), ["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  t("how much of a month is covered: covered, partial, none, or unknown", () => {
    const s = withCoverage([["2026-01-25", "2026-02-24"], ["2026-02-25", "2026-03-24"]]);
    assert.strictEqual(Q.coverageOfMonth(s, "a1", "2026-02"), "covered");
    assert.strictEqual(Q.coverageOfMonth(s, "a1", "2026-01"), "partial");
    assert.strictEqual(Q.coverageOfMonth(s, "a1", "2026-03"), "partial");
    assert.strictEqual(Q.coverageOfMonth(s, "a1", "2026-04"), "none");
    assert.strictEqual(Q.coverageOfMonth(St.emptyStore(), "nope", "2026-01"), "unknown");
  });

  t("byMonth gives what moved, the month-end balance, and whether the month is covered", () => {
    let s = St.addAccount(St.emptyStore(), { id: "b1", type: "bank" }).store;
    s = St.addCoverage(s, { accountId: "b1", claimedFrom: "2026-01-01", claimedTo: "2026-02-28" }, doc("d1")).store;
    s = St.addPosition(s, { accountId: "b1", asOf: "2025-12-31", value: 1000 }, doc("d1")).store;
    s = St.addEvents(s, [
      { accountId: "b1", date: "2026-01-10", amount: 500, direction: "in", classification: { category: "Income", subCategory: "Interest" } },
      { accountId: "b1", date: "2026-01-20", amount: 200, direction: "out", counterparty: "Shop" },
    ], doc("d1")).store;

    const rows = Q.byMonth(s, "b1", { from: "2026-01-01", to: "2026-03-31" });
    assert.deepStrictEqual(rows.map((r) => r.month), ["2026-01", "2026-02", "2026-03"]);

    const jan = rows[0];
    assert.strictEqual(jan.inward, 500);
    assert.strictEqual(jan.outward, 200);
    assert.strictEqual(jan.interest, 500);
    assert.strictEqual(jan.closing, 1300);
    assert.strictEqual(jan.coverage, "covered");

    // February: covered, no rows. A real quiet month, and the balance carries over.
    assert.strictEqual(rows[1].count, 0);
    assert.strictEqual(rows[1].coverage, "covered");
    assert.strictEqual(rows[1].closing, 1300);

    // March: no statement. The zero means nothing, and no balance is stated.
    assert.strictEqual(rows[2].count, 0);
    assert.strictEqual(rows[2].coverage, "none");
    // Rolled as far as the coverage runs — 28 February — not back to the reading.
    assert.strictEqual(rows[2].closing, 1300);
    assert.strictEqual(rows[2].closingAsOf, "2026-02-28");
    assert.ok(rows[2].closingNote.includes("not established"));
  });

  /* ---------------- the seventh identity ---------------- */

  t("the instrument readings add up to the account total the statement printed", () => {
    let s = St.addAccount(St.emptyStore(), { id: "k", type: "demat" }).store;
    const vals = [853680, 2074594.75, 3000000];
    vals.forEach((v, i) => {
      s = St.addInstrument(s, { id: "i" + i, name: "Scrip " + i }).store;
      const hid = St.addHolding(s, { accountId: "k", instrumentId: "i" + i }).added[0].id;
      s = St.addHolding(s, { accountId: "k", instrumentId: "i" + i }).store;
      s = St.addPosition(s, { accountId: "k", holdingId: hid, asOf: "2026-08-28", value: v, units: 10 }, doc("snap")).store;
    });
    s = St.addPosition(s, { accountId: "k", asOf: "2026-08-28", value: 5928274.75 }, doc("snap")).store;

    const r = R.reconcileHoldings(s, "k", "2026-08-28");
    assert.strictEqual(r.ran, true);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.lines, 3);
    assert.strictEqual(r.difference, 0);
  });

  t("a line the reader missed is caught, with the difference named", () => {
    let s = St.addAccount(St.emptyStore(), { id: "k", type: "demat" }).store;
    s = St.addInstrument(s, { id: "i1", name: "Scrip" }).store;
    const hid = St.addHolding(s, { accountId: "k", instrumentId: "i1" }).added[0].id;
    s = St.addHolding(s, { accountId: "k", instrumentId: "i1" }).store;
    s = St.addPosition(s, { accountId: "k", holdingId: hid, asOf: "2026-08-28", value: 1000, units: 1 }, doc("snap")).store;
    s = St.addPosition(s, { accountId: "k", asOf: "2026-08-28", value: 1500 }, doc("snap")).store;
    const r = R.reconcileHoldings(s, "k", "2026-08-28");
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.difference, 500);
    assert.ok(r.reason.includes("the statement prints 1500"));
  });

  t("a balance is rolled as far as the coverage reaches, then stops and says so", () => {
    let s = St.addAccount(St.emptyStore(), { id: "b1", type: "bank" }).store;
    s = St.addCoverage(s, { accountId: "b1", claimedFrom: "2026-01-01", claimedTo: "2026-02-28" }, doc("d1")).store;
    s = St.addPosition(s, { accountId: "b1", asOf: "2025-12-31", value: 1000 }, doc("d1")).store;
    s = St.addEvents(s, [
      { accountId: "b1", date: "2026-01-10", amount: 500, direction: "in", counterparty: "a" },
      { accountId: "b1", date: "2026-02-10", amount: 100, direction: "out", counterparty: "b" },
    ], doc("d1")).store;
    const b = Q.balanceOn(s, "b1", "2026-04-30");
    assert.strictEqual(b.value, 1400);            // both covered movements applied
    assert.strictEqual(b.asOf, "2026-02-28");     // dated where the coverage ends
    assert.strictEqual(b.eventsApplied, 2);
    assert.strictEqual(b.complete, false);
    assert.deepStrictEqual(b.uncovered, [{ from: "2026-03-01", to: "2026-04-30" }]);
  });

  t("with only one side present the check does not run, and says which is missing", () => {
    let s = St.addAccount(St.emptyStore(), { id: "k", type: "demat" }).store;
    s = St.addPosition(s, { accountId: "k", asOf: "2026-08-28", value: 1500 }, doc("snap")).store;
    assert.ok(R.reconcileHoldings(s, "k", "2026-08-28").reason.includes("no instrument readings"));
    assert.ok(R.reconcileHoldings(s, "nope", "2026-08-28").reason.includes("no such account"));
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
