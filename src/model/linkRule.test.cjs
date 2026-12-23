/** Tests for the rule that only a Transfer or an Investment can name a linked account
 *  (backlog 483, decided 13 Nov). Run: node src/model/linkRule.test.cjs
 *  BW_REAL_BACKUP adds a real file (never committed): the Jagjit Singh row that started it. */
(async () => {
  const assert = require("assert"), fs = require("fs");
  const S = await import("./schema.js");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const W = await import("./writeThrough.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const mk = (data) => ({ beingWealthyBackup: true, exportedAt: "2026-11-13T00:00:00.000Z", version: 1, data });
  const acct = (id, o) => ({ id, institution: "Bank " + id, nickname: id, type: "bank", ...o });
  const tx = (id, o) => ({ id, accountId: "a1", importBatchId: "b1", date: "2026-01-05", description: "NEFT " + id, merchant: id, amount: 100, direction: "debit", category: "Expense", subCategory: "Personal", frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", ...o });
  const open = (transactions) => importV1Backup(mk({ accounts: [acct("a1"), acct("a2")], transactions }), { residue: true });

  await t("the model's rule: only Transfer and Investment can carry a link", () => {
    assert.deepStrictEqual(S.LINKABLE_CATEGORIES, ["Transfer", "Investment"]);
    for (const c of ["Expense", "Income"]) {
      assert.ok(S.validateClassification({ category: c, linkedAccountId: "a2" }).some((p) => p.includes("cannot name a linked account")), c);
      assert.deepStrictEqual(S.validateClassification({ category: c }), [], c + " with no link is fine");
      assert.deepStrictEqual(S.validateClassification({ category: c, linkedAccountId: "" }), [], c + " with an empty link is no link");
    }
    for (const [c, sub] of [["Transfer", "Self"], ["Transfer", "Debt Payment"], ["Investment", "Add"]]) assert.deepStrictEqual(S.validateClassification({ category: c, subCategory: sub, linkedAccountId: "a2" }), [], c + "/" + sub);
    // External: the other side is outside your accounts, so no link either (decided 13 Nov)
    assert.strictEqual(S.validateClassification({ category: "Transfer", subCategory: "External", linkedAccountId: "a2" }).length, 1, "Transfer / External refuses a link");
    assert.deepStrictEqual(S.validateClassification({ category: "Transfer", subCategory: "External" }), [], "Transfer / External with no link is fine");
  });

  await t("a Transfer / External row loses its link at the door and is listed", () => {
    const { report, out } = (() => { const r = open([tx("x", { category: "Transfer", subCategory: "External", linkedAccountId: "a2" })]); return { report: r.report, out: P.projectTransactions(r.store) }; })();
    assert.strictEqual(report.repaired[0].count, 1);
    assert.strictEqual(out.find((r) => r.id === "x").linkedAccountId, undefined);
  });

  await t("an event or a rule that breaks the rule is refused, with the reason", () => {
    const e = { id: "e1", accountId: "a1", date: "2026-01-05", amount: 1, direction: "out", sourceType: "typed", classification: { category: "Expense", subCategory: "Personal", linkedAccountId: "a2" } };
    assert.ok(S.validateEvent(e).some((p) => p.includes("Expense cannot name a linked account")));
    assert.deepStrictEqual(S.validateEvent({ ...e, classification: { category: "Transfer", subCategory: "Self", linkedAccountId: "a2" } }), []);
    assert.ok(S.validateRule({ id: "r1", pattern: "x", source: "typed", classification: { category: "Income", linkedAccountId: "a2" } }).length > 0);
  });

  await t("an import takes the link off an Expense or Income row, lists it, and leaves everything else on the row", () => {
    const rows = [tx("e", { linkedAccountId: "a2" }), tx("i", { category: "Income", subCategory: "Salary", direction: "credit", linkedAccountId: "a2" })];
    const { store, report } = open(rows);
    assert.deepStrictEqual(report.problems, []);
    assert.strictEqual(report.repaired[0].count, 2);
    assert.deepStrictEqual(report.repaired[0].rows.map((r) => r.id).sort(), ["e", "i"]);
    assert.strictEqual(store.events.e.classification.linkedAccountId, undefined);
    const out = P.projectTransactions(store);
    const e = out.find((r) => r.id === "e");
    assert.strictEqual(e.linkedAccountId, undefined, "the lists the screens read carry no link either");
    const { linkedAccountId, ...rest } = rows[0];
    assert.deepStrictEqual(Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined && v !== false)), Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)), "nothing else on the row changed");
  });

  await t("Transfer (not External) and Investment keep their link, and a row with no category yet is left alone", () => {
    const rows = [tx("s", { category: "Transfer", subCategory: "Self", linkedAccountId: "a2" }), tx("n", { category: "Investment", subCategory: "Add", linkedAccountId: "a2" }), tx("u", { category: null, subCategory: null, linkedAccountId: "a2" })];
    const { report, out } = (() => { const r = open(rows); return { report: r.report, out: P.projectTransactions(r.store) }; })();
    assert.strictEqual(report.repaired, undefined, "nothing to repair");
    for (const id of ["s", "n", "u"]) assert.strictEqual(out.find((r) => r.id === id).linkedAccountId, "a2", id);
  });

  await t("a screen that changes a Transfer to an Expense without clearing its link gets the row back with no link (Re-apply rules does this)", () => {
    const s0 = open([tx("s", { category: "Transfer", subCategory: "Self", linkedAccountId: "a2" }), tx("k", { category: "Transfer", subCategory: "Self", linkedAccountId: "a2" })]).store;
    const l = W.PROJECT.transactions(s0);
    const next = l.map((r) => (r.id === "s" ? { ...r, category: "Expense", subCategory: "Personal" } : r));
    const s1 = W.writeList(s0, "transactions", l, next);
    const out = W.PROJECT.transactions(s1);
    assert.strictEqual(out.find((r) => r.id === "s").category, "Expense");
    assert.strictEqual(out.find((r) => r.id === "s").linkedAccountId, undefined);
    assert.strictEqual(out.find((r) => r.id === "k").linkedAccountId, "a2", "the other row is untouched");
    assert.strictEqual(s1.events.s.classification.linkedAccountId, undefined);
  });

  const L = await import("./linkRule.js");
  const B = await import("./backupV2.js");
  const bad = () => { // a store as it was saved before the rule: the event and a rule carry a link their category cannot have
    const { store } = open([tx("e", { category: "Transfer", subCategory: "Self", linkedAccountId: "a2" }), tx("k", { category: "Transfer", subCategory: "Self", linkedAccountId: "a2" })]);
    return { ...store, events: { ...store.events, e: { ...store.events.e, classification: { ...store.events.e.classification, category: "Expense", subCategory: "Personal" } } } };
  };

  await t("a store saved before the rule has the link taken off on load, and nothing else on the record changes", () => {
    const old = bad();
    assert.deepStrictEqual(L.impossibleLinkIds(old), { events: ["e"], rules: [] });
    const fixed = L.removeImpossibleLinks(old);
    assert.strictEqual(fixed.events.e.classification.linkedAccountId, undefined);
    assert.strictEqual(fixed.events.e.classification.category, "Expense");
    assert.strictEqual(fixed.events.k, old.events.k, "the other record is the same object");
    assert.strictEqual(L.removeImpossibleLinks(fixed), fixed, "a clean store is returned as it is");
  });

  await t("a version 2 backup made before the rule is read with the link taken off, not refused", () => {
    const file = JSON.parse(JSON.stringify(B.buildBackupV2(bad(), "2026-11-13T00:00:00.000Z")));
    const got = B.readBackup(file);
    assert.deepStrictEqual(got.report.problems, []);
    assert.strictEqual(got.report.repaired[0].count, 1);
    assert.strictEqual(got.store.events.e.classification.linkedAccountId, undefined);
    assert.strictEqual(got.store.events.k.classification.linkedAccountId, "a2");
  });

  const real = process.env.BW_REAL_BACKUP;
  if (real && fs.existsSync(real)) {
    await t("a real backup: the Jagjit Singh row has no link, the rest of its classification is as it was, and no Expense or Income event has one", () => {
      const payload = JSON.parse(fs.readFileSync(real, "utf8"));
      const was = payload.data.transactions.find((r) => r.id === "txn_udfwvj9y");
      const stale = payload.data.transactions.filter((r) => r.linkedAccountId && (["Expense", "Income"].includes(r.category) || (r.category === "Transfer" && r.subCategory === "External")));
      const { store, report } = importV1Backup(payload, { residue: true });
      assert.deepStrictEqual(report.problems, []);
      if (was && was.linkedAccountId) {
        const out = P.projectTransactions(store).find((r) => r.id === "txn_udfwvj9y");
        assert.strictEqual(out.linkedAccountId, undefined);
        for (const f of ["category", "subCategory", "control", "purpose", "frequencyClass", "frequency", "merchant", "matchedRuleId", "amount", "date"]) assert.strictEqual(out[f] == null ? null : out[f], was[f] == null ? null : was[f], f);
      }
      assert.strictEqual(report.repaired ? report.repaired[0].count : 0, stale.length, "every stale row is listed");
      for (const e of Object.values(store.events)) if (e.classification && ["Expense", "Income"].includes(e.classification.category)) assert.strictEqual(e.classification.linkedAccountId, undefined, e.id);
      console.log("   (" + stale.length + " rows repaired in this backup)");
    });
  } else console.log("skip - real backup (set BW_REAL_BACKUP to run it)");

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
