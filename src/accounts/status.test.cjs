/** Tests for account status (backlog #195). Run: node src/accounts/status.test.cjs */
(async () => {
  const S = await import("./status.js");
  const V = await import("../model/coverageView.js");
  // The stale list and the oldest balance are read from the coverage view (backlog 662); same questions, same answers as before.
  const staleList = (accounts, transactions, today) => V.coverageView({ accounts, transactions }, today).rows.filter((r) => r.group === "statements" && r.pastLimit && r.status !== "snoozed").sort((a, b) => b.ageDays - a.ageDays).map((r) => ({ id: r.accountId, days: r.ageDays }));
  const oldestBank = (accounts, transactions, today) => { const r = V.coverageView({ accounts, transactions }, today).rows.filter((x) => x.type === "bank" && x.ageDays !== null).sort((a, b) => b.ageDays - a.ageDays)[0]; return r ? { id: r.accountId, days: r.ageDays } : null; };
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const today = "2026-10-12";
  const acc = (id, type, last, extra) => ({ id, type, nickname: id, balanceHistory: last ? [{ asOfDate: last, balance: 1000 }] : [], uploadHistory: [], ...(extra || {}) });
  const A = [acc("sc", "bank", "2026-09-30"), acc("kotak", "bank", "2026-08-28"), acc("au", "bank", "2026-07-31"), acc("card", "creditCard", "2026-08-23"), acc("demat", "demat", "2026-01-01")];

  check("old accounts are open", S.isOpen({ id: "x" }), true);
  check("closed is not open", S.isOpen({ status: "closed" }), false);
  check("closed account counts before its close date", S.isOpenOn({ status: "closed", closedOn: "2026-08-01" }, "2026-07-15"), true);
  check("closed account does not count after", S.isOpenOn({ status: "closed", closedOn: "2026-08-01" }, "2026-08-01"), false);
  check("closed with no date is closed throughout", S.isOpenOn({ status: "closed" }, "2026-01-01"), false);

  check("stale list: bank and card only, oldest first, 30 days", staleList(A, [], today).map((x) => [x.id, x.days]), [["au", 73], ["card", 50], ["kotak", 45]]);
  check("a current account is not stale", staleList([acc("sc", "bank", "2026-10-01")], [], today), []);
  check("exactly 30 days is not stale", staleList([acc("sc", "bank", "2026-09-12")], [], today), []);
  check("a transaction counts as activity", staleList([acc("sc", "bank", "2026-07-01")], [{ accountId: "sc", date: "2026-10-05" }], today), []);
  check("statement period end counts as activity", S.lastActivity({ id: "k", balanceHistory: [], uploadHistory: [{ periodEnd: "2026-09-30" }] }, []), "2026-09-30");
  check("investment accounts are not asked about", staleList([acc("demat", "demat", "2026-01-01")], [], today), []);

  let B = S.closeAccount(A, "au", "2026-08-05");
  check("closing sets status and date", [B.find((x) => x.id === "au").status, B.find((x) => x.id === "au").closedOn], ["closed", "2026-08-05"]);
  check("a closed account is no longer stale", staleList(B, [], today).map((x) => x.id), ["card", "kotak"]);
  check("reopening clears the date", (() => { const r = S.reopenAccount(B, "au").find((x) => x.id === "au"); return [r.status, r.closedOn]; })(), ["open", null]);

  const C = S.confirmUnchanged(A, "au", today);
  check("confirm unchanged adds a balance as of today", C.find((x) => x.id === "au").balanceHistory.slice(-1)[0], { date: today, asOfDate: today, balance: 1000, confirmed: true });
  check("confirm unchanged rests the prompt for 60 days", C.find((x) => x.id === "au").staleSnoozeUntil, "2026-12-11");
  check("a rested account is not in the stale list", staleList(C, [], today).some((x) => x.id === "au"), false);
  check("but its balance still counts as current", oldestBank(C, [], today).id, "kotak");
  check("snooze (remind me later) does not touch balances", S.snoozeAccount(A, "kotak", today).find((x) => x.id === "kotak").balanceHistory.length, 1);
  check("suggested close date is the last word", S.suggestedClosedOn(A[2], []), "2026-07-31");

  console.log(`\naccounts status: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
