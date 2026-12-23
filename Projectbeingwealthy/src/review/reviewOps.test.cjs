/** Tests for V5.3 (backlog 352, 464, 465; V5_SCOPE.md section 11): actions that change more than one list.
 *  Run: node src/review/reviewOps.test.cjs   (BW_REAL_BACKUP adds a real file, never committed) */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const path = require("path");
  const O = await import("./reviewOps.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  const files = [["the masked fixture", JSON.parse(fs.readFileSync(path.join(__dirname, "../model/fixtures/backup_v1_masked.json"), "utf8"))]];
  if (process.env.BW_REAL_BACKUP && fs.existsSync(process.env.BW_REAL_BACKUP)) files.push(["a real backup", JSON.parse(fs.readFileSync(process.env.BW_REAL_BACKUP, "utf8"))]);
  else console.log("skip - real backup (set BW_REAL_BACKUP to run it)");

  // every value anywhere in a record, to look for a reference to something removed
  const mentions = (value, needle) => JSON.stringify(value).includes(JSON.stringify(needle));
  const lists = (d0) => { const d = d0.data || d0; return { transactions: d.transactions || [], holdingSnapshots: d.holdingSnapshots || [], debtSchedules: d.debtSchedules || [], otherInvestments: d.otherInvestments || [], accounts: d.accounts || [], rules: d.rules || [], merchantAliases: d.merchantAliases || [] }; };

  /* ---- a small case with every kind of reference ---- */
  const A = "acc_A", B = "acc_B";
  const small = () => ({
    accounts: [{ id: A, nickname: "A" }, { id: B, nickname: "B" }],
    transactions: [
      { id: "a1", accountId: A, importBatchId: "bA" },
      { id: "b1", accountId: B, linkedTransactionId: "a1", importBatchId: "bB" },
      { id: "b2", accountId: B, linkedAccountId: A, category: "Transfer" },
      { id: "b3", accountId: B, substantiatedByAccountId: A },
      { id: "b4", accountId: B, linkedAccountId: B },
      { id: "b5", accountId: B },
    ],
    holdingSnapshots: [{ id: "s1", accountId: A }, { id: "s2", accountId: B }],
    debtSchedules: [{ id: "d1", accountId: A }, { id: "d2", accountId: B }],
    otherInvestments: [{ id: "o1", accountId: A }, { id: "o2", accountId: B }],
    rules: [{ id: "r1", pattern: "x", linkedAccountId: A }, { id: "r2", pattern: "y", linkedAccountId: B }, { id: "r3", pattern: "z" }],
  });

  t("delete account: its own records go, in every list", () => {
    const r = O.deleteAccountLists(small(), A);
    assert.deepStrictEqual(r.transactions.map((x) => x.id), ["b1", "b2", "b3", "b4", "b5"]);
    assert.deepStrictEqual(r.holdingSnapshots.map((x) => x.id), ["s2"]);
    assert.deepStrictEqual(r.debtSchedules.map((x) => x.id), ["d2"]);
    assert.deepStrictEqual(r.otherInvestments.map((x) => x.id), ["o2"]);
    assert.deepStrictEqual(r.accounts.map((x) => x.id), [B]);
  });
  t("delete account: what other records said about it is cleared (the old code left all four)", () => {
    const r = O.deleteAccountLists(small(), A);
    const byId = Object.fromEntries(r.transactions.map((x) => [x.id, x]));
    assert.strictEqual(byId.b1.linkedTransactionId, null, "link to a deleted transaction");
    assert.strictEqual(byId.b2.linkedAccountId, null, "linked account");
    assert.strictEqual(byId.b3.substantiatedByAccountId, null, "substantiated by");
    assert.strictEqual(r.rules.find((x) => x.id === "r1").linkedAccountId, null, "rule's linked account");
    assert.deepStrictEqual(r.cleared, { transactionLinks: 3, ruleLinks: 1 });
    // and the old code, a plain filter, would have left them
    const old = small(); const oldTxns = old.transactions.filter((x) => x.accountId !== A);
    assert.ok(oldTxns.some((x) => x.linkedAccountId === A) && oldTxns.some((x) => x.linkedTransactionId === "a1"), "the old behaviour left references behind");
    assert.ok(!mentions(r, A) || !r.transactions.concat(r.rules).some((x) => mentions(x, A)), "nothing else names the account");
  });
  t("delete account: records that point elsewhere are the same objects", () => {
    const s = small(); const r = O.deleteAccountLists(s, A);
    for (const id of ["b4", "b5"]) assert.strictEqual(r.transactions.find((x) => x.id === id), s.transactions.find((x) => x.id === id));
    assert.strictEqual(r.rules.find((x) => x.id === "r2"), s.rules.find((x) => x.id === "r2"));
    assert.strictEqual(r.holdingSnapshots[0], s.holdingSnapshots[1]);
  });
  t("delete account that has nothing: every list comes back as it was", () => {
    const s = small(); const r = O.deleteAccountLists(s, "nope");
    for (const k of ["transactions", "holdingSnapshots", "debtSchedules", "otherInvestments", "accounts", "rules"]) assert.strictEqual(r[k], s[k], k);
  });

  /* ---- statement batch ---- */
  const oldBatch = (prev, batchId) => { // the code as it was in App.jsx
    const deletedIds = new Set(prev.filter((x) => x.importBatchId === batchId).map((x) => x.id));
    return prev.filter((x) => x.importBatchId !== batchId).map((x) => (x.linkedTransactionId && deletedIds.has(x.linkedTransactionId) ? { ...x, linkedTransactionId: null } : x));
  };
  t("delete batch: the same result as the code it replaces (small case)", () => {
    const s = small(); const r = O.deleteBatchLists(s, A, "bA");
    assert.deepStrictEqual(r.transactions, oldBatch(s.transactions, "bA"));
  });
  for (const [name, d] of files) {
    t(`delete batch: the same result as the code it replaces, every batch (${name})`, () => {
      const l = lists(d); const batches = [...new Set(l.transactions.map((x) => x.importBatchId).filter(Boolean))];
      if (!batches.length) console.log("  (this file's transactions carry no batch id)");
      for (const b of batches) {
        const acct = (l.transactions.find((x) => x.importBatchId === b) || {}).accountId;
        const r = O.deleteBatchLists(l, acct, b);
        assert.deepStrictEqual(r.transactions, oldBatch(l.transactions, b), b);
        const a0 = l.accounts.find((a) => a.id === acct), a1 = r.accounts.find((a) => a.id === acct);
        assert.ok(!(a1.uploadHistory || []).some((h) => h.batchId === b) && !(a1.balanceHistory || []).some((h) => h.importBatchId === b));
        assert.strictEqual((a1.uploadHistory || []).length, (a0.uploadHistory || []).filter((h) => h.batchId !== b).length);
        for (const other of l.accounts.filter((a) => a.id !== acct)) assert.strictEqual(r.accounts.find((a) => a.id === other.id), other);
      }
    });
    t(`delete account: no list names the account afterwards, and nothing else is lost (${name})`, () => {
      const l = lists(d);
      for (const acc of l.accounts) {
        const r = O.deleteAccountLists(l, acc.id);
        const own = l.transactions.filter((x) => x.accountId === acc.id).length;
        assert.strictEqual(r.transactions.length, l.transactions.length - own);
        assert.strictEqual(r.accounts.length, l.accounts.length - 1);
        assert.strictEqual(r.rules.length, l.rules.length);
        for (const k of ["transactions", "holdingSnapshots", "debtSchedules", "otherInvestments", "rules"]) {
          for (const rec of r[k]) assert.ok(!mentions(rec, acc.id), `${k} ${rec.id} still names ${acc.id}`);
        }
        // a record changes only when it pointed at the account or at one of its transactions; every other record is the same object
        const gone = new Set(l.transactions.filter((x) => x.accountId === acc.id).map((x) => x.id));
        const before = new Map(l.transactions.map((x) => [x.id, x]));
        for (const rec of r.transactions) {
          const o = before.get(rec.id);
          if (rec === o) continue;
          assert.ok(o.linkedAccountId === acc.id || o.substantiatedByAccountId === acc.id || gone.has(o.linkedTransactionId), `${rec.id} changed for no reason`);
        }
      }
    });
  }

  /* ---- groups ---- */
  const grp = () => ({
    merchantAliases: [{ id: "g1", canonical: "Household Help", type: "category", variants: ["shyamalamma", "jagadish"] }, { id: "g2", canonical: "Fuel", type: "category", variants: ["hp"] }],
    rules: [{ id: "r1", pattern: "shyamalamma", group: "Household Help" }, { id: "r2", pattern: "jagadish", group: "household help" }, { id: "r3", pattern: "hp", group: "Fuel" }, { id: "r4", pattern: "z" }],
    transactions: [{ id: "t1", merchant: "shyamalamma", matchedRuleId: "r1" }, { id: "t2", merchant: "jagadish", matchedRuleId: "r2" }, { id: "t3", merchant: "hp", matchedRuleId: "r3" }],
  });
  t("rename group: the rules that named it follow, whatever the letter case; others are the same objects", () => {
    const s = grp(); const r = O.renameGroupLists(s, "g1", "Domestic Help");
    assert.strictEqual(r.merchantAliases.find((x) => x.id === "g1").canonical, "Domestic Help");
    assert.deepStrictEqual(r.rules.filter((x) => x.group === "Domestic Help").map((x) => x.id), ["r1", "r2"]);
    assert.strictEqual(r.rules.find((x) => x.id === "r3"), s.rules.find((x) => x.id === "r3"));
    assert.strictEqual(r.merchantAliases.find((x) => x.id === "g2"), s.merchantAliases.find((x) => x.id === "g2"));
  });
  t("rename group to the same name in another letter case: the rules are left as they were", () => {
    const s = grp(); const r = O.renameGroupLists(s, "g1", "household help");
    assert.strictEqual(r.rules, s.rules);
  });
  t("rename a group that is not there: nothing changes", () => {
    const s = grp(); const r = O.renameGroupLists(s, "nope", "X");
    assert.strictEqual(r.merchantAliases, s.merchantAliases); assert.strictEqual(r.rules, s.rules);
  });
  t("delete group: the rules that named it forget it, so the next import does not put the merchants back", () => {
    const s = grp(); const r = O.deleteGroupLists(s, "g1");
    assert.deepStrictEqual(r.merchantAliases.map((x) => x.id), ["g2"]);
    assert.strictEqual(r.rules.find((x) => x.id === "r1").group, undefined);
    assert.strictEqual(r.rules.find((x) => x.id === "r2").group, undefined);
    assert.strictEqual(r.rules.find((x) => x.id === "r3"), s.rules.find((x) => x.id === "r3"));
  });
  const oldRemove = (s, id, variant) => { // the code as it was in App.jsx
    const g = s.merchantAliases.find((x) => x.id === id);
    const groups = s.merchantAliases.map((x) => (x.id === id ? { ...x, variants: x.variants.filter((v) => v !== variant) } : x)).filter((x) => x.variants.length > 0);
    let rules = s.rules;
    if (g) { const ruleIds = new Set(s.transactions.filter((x) => (x.merchant || x.description) === variant && x.matchedRuleId).map((x) => x.matchedRuleId)); rules = s.rules.map((x) => (x.group && x.group.toLowerCase() === g.canonical.toLowerCase() && ruleIds.has(x.id) ? { ...x, group: undefined } : x)); }
    return { merchantAliases: groups, rules };
  };
  t("remove a merchant from a group: the same result as the code it replaces", () => {
    for (const [id, v] of [["g1", "shyamalamma"], ["g1", "jagadish"], ["g2", "hp"], ["g2", "nothing"], ["nope", "hp"]]) {
      const s = grp(); const r = O.removeVariantLists(s, id, v), o = oldRemove(s, id, v);
      assert.deepStrictEqual(r.merchantAliases, o.merchantAliases, id + v); assert.deepStrictEqual(r.rules, o.rules, id + v);
    }
  });
  t("remove the last merchant: the group goes", () => {
    const r = O.removeVariantLists(grp(), "g2", "hp");
    assert.deepStrictEqual(r.merchantAliases.map((x) => x.id), ["g1"]);
  });
  for (const [name, d] of files) {
    t(`groups: every group, every merchant, same as the old code (${name})`, () => {
      const l = lists(d); let n = 0;
      for (const g of l.merchantAliases) for (const v of g.variants) { n++; const r = O.removeVariantLists(l, g.id, v), o = oldRemove(l, g.id, v); assert.deepStrictEqual(r, o); }
      for (const g of l.merchantAliases) {
        const r = O.renameGroupLists(l, g.id, g.canonical + " X");
        assert.ok(!r.rules.some((x) => x.group && x.group.toLowerCase() === g.canonical.toLowerCase()), "a rule still names the old name");
        const dl = O.deleteGroupLists(l, g.id);
        assert.ok(!dl.rules.some((x) => x.group && x.group.toLowerCase() === g.canonical.toLowerCase()));
        assert.strictEqual(dl.merchantAliases.length, l.merchantAliases.length - 1);
      }
      console.log(`  (${l.merchantAliases.length} groups, ${n} merchants)`);
    });
  }

  /* ---- rows that name a rule that is going (backlog 431) ---- */
  const rows = () => [
    { id: "t1", description: "swiggy 1", category: "Expense", matchedRuleId: "r1" },
    { id: "t2", description: "swiggy 2", category: "Expense", matchedRuleId: "r1", handEdited: true },
    { id: "t3", description: "zomato", category: "Expense", matchedRuleId: "r2" },
    { id: "t4", description: "other", category: "Expense" },
    { id: "t5", description: "swiggy 3", category: "Expense", matchedRuleId: "ghost" },
  ];
  t("forget a rule: rows that named it name the rule that now applies, or nothing and keep their label", () => {
    const before = rows();
    const pick = (x) => (x.description.startsWith("swiggy") ? "r9" : null);
    const out = O.forgetRuleLinks(before, ["r1", "r2"], pick);
    assert.strictEqual(out[0].matchedRuleId, "r9");
    assert.strictEqual(out[1].matchedRuleId, "r9", "a row edited by hand is pointed at it too");
    assert.ok(!("matchedRuleId" in out[2]), "nothing applies: no id");
    assert.strictEqual(out[2].category, "Expense", "the label stays");
    assert.strictEqual(out[3], before[3], "a row that named neither is the same object");
    assert.strictEqual(out[4], before[4], "a row that names something else is not touched here");
    assert.strictEqual(before[0].matchedRuleId, "r1", "the input is not changed");
  });
  t("forget a rule: nothing going means the same list", () => {
    const l = rows();
    assert.strictEqual(O.forgetRuleLinks(l, [], () => "x"), l);
    assert.strictEqual(O.forgetRuleLinks(l, ["nothing-names-this"], () => "x"), l);
  });
  t("dangling ids: rows naming a rule that is not there let go; a row that names a rule that is there is the same object", () => {
    const l = rows();
    const r = O.healDanglingRuleIds(l, [{ id: "r1" }, { id: "r2" }], () => null);
    assert.strictEqual(r.changed, 1);
    assert.ok(!("matchedRuleId" in r.transactions[4]));
    assert.strictEqual(r.transactions[0], l[0]);
    const again = O.healDanglingRuleIds(r.transactions, [{ id: "r1" }, { id: "r2" }], () => null);
    assert.strictEqual(again.changed, 0); assert.strictEqual(again.transactions, r.transactions);
  });
  t("repair: a rule whose repaired pattern another rule already has is dropped and says which rule took its place", () => {
    const rules = [{ id: "a", pattern: "old a" }, { id: "b", pattern: "keep" }, { id: "c", pattern: "old c" }];
    const plan = [{ rule: rules[0], res: { ok: true, pattern: "keep" } }, { rule: rules[2], res: { ok: true, pattern: "fresh" } }, { rule: { id: "z", pattern: "z" }, res: { ok: false } }];
    const m = O.mergeRepairedRules(rules, plan, (p) => p.length + 1000);
    assert.deepStrictEqual(m.rules.map((x) => x.id), ["b", "c"]);
    assert.deepStrictEqual(m.rules.find((x) => x.id === "c"), { id: "c", pattern: "fresh", priority: 1005 });
    assert.deepStrictEqual([...m.dropped], [["a", "b"]]);
  });
  for (const [name, d] of files) {
    t(`rules: deleting every rule one at a time leaves no row naming a rule that is gone (${name})`, () => {
      const l = lists(d); const have = new Set(l.rules.map((r) => r.id));
      const named = l.transactions.filter((x) => x.matchedRuleId);
      let danglingBefore = named.filter((x) => !have.has(x.matchedRuleId)).length;
      let txns = l.transactions, remaining = l.rules;
      for (const r of l.rules) {
        remaining = remaining.filter((x) => x.id !== r.id);
        txns = O.forgetRuleLinks(txns, [r.id], () => null);
      }
      assert.ok(txns.every((x) => !x.matchedRuleId || !have.has(x.matchedRuleId)), "a row still names a deleted rule");
      assert.ok(txns.every((x, i) => x.category === l.transactions[i].category), "no label moved");
      const h = O.healDanglingRuleIds(l.transactions, l.rules, () => null);
      assert.strictEqual(h.changed, danglingBefore);
      console.log(`  (${named.length} rows name a rule, ${danglingBefore} name one that is not there)`);
    });
  }
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
