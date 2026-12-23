(async () => {
  const { freeCashWorking: W } = await import("./freeCashWorking.js");
  let pass = 0, fail = 0; const check = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? pass++ : (fail++, console.log("FAIL", n, JSON.stringify(a), JSON.stringify(b))); };
  const day = (date, balance, events = [], extra = {}) => ({ date, balance, events, committedDelta: events.reduce((s, e) => s + e.amount, 0), allowanceApplied: 0, plannedDelta: 0, ...extra });
  const proj = { dailyStates: [day("2026-10-16", 1000), day("2026-10-20", 900, [{ name: "Rent", amount: -100, key: "r" }]), day("2026-10-21", 850, [], { allowanceApplied: -50 }), day("2026-11-14", 400, [{ name: "School", amount: -500, key: "s" }]), day("2026-11-20", 9999, [{ name: "Late", amount: -1, key: "l" }]), ] };
  const w = W(proj, "2026-10-16", 30, [{ key: "s", transactionIds: ["t1"] }, { key: "r", transactionIds: ["t2", "t3"] }], new Set(["t1"]));
  check("start balance is before the first day's moves", w.startBalance, 1000);
  check("outflows, largest first", w.outflows.map((x) => [x.name, x.amount]), [["School", -500], ["Rent", -100]]);
  check("everyday allowance is its own line", w.allowance, -50);
  check("a day past the window is left out", w.outflows.some((x) => x.name === "Late"), false);
  check("end balance is the last day in the window", w.endBalance, 400);
  check("a payment seen once and unanswered is flagged", w.pending.map((x) => x.name), ["School"]);
  check("a confirmed one is not flagged", W(proj, "2026-10-16", 30, [{ key: "s", transactionIds: ["t1"] }], new Set()).pending, []);
  check("no projection: null", W(null, "2026-10-16"), null);
  console.log(`freeCashWorking: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
