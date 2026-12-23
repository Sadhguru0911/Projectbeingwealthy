/** Tests for sliceDemo.js. Run: node src/demo/sliceDemo.test.cjs */
globalThis.__DEMO_TODAY__ = "2026-12-18"; // pinned: the demo's dates are relative to today
(async () => {
  const { generateDemoData } = await import("./generateDemoData.js");
  const { sliceDemoJourney, startPeriodFor } = await import("./sliceDemo.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const data = generateDemoData();
  // the windows the stepper labels (RANGE), counted back from the latest statement month: today is pinned to 18 Dec 2026, so the history ends 15 Dec 2026
  check("history end is 3 days before today", data.historyEnd, "2026-12-15");
  check("window 1", startPeriodFor("2026-12-15", 1), "2026-12");
  check("window 2", startPeriodFor("2026-12-15", 2), "2026-11");
  check("window 3", startPeriodFor("2026-12-15", 3), "2026-10");
  check("window 6", startPeriodFor("2026-12-15", 6), "2026-07");
  check("window 12", startPeriodFor("2026-12-15", 12), "2026-01");
  const POLICIES = ["acc_pol_health", "acc_pol_life", "acc_pol_home"];
  for (const h of [1, 2, 3, 6, 12]) {
    const s = sliceDemoJourney(data, h, {});
    const months = new Set(s.transactions.map((t) => t.date.slice(0, 7))).size;
    check(`h=${h}: exactly ${h} month(s) of transactions`, months, h);
    check(`h=${h}: only the bank account and her three policies remain (policies are there from the start)`, s.accounts.map((a) => a.id), ["acc_bank", ...POLICIES]);
    check(`h=${h}: nothing belonging to the card/loan/demat/flat/PF/FD accounts leaks in`, s.transactions.filter((t) => t.accountId !== "acc_bank").length + s.otherInvestments.length + s.holdingSnapshots.length + s.debtSchedules.length, 0);
    check(`h=${h}: nothing is linked to an account that no longer exists`, s.transactions.filter((t) => t.linkedAccountId && t.linkedAccountId !== "acc_bank").length, 0);
    check(`h=${h}: her goals arrive only with the goal button`, s.goals.length, 0);
  }
  const fee = (s) => s.transactions.filter((t) => t.merchant === "School Fee");
  check("h=1: the November fee is not in the window", fee(sliceDemoJourney(data, 1, {})).length, 0);
  check("h=2 unanswered: one sighting (Nov) is NOT planned for (modelled One-Time - see #71)", fee(sliceDemoJourney(data, 2, {})).map((t) => [t.frequencyClass, t.frequency]), [["One-Time", null]]);
  check("h=6 answered every 6 months: becomes Semi-Annual", fee(sliceDemoJourney(data, 6, { feeAns: "6m" })).map((t) => [t.frequencyClass, t.frequency]), [["Recurring", "Semi-Annual"]]);
  check("h=6 answered one-off: One-Time", fee(sliceDemoJourney(data, 6, { feeAns: "once" })).map((t) => [t.frequencyClass, t.frequency]), [["One-Time", null]]);
  check("h=12: school fee seen twice (May, Nov) - confirmed by history regardless of answers", fee(sliceDemoJourney(data, 12, {})).map((t) => [t.frequencyClass, t.frequency]), [["Recurring", "Semi-Annual"], ["Recurring", "Semi-Annual"]]);
  check("there is no car insurance in Asha's story", data.transactions.filter((t) => /Insurance|Lombard/i.test(t.merchant || "")).length, 0);
  check("the source dataset is not mutated", fee({ transactions: data.transactions }).map((t) => t.frequency), ["Semi-Annual", "Semi-Annual"]);
  { const s = sliceDemoJourney(data, 12, { card: true });
    check("story: card added -> account + its transactions + links kept", [s.accounts.map((a) => a.id), s.transactions.some((t) => t.accountId === "acc_card"), s.transactions.some((t) => t.linkedAccountId === "acc_card")], [["acc_bank", "acc_card", ...POLICIES], true, true]); }
  { const s = sliceDemoJourney(data, 6, { loan: true, inv: true, goalSet: true });
    check("story: loan+inv+goal -> loan, funds, flat, PF, FD, her policies; schedules, holdings (in window), other investments, 4 goals", [s.accounts.map((a) => a.id), s.debtSchedules.length, s.holdingSnapshots.length > 0 && s.holdingSnapshots.every((x) => x.asOfDate.slice(0, 7) >= "2026-07"), s.otherInvestments.map((o) => o.accountId), s.goals.length], [["acc_bank", "acc_loan", "acc_demat", "acc_flat", "acc_pf", "acc_fd", ...POLICIES], 1, true, ["acc_flat", "acc_pf", "acc_fd"], 4]);
    check("story: card still absent when not added", s.transactions.filter((t) => t.accountId === "acc_card").length, 0); }
console.log(`\n${pass}/${pass + fail} passed.`); if (fail) process.exit(1);
})();
