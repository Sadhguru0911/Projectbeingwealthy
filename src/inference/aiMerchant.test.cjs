(async () => {
  const assert = require("assert");
  const { aiKeyFor, aiNameTier, aiNameUsable, counterpartyOf, AI_MERCHANT_PROMPT } = await import("./aiMerchant.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const L = {
    gplay: "UPI/833939512456/ GOOGLE/PLAYSTORE1. BD@AXISBANK/UTIB0000100/ 10001291013140 /MANDATEEXECUTE/",
    gcloud: "UPI/283392722476/ GOOGLE CLOUD /GOOGLECLOUD@AXISBANK /UTIB0000553/ 10001291013140",
    myntra: "IMPS 625416350346 911111111111 MYNTRA DESIGNS PRIVATE LIMITED HSB 0B235083-493",
    nach: "14884613 NACH CR IW: 20260904MA00010005309 IDFC FIRST BANK LIMI NACH0000000000",
    kumar: "UPI/627023592955/ MR. KUMAR M S/KUMARAMS1990- 1@OKHDFCBANK/IDIB000R52",
    amp: "2601-021639566800 JAGJIT SINGH &AMP; SONS JEWELLERS AXIS BANK SCBLN5 NEFT",
  };
  t("a name found in the line is the key, upper case", () => assert.strictEqual(aiKeyFor("Google Cloud", L.gcloud), "GOOGLE CLOUD"));
  t("Google Play and Google Cloud stay different keys", () => assert.notStrictEqual(aiKeyFor("Google Play", L.gplay.replace("GOOGLE/PLAYSTORE1", "GOOGLE PLAY /PLAYSTORE")), aiKeyFor("Google Cloud", L.gcloud)));
  t("legal suffix is dropped: Private Limited / Pvt Ltd give one key", () => { assert.strictEqual(aiKeyFor("Myntra Designs Private Limited", L.myntra), "MYNTRA DESIGNS"); assert.strictEqual(aiKeyFor("MYNTRA DESIGNS PVT LTD", L.myntra), "MYNTRA DESIGNS"); });
  t("honorific dropped, punctuation ignored", () => assert.strictEqual(aiKeyFor("MR. KUMAR M S", L.kumar), "KUMAR M S"));
  t("MS before a single generic business word is part of the name (M/S): MS ENTERPRISES stays whole, also with a legal suffix", () => { const l = "UPI/638457351000/ MS ENTERPRISES /x@okbank/BOSCH DISHWASHER REPAIR"; assert.strictEqual(aiKeyFor("MS ENTERPRISES", l), "MS ENTERPRISES"); assert.strictEqual(aiKeyFor("MS Enterprises Pvt Ltd", "NEFT MS ENTERPRISES PVT LTD"), "MS ENTERPRISES"); });
  t("MS before a person's name is still a title and is dropped; MR and SHRI too", () => { assert.strictEqual(aiKeyFor("MS ANKITA AGRAWAL", "UPI/1/MS ANKITA AGRAWAL/x"), "ANKITA AGRAWAL"); assert.strictEqual(aiKeyFor("MR VIJAY PRAKASH SINGH", "UPI/1/MR VIJAY PRAKASH SINGH/x"), "VIJAY PRAKASH SINGH"); assert.strictEqual(aiKeyFor("MR ENTERPRISES", "UPI/1/MR ENTERPRISES/x"), "ENTERPRISES"); });
  t("a name that is NOT in the line is rejected (no invented merchants)", () => { assert.strictEqual(aiKeyFor("Rapido", L.kumar), null); assert.strictEqual(aiKeyFor("Google Play", L.gcloud), null); });
  t("words must be consecutive in the line", () => assert.strictEqual(aiKeyFor("Idfc Bank", L.nach), null));
  t("a brand shortened to its parent is rejected when the line prints more", () => assert.strictEqual(aiKeyFor("Google Cloud Platform", L.gcloud), null));
  t("generic words and numbers are not names", () => { assert.strictEqual(aiKeyFor("UPI", L.gcloud), null); assert.strictEqual(aiKeyFor("12345", "UPI 12345"), null); assert.strictEqual(aiKeyFor(null, L.gcloud), null); assert.strictEqual(aiKeyFor("", L.gcloud), null); });
  t("&AMP; in the line does not break matching", () => assert.strictEqual(aiKeyFor("Jagjit Singh Sons", L.amp), "JAGJIT SINGH SONS"));
  t("counterpartyOf accepts only the three values", () => { assert.strictEqual(counterpartyOf("Person"), "person"); assert.strictEqual(counterpartyOf("merchant"), "merchant"); assert.strictEqual(counterpartyOf("bank"), null); assert.strictEqual(counterpartyOf(undefined), null); });
  t("the prompt names the cases that went wrong", () => { const p = AI_MERCHANT_PROMPT.join(" "); ["Google Play", "Google Cloud", "Amazon Prime", "NACH", "never 'Google'"].forEach((w) => assert.ok(p.includes(w) || p.toLowerCase().includes(w.toLowerCase()), w)); });
  // V5.3b.3 slice 5 (backlog 493): incomeKind and displayName. "Recorded reader output" below is what the reader is asked to return, written by hand: no live read has been run.
  const { incomeKindOf, displayNameOf } = await import("./aiMerchant.js");
  t("incomeKindOf accepts dividend, interest and other, in any case; everything else is null", () => {
    assert.strictEqual(incomeKindOf("Dividend"), "dividend"); assert.strictEqual(incomeKindOf(" interest "), "interest"); assert.strictEqual(incomeKindOf("OTHER"), "other");
    assert.strictEqual(incomeKindOf(null), null); assert.strictEqual(incomeKindOf("salary"), null); assert.strictEqual(incomeKindOf(""), null); assert.strictEqual(incomeKindOf(undefined), null);
  });
  t("displayNameOf keeps a name, and drops an empty one, a placeholder, one that is too long, or the key again", () => {
    assert.strictEqual(displayNameOf("  Air India   Express "), "Air India Express");
    assert.strictEqual(displayNameOf(null), null); assert.strictEqual(displayNameOf(""), null); assert.strictEqual(displayNameOf("null"), null); assert.strictEqual(displayNameOf("Unknown"), null);
    assert.strictEqual(displayNameOf("x".repeat(81)), null);
    assert.strictEqual(displayNameOf("Praj", "PRAJ"), null, "the key again is not a name");
    assert.strictEqual(displayNameOf("Praj Industries Limited", "PRAJ"), "Praj Industries Limited");
  });
  t("the prompt asks for both fields, and rule 1 (only printed words) still stands for aiMerchant", () => {
    const p = AI_MERCHANT_PROMPT.join("\n");
    assert.ok(p.includes("incomeKind") && p.includes("displayName"));
    assert.ok(/dividend/.test(p) && /interest/.test(p) && /Air India Express/.test(p));
    assert.ok(p.includes("1. Use only words that appear in that row's description"), "rule 1 is unchanged");
    assert.ok(/never used as aiMerchant/.test(p), "a display name never becomes the key");
  });
  // recorded output: a dividend credit with a short code, an interest credit, a UPI debit (null kind), a short code that the model does not know (null name)
  const recorded = [
    { description: "NACH CR IW: 2026MA0001 PRAJ FNL 2025 26", aiMerchant: "Praj", incomeKind: "dividend", displayName: "Praj Industries Limited" },
    { description: "INT PD 01-04-2026 TO 30-06-2026", aiMerchant: null, incomeKind: "interest", displayName: null },
    { description: "UPI/603748734965/ SWIGGY /SWIGGY@OKSBI /IOBA0000050/ 1/ORDER/", aiMerchant: "Swiggy", incomeKind: null, displayName: null },
    { description: "NACH CR IW: 2026MA0002 ZLL", aiMerchant: "ZLL", incomeKind: "dividend", displayName: "null" },
  ];
  t("recorded reader rows read as expected", () => {
    const got = recorded.map((r) => ({ kind: incomeKindOf(r.incomeKind), shown: displayNameOf(r.displayName, r.aiMerchant ? aiKeyFor(r.aiMerchant, r.description) : null) }));
    assert.deepStrictEqual(got, [{ kind: "dividend", shown: "Praj Industries Limited" }, { kind: "interest", shown: null }, { kind: null, shown: null }, { kind: "dividend", shown: null }]);
  });
  // Backlog 624, step 4: the three-tier check on the AI's name (RULE_MATCH_MODEL.md 27.6).
  t("tier exact: the name is in the line as whole words (what aiKeyFor accepts)", () => assert.strictEqual(aiNameTier("Google Cloud", L.gcloud), "exact"));
  t("tier close: a name stuck to its neighbours (TATAPOWER in TATAPOWERDIV10072026)", () => { const d = "NACH CR IW:\n20260710MA00010008747\nTATAPOWERDIV10072026\nHDFC0054100000918"; assert.strictEqual(aiKeyFor("TATAPOWER", d), null); assert.strictEqual(aiNameTier("TATAPOWER", d), "close"); });
  t("tier close: a name with a space inside a run of text (AMERICAN E in SentIMPS...American E)", () => assert.strictEqual(aiNameTier("American E", "SentIMPS609717444518American E/SCBLX7002/SAMEER GU"), "close"));
  t("tier unverified: a name that is not in the line at all", () => assert.strictEqual(aiNameTier("Blinkit", "UPI/123/RAMESH KUMAR/ramesh@ybl"), "unverified"));
  t("tier unverified: a name that tidies to nothing usable (one generic word, too short, only digits)", () => { assert.strictEqual(aiNameTier("UPI", "UPI/123/RAMESH UPI"), "unverified"); assert.strictEqual(aiNameTier("AB", "AB CD"), "unverified"); assert.strictEqual(aiNameTier("12345", "UPI/12345"), "unverified"); });
  t("tier is null when there is no AI name", () => { assert.strictEqual(aiNameTier(null, "X"), null); assert.strictEqual(aiNameTier("  ", "X"), null); });
  t("an exact name is always exact by aiKeyFor too (the two agree)", () => assert.strictEqual(aiNameTier("Google Cloud", L.gcloud) === "exact", aiKeyFor("Google Cloud", L.gcloud) !== null));
  t("aiNameUsable: exact and close names and a saved aiKey may be the key; an unverified name may not", () => { assert.strictEqual(aiNameUsable({ aiMerchant: "Google Cloud", description: L.gcloud }), true); assert.strictEqual(aiNameUsable({ aiMerchant: "TATAPOWER", description: "NACH TATAPOWERDIV1" }), true); assert.strictEqual(aiNameUsable({ aiMerchant: "Blinkit", description: "UPI/RAMESH" }), false); assert.strictEqual(aiNameUsable({ aiMerchant: "Blinkit", aiKey: "BLINKIT", description: "UPI/RAMESH" }), true); assert.strictEqual(aiNameUsable({ description: "UPI/RAMESH" }), false); });
  console.log(pass + " passed");
})();
