/** Tests for V5.3b.2: the plain reader of a dividend credit's text (dividendRead.js, backlog 493).
 *  Run: node src/inference/dividendRead.test.cjs   BW_REAL_BACKUP adds the 55 dividend rows of the 13 Nov backup. */
(async () => {
  const assert = require("assert"), fs = require("fs");
  const { dividendRead: read } = await import("./dividendRead.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const iw = (span) => `1234567 NACH CR IW: 20260811MA00430000070 ${span} HDFC04813000023611 560036003`;
  const is = (span, payer, kind, year) => { const r = read(iw(span)); assert.deepStrictEqual([r.payer, r.kind, r.year], [payer, kind, year], span); return r; };

  await t("a tag after the name: final or interim, and the year", () => {
    is("PRAJ FNL 2025 2026", "PRAJ", "final", "2025-26");
    is("AWL FNL DIV 2025 26", "AWL", "final", "2025-26");
    is("DRL FINAL DIV 25 26", "DRL", "final", "2025-26");
    is("ICRA FIN DIV 25 26", "ICRA", "final", "2025-26");
    is("ZLL FL DIV 2025 26", "ZLL", "final", "2025-26");
    is("CDSL FNL 2025 26", "CDSL", "final", "2025-26");
    is("RAYMOND REAL FNL2526", "RAYMOND REAL", "final", "2025-26");
    is("RAYMONDLIFE FNL25 26", "RAYMONDLIFE", "final", "2025-26");
  });
  await t("INT is an interim dividend, never interest: INTDIV, INT DIV, 1ST INT, 1 INT", () => {
    is("CLEAN INTDIV 25 26", "CLEAN", "interim", "2025-26");
    is("CAMS INT DIV 26 27", "CAMS", "interim", "2026-27");
    is("DRL 1ST INT 26 27", "DRL", "interim", "2026-27");
    is("HAV 1 INT 2025 2026", "HAV", "interim", "2025-26");
  });
  await t("the tag is glued to the name or to its year: the name is split off", () => {
    is("BLUESTARFNLDIV202526", "BLUESTAR", "final", "2025-26");
    is("JYOTHYLAB FNLDIV2526", "JYOTHYLAB", "final", "2025-26");
    is("CAMS FINALDIV202526", "CAMS", "final", "2025-26");
    is("ESAB FDIV2025 26", "ESAB", "final", "2025-26");
    is("BAJAJ E FNLDIV202526", "BAJAJ E", "final", "2025-26");
  });
  await t("a date glued to DIV is the payment date, not a year", () => {
    is("TATAPOWERDIV10072026", "TATAPOWER", "dividend", null);
    is("GRINDWELLDIV280726", "GRINDWELL", "dividend", null);
    is("PIDILITE DIV070826", "PIDILITE", "dividend", null);
  });
  await t("a lone year is kept as the year; it is not read as 20 and 26", () => { is("KALYAN FNLDIV 2026", "KALYAN", "final", "2026"); });
  await t("a name with no tag stays whole, and a name that holds INT or DIV inside a word is not cut", () => {
    for (const n of ["COAL INDIA LTD", "ITC LIMITED", "BALKRISHNAINDUSTRIES", "VARUN BEVERAGES LIMI", "DIVIS LABORATORIES", "INTERGLOBE AVIATION", "BLS INTERNATIONAL SE"]) {
      const r = read(iw(n)); assert.strictEqual(r.payer, n); assert.strictEqual(r.tag, ""); assert.strictEqual(r.remark, null);
    }
  });
  await t("the remark is readable, and the dash shape reads the same way", () => {
    assert.strictEqual(read(iw("PRAJ FNL 2025 2026")).remark, "Final dividend 2025-26");
    assert.strictEqual(read(iw("CAMS INT DIV 26 27")).remark, "Interim dividend 2026-27");
    assert.strictEqual(read(iw("PIDILITE DIV070826")).remark, "Dividend");
    const d = read("NACH-ECS-CR-PRAJ FNL 2025 2026-303323");
    assert.deepStrictEqual([d.payer, d.kind, d.year], ["PRAJ", "final", "2025-26"]);
    assert.strictEqual(read("NACH-ECS-CR-COAL INDIA LTD-2011596").payer, "COAL INDIA LTD");
  });
  await t("text that is not a NACH credit in these shapes is not read", () => {
    assert.strictEqual(read("UPI/123456/SOMEONE/x"), null);
    assert.strictEqual(read(""), null); assert.strictEqual(read(null), null);
  });

  const realPath = process.env.BW_REAL_BACKUP;
  if (realPath && fs.existsSync(realPath)) {
    await t("the 13 Nov backup: 54 of the 55 dividend rows are read (the 55th is a different bank shape), 24 carry a tag, none reads INT as interest", () => {
      const rows = JSON.parse(fs.readFileSync(realPath, "utf8")).data.transactions.filter((x) => x.category === "Income" && x.subCategory === "Dividend");
      const got = rows.map((x) => read(x.description));
      assert.strictEqual(rows.length, 55); assert.strictEqual(got.filter(Boolean).length, 54);
      assert.strictEqual(got.filter((g) => g && g.tag).length, 24);
      assert.ok(got.filter((g) => g && g.tag).every((g) => g.kind && g.payer && !/\d{5,}/.test(g.payer)), "every tagged payer is a clean name");
      assert.ok(got.filter((g) => g && g.kind === "interim").length === 4, "4 interim (HAV, CLEAN, DRL, CAMS)");
    });
  } else console.log("skip - real backup (set BW_REAL_BACKUP to a backup file to run it)");
  console.log(`${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
