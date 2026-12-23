/** Backlog 594 part 2 (24 Nov 2026): the "biggest financial leaks" bundle counts Flexible spend (Control), not the old sub category "Variable".
 *  controlOf and buildFinancialLeaksBundle are lifted out of App.jsx; controlFor is the real one. Run: node src/financialLeaks.test.cjs */
(async () => {
  const assert = require("assert"), fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "App.jsx"), "utf8");
  const grab = (name) => { const i = src.indexOf("function " + name + "("); assert.ok(i >= 0, name); let d = 0, j = src.indexOf("{", i); for (; j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}" && --d === 0) break; } return src.slice(i, j + 1); };
  const { controlFor } = await import("./inference/libraryNecessity.js");
  const code = ["controlOf", "buildFinancialLeaksBundle"].map(grab).join("\n");
  const { buildFinancialLeaksBundle } = new Function("controlFor", "effectiveNecessityOf", "resolveMerchant", code + "\nreturn { buildFinancialLeaksBundle };")(controlFor, (t) => t.necessity || null, (m) => m);
  const row = (merchant, amount, frequencyClass, necessity, extra) => ({ category: "Expense", merchant, amount, direction: "debit", frequencyClass, necessity, subCategory: "Household", ...extra });
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok  :", n); };
  const names = (b) => b.topMerchants.map((m) => m.name);
  t("Flexible rows count: Necessary Irregular, Lifestyle Irregular and Lifestyle Recurring; Committed (Necessary Recurring) and One-Time do not", () => {
    const b = buildFinancialLeaksBundle([row("Grocer", 500, "Irregular", "Necessary"), row("Swiggy", 900, "Irregular", "Lifestyle"), row("Netflix", 700, "Recurring", "Lifestyle"), row("Rent", 30000, "Recurring", "Necessary"), row("Sofa", 20000, "One-Time", "Lifestyle")], {});
    assert.deepStrictEqual(names(b), ["Swiggy", "Netflix", "Grocer"]);
    assert.strictEqual(b.hasData, true);
  });
  t("the old sub category value \"Variable\" no longer decides anything", () => {
    assert.strictEqual(buildFinancialLeaksBundle([row("Old", 900, "Recurring", "Necessary", { subCategory: "Variable" })], {}).hasData, false);
  });
  t("totals add per merchant, refunds subtract, and a merchant that nets to zero or less is left out", () => {
    const b = buildFinancialLeaksBundle([row("Zomato", 400, "Irregular", "Lifestyle"), row("Zomato", 600, "Irregular", "Lifestyle"), row("Zomato", 100, "Irregular", "Lifestyle", { direction: "credit" }), row("Refunded", 300, "Irregular", "Lifestyle"), row("Refunded", 300, "Irregular", "Lifestyle", { direction: "credit" })], {});
    assert.deepStrictEqual(b.topMerchants, [{ name: "Zomato", total: 900, transactionCount: 3 }]);
  });
  t("with no necessity yet, a stored Flexible control is used; without one the row is left out", () => {
    assert.deepStrictEqual(names(buildFinancialLeaksBundle([row("Mystery", 800, "Irregular", null, { control: "Flexible" }), row("Unknown", 900, "Irregular", null)], {})), ["Mystery"]);
  });
  t("income and other categories are ignored; no rows gives hasData false", () => {
    assert.strictEqual(buildFinancialLeaksBundle([row("Salary", 9e4, "Irregular", "Lifestyle", { category: "Income" })], {}).hasData, false);
    assert.strictEqual(buildFinancialLeaksBundle([], {}).hasData, false);
  });
  console.log("\n" + pass + " passed");
})();
