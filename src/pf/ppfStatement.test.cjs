/** V5.7 step 7 (backlog 655): the PPF statement reader's clean-up and checks, what the form gets, the bank-side pointer and the EPS note. Run: node src/pf/ppfStatement.test.cjs */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const P = await import("./ppfStatement.js");
  const F = await import("./pfFields.js");
  const A = await import("./ppfAsk.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  // Made-up statement: one year, two deposits, the yearly interest, one withdrawal. Opening 100000.
  const base = () => ({
    document_type: "ppf_statement", institution: "State Bank of India", account_number: "XXXX0001234", period_from: "2024-04-01", period_to: "2025-03-31",
    opening: { date: "2024-04-01", amount: 100000, quote: "Opening balance 1,00,000.00" },
    lines: [
      { date: "2024-04-10", particulars: "BY CASH DEPOSIT", credit: 50000, debit: null, balance: 150000, kind: "deposit" },
      { date: "2024-09-15", particulars: "WITHDRAWAL", credit: null, debit: 20000, balance: 130000, kind: "withdrawal" },
      { date: "2025-01-05", particulars: "BY TRANSFER SUBSCRIPTION", credit: 30000, debit: null, balance: 160000, kind: "deposit" },
      { date: "2025-03-31", particulars: "INTEREST 2024-25", credit: 11360.5, debit: null, balance: 171360.5, kind: "interest" },
    ],
    closing: { date: "2025-03-31", amount: 171360.5, quote: "Closing balance 1,71,360.50" },
  });

  t("a clean statement passes every check and gives the balance, the rows and the totals", () => {
    const r = P.readPpfStatement(base());
    assert.ok(r.isStatement); assert.strictEqual(r.institution, "State Bank of India"); assert.strictEqual(r.accountNumber, "XXXX0001234");
    assert.deepStrictEqual(r.checks.map((c) => c.id + ":" + c.ok), ["balances:true", "balance:true", "running:true"]);
    assert.strictEqual(r.notAdding, false); assert.strictEqual(r.closing.amount, 171360.5);
    assert.deepStrictEqual(r.totals, { deposits: 80000, interest: 11360.5, withdrawals: 20000 });
    assert.deepStrictEqual(r.lines.map((l) => l.kind + ":" + l.direction), ["deposit:in", "withdrawal:out", "deposit:in", "interest:in"]);
  });
  t("a wrong closing balance fails the balance check, is shown, and is not hidden", () => {
    const b = base(); b.closing.amount = 171000;
    const r = P.readPpfStatement(b); const c = r.checks.find((x) => x.id === "balance");
    assert.strictEqual(c.ok, false); assert.deepStrictEqual(c.detail, { expected: 171360.5, printed: 171000 }); assert.ok(r.notAdding);
  });
  t("a row missing from the page breaks the running balance and names the row", () => {
    const b = base(); b.lines.splice(1, 1);
    const r = P.readPpfStatement(b); const c = r.checks.find((x) => x.id === "running");
    assert.strictEqual(c.ok, false); assert.strictEqual(c.detail.row, 2);
  });
  t("no opening balance: the balance check is not run and says why (never passed by default)", () => {
    const b = base(); b.opening = null;
    const r = P.readPpfStatement(b); assert.strictEqual(r.checks.find((x) => x.id === "balance").ok, null); assert.strictEqual(r.checks.find((x) => x.id === "balances").ok, false);
  });
  t("no printed closing: the last row's balance stands in and says so", () => {
    const b = base(); b.closing = null;
    const r = P.readPpfStatement(b); assert.strictEqual(r.closing.amount, 171360.5); assert.strictEqual(r.closing.from, "last row");
  });
  t("the column an amount is printed in decides its direction, whatever kind the model said", () => {
    const b = base(); b.lines[1].kind = "deposit";
    const r = P.readPpfStatement(b); assert.strictEqual(r.lines[1].direction, "out"); assert.strictEqual(r.lines[1].kind, "withdrawal"); assert.ok(r.problems.some((p) => /debit column/.test(p)));
  });
  t("a row with no amount, or two amounts, is left out and named", () => {
    const b = base(); b.lines.push({ date: "2025-03-31", particulars: "x", credit: null, debit: null, balance: null, kind: "other" }, { date: "2025-03-31", particulars: "y", credit: 5, debit: 5, balance: null, kind: "other" });
    const r = P.readPpfStatement(b); assert.strictEqual(r.lines.length, 4); assert.strictEqual(r.problems.filter((p) => /left out/.test(p)).length, 2);
  });
  t("an interest row with no kind is recognised by its words", () => {
    const b = base(); delete b.lines[3].kind;
    assert.strictEqual(P.readPpfStatement(b).lines[3].kind, "interest");
  });
  t("not a PPF statement, or nothing at all, does not throw and is not accepted", () => {
    assert.strictEqual(F.ppfFields({ document_type: "other" }), null); assert.strictEqual(F.ppfFields(null), null);
    assert.strictEqual(P.readPpfStatement(undefined).isStatement, false);
  });

  t("the form gets the closing balance as the value, the kind PPF, no invested value, and every row as a NON-CASH event", () => {
    const f = F.ppfFields(base());
    assert.strictEqual(f.assetSubtype, "PPF"); assert.strictEqual(f.institution, "State Bank of India"); assert.strictEqual(f.currentValue, 171360.5); assert.strictEqual(f.asOfDate, "2025-03-31"); assert.strictEqual(f.investedValue, null);
    assert.strictEqual(f.pf.events.length, 4); assert.ok(f.pf.events.every((e) => e.cash === false));
    assert.deepStrictEqual(f.pf.events.map((e) => e.category + "/" + e.subCategory), ["Investment/Add", "Investment/Redemption", "Investment/Add", "Income/Interest"]);
    assert.deepStrictEqual(f.pf.account, { pfKind: "PPF", accountNumber: "XXXX0001234", status: "active" });
    assert.strictEqual(f.note, null);
  });
  t("a balance dated before 31 March says the year's interest is not in it", () => {
    const b = base(); b.closing.date = "2024-12-31"; const f = F.ppfFields(b);
    assert.ok(/once a year, on 31 March/.test(f.note), f.note);
  });
  t("failed checks put a warning on the note and on the pf block", () => {
    const b = base(); b.closing.amount = 1; const f = F.ppfFields(b);
    assert.strictEqual(f.pf.checksFailed, true); assert.ok(/did not pass/.test(f.note));
  });

  // The EPF fixtures: the reader that was built in October, now giving form fields.
  const fx = (n) => JSON.parse(fs.readFileSync(__dirname + "/fixtures/" + n, "utf8"));
  t("an active EPF passbook: value is employee + employer, EPS is kept apart, contributions are non-cash events", () => {
    const f = F.epfFields(fx("passbook_active_year_2023.json"));
    assert.strictEqual(f.assetSubtype, "PF"); assert.strictEqual(f.currentValue, 162086); assert.deepStrictEqual(f.pf.balances, { employee: 124737, employer: 37349, pension: 63750 });
    assert.strictEqual(f.pf.events.length, 8); assert.ok(f.pf.events.every((e) => e.cash === false && e.kind === "contribution" && e.amount === 3600));
    assert.strictEqual(f.pf.account.status, "active"); assert.strictEqual(f.pf.checksFailed, false);
  });
  t("a closed EPF passbook: value 0, pension kept, the claim is a non-cash withdrawal and the interest an income event", () => {
    const f = F.epfFields(fx("passbook_closed_by_claim_2022.json"));
    assert.strictEqual(f.currentValue, 0); assert.strictEqual(f.pf.balances.pension, 127591); assert.strictEqual(f.pf.account.status, "closed");
    assert.deepStrictEqual(f.pf.events.map((e) => e.kind + ":" + e.direction + ":" + e.category), ["withdrawal:out:Investment", "interest:in:Income"]);
    assert.ok(/marked closed/.test(f.note));
  });
  t("not an EPF passbook gives nothing", () => { assert.strictEqual(F.epfFields({ document_type: "other" }), null); });

  // The bank side: a PPF deposit and the bank debit that paid it are one movement of money, pointed at, never added.
  const accounts = [{ id: "b1", type: "bank" }, { id: "c1", type: "creditCard" }, { id: "p1", type: "otherInvestment" }];
  const txns = [
    { id: "t1", accountId: "b1", date: "2024-04-09", amount: 50000, direction: "debit" },
    { id: "t2", accountId: "b1", date: "2024-09-16", amount: 20000, direction: "credit" },
    { id: "t3", accountId: "c1", date: "2025-01-05", amount: 30000, direction: "debit" },
  ];
  t("a PPF deposit points at the bank debit that paid it; a withdrawal at the bank credit; a card row or a far date does not match", () => {
    const f = F.ppfFields(base()); const m = F.matchBankSide(f.pf.events, txns, accounts, "PPF");
    assert.strictEqual(m[0].id, "t1"); assert.strictEqual(m[1].id, "t2"); assert.strictEqual(m[2], null); assert.strictEqual(m[3], null);
  });
  t("one bank row is used once", () => {
    const ev = [{ kind: "deposit", date: "2024-04-10", amount: 50000 }, { kind: "deposit", date: "2024-04-11", amount: 50000 }];
    const m = F.matchBankSide(ev, txns, accounts, "PPF"); assert.strictEqual(m[0].id, "t1"); assert.strictEqual(m[1], null);
  });
  t("an EPF contribution never matches a bank row, even for the same amount (it has no bank side)", () => {
    const ev = [{ kind: "contribution", date: "2024-04-10", amount: 50000 }];
    assert.strictEqual(F.matchBankSide(ev, txns, accounts, "EPF")[0], null);
  });
  t("matching changes nothing it was given", () => {
    const f = F.ppfFields(base()); const before = JSON.stringify([f.pf.events, txns]); F.matchBankSide(f.pf.events, txns, accounts, "PPF"); assert.strictEqual(JSON.stringify([f.pf.events, txns]), before);
  });

  // The Net Worth note.
  t("the EPS note adds the newest pension balance of each EPF account, and counts nothing else", () => {
    const acc = [{ id: "a", type: "otherInvestment", pfKind: "EPF" }, { id: "b", type: "otherInvestment", pfKind: "EPF" }, { id: "c", type: "otherInvestment", pfKind: "PPF" }, { id: "d", type: "otherInvestment", assetSubtype: "FD" }];
    const oi = [
      { accountId: "a", asOfDate: "2023-01-01", pf: { balances: { pension: 50000 } } }, { accountId: "a", asOfDate: "2024-01-01", pf: { balances: { pension: 60000 } } },
      { accountId: "b", asOfDate: "2024-01-01", pf: { balances: { pension: 7500 } } }, { accountId: "c", asOfDate: "2024-01-01", pf: { balances: { balance: 9 } } },
    ];
    assert.deepStrictEqual(F.epsNote(acc, oi), { total: 67500, accounts: 2 });
    assert.strictEqual(F.epsNote(acc, []), null);
  });

  // The call: schema first, then once more without it on a 400.
  await (async () => {
    let calls = [];
    const fake = async (url, init) => { const body = JSON.parse(init.body); calls.push(!!body.generationConfig.responseSchema); if (calls.length === 1) return { status: 400, ok: false, json: async () => ({}) }; return { status: 200, ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(base()) }] } }] }) }; };
    const out = await A.askPpfStatement(["AAA"], "k", null, fake);
    assert.deepStrictEqual(calls, [true, false]); assert.strictEqual(out.answer.institution, "State Bank of India"); pass++; console.log("ok - the call retries once without the schema on HTTP 400");
  })();
  t("the prompt never asks for the holder's name or address, and says to read only what is printed", () => {
    assert.ok(/Do not return the holder's name/.test(P.PPF_PROMPT)); assert.ok(/Report only what is printed/.test(P.PPF_PROMPT)); assert.ok(!("holder_name" in P.PPF_SCHEMA.properties));
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAIL:", e.stack || e.message); process.exit(1); });
