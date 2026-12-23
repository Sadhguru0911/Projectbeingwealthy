/** Run: node src/insurance/fundLink.test.cjs */
(async () => {
  const assert = require("assert");
  const F = await import("./fundLink.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const pol = (extra) => ({ id: "p1", type: "insurance", institution: "Tata AIA Life Insurance Company Limited", nickname: "Whole life", policy: { fields: { policyNumber: { value: "U123456789" } }, ...extra } });
  const fund = (extra) => ({ id: "f1", type: "mutualFund", institution: "Tata AIA Life Insurance", nickname: "Tata AIA Life Insurance", ...extra });
  const snaps = [{ accountId: "f1", asOfDate: "2026-06-30", totalCurrentValue: 100 }, { accountId: "f1", asOfDate: "2026-09-03", totalCurrentValue: 2233088.27 }];

  t("insurer names: company words do not matter; two or more shared words fit; a different business with one shared word does not", () => {
    assert.ok(F.sameInsurer("Tata AIA Life Insurance Company Limited", "Tata AIA Life Insurance"));
    assert.ok(F.sameInsurer("HDFC Life Insurance Company Ltd", "HDFC Life"));
    assert.ok(!F.sameInsurer("HDFC Bank", "HDFC Life Insurance"));
    assert.ok(!F.sameInsurer("", "Tata AIA"));
  });
  t("the person's own case: a fund account with no number, one insurer match, so it is suggested with the latest statement", () => {
    const r = F.fundLinkOf(pol(), [pol(), fund()], snaps);
    assert.strictEqual(r.state, "suggest"); assert.strictEqual(r.account.id, "f1"); assert.strictEqual(r.latest.totalCurrentValue, 2233088.27);
  });
  t("the same number on the fund account links with nothing asked, even when the insurer name differs", () => {
    const f = fund({ institution: "TATA AIA", identifiers: { policyNumber: "XXXXXX6789" } });
    const r = F.fundLinkOf(pol(), [pol(), f], snaps);
    assert.strictEqual(r.state, "linked"); assert.strictEqual(r.by, "number");
  });
  t("a fund account holding another policy's number is never offered", () => {
    const f = fund({ identifiers: { policyNumber: "U999999999" } });
    assert.strictEqual(F.fundLinkOf(pol(), [pol(), f], snaps).state, "none");
  });
  t("two candidates at the same insurer: no guess; no policy number on the policy: nothing", () => {
    assert.strictEqual(F.fundLinkOf(pol(), [pol(), fund(), fund({ id: "f2" })], snaps).state, "none");
    assert.strictEqual(F.fundLinkOf({ ...pol(), policy: { fields: {} } }, [fund()], snaps).state, "none");
  });
  t("yes puts the number on the fund account and the link shows as made by the person; unlink takes it away and the account is not offered again", () => {
    const accts = [pol(), fund({ identifiers: { pan: "ABCDE1234F" } })];
    const a2 = F.confirmLink(accts, "p1", "f1");
    assert.strictEqual(a2[1].identifiers.policyNumber, "U123456789"); assert.strictEqual(a2[1].identifiers.pan, "ABCDE1234F");
    const r = F.fundLinkOf(a2[0], a2, snaps); assert.strictEqual(r.state, "linked"); assert.strictEqual(r.by, "you");
    const a3 = F.unlink(a2, "p1");
    assert.strictEqual(a3[1].identifiers.policyNumber, undefined); assert.strictEqual(a3[1].identifiers.pan, "ABCDE1234F"); assert.strictEqual(a3[0].policy.fundLink, undefined);
    assert.strictEqual(F.fundLinkOf(a3[0], a3, snaps).state, "none", "refused after an undo");
    assert.strictEqual(accts[1].identifiers.policyNumber, undefined, "the input is not changed");
  });
  t("no refuses, and an account with no other identifier ends with none at all", () => {
    const a = F.refuseLink([pol(), fund()], "p1", "f1");
    assert.strictEqual(F.fundLinkOf(a[0], a, snaps).state, "none");
    const b = F.unlink(F.confirmLink([pol(), fund()], "p1", "f1"), "p1");
    assert.ok(!("identifiers" in b[1]));
  });
  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
