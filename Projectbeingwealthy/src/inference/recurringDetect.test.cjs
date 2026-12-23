/** V5.3c.1: the recurring detector (backlog 479). Run: node src/inference/recurringDetect.test.cjs */
(async () => {
  const assert = require("assert");
  const D = await import("./recurringDetect.js");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const addDays = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
  const everyMonth = (start, count, day) => Array.from({ length: count }, (_, i) => { const d = new Date(Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1 + i, day)); return d.toISOString().slice(0, 10); });
  const stepped = (start, gap, count) => Array.from({ length: count }, (_, i) => addDays(start, gap * i));

  t("a payment on about the same day every month is Monthly, with a day or two of drift", () => {
    const d = D.detectFrequency(["2026-01-05", "2026-02-06", "2026-03-04", "2026-04-05", "2026-05-07", "2026-06-05"]);
    assert.strictEqual(d.frequency, "Monthly"); assert.strictEqual(d.confidence, "High");
  });
  t("every three, six and twelve months", () => {
    assert.strictEqual(D.detectFrequency(stepped("2025-01-10", 91, 4)).frequency, "Quarterly");
    assert.strictEqual(D.detectFrequency(["2025-03-01", "2025-09-02", "2026-03-01"]).frequency, "Semi-Annual");
    assert.strictEqual(D.detectFrequency(["2024-11-12", "2025-11-14", "2026-11-12"]).frequency, "Annual");
  });
  t("not enough history: one payment, two monthly or quarterly ones, none; two a year apart is already Annual", () => {
    assert.strictEqual(D.detectFrequency([]).frequency, D.NOT_ENOUGH); assert.strictEqual(D.detectFrequency(["2026-01-05"]).frequency, D.NOT_ENOUGH);
    assert.strictEqual(D.detectFrequency(["2026-01-05", "2026-02-05"]).frequency, D.NOT_ENOUGH, "two payments a month apart might be anything");
    assert.strictEqual(D.detectFrequency(["2026-01-05", "2026-04-05"]).frequency, D.NOT_ENOUGH);
    assert.strictEqual(D.detectFrequency(["2025-11-12", "2026-11-12"]).frequency, "Annual");
    assert.strictEqual(D.detectFrequency(["2026-01-05", "2026-01-05"]).frequency, D.NOT_ENOUGH, "the same day twice is one day");
  });
  t("a missed month does not end the pattern; two missed in a row among few do not pass", () => {
    assert.strictEqual(D.detectFrequency(["2026-01-05", "2026-02-05", "2026-04-05", "2026-05-05", "2026-06-05"]).frequency, "Monthly");
    assert.strictEqual(D.detectFrequency(["2026-01-05", "2026-02-05", "2026-06-20"]).frequency, "Irregular");
    assert.strictEqual(D.detectFrequency(["2026-01-05", "2026-02-04", "2026-04-05"]).frequency, "Irregular", "one period and one missed payment is not enough to say Monthly");
  });
  t("scattered payments are Irregular", () => {
    assert.strictEqual(D.detectFrequency(["2026-01-03", "2026-01-29", "2026-04-17", "2026-05-02", "2026-09-30"]).frequency, "Irregular");
  });
  t("several a month is an allowance, not a bill, however steady", () => {
    const g = []; for (let m = 0; m < 6; m++) for (const dd of [3, 12, 21, 28]) g.push(everyMonth("2026-01-01", 6, dd)[m]);
    assert.strictEqual(D.detectFrequency(g).frequency, "Irregular");
  });
  t("an unsorted list and rows with a time on the date read the same", () => {
    const a = D.detectFrequency(["2026-03-05", "2026-01-05", "2026-02-05"]), b = D.detectFrequency(["2026-01-05T10:00:00Z", "2026-02-05", "2026-03-05"]);
    assert.strictEqual(a.frequency, "Monthly"); assert.strictEqual(b.frequency, "Monthly");
    assert.strictEqual(D.detectFrequency(null).frequency, D.NOT_ENOUGH);
  });
  t("the person's own answer wins over the dates", () => {
    const d = D.detectFrequency(everyMonth("2026-01-01", 5, 5));
    assert.deepStrictEqual(D.effectiveFrequency(d, { frequency: "Quarterly" }), { frequency: "Quarterly", source: "person" });
    assert.deepStrictEqual(D.effectiveFrequency(d, null), { frequency: "Monthly", source: "detected" });
    assert.deepStrictEqual(D.effectiveFrequency(null, null), { frequency: D.NOT_ENOUGH, source: "detected" });
    assert.ok(D.isRecurringFrequency("Annual") && !D.isRecurringFrequency("Irregular") && !D.isRecurringFrequency(D.NOT_ENOUGH));
  });
  t("the before and after over piles: agree, newly recurring, no longer recurring, changed frequency", () => {
    const rows = (dates, cls, freq) => dates.map((date) => ({ date, frequencyClass: cls, frequency: freq }));
    const r = D.compareWithStored([
      { key: "a", name: "Rent", rows: rows(everyMonth("2026-01-01", 5, 1), "Recurring", "Monthly") },
      { key: "b", name: "Swiggy", rows: rows(["2026-01-03", "2026-01-29", "2026-04-17", "2026-05-02"], "Recurring", "Monthly") },
      { key: "c", name: "Gym", rows: rows(everyMonth("2026-01-01", 4, 9), "Irregular", null) },
      { key: "d", name: "Insurance", rows: rows(stepped("2025-01-10", 91, 4), "Recurring", "Monthly") },
      { key: "e", name: "One-off", rows: rows(["2026-03-01"], "One-Time", null) },
    ]);
    const k = Object.fromEntries(r.list.map((x) => [x.name, x.kind]));
    assert.deepStrictEqual(k, { Rent: "agree", Swiggy: "noLongerRecurring", Gym: "newlyRecurring", Insurance: "changedFrequency", "One-off": "agree" });
    assert.deepStrictEqual([r.piles, r.agree, r.newlyRecurring, r.noLongerRecurring, r.changedFrequency], [5, 2, 1, 1, 1]);
  });

  for (const [n, f] of todo) { await f(); pass++; console.log("ok -", n); }
  console.log(pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
