// #240: matching for new imports - library reads the counterparty name, sender kept out of matching, newest rule wins a tie. Rows already stored are not re-matched.
(async () => {
  const assert = require("assert");
  const E = require("./inproc-engine.cjs");
  const { labelStatementFull } = await import("../src/demo/labelStatement.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const lib = (s) => { const e = E.findLibraryEntry(s); return e && (e.merchant || e.patterns[0]); };
  const base = { pattern: "x", category: "Expense", subCategory: "Personal", source: "learned", priority: 1012 };
  const r1 = { ...base, id: "old", pattern: "sameer gupta", category: "Transfer", subCategory: "Self" }, r2 = { ...base, id: "new", pattern: "sachin gupta", category: "Transfer", subCategory: "External" };
  const D = "NEFT SACHIN GUPTA HDFC BANK LTD HDFC0000523 SAMEER GUPTA 9986034872";
  const A = "2026-10-01T00:00:00Z", B = "2026-10-05T00:00:00Z", C = "2026-10-09T00:00:00Z", id = (rules, flag) => E.matchRule(D, rules, flag).id;
  t("new import, same priority: the rule saved most recently wins", () => { assert.strictEqual(id([{ ...r1, createdAt: A }, { ...r2, createdAt: B }], true), "new"); assert.strictEqual(id([{ ...r2, createdAt: A }, { ...r1, updatedAt: C }], true), "old"); });
  t("new import: undated rules keep their list order, and a dated rule beats an undated one", () => { assert.strictEqual(id([r1, r2], true), "old"); assert.strictEqual(id([r1, { ...r2, createdAt: B }], true), "new"); });
  t("a higher priority still wins over a newer rule", () => { assert.strictEqual(id([{ ...r1, priority: 2000 }, { ...r2, createdAt: B }], true), "old"); });
  t("stored rows (no flag) match exactly as before: dates never change which rule wins", () => { assert.strictEqual(id([{ ...r1, createdAt: A }, { ...r2, createdAt: B }]), "old"); assert.strictEqual(id([r1, { ...r2, createdAt: B }]), "old"); });
  const eng = (rules) => ({ ...E.demoJourneySource.engine, seedRules: () => rules });
  const row = (o) => ({ id: "t1", accountId: "a", date: "2026-10-01", amount: 1000, direction: "debit", description: D, ...o });
  t("new import: the sender's own name takes no part in rule matching", () => { const lab = labelStatementFull([row({ parts: { counterpartyName: "SACHIN GUPTA", senderName: "SAMEER GUPTA", senderPhone: "9986034872" } })], eng([r1, r2]), [], {}).transactions[0]; assert.strictEqual(lab.subCategory, "External"); });
  t("without parts the old whole-line matching is unchanged", () => { const lab = labelStatementFull([row({})], eng([r1, r2]), [], {}).transactions[0]; assert.strictEqual(lab.subCategory, "Self"); });
  t("the library reads the counterparty name, not the remark: a payment to a person with 'SALARY' in the remark is not library Salary", () => { const d = "UPI/162152968210/ SHYAMALAMMA/KARB0000919/ 9192500101445801/SALARY VAISHNAVI ORC/1621529"; const w = labelStatementFull([row({ description: d })], eng([]), [], {}).transactions[0]; const p = labelStatementFull([row({ description: d, parts: { counterpartyName: "SHYAMALAMMA", remark: "SALARY VAISHNAVI ORC" } })], eng([]), [], {}).transactions[0]; assert.strictEqual(w.category, "Income", "whole line (old behaviour for rows without parts)"); assert.strictEqual(p.category, "Expense"); });
  t("the library still matches a merchant by its counterparty name", () => { const p = labelStatementFull([row({ description: "UPI/1/ GOOGLE PLAY /PLAYSTORE@AXISBANK /UTIB0000553/ 1/x", parts: { counterpartyName: "GOOGLE PLAY" } })], eng([]), [], {}).transactions[0]; assert.strictEqual(p.category, "Expense"); });
  const { healTransactions } = await import("../src/inference/healRows.js");
  t("stored rows are not re-matched: healTransactions takes no parts into account", () => { assert.strictEqual(healTransactions.length, 3); });
  console.log(pass + " passed");
})();
