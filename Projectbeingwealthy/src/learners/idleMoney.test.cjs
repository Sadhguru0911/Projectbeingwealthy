(async () => {
  const I = await import("./idleMoney.js");
  let pass = 0, fail = 0; const check = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? pass++ : (fail++, console.log("FAIL", n, JSON.stringify(a), JSON.stringify(b))); };
  const series = [{ date: "2026-07-31", amount: 244987, cash: 629689, low: 394988, lowDate: "2026-08-29", cushion: 150000 }, { date: "2026-08-31", amount: 275320, cash: 641792, low: 425321, lowDate: "2026-09-29", cushion: 150000 }, { date: "2026-09-30", amount: 306368, cash: 661894, low: 456369, lowDate: "2026-10-29", cushion: 150000 }];
  const f = I.findIdleMoney({ series });
  check("idle money is the smallest month-end", f.amount, 244987);
  check("it carries the one fixed statement and no rate", [f.body.includes(I.IDLE_STATEMENT), /%|returned|credits/.test(f.body)], [true, false]);
  check("each month-end's working is listed (cash, lowest balance, cushion, result)", /629,689|6,29,689/.test(f.evidence[1]) && /3,94,988/.test(f.evidence[1]) && /1,50,000/.test(f.evidence[1]) && /2,44,987/.test(f.evidence[1]), true);
  check("one month-end with nothing free: no idle money", I.findIdleMoney({ series: [...series, { date: "2026-10-31", amount: 0 }] }), null);
  check("no series: nothing", I.findIdleMoney({ series: [] }), null);
  const g = I.findEmergencyCash({ cashSetAside: 200000 });
  check("emergency cash is stated with the same statement", [g.amount, g.body.includes(I.IDLE_STATEMENT)], [200000, true]);
  check("no cash set aside: nothing", I.findEmergencyCash({ cashSetAside: 0 }), null);
  console.log(`idleMoney: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
