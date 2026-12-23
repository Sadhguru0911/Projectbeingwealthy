// Tests for library v4 (sign, confidence), counterparty-only matching, and the remark as a second opinion (backlog 339).
// findLibraryEntry is the REAL one from App.jsx (via the golden harness). Run: node src/inference/remarkOpinion.test.cjs
(async () => {
  const assert = require("assert");
  const { callEngine } = require("../../golden/load-engine.cjs");
  const { remarkOpinion, lookupWithRemark, hintsFromOpinion, refundOf, hintsFromRefund } = await import("./remarkOpinion.js");
  const { MERCHANT_LIBRARY_V4: LIB } = await import("./merchantLibrary.v4.js");
  const cache = {}; const find = (...a) => { const k = JSON.stringify(a); return k in cache ? cache[k] : (cache[k] = callEngine("findLibraryEntry", a)); };
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  t("the library comes from the CSV: every row has High, Medium or Low, and every row but the four identity-only overrides has a sign", () => {
    LIB.filter((e) => e.merchantType !== "Payment Aggregator" && e.merchantType !== "Financial Institution").forEach((e) => { assert(["High", "Medium", "Low"].includes(e.classificationConfidence), e.merchant); assert(["debit", "credit"].includes(e.sign), e.merchant + " has no sign"); });
    const overrides = LIB.filter((e) => e.category === null); assert.deepStrictEqual(overrides.map((e) => e.merchant).sort(), ["Fi Money / EpiFi", "Jupiter Money", "PhonePe", "Razorpay"]);
  });
  t("patterns that lose their digits or are very short are a known list: a new one must be added here on purpose (A2B once matched any 'A' followed by 'B')", () => {
    const norm = (s) => (s || "").toUpperCase().replace(/[0-9]/g, " ").replace(/[^A-Z& ]/g, " ").replace(/\s+/g, " ").trim();
    const risky = new Set(); LIB.forEach((e) => e.patterns.forEach((p) => { const n = norm(p), toks = n.split(" ").filter(Boolean); if (n.replace(/ /g, "").length < 3 || (toks.length > 1 && toks.every((x) => x.length <= 2)) || (/\d/.test(p) && n !== p.toUpperCase())) risky.add(p); }));
    assert.deepStrictEqual([...risky].sort(), ["1MG", "3RD WAVE", "5PAISA", "5PAISA CAPITAL", "BOX8", "LU Lu", "MICROSOFT 365", "ONE 97 COMMUNICATIONS", "ONE97", "PW", "TATA 1MG", "VI", "ZEE5"]);
  });
  t("sign: a debit-only merchant does not match a credit, and still matches a debit or no direction", () => {
    assert.strictEqual(find("SWIGGY", "credit"), null);
    assert.strictEqual(find("SWIGGY", "debit").merchant, "Swiggy (food delivery)");
    assert.strictEqual(find("SWIGGY").merchant, "Swiggy (food delivery)");
  });
  t("Low confidence is never offered as the answer; it is only used when asked for (the remark's second opinion)", () => {
    assert.strictEqual(find("UNCLE DELIVERY", "debit"), null);
    assert.strictEqual(find("UNCLE DELIVERY", "debit", true).merchant, "Uncle Delivery");
  });
  t("Google Play and Google Cloud now settle on the counterparty alone; a bare 'GOOGLE' does not", () => {
    assert.strictEqual(find("GOOGLE PLAY", "debit").group, "Subscription");
    assert.strictEqual(find("GOOGLE CLOUD", "debit").group, "Subscription");
    assert.strictEqual(find("GOOGLE", "debit"), null);
  });
  const line = (payee, remark) => "UPI/602654330024/ " + payee + "/X@RAPL /RATN000RAPL/ 2541109900110151/" + remark + "/ 602654330024/";
  t("Audible: the payee is Amazon, the remark says AUDIBLE: a conflict, no library answer, both shown", () => {
    const r = lookupWithRemark(find, { name: "AMAZON INDIA", description: line("AMAZON INDIA", "AUDIBLE RECURRING CHARGE"), direction: "debit" });
    assert.strictEqual(r.lib, null); assert.strictEqual(r.opinion.kind, "conflict");
    const h = hintsFromOpinion(r.opinion); assert.strictEqual(h.counterpartyHint.merchant, "Amazon (general shopping)"); assert.strictEqual(h.counterpartyHint.remarkMerchant, "Audible"); assert.strictEqual(h.remarkHint.group, "Subscription");
  });
  t("Mygate paid via CRED: the remark only names a payment route, so Mygate settles", () => {
    const r = lookupWithRemark(find, { name: "VIVISH TECHNOLOGIES PRIVATE LIMITED", description: line("VIVISH TECHNOLOGIES PRIVATE LIMITED", "PAID VIA CRED"), direction: "debit" });
    assert.strictEqual(r.lib.merchant, "Mygate"); assert.strictEqual(r.opinion, null);
  });
  t("a driver paid with 'RAPIDO COMMUNITE': the payee is unknown, the remark suggests Rapido; nothing is settled", () => {
    const r = lookupWithRemark(find, { name: "RAJESH ROUT", description: line("RAJESH ROUT", "RAPIDO COMMUNITE"), direction: "debit" });
    assert.strictEqual(r.lib, null); assert.strictEqual(r.opinion.kind, "suggest"); assert.strictEqual(r.opinion.entry.merchant, "Rapido"); assert.strictEqual(hintsFromOpinion(r.opinion).remarkHint.group, "Transport");
  });
  t("a Low remark match is a suggestion too: 'UNCLE DELIVERY COMMUNITE'", () => {
    const r = lookupWithRemark(find, { name: "SRIMURUGAN L", description: line("SRIMURUGAN L", "UNCLE DELIVERY COMMUNITE"), direction: "debit" });
    assert.strictEqual(r.opinion.kind, "suggest"); assert.strictEqual(r.opinion.entry.merchant, "Uncle Delivery");
  });
  t("payee and remark agree, or there is no remark: no opinion, the library answer stands", () => {
    assert.strictEqual(lookupWithRemark(find, { name: "SWIGGY", description: line("SWIGGY", "SWIGGY ORDER"), direction: "debit" }).opinion, null);
    const r = lookupWithRemark(find, { name: "SWIGGY", description: "SWIGGY LIMITED", direction: "debit" }); assert.strictEqual(r.lib.merchant, "Swiggy (food delivery)"); assert.strictEqual(r.opinion, null);
  });
  t("a payee that is a person, with a remark that matches nothing, gives no opinion", () => {
    assert.strictEqual(lookupWithRemark(find, { name: "ASHA K", description: line("ASHA K", "BIRTHDAY GIFT"), direction: "debit" }).opinion, null);
  });
  t("refund: a credit from an expense merchant is not settled and carries the merchant, so a card can ask (backlog 340)", () => {
    const r = lookupWithRemark(find, { name: "AMAZON INDIA", description: "UPI/1/ AMAZON INDIA/X@RAPL /R/ 1/REFUND/ 1/", direction: "credit" });
    assert.strictEqual(r.lib, null); assert.strictEqual(r.refund.merchant, "Amazon (general shopping)"); assert.strictEqual(hintsFromRefund(r.refund).refundHint.merchant, "Amazon (general shopping)");
  });
  t("refund: not for a debit, not for a credit at a merchant that takes credits (salary, redemption), not for an unknown payee", () => {
    assert.strictEqual(lookupWithRemark(find, { name: "AMAZON INDIA", description: "AMAZON INDIA", direction: "debit" }).refund, null);
    assert.strictEqual(refundOf(find, { name: "ASHA K", direction: "credit" }), null);
    assert.deepStrictEqual(hintsFromRefund(null), {});
  });
  t("remarkOpinion is pure: no remark, or no finder, gives null", () => {
    assert.strictEqual(remarkOpinion({ remark: null, direction: "debit", lib: null, find }), null);
    assert.strictEqual(remarkOpinion({ remark: "AUDIBLE", direction: "debit", lib: null, find: null }), null);
  });
  console.log(pass + " passed");
})();
