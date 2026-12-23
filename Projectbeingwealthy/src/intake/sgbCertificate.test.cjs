/** V5.7 step 6 (backlog 651): what the gold bond certificate reader's answer becomes. Run: node src/intake/sgbCertificate.test.cjs */
(async () => {
  const assert = require("assert");
  const R = await import("./sgbCertificate.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const full = { series: "SGB 2023-24 Series II", isin: "IN0020230101", units: 20, unit: "Grams", issuePricePerUnit: 5923, issueDate: "2023-09-11", maturityDate: "2031-09-11", ratePercent: 2.5, issuer: "Reserve Bank of India", currency: "INR", evidence: "Certificate of holding" };

  t("a full certificate fills units, issue price and the bond's own terms, and never works out a value", () => {
    const f = R.sgbCertificateFields(full);
    assert.strictEqual(f.assetSubtype, "GoldBond"); assert.strictEqual(f.institution, "SGB 2023-24 Series II");
    assert.strictEqual(f.units, 20); assert.strictEqual(f.unitOfMeasure, "grams"); assert.strictEqual(f.costPerUnit, 5923);
    assert.strictEqual(f.investedValue, null); assert.strictEqual(f.currentValue, null); assert.strictEqual(f.currentPerUnit, null); assert.strictEqual(f.asOfDate, null);
    assert.deepStrictEqual(f.bond, { series: "SGB 2023-24 Series II", isin: "IN0020230101", issueDate: "2023-09-11", maturityDate: "2031-09-11", ratePercent: 2.5 });
  });
  t("the note always says the certificate gives no value today, and that no rate is looked up", () => {
    const f = R.sgbCertificateFields(full); assert.ok(/gold rate per gram/.test(f.note) && /does not look one up/.test(f.note), f.note);
  });
  t("a thin certificate (holder, grams, series only) returns the rest as null and names what is missing", () => {
    const f = R.sgbCertificateFields({ series: "SGB 2020-21 Series IV", units: 10, unit: "gm", evidence: "x" });
    assert.strictEqual(f.costPerUnit, null); assert.deepStrictEqual(f.bond, { series: "SGB 2020-21 Series IV", isin: null, issueDate: null, maturityDate: null, ratePercent: null });
    assert.ok(/issue price was not printed/.test(f.note), f.note); assert.ok(!/grams was not printed/.test(f.note));
  });
  t("no grams printed: units stay null, no unit is invented, and the note asks for them", () => {
    const f = R.sgbCertificateFields({ ...full, units: null, unit: null }); assert.strictEqual(f.units, null); assert.strictEqual(f.unitOfMeasure, null); assert.ok(/grams was not printed/.test(f.note));
  });
  t("a printed value per gram with its date is taken, dated that day", () => {
    const f = R.sgbCertificateFields({ ...full, valuePerUnit: 6100, valueAsOf: "2024-03-31" });
    assert.strictEqual(f.currentPerUnit, 6100); assert.strictEqual(f.asOfDate, "2024-03-31"); assert.ok(!/gold rate per gram/.test(f.note || ""));
  });
  t("a value per gram with no date is not entered (it would be dated today), and the note says so", () => {
    const f = R.sgbCertificateFields({ ...full, valuePerUnit: 6100, valueAsOf: null });
    assert.strictEqual(f.currentPerUnit, null); assert.strictEqual(f.asOfDate, null); assert.ok(/without a date/.test(f.note), f.note);
  });
  t("a badly shaped date is not taken", () => {
    const f = R.sgbCertificateFields({ ...full, issueDate: "11/09/2023", maturityDate: "Sept 2031" }); assert.strictEqual(f.bond.issueDate, null); assert.strictEqual(f.bond.maturityDate, null);
  });
  t("negative or non-numeric figures are ignored", () => {
    const f = R.sgbCertificateFields({ ...full, units: -5, issuePricePerUnit: "5923" }); assert.strictEqual(f.units, null); assert.strictEqual(f.costPerUnit, null);
  });
  t("a certificate in another currency enters no amount and says so", () => {
    const f = R.sgbCertificateFields({ ...full, currency: "USD", valuePerUnit: 70, valueAsOf: "2024-03-31" });
    assert.strictEqual(f.costPerUnit, null); assert.strictEqual(f.currentPerUnit, null); assert.ok(/USD/.test(f.note), f.note);
  });
  t("a rupee symbol or Rs counts as rupees", () => { for (const c of ["₹", "Rs.", "rupees", "INR", null]) assert.strictEqual(R.sgbCertificateFields({ ...full, currency: c }).costPerUnit, 5923, String(c)); });
  t("with only an issuer printed, the issuer names the account", () => { assert.strictEqual(R.sgbCertificateFields({ issuer: "Reserve Bank of India", units: 5 }).institution, "Reserve Bank of India"); });
  t("nothing at all does not throw", () => { const f = R.sgbCertificateFields(null); assert.strictEqual(f.assetSubtype, "GoldBond"); assert.strictEqual(f.institution, null); assert.strictEqual(f.units, null); });
  t("the prompt says to read only what is printed and not to return names or account numbers; the schema needs only the evidence line", () => {
    assert.ok(/read only what is printed/i.test(R.SGB_CERTIFICATE_PROMPT)); assert.ok(/Do not return the holder's name/.test(R.SGB_CERTIFICATE_PROMPT));
    assert.deepStrictEqual(R.SGB_CERTIFICATE_SCHEMA.required, ["evidence"]);
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
