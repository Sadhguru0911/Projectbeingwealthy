/** V5.3b.4a: the dividend confirm card and the dividend remark on rows (backlog 493).
 *  "Recorded reader output" is what the reader is asked to return, written by hand: no live read has been run (backlog 505).
 *  Run: node src/inference/dividendCheck.test.cjs     BW_REAL_BACKUP=<backup.json> adds the 55 dividend rows of a real book. */
(async () => {
  const assert = require("assert"), fs = require("fs");
  const D = await import("./dividendCheck.js");
  let pass = 0; const todo = []; const t = (n, f) => { todo.push([n, f]); };
  const fmt = { fmtDate: (d) => d, fmtMoney: (n) => "₹" + n };
  const praj = "200801 NACH CR IW: 20260209MA00030001110 PRAJ FNL 2025 2026 UTIB01864000028604 560036003";
  const itc = "6687496 NACH CR IW: 20260211MA00430000070 ITC LIMITED HDFC04813000023611 560036003";
  const saving = "SAVING A/C CREDIT INTEREST";
  const row = (id, description, extra) => ({ id, date: "2026-02-09", description, merchant: "Praj", aiKey: "PRAJ", amount: 2700, direction: "credit", category: "Income", subCategory: "Dividend", frequencyClass: "Irregular", purpose: "Personal", ...extra });

  t("both readers agree it is a dividend: nothing is asked", () => {
    const v = D.dividendVerdict(row("a", praj, { aiIncomeKind: "dividend" }));
    assert.strictEqual(v.ask, false);
    assert.deepStrictEqual(D.buildDividendCards([row("a", praj, { aiIncomeKind: "dividend" })], fmt), []);
  });
  t("the parser reads a payout but the reader says interest or other: asked, with the reason", () => {
    const a = D.dividendVerdict(row("a", praj, { aiIncomeKind: "interest" })), b = D.dividendVerdict(row("b", itc, { aiIncomeKind: "other" }));
    assert.ok(a.ask && /interest/.test(a.why)); assert.ok(b.ask && /something else/.test(b.why));
  });
  t("the reader says dividend but the line is not a payout the parser reads: asked", () => {
    const v = D.dividendVerdict(row("a", "NACH CR OW 20260301 NEWGEN SOFTWARE TECH", { aiIncomeKind: "dividend", aiKey: "NEWGEN" }));
    assert.ok(v.ask && /not in the usual dividend format/.test(v.why) && v.read === null);
  });
  t("a row the reader gave no kind for is not asked about; nor is plain bank interest, nor a debit, nor a row already answered", () => {
    assert.strictEqual(D.dividendVerdict(row("a", praj)), null, "an older row has no kind");
    assert.strictEqual(D.dividendVerdict(row("b", saving, { aiIncomeKind: "interest", aiKey: undefined })), null, "nobody thinks it is a dividend");
    assert.strictEqual(D.dividendVerdict(row("c", praj, { aiIncomeKind: "interest", direction: "debit" })), null);
    assert.strictEqual(D.dividendVerdict(row("d", praj, { aiIncomeKind: "interest", incomeKindConfirmed: "interest" })), null);
    assert.strictEqual(D.dividendVerdict(row("e", praj, { aiIncomeKind: "salary" })), null, "an unknown kind is no kind");
  });
  t("one card per payer, with the samples, the reason, the readable remark and the suggested name", () => {
    const rows = [row("a", praj, { aiIncomeKind: "interest", aiDisplayName: "Praj Industries Limited", date: "2026-02-09" }),
      row("b", praj.replace("FNL 2025 2026", "INT 2025 2026"), { aiIncomeKind: "interest", aiDisplayName: "Praj Industries Limited", date: "2025-09-12", amount: 1000 }),
      row("c", itc, { aiIncomeKind: "other", merchant: "Itc", aiKey: "ITC", amount: 5000 })];
    const cards = D.buildDividendCards(rows, fmt);
    assert.strictEqual(cards.length, 2);
    const p = cards.find((c) => c.key === "dividend:PRAJ");
    assert.ok(p.dividend && p.ask === "Is this a dividend?" && p.txnIds.length === 2 && p.nameSuggest === "Praj Industries Limited");
    assert.deepStrictEqual(p.choices, ["Dividend", "Interest", "Something else"]);
    assert.ok(/2 credits/.test(p.meta) && p.samples[0].id === "a", "newest first");
    assert.strictEqual(p.remark, "Final dividend 2025-26");
    assert.strictEqual(cards[0].key, "dividend:ITC", "the larger total first");
  });
  t("an answer files the rows, marks them as the person's, and keeps the confirmed name; the key and everything else stay", () => {
    const rows = [row("a", praj, { aiIncomeKind: "interest" }), row("b", itc, { aiKey: "ITC", aiIncomeKind: "other" })];
    const out = D.applyDividendAnswer(rows, ["a"], "Interest", "  Praj   Industries Ltd ");
    assert.deepStrictEqual([out[0].category, out[0].subCategory, out[0].incomeKindConfirmed, out[0].confirmedName, out[0].handEdited], ["Income", "Interest", "interest", "Praj Industries Ltd", true]);
    assert.strictEqual(out[0].aiKey, "PRAJ"); assert.strictEqual(out[0].merchant, "Praj"); assert.strictEqual(out[1], rows[1], "the other row is the same object");
    assert.strictEqual(D.applyDividendAnswer(rows, ["a"], "Something else", "")[0].subCategory, "Others");
    assert.strictEqual("confirmedName" in D.applyDividendAnswer(rows, ["a"], "Dividend", "  ")[0], false, "a blank name keeps none");
    assert.strictEqual(D.applyDividendAnswer(rows, ["a"], "Salary", "x"), rows, "an answer that is not offered changes nothing");
    assert.deepStrictEqual(D.buildDividendCards(out, fmt).map((c) => c.key), ["dividend:ITC"], "an answered row is not asked again");
  });
  t("a payer the person already answered is not asked about again when a new credit arrives (backlog 611)", () => {
    const edel = "NACH-ECS-CR-EDELWEISS FINANCIAL-3671646";
    const mk = (id, date, extra) => ({ ...row(id, edel, { aiIncomeKind: "interest", aiKey: "EDELWEISS FINANCIAL", merchant: "Edelweiss Financial", subCategory: "Interest" }), date, ...extra });
    const first = [mk("e1", "2026-07-30"), mk("e2", "2026-08-28")];
    const cards = D.buildDividendCards(first, fmt); assert.strictEqual(cards.length, 1);
    const answered = D.applyDividendAnswer(first, cards[0].txnIds, "Interest", "Edelweiss Financial Services");
    assert.strictEqual(D.buildDividendCards(answered, fmt).length, 0);
    assert.strictEqual(D.buildDividendCards([...answered, mk("e3", "2026-09-28")], fmt).length, 0, "next month's credit from the same payer is not asked");
    const other = row("o1", itc, { aiIncomeKind: "other", aiKey: "ITC", merchant: "Itc" });
    assert.deepStrictEqual(D.buildDividendCards([...answered, mk("e3", "2026-09-28"), other], fmt).map((c) => c.key), ["dividend:ITC"], "a different payer is still asked");
  });
  t("the remark: written from the printed tag; a row with a remark keeps it; no tag, no remark; the match fields are not touched", () => {
    const rows = [row("a", praj), row("b", itc), row("c", praj, { parts: { remark: "mine", reference: "R1" } }), row("d", saving), row("e", praj, { parts: { remark: "FNL 2025 2026", reference: "R2" } })];
    const r = D.withDividendRemarks(rows);
    assert.strictEqual(r.changed, 2); assert.strictEqual(r.transactions[0].parts.remark, "Final dividend 2025-26");
    assert.deepStrictEqual(r.transactions[4].parts, { remark: "Final dividend 2025-26", reference: "R2" }, "a remark that is only the printed tag becomes the readable form, the other parts stay");
    assert.strictEqual(r.transactions[1], rows[1]); assert.deepStrictEqual(r.transactions[2].parts, { remark: "mine", reference: "R1" }); assert.strictEqual(r.transactions[3], rows[3]);
    assert.strictEqual(D.withDividendRemarks(r.transactions).changed, 0, "running it again changes nothing");
    assert.strictEqual(D.withDividendRemarks(rows.slice(1, 2)).transactions[0], rows[1], "nothing to write returns the same rows");
    assert.strictEqual(r.transactions[0].aiKey, "PRAJ"); assert.strictEqual(r.transactions[0].description, praj);
  });
  t("the remark on a row reads as the same remark the matcher already took from the line", async () => {
    const { remarkOfRow } = await import("../model/matchOf.js");
    const a = row("a", praj), w = D.withDividendRemarks([a]).transactions[0];
    assert.strictEqual(remarkOfRow(w), remarkOfRow(a));
  });

  // On a real book (never committed): recorded reader output over the dividend rows. A correct reader says dividend on every one.
  const real = process.env.BW_REAL_BACKUP && fs.existsSync(process.env.BW_REAL_BACKUP) ? JSON.parse(fs.readFileSync(process.env.BW_REAL_BACKUP, "utf8")).data : null;
  if (real) {
    const divs = real.transactions.filter((x) => x.subCategory === "Dividend" && x.direction === "credit");
    const { dividendRead } = await import("./dividendRead.js");
    t("real book: " + divs.length + " dividend rows; a reader that says dividend on every one asks about exactly the rows the parser cannot read", () => {
      const said = divs.map((x) => ({ ...x, aiIncomeKind: "dividend" }));
      const cards = D.buildDividendCards(said, fmt), unread = divs.filter((x) => !dividendRead(x.description));
      assert.strictEqual(cards.reduce((n, c) => n + c.txnIds.length, 0), unread.length, "asked = rows the parser does not read");
      assert.ok(unread.length <= 2, "at most the NEWGEN-style line: " + unread.length);
    });
    t("real book: a reader that says interest on every one asks about every row the parser reads, one card per payer", () => {
      const said = divs.map((x) => ({ ...x, aiIncomeKind: "interest" }));
      const cards = D.buildDividendCards(said, fmt), read = divs.filter((x) => dividendRead(x.description));
      assert.strictEqual(cards.reduce((n, c) => n + c.txnIds.length, 0), read.length);
      assert.strictEqual(cards.length, new Set(cards.map((c) => c.key)).size);
      const out = D.applyDividendAnswer(said, cards.flatMap((c) => c.txnIds), "Dividend", "");
      assert.strictEqual(D.buildDividendCards(out, fmt).length, 0, "once answered, nothing is asked");
    });
    t("real book: the remark is written on the rows that print a tag, and on no other", () => {
      const r = D.withDividendRemarks(real.transactions), tagged = divs.filter((x) => (dividendRead(x.description) || {}).remark);
      assert.strictEqual(r.changed, tagged.length, "every row that prints a tag (24 on the 13 Nov book): " + r.changed);
      assert.ok(r.transactions.filter((x) => (dividendRead(x.description) || {}).remark).every((x) => x.parts && x.parts.remark === dividendRead(x.description).remark));
      const same = r.transactions.filter((x, i) => x === real.transactions[i]).length;
      assert.strictEqual(same, real.transactions.length - r.changed);
    });
  }
  for (const [n, f] of todo) { await f(); pass++; console.log("ok -", n); }
  console.log(pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
