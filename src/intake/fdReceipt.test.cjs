/** V5.7 step 5 (backlog 651): what the FD receipt reader's answer becomes. Run: node src/intake/fdReceipt.test.cjs */
(async () => {
  const assert = require("assert");
  const R = await import("./fdReceipt.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const receipt = { bank: "Alpha Bank", depositType: "fixed", principal: 100000, ratePercent: 7.1, interestMode: "cumulative", compounding: "quarterly", depositDate: "2025-01-01", maturityDate: "2026-04-01", maturityAmount: 110955, tenure: "15 months", currency: "INR", evidence: "Fixed deposit receipt" };

  t("a full receipt fills the form and says the interest can be worked out", () => {
    const f = R.fdReceiptFields(receipt);
    assert.strictEqual(f.assetSubtype, "FD"); assert.strictEqual(f.institution, "Alpha Bank"); assert.strictEqual(f.asOfDate, "2025-01-01");
    assert.strictEqual(f.investedValue, 100000); assert.strictEqual(f.currentValue, null); assert.strictEqual(f.note, null);
    assert.deepStrictEqual(f.terms, { depositDate: "2025-01-01", maturityDate: "2026-04-01", ratePercent: 7.1, interestMode: "cumulative", compounding: "quarterly", maturityAmount: 110955, principal: 100000, accrues: true });
  });
  t("a missing rate, deposit date or interest mode means the interest is not worked out, and the note names what is missing", () => {
    for (const [k, word] of [["ratePercent", "the rate"], ["depositDate", "the deposit date"], ["interestMode", "paid out or added"]]) {
      const f = R.fdReceiptFields({ ...receipt, [k]: null }); assert.strictEqual(f.terms.accrues, false, k); assert.ok(f.note.includes(word), f.note);
    }
  });
  t("the compounding is not assumed here: not printed stays null", () => { assert.strictEqual(R.fdReceiptFields({ ...receipt, compounding: null }).terms.compounding, null); });
  t("a payout deposit still accrues (its value is its principal)", () => { assert.strictEqual(R.fdReceiptFields({ ...receipt, interestMode: "payout" }).terms.accrues, true); });
  t("a printed balance with a date is taken as the value on that date and is not worked on", () => {
    const f = R.fdReceiptFields({ ...receipt, currentBalance: 104000, balanceAsOf: "2025-09-30" });
    assert.strictEqual(f.asOfDate, "2025-09-30"); assert.strictEqual(f.currentValue, 104000); assert.strictEqual(f.terms.accrues, false);
  });
  t("a recurring deposit enters no figure of its own and asks for a balance", () => {
    const f = R.fdReceiptFields({ ...receipt, depositType: "recurring", principal: null, instalment: 5000, instalments: 24 });
    assert.strictEqual(f.investedValue, null); assert.strictEqual(f.currentValue, null); assert.strictEqual(f.terms.accrues, false); assert.ok(/recurring deposit/.test(f.note));
    const g = R.fdReceiptFields({ ...receipt, depositType: "recurring", principal: null, currentBalance: 61000, balanceAsOf: "2025-10-01" });
    assert.strictEqual(g.currentValue, 61000); assert.strictEqual(g.asOfDate, "2025-10-01");
  });
  t("a deposit in another currency enters no amount and says so", () => {
    const f = R.fdReceiptFields({ ...receipt, currency: "USD" });
    assert.strictEqual(f.investedValue, null); assert.strictEqual(f.currentValue, null); assert.strictEqual(f.terms.maturityAmount, null); assert.strictEqual(f.terms.accrues, false); assert.ok(/USD/.test(f.note));
  });
  t("a currency written as a rupee sign or left out is rupees", () => {
    assert.strictEqual(R.fdReceiptFields({ ...receipt, currency: "₹" }).investedValue, 100000);
    assert.strictEqual(R.fdReceiptFields({ ...receipt, currency: null }).investedValue, 100000);
  });
  t("a date that is not YYYY-MM-DD is dropped, never guessed", () => {
    const f = R.fdReceiptFields({ ...receipt, depositDate: "1 Jan 2025" }); assert.strictEqual(f.terms.depositDate, null); assert.strictEqual(f.asOfDate, null); assert.strictEqual(f.terms.accrues, false);
  });
  t("an empty or missing answer gives a form with nothing filled and no crash", () => {
    const f = R.fdReceiptFields(null); assert.strictEqual(f.investedValue, null); assert.strictEqual(f.terms.accrues, false); assert.strictEqual(f.assetSubtype, "FD");
  });
  t("the prompt asks for what is printed and never to compute, and does not ask for the holder or the deposit number", () => {
    assert.ok(/never compute/i.test(R.FD_RECEIPT_PROMPT)); assert.ok(/Do not return the account holder/.test(R.FD_RECEIPT_PROMPT));
    assert.ok(!("holders" in R.FD_RECEIPT_SCHEMA.properties) && !("depositNumber" in R.FD_RECEIPT_SCHEMA.properties));
  });
  console.log(pass + " checks passed");
})();
