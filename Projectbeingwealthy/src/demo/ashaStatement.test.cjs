// Asha's raw statement (backlog 77, re-cut for the owner story in backlog 808/832). The date is pinned so the history is the same on every run:
// today is 18 Dec 2026, so the latest statement ends 15 Dec 2026 and the 12 months are Jan to Dec 2026.
globalThis.__DEMO_TODAY__ = "2026-12-18";
(async () => {
  const assert = require("assert");
  const { rawBankRows, rawCardRows, rawAshaStatement, ASHA_HISTORY_END, NECESSARY_EVERYDAY, LIFESTYLE_ON_CARD } = await import("./ashaStatement.js");
  const { DEMO_MONTHS, DEMO_HISTORY_END } = await import("./demoDates.js");
  const key = require("./ashaAnswerKey.cjs");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const all = rawAshaStatement(), bank = rawBankRows(), card = rawCardRows();
  t("rows carry raw fields only", () => all.forEach((r) => assert.deepStrictEqual(Object.keys(r).sort(), ["accountId", "amount", "date", "description", "direction", "id"])));
  t("deterministic", () => assert.deepStrictEqual(rawBankRows(), rawBankRows()));
  t("ids unique", () => assert.strictEqual(new Set(all.map((r) => r.id)).size, all.length));
  t("the latest statement ends 3 days before today, and the 12 months end with it", () => { assert.strictEqual(ASHA_HISTORY_END, "2026-12-15"); assert.strictEqual(DEMO_HISTORY_END, "2026-12-15"); assert.deepStrictEqual([DEMO_MONTHS[0], DEMO_MONTHS[11]], ["2026-01", "2026-12"]); });
  t("nothing after the history end, and nothing before the first month", () => all.forEach((r) => { assert(r.date <= ASHA_HISTORY_END, r.date); assert(r.date >= "2026-01-01", r.date); }));
  t("a full month is realistically sized (40-70 bank rows)", () => { const n = bank.filter((r) => r.date.startsWith("2026-11")).length; assert(n >= 40 && n <= 70, n); });
  t("12 months is 500-700 bank rows", () => assert(bank.length >= 500 && bank.length <= 700, bank.length));
  t("fixed bills appear in every month they have fallen due: 12 times for the 1st-15th, 11 for the 18th (mobile)", () => {
    ["SALARY", "SCHOOLBUS", "MAINTENANCE", "HOME LOAN EMI", "NETFLIX", "ZERODHA", "ASHA HELP", "CULT.FIT", "BESCOM", "ACT FIBERNET"].forEach((p) => assert.strictEqual(bank.filter((r) => r.description.includes(p)).length, 12, p));
    assert.strictEqual(bank.filter((r) => r.description.includes("AIRTEL")).length, 11);
  });
  t("the owner story has no rent and no car insurance", () => { assert.strictEqual(bank.filter((r) => /RENT|GENERAL INSURANCE|LOMBARD/.test(r.description)).length, 0); });
  t("school fee twice in the year (May and November), 60,000 each", () => { const f = bank.filter((r) => r.description.includes("SCHOOL FEES")); assert.deepStrictEqual(f.map((r) => r.date), ["2026-05-09", "2026-11-09"]); f.forEach((r) => assert.strictEqual(r.amount, 60000)); });
  t("the bills land on the days of the story", () => {
    const day = (p) => [...new Set(bank.filter((r) => r.description.includes(p)).map((r) => +r.date.slice(8)))];
    assert.deepStrictEqual(day("SALARY"), [1]); assert.deepStrictEqual(day("SCHOOLBUS"), [1]); assert.deepStrictEqual(day("MAINTENANCE"), [3]); assert.deepStrictEqual(day("HOME LOAN EMI"), [5]);
    assert.deepStrictEqual(day("NETFLIX"), [5]); assert.deepStrictEqual(day("ZERODHA"), [7]); assert.deepStrictEqual(day("ASHA HELP"), [8]); assert.deepStrictEqual(day("CULT.FIT"), [10]);
    assert.deepStrictEqual(day("BESCOM"), [12]); assert.deepStrictEqual(day("ACT FIBERNET"), [15]); assert.deepStrictEqual(day("AIRTEL"), [18]);
  });
  t("the amounts of the story: salary 1,10,000, EMI 25,000, SIP 30,000, society 4,500, help 4,000, bus 2,400", () => {
    const amt = (p) => [...new Set(bank.filter((r) => r.description.includes(p)).map((r) => r.amount))];
    assert.deepStrictEqual(amt("SALARY"), [110000]); assert.deepStrictEqual(amt("HOME LOAN EMI"), [25000]); assert.deepStrictEqual(amt("ZERODHA"), [30000]);
    assert.deepStrictEqual(amt("MAINTENANCE"), [4500]); assert.deepStrictEqual(amt("ASHA HELP"), [4000]); assert.deepStrictEqual(amt("SCHOOLBUS"), [2400]);
  });
  t("everyday Necessary spending is the usual month (20,500) in the middle month, and each full month adds up to the usual month plus its wobble", () => {
    const fixed = /SALARY|SCHOOLBUS|MAINTENANCE|EMI|CREDIT CARD|NETFLIX|ZERODHA|ASHA HELP|CULT\.FIT|BESCOM|ACT FIBERNET|AIRTEL|SCHOOL FEES/;
    const totals = DEMO_MONTHS.slice(0, 11).map((m) => bank.filter((r) => r.date.startsWith(m) && !fixed.test(r.description)).reduce((s, r) => s + r.amount, 0));
    const sorted = [...totals].sort((a, b) => a - b);
    assert.strictEqual(sorted[5], NECESSARY_EVERYDAY, JSON.stringify(totals));
    totals.forEach((x) => assert(Math.abs(x - NECESSARY_EVERYDAY) < 4000, x));
  });
  t("the credit card holds the Lifestyle spending (about 6,500 a month) and the bank pays last month's purchases on the 5th", () => {
    const month = (m) => card.filter((r) => r.date.startsWith(m)).reduce((s, r) => s + r.amount, 0);
    assert(Math.abs(month("2026-06") - LIFESTYLE_ON_CARD) < 1500, month("2026-06"));
    const bill = (m) => bank.filter((r) => r.date.startsWith(m) && r.description.includes("CREDIT CARD"))[0].amount;
    assert.strictEqual(bill("2026-07"), month("2026-06"));
  });
  t("answer key resolves the fixed bills", () => ["SALARY", "HOME LOAN EMI", "NETFLIX", "BESCOM"].forEach((p) => assert(key.some(([k]) => bank.find((r) => r.description.includes(p)).description.includes(k)), p)));
  t("card rows run from January to the latest statement day (4 a month; December has reached the 13th)", () => assert.strictEqual(card.length, 11 * 4 + 2));
  console.log("\n" + pass + " passed");
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
