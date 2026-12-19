/** Backlog 594 (23 Nov 2026): the daily estimate on the Cash Flow calendar projection counts Irregular spend only,
 *  as a typical month (median of the last 6 complete months) less what is already spent this month, spread over the days left.
 *  The functions are lifted out of App.jsx so the test runs against the real code. Run: node src/dailyIrregular.test.cjs */
const assert = require("assert");
const fs = require("fs");
const src = fs.readFileSync(require("path").join(__dirname, "App.jsx"), "utf8");
const grab = (name) => { const i = src.indexOf("function " + name + "("); assert.ok(i >= 0, name); let d = 0, j = src.indexOf("{", i); const s = j; for (; j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}" && --d === 0) break; } return src.slice(i, j + 1); };
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const code = ["computeMedianMonthlyIrregular", "computeDailyIrregularEstimate"].map(grab).join("\n");
const { computeMedianMonthlyIrregular, computeDailyIrregularEstimate } = new Function("median", code + "\nreturn { computeMedianMonthlyIrregular, computeDailyIrregularEstimate };")(median);
const row = (date, amount, extra) => ({ category: "Expense", frequencyClass: "Irregular", direction: "debit", date, amount, ...extra });
let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok  :", n); };

const hist = [row("2026-04-10", 10000), row("2026-05-10", 20000), row("2026-06-10", 30000), row("2026-07-10", 40000), row("2026-08-10", 50000), row("2026-09-10", 60000), row("2026-03-10", 900000)];
t("typical month is the median of the last 6 complete months before the viewed month (older months, and the viewed month itself, are left out)", () => {
  assert.strictEqual(computeMedianMonthlyIrregular([...hist, row("2026-10-05", 999999)], 2026, 10), 35000);
});
t("only Irregular rows count: Recurring, One-Time, blank How often, Income and Transfer are ignored", () => {
  const noise = [row("2026-09-11", 5000, { frequencyClass: "Recurring" }), row("2026-09-12", 5000, { frequencyClass: "OneTime" }), row("2026-09-13", 5000, { frequencyClass: undefined }), row("2026-09-14", 5000, { category: "Income" }), row("2026-09-15", 5000, { category: "Transfer" })];
  assert.strictEqual(computeMedianMonthlyIrregular([...hist, ...noise], 2026, 10), 35000);
});
t("a refund on an Irregular row reduces that month", () => {
  assert.strictEqual(computeMedianMonthlyIrregular([row("2026-09-10", 100), row("2026-09-11", 40, { direction: "credit" })], 2026, 10), 60);
});
t("no history gives 0, and so a daily estimate of 0", () => {
  assert.strictEqual(computeMedianMonthlyIrregular([], 2026, 10), 0);
  assert.strictEqual(computeDailyIrregularEstimate([], 2026, 10, "2026-10-10"), 0);
});
t("option 1: typical month less Irregular spend already seen this month, over the days left (31-day month, today the 11th = 20 days left)", () => {
  assert.strictEqual(computeDailyIrregularEstimate(hist, 2026, 10, "2026-10-11"), 35000 / 20);
  assert.strictEqual(computeDailyIrregularEstimate([...hist, row("2026-10-03", 5000), row("2026-10-11", 10000)], 2026, 10, "2026-10-11"), 20000 / 20);
});
t("spend dated after today is not counted as already spent; a Recurring row this month is not Irregular spend", () => {
  assert.strictEqual(computeDailyIrregularEstimate([...hist, row("2026-10-20", 10000), row("2026-10-04", 9000, { frequencyClass: "Recurring" })], 2026, 10, "2026-10-11"), 35000 / 20);
});
t("already spent more than a typical month: nothing more is taken off the remaining days (floored at 0)", () => {
  assert.strictEqual(computeDailyIrregularEstimate([...hist, row("2026-10-02", 80000)], 2026, 10, "2026-10-11"), 0);
});
t("last day of the month: no days left, so 0 (not a divide by zero)", () => {
  assert.strictEqual(computeDailyIrregularEstimate(hist, 2026, 10, "2026-10-31"), 0);
});
console.log("\n" + pass + " passed");
