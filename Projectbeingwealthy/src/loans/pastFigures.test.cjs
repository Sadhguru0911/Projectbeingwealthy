/** Backlog 720: principal and interest repaid before the summary, derived when confident. Run: node src/loans/pastFigures.test.cjs */
(async () => {
  const assert = require("assert");
  const { pastFiguresOf, pastFiguresNote } = await import("./pastFigures.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const anchor = (o, terms) => ({ asOfDate: "2026-09-30", outstanding: 900000, principalRecovered: null, interestRecovered: null, terms: { sanctionedAmount: 1000000, firstEmiDate: "2026-01-01", ...(terms || {}) }, ...(o || {}) });
  const deb = (m, amt) => ({ id: "d" + m, date: "2026-" + m + "-05", amount: amt || 20000, direction: "debit", subCategory: "Debt Payment", linkedAccountId: "L" });
  const months = (list) => list.map((m) => deb(m));

  t("nothing is needed when the summary printed both figures", () => {
    const p = pastFiguresOf({ anchor: anchor({ principalRecovered: 100000, interestRecovered: 50000 }), transactions: [], accountId: "L" });
    assert.strictEqual(p.needed, false); assert.strictEqual(pastFiguresNote(p, "30 Sep 2026"), null);
  });
  t("principal repaid is the loan amount less the outstanding", () => {
    const p = pastFiguresOf({ anchor: anchor(), transactions: [], accountId: "L" });
    assert.strictEqual(p.principal.value, 100000); assert.strictEqual(p.add.principal, 100000); assert.ok(p.why.interest);
  });
  t("not derived while the loan was still in its pre-EMI stage or the first EMI date is unknown", () => {
    assert.strictEqual(pastFiguresOf({ anchor: anchor(null, { preEmiDue: 5000 }), transactions: [], accountId: "L" }).principal, null);
    assert.strictEqual(pastFiguresOf({ anchor: anchor(null, { firstEmiDate: undefined }), transactions: [], accountId: "L" }).principal, null);
    assert.strictEqual(pastFiguresOf({ anchor: anchor(null, { sanctionedAmount: undefined }), transactions: [], accountId: "L" }).principal, null);
  });
  t("731: interest is never estimated from the bank debits, however complete they are: it is the printed figure or it is not counted, and the screen says why", () => {
    const tx = months(["02", "03", "04", "05", "06", "07", "08", "09"]).concat([deb("01")]); // 9 debits of 20,000 = 1,80,000: once the basis of an estimate
    const p = pastFiguresOf({ anchor: anchor(), transactions: tx, accountId: "L" });
    assert.strictEqual(p.interest, null); assert.strictEqual(p.add.interest, 0); assert.ok(/not estimated from your bank debits/.test(p.why.interest), p.why.interest);
    assert.strictEqual(p.principal.value, 100000, "the principal fallback (the total repaid to date) is unchanged");
  });
  t("a printed principal is kept and a missing interest is still not estimated", () => {
    const p = pastFiguresOf({ anchor: anchor({ principalRecovered: 120000 }), transactions: months(["01", "02", "03", "04", "05", "06", "07", "08", "09"]), accountId: "L" });
    assert.strictEqual(p.principal, null); assert.strictEqual(p.add.principal, 0); assert.strictEqual(p.interest, null); assert.strictEqual(p.add.interest, 0);
  });
  t("a printed interest is kept and a missing principal still falls back to the loan amount less the outstanding", () => {
    const p = pastFiguresOf({ anchor: anchor({ interestRecovered: 55000 }), transactions: [], accountId: "L" });
    assert.strictEqual(p.principal.value, 100000); assert.strictEqual(p.interest, null); assert.strictEqual(p.why.interest, undefined);
  });
  t("the note labels the principal as worked out (the total repaid to date), says the interest is not counted and why, and where to get the exact figure", () => {
    let n = pastFiguresNote(pastFiguresOf({ anchor: anchor(), transactions: months(["01", "02", "03", "04", "05", "06", "07", "08", "09"]), accountId: "L" }), "30 Sep 2026");
    assert.ok(/principal repaid as the loan amount less the outstanding/.test(n) && /total repaid to date/.test(n) && /worked out, not printed by your lender/.test(n) && /interest paid before that date is not counted/.test(n) && /not estimated from your bank debits/.test(n) && /share the latest one above/.test(n), n);
    n = pastFiguresNote(pastFiguresOf({ anchor: anchor(null, { firstEmiDate: undefined }), transactions: [], accountId: "L" }), "30 Sep 2026");
    assert.ok(/not counted/.test(n) && /share the latest one above/.test(n) && !/worked out, not printed/.test(n), n);
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
