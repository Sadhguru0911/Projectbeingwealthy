/** V5.5 second pass, step 6a (backlog 704): the lump-sum card. Run: node src/inference/loanLumpSum.test.cjs */
(async () => {
  const assert = require("assert");
  const L = await import("./loanLumpSum.js");
  const St = await import("../model/store.js");
  const Q = await import("../model/selectors.js");
  const { importV1Backup } = await import("../model/importV1.js");
  const P = await import("../model/project.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const acct = (id, type) => ({ id, type: type || "debt", institution: "HDFC Bank", nickname: type === "bank" ? "Main" : "Plot loan", lastKnownBalance: 0 });
  const open = (txns) => importV1Backup({ beingWealthyBackup: true, data: { accounts: [acct("L"), acct("B", "bank")], transactions: txns || [], debtSchedules: [] } }, { residue: true });
  const anchor = { accountId: "L", asOfDate: "2026-09-30", outstanding: 13368598, state: "printed", principalRecovered: 2587255, interestRecovered: 5590662,
    terms: { currentRate: 7.4, rateAsOfSummary: 7.4, currentEmi: 157269, remainingMonths: 120, originalTermMonths: 180, firstEmiDate: "2022-01-01" } };
  const base = (txns) => { const o = open(txns); const r = St.addLoanAnchor(o.store, anchor, { documentId: "d" }); assert.deepStrictEqual(r.problems, []); return r.store; };
  const tx = (id, date, amount, o) => ({ id, accountId: "B", date, amount, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "L", description: "LOAN " + id, ...(o || {}) });
  const rows = (txns) => P.projectTransactions ? P.projectTransactions(open(txns).store) : null;
  const run = (txns) => { const s = base(txns); return { s, txns: txns.map((x) => ({ ...x })) }; };

  t("a debit that is not any EMI the loan has, after the anchor, gets a card; an EMI-sized one does not; one before the anchor does not", () => {
    const txns = [tx("a", "2026-10-15", 500000), tx("b", "2026-11-05", 157269), tx("c", "2026-08-10", 300000)];
    const { s } = run(txns);
    const cards = L.buildLumpSumCards(txns, s, { accounts: [acct("L")] });
    assert.strictEqual(cards.length, 1); assert.deepStrictEqual(cards[0].txnIds, ["a"]); assert.strictEqual(cards[0].ask, "Is this a part-payment of your Plot loan?");
    assert.strictEqual(cards[0].kind, "prepayment");
  });
  t("one card per loan merges its debits, with the plural question", () => {
    const txns = [tx("a", "2026-10-15", 500000), tx("d", "2026-11-20", 250000)];
    const cards = L.buildLumpSumCards(txns, run(txns).s, { accounts: [acct("L")] });
    assert.strictEqual(cards.length, 1); assert.deepStrictEqual(cards[0].txnIds, ["a", "d"]); assert.strictEqual(cards[0].ask, "Are these part-payments of your Plot loan?");
  });
  t("a one-time payment of EMI size, and a debit the person called not-an-EMI, are asked; a debit tied to a month is not", () => {
    const txns = [tx("a", "2026-10-15", 157269, { frequencyClass: "One-Time" }), tx("b", "2026-11-05", 157269, { emiPeriod: "" }), tx("c", "2026-12-05", 90000, { emiPeriod: "2026-11" })];
    const cards = L.buildLumpSumCards(txns, run(txns).s, { accounts: [acct("L")] });
    assert.deepStrictEqual(cards[0].txnIds, ["a", "b"]);
  });
  t("a loan with no anchor is not asked (nothing to adjust yet); a debit not linked to a loan is not asked", () => {
    const txns = [tx("a", "2026-10-15", 500000)];
    assert.deepStrictEqual(L.buildLumpSumCards(txns, open(txns).store, {}), []);
    const un = [{ ...tx("a", "2026-10-15", 500000), linkedAccountId: undefined }];
    assert.deepStrictEqual(L.buildLumpSumCards(un, run(un).s, {}), []);
  });
  t("a credit linked to the loan is asked as a disbursement, in its own card", () => {
    const txns = [tx("a", "2026-10-15", 500000), tx("k", "2026-11-02", 400000, { direction: "credit" })];
    const cards = L.buildLumpSumCards(txns, run(txns).s, { accounts: [acct("L")] });
    assert.deepStrictEqual(cards.map((c) => c.kind).sort(), ["disbursement", "prepayment"]);
    assert.ok(/additional disbursement/.test(cards.find((c) => c.kind === "disbursement").ask));
    assert.ok(/provisionally/.test(cards.find((c) => c.kind === "disbursement").why));
  });
  t("Yes records a pending adjustment per row, puts its id on the row, and the plan and the outstanding follow it provisionally (731)", () => {
    const txns = [tx("a", "2026-10-15", 500000)]; const { s } = run(txns);
    const before = Q.loanSummary(s, "L", "2026-12-05"), planBefore = Q.loanPlan(s, "L").plan.rows;
    const card = L.buildLumpSumCards(txns, s, { accounts: [acct("L")] })[0];
    const r = L.answerLumpSumCard(s, txns, card, L.LUMP_YES_DEBIT);
    assert.ok(r.ok); const adj = Object.values(r.store.loanAdjustments);
    assert.strictEqual(adj.length, 1); assert.deepStrictEqual([adj[0].kind, adj[0].state, adj[0].source, adj[0].sourceRef, adj[0].amount, adj[0].effectiveDate], ["prepayment", "pending", "bankDebit", "a", 500000, "2026-10-15"]);
    assert.strictEqual(r.transactions[0].adjustmentId, adj[0].id);
    const after = Q.loanSummary(r.store, "L", "2026-12-05");
    assert.ok(after.currentOutstanding < before.currentOutstanding - 400000, [before.currentOutstanding, after.currentOutstanding]); assert.notDeepStrictEqual(Q.loanPlan(r.store, "L").plan.rows, planBefore);
    assert.deepStrictEqual(after.provisional.map((p) => [p.kind, p.amount, p.effectiveDate]), [["prepayment", 500000, "2026-10-15"]]);
    assert.deepStrictEqual([before.provisional, after.pending], [[], []]);
    assert.strictEqual(L.buildLumpSumCards(r.transactions, r.store, {}).length, 0, "answered rows are not asked again");
  });
  t("No marks the row answered, records nothing, and is not asked again", () => {
    const txns = [tx("a", "2026-10-15", 500000)]; const { s } = run(txns);
    const card = L.buildLumpSumCards(txns, s, {})[0];
    const r = L.answerLumpSumCard(s, txns, card, L.LUMP_NO_DEBIT);
    assert.strictEqual(r.store, s); assert.strictEqual(r.transactions[0].adjustmentDeclined, true); assert.strictEqual(L.buildLumpSumCards(r.transactions, s, {}).length, 0);
  });
  t("nothing is saved before the answer: building the card changes nothing; an unknown choice changes nothing", () => {
    const txns = [tx("a", "2026-10-15", 500000)]; const { s } = run(txns);
    const card = L.buildLumpSumCards(txns, s, {})[0]; const copy = JSON.stringify(txns);
    assert.strictEqual(JSON.stringify(txns), copy); assert.strictEqual(Object.keys(s.loanAdjustments).length, 0);
    const r = L.answerLumpSumCard(s, txns, card, "Maybe"); assert.strictEqual(r.store, s); assert.strictEqual(r.transactions, txns);
  });
  t("all or none: a row the model refuses leaves the store and the rows as they were", () => {
    const txns = [tx("a", "2026-10-15", 500000), tx("z", "2026-10-16", 0)]; const { s } = run(txns);
    const card = { loanLump: true, accountId: "L", kind: "prepayment", txnIds: ["a", "z"] };
    const r = L.answerLumpSumCard(s, txns, card, L.LUMP_YES_DEBIT);
    assert.strictEqual(r.ok, false); assert.strictEqual(r.store, s); assert.strictEqual(r.transactions, txns);
  });
  t("the answer survives a save and reopen: the row's adjustmentId and the declined mark come back through the old lists", () => {
    const txns = [tx("a", "2026-10-15", 500000, { adjustmentId: "loanadj:xyz" }), tx("b", "2026-10-16", 300000, { adjustmentDeclined: true }), tx("c", "2026-10-17", 100000)];
    const o = open(txns); assert.deepStrictEqual(o.report && o.report.refused || [], []);
    const back = Object.values(o.store.events).map((e) => P.oldTransaction(e)).sort((x, y) => (x.id < y.id ? -1 : 1));
    assert.strictEqual(back[0].adjustmentId, "loanadj:xyz"); assert.strictEqual(back[1].adjustmentDeclined, true);
    assert.strictEqual(back[2].adjustmentId, undefined); assert.strictEqual(back[2].adjustmentDeclined, undefined);
  });
  /* ---- 731 step 5: EMI plus a part-payment or a changed EMI, an extra EMI-sized debit, and a closing payment ---- */
  const D = await import("./loanDue.js");
  const dated = { ...anchor, terms: { ...anchor.terms, nextEmiDueDate: "2026-10-05" } }; // rows are due on the 5th: 5 Oct, 5 Nov, 5 Dec ...
  const baseD = (txns) => { const o = open(txns); const r = St.addLoanAnchor(o.store, dated, { documentId: "d" }); assert.deepStrictEqual(r.problems, []); return r.store; };
  const sumOf = (s, day) => Q.loanSummary(s, "L", day);
  t("731: a debit on an EMI's due date that is larger than the EMI asks EMI plus a part-payment or a changed EMI, with the extra and the row it is for", () => {
    const txns = [tx("a", "2026-11-05", 200000)]; const s = baseD(txns);
    const cards = L.buildLumpSumCards(txns, s, { accounts: [acct("L")], today: "2026-12-08" });
    assert.strictEqual(cards.length, 1); assert.strictEqual(cards[0].kind, "emiplus"); assert.strictEqual(cards[0].ask, "Is this your Plot loan EMI plus a part-payment, or a changed EMI?");
    assert.deepStrictEqual(cards[0].choices, [L.LUMP_EMI_PLUS, L.LUMP_EMI_CHANGED, L.LUMP_NEITHER]);
    assert.deepStrictEqual(cards[0].emiPlus, [{ txnId: "a", period: "2026-11", emi: 157269, excess: 42731 }]);
    assert.ok(/provisionally/.test(cards[0].why) && /newer loan summary/.test(cards[0].why) && /cash only/.test(cards[0].why));
  });
  t("731: EMI plus a part-payment ties the debit to its month and records the extra as the part-payment, which applies provisionally", () => {
    const txns = [tx("a", "2026-11-05", 200000)]; const s = baseD(txns);
    const card = L.buildLumpSumCards(txns, s, { accounts: [acct("L")], today: "2026-12-08" })[0];
    const before = sumOf(s, "2026-12-08"), r = L.answerLumpSumCard(s, txns, card, L.LUMP_EMI_PLUS);
    assert.ok(r.ok); const adj = Object.values(r.store.loanAdjustments);
    assert.deepStrictEqual([adj.length, adj[0].kind, adj[0].amount, adj[0].state, adj[0].effectiveDate], [1, "prepayment", 42731, "pending", "2026-11-05"]);
    assert.deepStrictEqual([r.transactions[0].emiPeriod, r.transactions[0].adjustmentId === adj[0].id], ["2026-11", true]);
    const after = sumOf(r.store, "2026-12-08");
    assert.ok(after.currentOutstanding < before.currentOutstanding - 40000, [before.currentOutstanding, after.currentOutstanding]); assert.strictEqual(after.provisional.length, 1);
    assert.strictEqual(L.buildLumpSumCards(r.transactions, r.store, { today: "2026-12-08" }).length, 0, "answered, not asked again");
  });
  t("731: a changed EMI ties the debit to its month and writes nothing else: the plan keeps the summary's EMI, and the Debt screen's reading says so and asks for a newer summary", () => {
    const txns = [tx("a", "2026-11-05", 200000)]; const s = baseD(txns);
    const card = L.buildLumpSumCards(txns, s, { accounts: [acct("L")], today: "2026-12-08" })[0];
    const r = L.answerLumpSumCard(s, txns, card, L.LUMP_EMI_CHANGED);
    assert.strictEqual(r.store, s); assert.deepStrictEqual([r.transactions[0].emiPeriod, r.transactions[0].adjustmentId], ["2026-11", undefined]);
    assert.deepStrictEqual(sumOf(r.store, "2026-12-08").provisional, []);
    const ch = D.emiChangeOf({ transactions: r.transactions, accountId: "L", anchor: Q.loanAnchor(r.store, "L") });
    assert.deepStrictEqual(ch, { amount: 200000, planEmi: 157269, months: 1 });
    const two = [...r.transactions, tx("b", "2026-12-05", 200000, { emiPeriod: "2026-12" })];
    assert.strictEqual(D.emiChangeOf({ transactions: two, accountId: "L", anchor: Q.loanAnchor(r.store, "L") }).months, 2);
    assert.strictEqual(D.emiChangeOf({ transactions: [tx("c", "2026-11-05", 157269, { emiPeriod: "2026-11" })], accountId: "L", anchor: Q.loanAnchor(r.store, "L") }), null);
    assert.strictEqual(D.emiChangeOf({ transactions: r.transactions.map((x) => ({ ...x, adjustmentId: "x" })), accountId: "L", anchor: Q.loanAnchor(r.store, "L") }), null, "an EMI plus a part-payment is not a changed EMI");
  });
  t("731: Neither marks the debit answered, with nothing recorded", () => {
    const txns = [tx("a", "2026-11-05", 200000)]; const s = baseD(txns);
    const card = L.buildLumpSumCards(txns, s, { today: "2026-12-08" })[0];
    const r = L.answerLumpSumCard(s, txns, card, L.LUMP_NEITHER);
    assert.deepStrictEqual([r.store === s, r.transactions[0].adjustmentDeclined, r.transactions[0].emiPeriod], [true, true, undefined]);
    assert.strictEqual(L.buildLumpSumCards(r.transactions, r.store, { today: "2026-12-08" }).length, 0);
  });
  t("731: a debit away from any due date, or one before the first row, is the plain part-payment question", () => {
    const txns = [tx("a", "2026-11-20", 200000)]; const cards = L.buildLumpSumCards(txns, baseD(txns), { today: "2026-12-08" });
    assert.deepStrictEqual([cards.length, cards[0].kind], [1, "prepayment"]);
  });
  t("731: a second EMI-sized debit within 20 days of an EMI already tied is read as an extra payment and asked as a part-payment; a month later it is not", () => {
    const txns = [tx("a", "2026-11-05", 157269, { emiPeriod: "2026-11" }), tx("b", "2026-11-15", 157269), tx("c", "2026-12-05", 157269)];
    const cards = L.buildLumpSumCards(txns, baseD(txns), { today: "2026-12-08" });
    assert.deepStrictEqual(cards.map((c) => [c.kind, c.txnIds]), [["prepayment", ["b"]]]);
  });
  t("731: a debit of 90 percent or more of the outstanding asks whether the loan is closing, and a Yes takes the balance to about nothing, provisionally", () => {
    const txns = [tx("a", "2026-11-20", 13000000)]; const s = baseD(txns);
    const card = L.buildLumpSumCards(txns, s, { accounts: [acct("L")], today: "2026-12-08" })[0];
    assert.deepStrictEqual([card.closing, card.ask, card.choices], [true, "Is this the closing payment of your Plot loan?", [L.LUMP_YES_CLOSING, L.LUMP_NO_DEBIT]]);
    const r = L.answerLumpSumCard(s, txns, card, L.LUMP_YES_CLOSING);
    const after = sumOf(r.store, "2026-12-08"); assert.ok(after.currentOutstanding < 400000, after.currentOutstanding); assert.strictEqual(after.provisional.length, 1);
    const small = [tx("a", "2026-11-20", 500000)]; assert.strictEqual(L.buildLumpSumCards(small, baseD(small), { today: "2026-12-08" })[0].closing, undefined);
  });
  t("740: Yes on a credit from the lender applies an additional disbursement provisionally: the outstanding goes up, it is listed as provisional, and net worth follows", () => {
    const txns = [tx("k", "2026-11-02", 400000, { direction: "credit" })]; const { s } = run(txns);
    const before = Q.loanSummary(s, "L", "2026-12-05");
    const card = L.buildLumpSumCards(txns, s, { accounts: [acct("L")] })[0];
    assert.strictEqual(card.kind, "disbursement");
    const r = L.answerLumpSumCard(s, txns, card, L.LUMP_YES_CREDIT); assert.ok(r.ok);
    const adj = Object.values(r.store.loanAdjustments); assert.deepStrictEqual([adj[0].kind, adj[0].state, adj[0].source], ["disbursement", "pending", "bankCredit"]);
    const after = Q.loanSummary(r.store, "L", "2026-12-05");
    assert.ok(after.currentOutstanding > before.currentOutstanding + 300000, [before.currentOutstanding, after.currentOutstanding]);
    assert.deepStrictEqual(after.provisional.map((p) => [p.kind, p.amount]), [["disbursement", 400000]]); assert.deepStrictEqual(after.pending, []);
    const bare = Q.loanPlan(r.store, "L", { provisional: false }); assert.strictEqual(bare.pending.length, 1, "the drift check reads the bare plan");
  });
  t("738: Undo takes the part-payment back: the adjustment is gone, the figures return, the row is marked answered and is not asked again", () => {
    const txns = [tx("a", "2026-10-15", 500000)]; const { s } = run(txns);
    const before = Q.loanSummary(s, "L", "2026-12-05"), card = L.buildLumpSumCards(txns, s, { accounts: [acct("L")] })[0];
    const yes = L.answerLumpSumCard(s, txns, card, L.LUMP_YES_DEBIT), id = yes.transactions[0].adjustmentId;
    const u = L.undoLumpAdjustment(yes.store, yes.transactions, id); assert.ok(u.ok);
    assert.deepStrictEqual(Object.values(u.store.loanAdjustments), []); assert.strictEqual(u.transactions[0].adjustmentId, undefined); assert.strictEqual(u.transactions[0].adjustmentDeclined, true);
    const after = Q.loanSummary(u.store, "L", "2026-12-05"); assert.strictEqual(after.currentOutstanding, before.currentOutstanding); assert.deepStrictEqual(after.provisional, []);
    assert.strictEqual(L.buildLumpSumCards(u.transactions, u.store, {}).length, 0, "not asked again");
  });
  t("738/740: Undo of a disbursement works the same; of an EMI-plus-part-payment it takes back only the extra and leaves the EMI tied; of one a summary confirmed it does nothing", () => {
    const txns = [tx("k", "2026-11-02", 400000, { direction: "credit" })]; const { s } = run(txns);
    const yes = L.answerLumpSumCard(s, txns, L.buildLumpSumCards(txns, s, { accounts: [acct("L")] })[0], L.LUMP_YES_CREDIT);
    const u = L.undoLumpAdjustment(yes.store, yes.transactions, yes.transactions[0].adjustmentId);
    assert.deepStrictEqual(Object.values(u.store.loanAdjustments), []); assert.deepStrictEqual(Q.loanSummary(u.store, "L", "2026-12-05").provisional, []);
    const same = L.undoLumpAdjustment(s, txns, "nope"); assert.strictEqual(same.store, s); assert.strictEqual(same.transactions, txns);
    const id = Object.values(yes.store.loanAdjustments)[0].id; const conf = { ...yes.store, loanAdjustments: { [id]: { ...yes.store.loanAdjustments[id], state: "confirmed" } } };
    const c = L.undoLumpAdjustment(conf, yes.transactions, id); assert.strictEqual(c.store, conf); assert.strictEqual(c.transactions, yes.transactions);
    const tied = yes.transactions.map((x) => ({ ...x, emiPeriod: "2026-11" })); const keep = L.undoLumpAdjustment(yes.store, tied, id);
    assert.strictEqual(keep.transactions[0].emiPeriod, "2026-11"); assert.strictEqual(keep.transactions[0].adjustmentDeclined, true);
  });
  console.log(`\n${pass} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
