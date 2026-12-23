/** 749: automatic EMI ties, at once, by classification and arithmetic. Run: node src/inference/loanAutoTie.test.cjs */
(async () => {
  const assert = require("assert");
  const A = await import("./loanAutoTie.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const row = (p, emi = 40000) => ({ period: p, dueDate: p + "-05", notBefore: "2026-01-31", emi, openingBalance: 1e6, principal: 30000, interest: 10000, closingBalance: 9.7e5 });
  const sched = [{ id: "plan:L", accountId: "L", importedAt: 0, entries: ["2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"].map((p) => row(p)) }];
  const d = (id, date, amount, o) => ({ id, date, amount: amount || 40000, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "L", accountId: "B", frequencyClass: "Recurring", ...(o || {}) });
  const dd = (id, date, amount, o) => d(id, date, amount, o);
  t("a debit that fits a row (the EMI within Rs 5, near the due date, the oldest unpaid row) is tied at once, marked automatic; nothing has to be learned first", () => {
    const tx = [dd("a", "2026-02-05"), dd("b", "2026-03-05", 40003), dd("c", "2026-04-06")];
    const r = A.autoTieEmis({ transactions: tx, schedules: sched });
    assert.deepStrictEqual(r.tied.map((x) => [x.txnId, x.period]), [["a", "2026-02"], ["b", "2026-03"], ["c", "2026-04"]]);
    const by = Object.fromEntries(r.transactions.map((x) => [x.id, x]));
    assert.deepStrictEqual([by.a.emiPeriod, by.a.emiTieAuto, by.b.emiPeriod, by.c.emiPeriod], ["2026-02", "auto", "2026-03", "2026-04"]);
  });
  t("a debit that does not fit is left alone: another amount, a close second debit, a one-time payment, a debit not linked to the loan", () => {
    const tx = [dd("a", "2026-02-05"), dd("x", "2026-03-05", 47000), dd("e", "2026-02-12", 40000), dd("o", "2026-04-05", 40000, { frequencyClass: "One-Time" }), dd("u", "2026-05-05", 40000, { linkedAccountId: null })];
    const r = A.autoTieEmis({ transactions: tx, schedules: sched });
    assert.deepStrictEqual(r.tied.map((x) => x.txnId), ["a"]);
    const by = Object.fromEntries(r.transactions.map((x) => [x.id, x]));
    assert.deepStrictEqual([by.x.emiPeriod, by.e.emiPeriod, by.o.emiPeriod, by.u.emiPeriod], [undefined, undefined, undefined, undefined]);
  });
  t("a debit the person already answered (a month, or 'not an EMI') is not touched", () => {
    const tx = [dd("a", "2026-02-05", 40000, { emiPeriod: "2026-02" }), dd("b", "2026-03-05", 40000, { emiPeriod: "" })];
    assert.strictEqual(A.autoTieEmis({ transactions: tx, schedules: sched }).transactions, tx);
  });
  t("nothing to tie returns the same array; it is idempotent", () => {
    const none = [dd("x", "2026-03-05", 47000)];
    assert.strictEqual(A.autoTieEmis({ transactions: none, schedules: sched }).transactions, none);
    const r = A.autoTieEmis({ transactions: [dd("a", "2026-02-05")], schedules: sched });
    assert.strictEqual(A.autoTieEmis({ transactions: r.transactions, schedules: sched }).transactions, r.transactions);
  });
  t("Undo makes the debits 'not an EMI', and one undone tie stops automatic ties on that loan", () => {
    const r = A.autoTieEmis({ transactions: [dd("e", "2026-05-05"), dd("f", "2026-06-05")], schedules: sched });
    assert.deepStrictEqual(A.autoTiedOf(r.transactions, "L").map((x) => x.id), ["e", "f"]);
    const u = A.undoAutoTies(r.transactions, "L", ["e"]);
    const by = Object.fromEntries(u.map((x) => [x.id, x]));
    assert.deepStrictEqual([by.e.emiPeriod, by.e.emiTieAuto, by.f.emiTieAuto], ["", "undone", "auto"]);
    assert.strictEqual(A.autoTieEmis({ transactions: [...u, dd("h", "2026-07-05")], schedules: sched }).tied.length, 0, "automatic ties are off for this loan");
    const plain = [dd("a", "2026-02-05")]; assert.strictEqual(A.undoAutoTies(plain, "L"), plain, "nothing to undo returns the same array");
    assert.deepStrictEqual(A.autoTiedOf(A.undoAutoTies(r.transactions, "L"), "L"), []);
  });
  t("the words say what was decided, why, and how to change it", () => {
    const r = A.autoTieEmis({ transactions: [dd("e", "2026-05-05")], schedules: sched });
    const w = A.autoTieWords(r.transactions, "L", { money: (n) => "Rs " + n, day: (x) => x });
    assert.ok(/1 EMI debit was tied to its month automatically \(2026-05-05\)/.test(w) && /linked to this loan as a loan payment, within Rs 5 of the EMI/.test(w) && /Undo puts it back as not an EMI/.test(w) && /listed below, not guessed at/.test(w), w);
    assert.strictEqual(A.autoTieWords([dd("a", "2026-02-05")], "L"), null);
  });
  console.log(`\n${pass} passed`);
})();
