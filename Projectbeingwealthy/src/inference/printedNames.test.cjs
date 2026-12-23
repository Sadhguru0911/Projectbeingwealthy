// Backlog 624, step 5: the printed-counterparty name as a card (RULE_MATCH_MODEL.md 27.7).
(async () => {
  const { buildPrintedNameCards, answerPrintedName, PRINTED_YES, PRINTED_NO } = await import("./printedNames.js");
  const { withMatchKeys } = await import("./matchKeys.js");
  const MO = await import("../model/matchOf.js");
  const { pickMatchRule } = await import("./liveMatch.js");
  let fail = 0; const ok = (n, c, d) => { if (c) console.log("ok -", n); else { fail++; console.log("FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 500)); } };
  const deps = { fmtDate: (d) => d, fmtMoney: (n) => String(n) };
  const row = (id, cp, o = {}) => ({ id, date: "2026-03-0" + id.slice(-1), description: cp, merchant: "Guess " + id, amount: 100, direction: "debit", category: "Expense", subCategory: "Fees", parts: { counterpartyName: cp }, ...o });
  const rule = (id, pattern, o = {}) => ({ id, pattern, source: "learned", priority: 1000 + pattern.length, matchMode: "equals", category: "Expense", subCategory: "Fees", group: "Fees", purpose: "Personal", control: null, frequencyClass: "One-Time", ...o });
  // rows: no AI name; the app's guess from the bank line is the merchant ("Guess t1"), the bank printed "Etax Tin2"
  const t1 = row("t1", "Etax Tin2", { merchant: "Ib Etax Tin", matchedRuleId: "r1" }), t2 = row("t2", "Etax Tin2", { merchant: "Ib Etax Tin", matchedRuleId: "r1" });
  const r1 = rule("r1", "IB ETAX TIN");
  const book = (rows) => withMatchKeys(rows, {});
  let b = book([t1, t2]); MO.setMatchKeyBook(b.matchKeys);
  ok("the key of a row with no AI name is the app's guess, bank text", MO.keyOfRow(b.transactions[0]) === "IB ETAX TIN" && b.matchKeys[b.transactions[0].matchKeyId].source === "bank text");
  let cards = buildPrintedNameCards(b.transactions, [r1], {}, deps);
  ok("one card for the two rows: old key to printed text, the rule that follows them named", cards.length === 1 && cards[0].rowCount === 2 && cards[0].oldKey === "IB ETAX TIN" && cards[0].newKey === "ETAX TIN2" && cards[0].ruleId === "r1", cards);
  ok("the card shows the printed text as the bank printed it, and says the rule takes the name", /Etax Tin2/.test(cards[0].ask) && /IB ETAX TIN/.test(cards[0].why) && cards[0].choices.join("|") === PRINTED_YES + "|" + PRINTED_NO);
  const yes = answerPrintedName(b.transactions, [r1], {}, cards[0], PRINTED_YES);
  ok("yes: the rows are marked printedKey and lose their saved key; the rule takes the printed text and its priority follows the length", yes.transactions.every((t) => t.printedKey === true && t.matchKeyId === null) && yes.rules[0].pattern === "ETAX TIN2" && yes.rules[0].priority === 1009 && yes.links.printedKeys["ib etax tin|etax tin2"] === "yes", [yes.transactions[0], yes.rules[0]]);
  const after = book(yes.transactions); MO.setMatchKeyBook(after.matchKeys);
  ok("after yes the key is written again from the printed text: source counterparty printed, no reason, and the same rule is picked", after.transactions.every((t) => after.matchKeys[t.matchKeyId].text === "ETAX TIN2" && after.matchKeys[t.matchKeyId].source === "counterparty printed" && !t.keyReason && pickMatchRule(yes.rules, t, () => false).id === "r1"), after.matchKeys);
  ok("after yes no card is offered again", buildPrintedNameCards(after.transactions, yes.rules, yes.links, deps).length === 0);
  const no = answerPrintedName(b.transactions, [r1], {}, cards[0], PRINTED_NO);
  ok("no: rows and rules untouched, the answer is remembered, and the card does not come back", no.transactions === b.transactions && no.rules[0].pattern === "IB ETAX TIN" && no.links.printedKeys["ib etax tin|etax tin2"] === "no" && buildPrintedNameCards(b.transactions, [r1], no.links, deps).length === 0);
  ok("any other answer changes nothing", (() => { const x = answerPrintedName(b.transactions, [r1], {}, cards[0], "Later"); return x.transactions === b.transactions && x.rules[0] === r1; })());
  // same text: label only, no card
  const same = row("t3", "Bill payment", { merchant: "Bill Payment" });
  const bs = book([same]);
  ok("a printed counterparty equal to the key only changes the label: printedKey written, source counterparty printed, no card", bs.transactions[0].printedKey === true && bs.matchKeys[bs.transactions[0].matchKeyId].source === "counterparty printed" && bs.matchKeys[bs.transactions[0].matchKeyId].text === "BILL PAYMENT" && buildPrintedNameCards(bs.transactions, [], {}, deps).length === 0, bs.transactions[0]);
  const again = withMatchKeys(bs.transactions, bs.matchKeys);
  ok("the label change is written once (a second run changes nothing)", again.changed === 0 && again.transactions === bs.transactions);
  const oldBook = withMatchKeys([{ ...same, matchKeyId: "mk_merchant_bill_payment", remarkKeyId: "" }], { mk_merchant_bill_payment: { id: "mk_merchant_bill_payment", text: "BILL PAYMENT", role: "payee", source: "bank text" } });
  ok("a row already saved as bank text with the same text is moved to counterparty printed", oldBook.transactions[0].printedKey === true && oldBook.matchKeys[oldBook.transactions[0].matchKeyId].source === "counterparty printed");
  // not offered
  const mk = (rows, rules) => { const bb = book(rows); MO.setMatchKeyBook(bb.matchKeys); return buildPrintedNameCards(bb.transactions, rules, {}, deps); };
  ok("a typed rule is not moved: no card", mk([t1, t2], [rule("r1", "IB ETAX TIN", { source: "typed" })]).length === 0);
  ok("a library rule is not moved: no card", mk([t1, t2], [rule("r1", "IB ETAX TIN", { libraryId: "lib_x", libraryVersion: 5 })]).length === 0);
  ok("an edited rule is not moved: no card", mk([t1, t2], [rule("r1", "IB ETAX TIN", { editedByYou: true })]).length === 0);
  ok("a rule that also follows other payments is not moved: no card", mk([t1, t2, row("t4", "Other", { merchant: "Ib Etax Tin Extra", aiMerchant: "IB ETAX TIN", aiKey: "IB ETAX TIN", description: "IB ETAX TIN Other" })], [rule("r1", "IB ETAX TIN")]).length === 0);
  ok("a book with a rule not on the Match model is not offered anything", mk([t1, t2], [r1, { id: "old", pattern: "zzz", category: "Expense" }]).length === 0);
  ok("a printed counterparty marked cut short is never used", mk([row("t1", "Etax Tin2", { merchant: "Ib Etax Tin", parts: { counterpartyName: "Etax Tin2", cutShort: true } })], [r1]).length === 0);
  ok("a printed counterparty that is only a number is never used", mk([row("t1", "98860 34872", { merchant: "Ib Etax Tin" })], [r1]).length === 0);
  ok("a row with a usable AI name is never offered", mk([row("t1", "Etax Tin2", { merchant: "Ib Etax Tin", aiMerchant: "ETAX TIN2", aiKey: "ETAX TIN2", description: "IB: ETAX TIN2 0045" })], [r1]).length === 0);
  // no rule follows them
  const lone = row("t5", "Shop Name Pvt", { merchant: "Guess Shop", category: "Expense" });
  const cl = mk([lone], []);
  ok("payments no rule follows: a card that says nothing else changes, and yes only changes the rows", cl.length === 1 && cl[0].ruleId === null && /No rule follows/.test(cl[0].why) && (() => { const y = answerPrintedName([lone], [], {}, cl[0], PRINTED_YES); return y.transactions[0].printedKey === true && y.rules.length === 0; })(), cl);
  ok("payments no rule follows but a rule would pick them under the printed name: no card (their filing could change)", mk([lone], [rule("rx", "SHOP NAME PVT", { category: "Income" })]).length === 0);
  // a rule that already reads the printed text and files them the same way: they join it
  const rA = rule("rA", "IB ETAX TIN"), rB = rule("rB", "ETAX TIN2");
  const j = mk([t1, t2], [rA, rB]);
  ok("another rule already reads the printed text and files them the same way: they join it, the card says so, no rule is moved", j.length === 1 && j[0].ruleId === null && j[0].joinsRuleId === "rB" && /follow your rule/.test(j[0].why), j);
  ok("another rule reads the printed text but files them differently: no card", mk([t1, t2], [rA, rule("rB", "ETAX TIN2", { category: "Income", subCategory: "Interest" })]).length === 0);
  console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
