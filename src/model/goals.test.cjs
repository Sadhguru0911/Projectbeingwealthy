/** Tests for A4 (backlog 761, 764, 765): the goal's defined fields (rates and whether the person chose them, the yearly
 *  increase, the state, the retirement block, the owner) are written through the store and come back to the screens exactly.
 *  Run: node src/model/goals.test.cjs */
(async () => {
  const assert = require("assert");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const S = await import("./schema.js");
  const People = await import("./people.js");
  const R = await import("./residue.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const mk = (goals) => ({ beingWealthyBackup: true, exportedAt: "2026-12-13T00:00:00.000Z", version: 1, data: { accounts: [], transactions: [], goals } });
  const trip = (goals) => { const { store } = importV1Backup(mk(goals), { residue: true }); const n = People.normalizeBook(store); return { store: n, out: P.projectData(n) }; };
  const base = { id: "g1", name: "House", type: "house", yearsToGoal: 8, costToday: 5000000, costIsEstimate: false, inflationRate: 10, returnRate: 12, createdAt: Date.UTC(2026, 11, 1, 10) };

  await t("a goal as an earlier build wrote it comes back exactly, and no new field appears on it", () => {
    const { out } = trip([base]);
    assert.ok(R.deepEqualLoose(base, out.goals[0]), JSON.stringify(out.goals[0]));
    for (const k of S.GOAL_EXTRA_FIELDS) assert.strictEqual(out.goals[0][k], undefined, k);
  });

  await t("the new fields are stored on the goal as defined fields and shown to the screens as they are", () => {
    const g = { ...base, amountBasis: "onDate", inflationIsSuggested: true, returnIsSuggested: false, returnChoice: "balanced", sipStepUpPct: 7, state: "paused", reviewedOn: "2026-12-13",
      retirement: { monthlySpendToday: 60000, withdrawalRatePct: 3.5, otherIncome: [{ label: "Rent", perYearToday: 120000, fromAge: 60, toAge: 90, afterTax: true }], oneTimeExpenses: [{ label: "Wedding", costToday: 500000, atAge: 62 }] } };
    const { store, out } = trip([g]);
    for (const k of ["amountBasis", "inflationIsSuggested", "returnIsSuggested", "returnChoice", "sipStepUpPct", "state", "reviewedOn"]) assert.strictEqual(store.goals.g1[k], g[k], k);
    assert.deepStrictEqual(store.goals.g1.retirement, g.retirement);
    assert.strictEqual(store.goals.g1.legacy && store.goals.g1.legacy.sipStepUpPct, undefined, "not left in the residue");
    assert.ok(R.deepEqualLoose(g, out.goals[0]), JSON.stringify(out.goals[0]));
  });

  await t("the short-goal choices (funding method, spend group, account to pay from) are defined fields now, not residue", () => {
    const g = { id: "s1", name: "Trip", type: "shortterm", yearsToGoal: 0.5, costToday: 100000, inflationRate: 0, returnRate: 0, createdAt: Date.UTC(2026, 11, 1), fundingMethod: "account", spendGroup: "Travel", payFromAccountId: "a9", targetDate: "2027-03-01", reserveMonthly: 0, reserveAlready: 0 };
    const { store, out } = trip([g]);
    assert.strictEqual(store.goals.s1.fundingMethod, "account");
    assert.strictEqual(store.goals.s1.spendGroup, "Travel");
    assert.strictEqual(store.goals.s1.payFromAccountId, "a9");
    assert.ok(!store.goals.s1.legacy || store.goals.s1.legacy.fundingMethod === undefined);
    assert.ok(R.deepEqualLoose(g, out.goals[0]));
  });

  await t("a goal owned by someone else keeps its owner through the screens' list; the person's own goals show no owner", () => {
    const { store, out } = trip([{ ...base, ownerId: "household" }, { ...base, id: "g2", ownerId: "self" }, { ...base, id: "g3" }]);
    assert.strictEqual(store.goals.g1.ownerId, "household");
    assert.strictEqual(store.goals.g2.ownerId, "self");
    assert.strictEqual(store.goals.g3.ownerId, "self", "filled in by the normalizer");
    assert.strictEqual(out.goals[0].ownerId, "household");
    assert.strictEqual(out.goals[1].ownerId, "self", "as the list said it (the residue keeps it)");
    assert.strictEqual(out.goals[2].ownerId, undefined);
  });

  await t("values outside the definitions are refused, with a reason", () => {
    const bad = (o) => S.validateGoal({ id: "g", name: "x", ...o });
    assert.ok(bad({ amountBasis: "later" })[0].includes("amountBasis"));
    assert.ok(bad({ returnChoice: "wild" })[0].includes("returnChoice"));
    assert.ok(bad({ state: "done" })[0].includes("state"));
    assert.ok(bad({ inflationIsSuggested: "yes" })[0].includes("inflationIsSuggested"));
    assert.ok(bad({ sipStepUpPct: -1 })[0].includes("sipStepUpPct"));
    assert.ok(bad({ reviewedOn: "yesterday" })[0].includes("reviewedOn"));
    assert.ok(bad({ retirement: { withdrawalRatePct: "3.5" } })[0].includes("withdrawalRatePct"));
    assert.ok(bad({ retirement: { otherIncome: [{ perYearToday: 1 }] } })[0].includes("otherIncome"));
    assert.ok(bad({ retirement: { oneTimeExpenses: [{ label: "x", atAge: -1 }] } })[0].includes("atAge"));
    assert.deepStrictEqual(bad({ amountBasis: "today", returnChoice: "custom", state: "achieved", sipStepUpPct: 0, retirement: {} }), []);
  });

  await t("backlog 787: tags with a share, the archived state and a planned lumpsum are stored and come back exactly; a whole holding stores no share", () => {
    const g = { ...base, state: "archived", lumpsumPlanned: 150000, assignedInstrumentKeys: ["name:a|", "acct:pf1"], assignedShares: { "name:a|": 40 } };
    const { store, out } = trip([g]);
    const allocs = Object.values(store.allocations);
    assert.strictEqual(allocs.length, 2);
    assert.strictEqual(allocs.find((a) => a.accountId === "name:a|").share, 40);
    assert.strictEqual(allocs.find((a) => a.accountId === "acct:pf1").share, undefined);
    assert.deepStrictEqual(out.goals[0].assignedShares, { "name:a|": 40 });
    assert.deepStrictEqual(out.goals[0].assignedInstrumentKeys, ["name:a|", "acct:pf1"]);
    assert.strictEqual(out.goals[0].state, "archived");
    assert.strictEqual(out.goals[0].lumpsumPlanned, 150000);
    const plain = trip([{ ...base, assignedInstrumentKeys: ["name:a|"] }]).out.goals[0];
    assert.strictEqual(plain.assignedShares, undefined, "a goal without shares gets none");
  });

  await t("backlog 787: an allocation's share must be above 0 and at most 100; the lumpsum must not be negative", () => {
    const a = { id: "x", goalId: "g1", accountId: "k" };
    assert.deepStrictEqual(S.validateAllocation({ ...a, share: 50 }), []);
    assert.deepStrictEqual(S.validateAllocation({ ...a, share: 100 }), []);
    for (const bad of [0, -5, 101, "50", NaN]) assert.ok(S.validateAllocation({ ...a, share: bad })[0].includes("share"), String(bad));
    assert.ok(S.validateGoal({ id: "g", name: "n", lumpsumPlanned: -1 })[0].includes("lumpsumPlanned"));
    assert.deepStrictEqual(S.validateGoal({ id: "g", name: "n", state: "archived" }), []);
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.log("FAILED:", e.message); process.exit(1); });
