/** V5.3e step 3: detector v2, report-only (backlog 529, 532, 533, 539). Run: node src/inference/recurringStreams.test.cjs
 *  The dates and amounts are the real piles from the 13 Nov backup that the plan was written around. */
(async () => {
  const assert = require("assert");
  const S = await import("./recurringStreams.js");
  const D = await import("./recurringDetect.js");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const rows = (pairs) => pairs.map(([date, amount]) => ({ date: "2026-" + date, amount }));
  const GOOGLE_PLAY = rows([["01-12", 130], ["01-16", 149], ["02-10", 130], ["02-16", 149], ["03-10", 130], ["03-16", 149], ["04-10", 130], ["04-16", 149], ["05-11", 130], ["05-16", 149], ["06-10", 130], ["06-16", 149], ["07-10", 130], ["07-16", 149], ["08-10", 130], ["08-17", 149], ["09-10", 130], ["09-16", 149]]);
  const CRED = rows([["01-05", 15885], ["01-27", 102297], ["02-06", 4356], ["02-27", 31133], ["03-07", 1366], ["04-06", 613], ["04-27", 39040], ["05-05", 605], ["05-27", 45825], ["06-05", 1397], ["08-04", 555], ["08-27", 8590], ["09-28", 5099]]);
  const AIRTEL = rows([["05-26", 2594], ["07-10", 1179], ["08-10", 1297]]);
  const SBI = rows([["03-27", 81456], ["06-29", 8700], ["07-27", 10319]]);
  const GUDDU = rows([["03-09", 1200], ["04-03", 1800], ["05-04", 900]]);
  const SAIRAM = rows([["01-12", 190], ["02-20", 374], ["05-19", 250], ["06-01", 150], ["06-06", 120], ["06-06", 45], ["07-06", 2010], ["08-01", 149]]);
  const CHRG = rows([["01-05", 5], ["04-07", 5], ["05-06", 5], ["06-05", 5]]);
  const REEJA = rows([["03-23", 200], ["05-10", 200], ["07-04", 200], ["08-21", 200]]);
  const NOZRUL = rows([["05-14", 390], ["06-05", 342], ["06-15", 488], ["06-22", 392], ["08-06", 1265], ["09-14", 544]]);
  const ASOF = "2026-09-30";
  const dates = (r) => r.map((x) => x.date);

  t("a pile that holds two bills is split by amount: Google Play is 130 on the 10th and 149 on the 16th, both Monthly, where v1 said Irregular", () => {
    assert.strictEqual(D.detectFrequency(dates(GOOGLE_PLAY)).frequency, "Irregular");
    const a = S.analysePile({ rows: GOOGLE_PLAY, asOf: ASOF });
    assert.strictEqual(a.split, true); assert.strictEqual(a.frequency, "Monthly");
    assert.deepStrictEqual(a.streams.map((s) => [s.kind, s.count, s.dayOfMonth, s.amountMin, s.amountMax, s.frequency]), [["amount", 9, 10, 130, 130, "Monthly"], ["amount", 9, 16, 149, 149, "Monthly"]]);
    assert.strictEqual(a.other, 0); assert.deepStrictEqual(a.cards.stillExpected, []);
  });
  t("card bills of different sizes are split by day of the month: Cred is the 5th and the 27th, both Monthly, and a missed month does not break either", () => {
    const a = S.analysePile({ rows: CRED, asOf: ASOF });
    assert.strictEqual(a.split, true); assert.strictEqual(a.frequency, "Monthly");
    assert.deepStrictEqual(a.streams.map((s) => [s.kind, s.count, s.dayOfMonth, s.frequency]), [["dayOfMonth", 7, 5, "Monthly"], ["dayOfMonth", 6, 27, "Monthly"]]);
    assert.deepStrictEqual(a.cards.stillExpected, [], "the 5th stream missed a month before, so 57 days since its last payment is not yet overdue");
  });
  t("a late payment is tolerated with three payments, at most Medium: Airtel (26 May, 10 Jul, 10 Aug) and Sbi Cards (27 Mar, 29 Jun, 27 Jul) are Monthly", () => {
    for (const r of [AIRTEL, SBI]) { assert.strictEqual(D.detectFrequency(dates(r)).frequency, "Irregular"); const d = S.detectTolerant(dates(r)); assert.strictEqual(d.frequency, "Monthly"); assert.strictEqual(d.confidence, "Medium"); assert.strictEqual(d.tolerated, true); }
    assert.strictEqual(S.detectTolerant(["2026-05-26", "2026-07-10"]).frequency, D.NOT_ENOUGH, "two payments are never enough");
  });
  t("a bill that keeps to one day may miss up to three periods: bank charges on the 5th with a quarter missing are Monthly; late alone, with no payment in the plain band, is not enough", () => {
    assert.strictEqual(S.detectTolerant(dates(CHRG)).frequency, "Monthly"); assert.strictEqual(S.keepsADay(dates(CHRG)), true);
    assert.strictEqual(S.detectTolerant(dates(REEJA)).frequency, "Irregular", "every seven weeks is not a month");
    assert.strictEqual(S.keepsADay(["2026-01-05", "2026-02-17", "2026-03-26"]), false);
  });
  t("what v1 already reads is left as it is: a clean monthly pile is one whole stream, never split, with no tolerance", () => {
    const a = S.analysePile({ rows: rows([["01-05", 100], ["02-06", 100], ["03-04", 100], ["04-05", 100], ["05-07", 100], ["06-05", 100]]), asOf: "2026-07-01" });
    assert.strictEqual(a.split, false); assert.strictEqual(a.streams.length, 1); assert.strictEqual(a.streams[0].kind, "whole"); assert.strictEqual(a.streams[0].tolerated, false); assert.strictEqual(a.confidence, "High");
  });
  t("a shop is not turned into bills: 126 payments with a few equal amounts, six scattered payments and seven-weekly payments stay Irregular, with no streams", () => {
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const shop = []; for (let i = 0; i < 126; i++) { const day = 1 + Math.floor(rnd() * 210); const d = new Date(Date.UTC(2026, 2, 14 + day)); shop.push({ date: d.toISOString().slice(0, 10), amount: i % 17 === 0 ? 430 : Math.round(60 + rnd() * 900) }); }
    for (const r of [shop, NOZRUL, REEJA]) { const a = S.analysePile({ rows: r, asOf: ASOF }); assert.strictEqual(a.frequency, "Irregular"); assert.ok(a.streams.every((s) => s.frequency === "Irregular" || s.frequency === D.NOT_ENOUGH)); assert.strictEqual(a.cards.isRecurring, null); }
  });
  t("card 532, still expected?: Guddu (Mar, Apr, May, then nothing to 30 Sep) is overdue; the same payee soon after its last payment is not; a pile that has missed before is allowed longer", () => {
    const g = S.analysePile({ rows: GUDDU, asOf: ASOF });
    assert.strictEqual(g.cards.stillExpected.length, 1); assert.strictEqual(g.cards.stillExpected[0].last, "2026-05-04"); assert.strictEqual(g.cards.stillExpected[0].limitDays, 46);
    assert.deepStrictEqual(S.analysePile({ rows: GUDDU, asOf: "2026-06-10" }).cards.stillExpected, []);
    const c = S.analysePile({ rows: CHRG, asOf: "2026-07-20" }); assert.deepStrictEqual(c.cards.stillExpected, [], "it has missed a quarter before: 76 days allowed, 45 passed");
    assert.strictEqual(S.analysePile({ rows: CHRG, asOf: ASOF }).cards.stillExpected.length, 1);
  });
  t("card 533, is this recurring?: a pattern with no library expectation (Sai Ram Condiments) or an Irregular one asks; a Recurring prior, the person's own answer, or an overdue pile (532 comes first) does not", () => {
    const ask = (extra) => S.analysePile({ rows: SAIRAM, asOf: "2026-08-20", ...extra }).cards.isRecurring;
    assert.strictEqual(S.analysePile({ rows: SAIRAM, asOf: "2026-08-20" }).frequency, "Monthly");
    assert.ok(ask({ prior: null }), "no library entry");
    assert.ok(ask({ prior: { frequencyClass: "Irregular", source: "library group: Grocery" } }), "the library expects Irregular");
    assert.ok(ask({ prior: { frequencyClass: null, source: "x" } }), "the library expects nothing");
    assert.strictEqual(ask({ prior: { frequencyClass: "Recurring", frequency: "Monthly", source: "x" } }), null, "expected and seen: nothing to ask");
    assert.strictEqual(ask({ prior: null, declared: true }), null, "declared wins over observed");
    const g = S.analysePile({ rows: GUDDU, asOf: ASOF, prior: null }); assert.strictEqual(g.cards.isRecurring, null); assert.strictEqual(g.cards.stillExpected.length, 1);
    assert.strictEqual(S.analysePile({ rows: NOZRUL, asOf: ASOF, prior: null }).cards.isRecurring, null, "no pattern, no question");
  });
  t("the prior is an input, never a decision: a Recurring prior with too few payments stays Not enough history", () => {
    const a = S.analysePile({ rows: rows([["05-26", 2594], ["07-10", 1179]]), prior: { frequencyClass: "Recurring", frequency: "Monthly", source: "x" }, asOf: ASOF });
    assert.strictEqual(a.frequency, D.NOT_ENOUGH); assert.strictEqual(a.cards.isRecurring, null);
  });
  t("539: a Transfer on a credit card account is never a second payment; a Transfer on a bank account, and spending on a card, are", () => {
    const cards = new Set(["card1"]);
    assert.strictEqual(S.isCardSideTransfer({ category: "Transfer", accountId: "card1" }, cards), true);
    assert.strictEqual(S.isCardSideTransfer({ category: "Transfer", accountId: "bank1" }, cards), false);
    assert.strictEqual(S.isCardSideTransfer({ category: "Expense", accountId: "card1" }, cards), false);
    assert.strictEqual(S.isCardSideTransfer(null, cards), false);
    assert.strictEqual(S.isCardSideTransfer({ category: "Transfer", accountId: "card1" }, null), false);
  });
  t("bad rows are ignored and an empty pile is Not enough history", () => {
    assert.strictEqual(S.analysePile({ rows: [] }).frequency, D.NOT_ENOUGH);
    assert.strictEqual(S.analysePile({ rows: [{ date: "nope", amount: 5 }, null, { date: "2026-01-05", amount: "x" }] }).frequency, D.NOT_ENOUGH);
  });

  for (const [n, f] of todo) { await f(); pass++; console.log("ok -", n); }
  console.log("recurringStreams.test.cjs: " + pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
