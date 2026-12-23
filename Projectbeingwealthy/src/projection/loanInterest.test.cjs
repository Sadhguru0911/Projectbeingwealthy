/** Tests for loan interest in the savings rate. Run: node src/projection/loanInterest.test.cjs */
(async () => {
  const L = await import("./loanInterest.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const s1 = { accountId: "h", importedAt: 1, entries: [{ period: "2026-01", interest: 400, principal: 100 }, { period: "2026-02", interest: 390, principal: 110 }] };
  const s2 = { accountId: "c", importedAt: 1, entries: [{ period: "2026-01", interest: 100, principal: 50 }] };
  check("interest by month across loans", L.loanInterestByMonth([s1, s2]), { "2026-01": 500, "2026-02": 390 });
  check("a later import of the same month replaces the older one", L.loanInterestByMonth([s1, { accountId: "h", importedAt: 2, entries: [{ period: "2026-01", interest: 420, principal: 80 }] }]), { "2026-01": 420, "2026-02": 390 });
  check("no schedules, no interest", L.loanInterestByMonth([]), {});
  const t = (linked) => ({ category: "Transfer", subCategory: "Debt Payment", linkedAccountId: linked });
  check("a loan paid in the transactions with no schedule is listed", L.loansWithoutSchedule([t("h"), t("c"), t("x"), { category: "Expense" }], [s1, s2]), ["x"]);
  check("all loans have schedules: none listed", L.loansWithoutSchedule([t("h")], [s1]), []);
  check("a schedule with no entries does not count", L.loansWithoutSchedule([t("h")], [{ accountId: "h", entries: [] }]), ["h"]);
  console.log(`loanInterest: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
