// Backlog #185: a card bill payment appears as a bank debit AND a credit on the card statement. Only the bank side may count.
const E = require("./inproc-engine.cjs"); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const accounts = [{ id: "b1", type: "bank", nickname: "Bank" }, { id: "c1", type: "creditCard", nickname: "Card" }];
const tx = []; let n = 0;
["2026-05-13", "2026-06-13", "2026-07-13", "2026-08-13"].forEach((date) => {
  const base = { date, amount: 50000, category: "Transfer", subCategory: "Debt Payment", frequencyClass: "Recurring", frequency: "Monthly", linkedAccountId: "c1", merchant: "Card" };
  tx.push({ ...base, id: "t" + n++, accountId: "b1", direction: "debit" });
  tx.push({ ...base, id: "t" + n++, accountId: "c1", direction: "credit" });
});
// a card-side spend wrongly tagged as a debt payment must not become a commitment date either
tx.push({ id: "t" + n++, date: "2026-07-02", amount: 9000, category: "Transfer", subCategory: "Debt Payment", frequencyClass: "Recurring", frequency: "Monthly", linkedAccountId: "c1", merchant: "Card", accountId: "c1", direction: "debit" });
const c = E.computeRecurringCommitments(tx, accounts, [], []);
ok(c.length === 1, "one commitment");
ok(c[0].occurrenceCount === 4, "4 bank payments, not 8/9 (got " + c[0].occurrenceCount + ")");
ok(c[0].transactionIds.every((id) => tx.find((t) => t.id === id).accountId === "b1"), "only bank rows");
const b = E.computeAmountBehaviors(tx, [], accounts);
ok(b[c[0].key].observationCount === 4, "amount behaviour counts 4 (got " + b[c[0].key].observationCount + ")");
const b0 = E.computeAmountBehaviors(tx, []);
ok(b0[c[0].key].observationCount > 4, "without accounts the old behaviour is unchanged");
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
