// Backlog 632, 386 (V5.4a): "Is this the same fund?" for holdings whose name is reworded between two snapshots.
(async () => {
  const fs = require("fs");
  const { pairHoldings, applyFundLinks, buildFundCards, answerFundCard, FUND_YES, FUND_NO } = await import("./fundNames.js");
  const { emptyLinks, normalizeLinks } = await import("./merchantGroups.js");
  let fail = 0; const ok = (n, c, d) => { if (c) console.log("ok -", n); else { fail++; console.log("FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 500)); } };
  const deps = { fmtDate: (d) => d, fmtMoney: (n) => String(n), accounts: [{ id: "a1", nickname: "Protean" }] };
  const line = (name, units, o = {}) => ({ name, units, currentValue: units * 10, investedValue: units * 8, isin: "", folioNumber: "", instrumentKey: "name:" + name.toLowerCase(), ...o });
  const snap = (accountId, asOfDate, holdings) => ({ id: "s_" + accountId + asOfDate, accountId, asOfDate, holdings });

  ok("a fresh book and a normalised old one both carry fundLinks", emptyLinks().fundLinks.sameAs && normalizeLinks({ groups: [] }).fundLinks.notSame && Object.keys(normalizeLinks(undefined).fundLinks.sameAs).length === 0);

  // ---- the real Protean pair, and every other account in the real book
  const REAL = "/tmp/being-wealthy-backup-2026-11-18.migrated.json";
  if (fs.existsSync(REAL)) {
    const d = JSON.parse(fs.readFileSync(REAL, "utf8")).data;
    const snaps = d.holdingSnapshots;
    const cards = buildFundCards(snaps, emptyLinks(), { ...deps, accounts: d.accounts });
    ok("real book: exactly the three Protean funds are offered, one card each", cards.length === 3 && cards.every((c) => /protean/i.test(c.meta)), cards.map((c) => c.meta));
    ok("real book: each card pairs a fund with its own reworded self (E, C, G), never across", cards.every((c) => { const f = (x) => (/SCHEME ([A-Z]) /.exec(x.toUpperCase()) || [])[1]; return f(c.oldKey) && f(c.oldKey) === f(c.newKey); }));
    ok("real book: the card says the names are close and the units almost the same, and shows both statements", cards.every((c) => /almost the same/.test(c.why) && c.fundRows.length === 2 && /units/.test(c.fundRows[0].text) && /−|\+/.test(c.fundRows[1].text)), cards[0]);
    ok("real book: no other account is offered anything (ISIN-keyed funds are safe; the rest have one snapshot)", cards.every((c) => c.accountId === cards[0].accountId));
    // yes to all three
    let cur = { snapshots: snaps, goals: [], links: emptyLinks() };
    for (let i = 0; i < 3; i++) { const c = buildFundCards(cur.snapshots, cur.links, { ...deps, accounts: d.accounts })[0]; cur = answerFundCard(cur.snapshots, cur.goals, cur.links, c, FUND_YES); }
    const prot = cur.snapshots.filter((s) => s.accountId === cards[0].accountId).sort((a, b) => a.asOfDate.localeCompare(b.asOfDate));
    ok("real book, yes to all: the two Protean snapshots now hold the same three keys", prot.length === 2 && JSON.stringify(prot[0].holdings.map((h) => h.instrumentKey).sort()) === JSON.stringify(prot[1].holdings.map((h) => h.instrumentKey).sort()));
    ok("real book, yes to all: the names stay as each statement printed them, and units and values are untouched", prot[1].holdings.every((h) => /^NPS TRUST/.test(h.name)) && prot[1].holdings.reduce((s, h) => s + h.units, 0) === snaps.find((s) => s.id === prot[1].id).holdings.reduce((s, h) => s + h.units, 0));
    ok("real book, yes to all: nothing else changed (other accounts' snapshots are the same objects)", cur.snapshots.filter((s) => s.accountId !== cards[0].accountId).every((s) => snaps.includes(s)));
    ok("real book, yes to all: no card is offered again", buildFundCards(cur.snapshots, cur.links, { ...deps, accounts: d.accounts }).length === 0);
    // no to all
    let n = { snapshots: snaps, goals: [], links: emptyLinks() };
    for (let i = 0; i < 3; i++) { const c = buildFundCards(n.snapshots, n.links, { ...deps, accounts: d.accounts })[0]; n = answerFundCard(n.snapshots, n.goals, n.links, c, FUND_NO); }
    ok("real book, no to all: snapshots untouched, answered, never asked again", n.snapshots === snaps && buildFundCards(n.snapshots, n.links, { ...deps, accounts: d.accounts }).length === 0 && Object.keys(n.links.fundLinks.notSame).length === 3);
    // pairing across every account of the real book: a funds-sold style probe on ISIN-keyed accounts finds nothing
    ok("real book: an account with ISIN-keyed funds compared with itself offers nothing", buildFundCards([...snaps, ...snaps.map((s) => ({ ...s, id: s.id + "x", asOfDate: "2027-01-01" }))].filter((s) => d.accounts.find((a) => a.id === s.accountId && /Zerodha|Kotak/.test(a.nickname || ""))), emptyLinks(), deps).length === 0);
  } else console.log("skip - real backup not found");

  // ---- the answers
  const s1 = snap("a1", "2026-03-31", [line("ICICI PRU SCHEME E", 1000), line("ICICI PRU SCHEME C", 500)]);
  const s2 = snap("a1", "2026-08-31", [line("NPS TRUST ICICI PRU SCHEME E DIRECT", 999), line("NPS TRUST ICICI PRU SCHEME C DIRECT", 499.5)]);
  let cs = buildFundCards([s1, s2], emptyLinks(), deps);
  ok("two reworded funds give two cards, oldest pair first, with the ask and both choices", cs.length === 2 && cs[0].ask === "Is this the same fund?" && cs[0].choices.join("|") === FUND_YES + "|" + FUND_NO);
  const yes = answerFundCard([s1, s2], [], emptyLinks(), cs[0], FUND_YES);
  const e2 = yes.snapshots[1].holdings.find((h) => /SCHEME E/.test(h.name));
  ok("yes: the new line takes the old key and keeps its printed name; the other fund and the old snapshot are untouched", e2.instrumentKey === s1.holdings[0].instrumentKey && e2.name === "NPS TRUST ICICI PRU SCHEME E DIRECT" && yes.snapshots[0] === s1 && yes.snapshots[1].holdings[1] === s2.holdings[1]);
  ok("yes: the answer is remembered by account and new key", yes.links.fundLinks.sameAs["a1|" + s2.holdings[0].instrumentKey] === s1.holdings[0].instrumentKey);
  ok("yes: only the answered pair is gone, the other card is still offered", buildFundCards(yes.snapshots, yes.links, deps).length === 1);
  const no = answerFundCard([s1, s2], [], emptyLinks(), cs[0], FUND_NO);
  ok("no: nothing rewritten, remembered, and not offered again (the other card stays)", no.snapshots[1] === s2 && buildFundCards(no.snapshots, no.links, deps).length === 1);
  const later = answerFundCard([s1, s2], [], emptyLinks(), cs[0], "Not now");
  ok("any other answer changes nothing", later.snapshots[0] === s1 && later.snapshots[1] === s2 && later.links.fundLinks.sameAs && Object.keys(later.links.fundLinks.sameAs).length === 0);
  // a later statement that prints the new name joins the fund without asking again
  const s3 = snap("a1", "2026-11-30", [line("NPS TRUST ICICI PRU SCHEME E DIRECT", 998), line("NPS TRUST ICICI PRU SCHEME C DIRECT", 499)]);
  const withAll = answerFundCard(yes.snapshots, [], yes.links, buildFundCards(yes.snapshots, yes.links, deps)[0], FUND_YES);
  const three = applyFundLinks([s1, s2, s3], [], withAll.links);
  ok("a third statement printing the remembered new names takes the old keys silently, and no card is offered", three.changed && three.snapshots[2].holdings.every((h, i) => h.instrumentKey === s1.holdings[i].instrumentKey) && buildFundCards([s1, s2, s3], withAll.links, deps).length === 0);
  ok("applying the answers twice changes nothing the second time", applyFundLinks(three.snapshots, [], withAll.links).changed === false);
  // goals
  const goalOld = { id: "g1", assignedInstrumentKeys: [s1.holdings[0].instrumentKey] }, goalNew = { id: "g2", assignedInstrumentKeys: [s2.holdings[0].instrumentKey, "other"] }, goalNone = { id: "g3", assignedInstrumentKeys: ["x"] };
  const g = answerFundCard([s1, s2], [goalOld, goalNew, goalNone], emptyLinks(), cs[0], FUND_YES);
  ok("goals: one assigned to the old key is left alone, one assigned to the new key follows to the old key, others are the same objects", g.goals[0] === goalOld && g.goals[1].assignedInstrumentKeys.join("|") === s1.holdings[0].instrumentKey + "|other" && g.goals[2] === goalNone);
  // collision: the new snapshot already holds a line with the target key
  const s2c = snap("a1", "2026-08-31", [line("NPS TRUST ICICI PRU SCHEME E DIRECT", 999), line("ICICI PRU SCHEME E", 3)]);
  ok("a line is never rewritten onto a key the same snapshot already has", applyFundLinks([s1, s2c], [], { fundLinks: { sameAs: { ["a1|" + s2c.holdings[0].instrumentKey]: s1.holdings[0].instrumentKey }, notSame: {} } }).snapshots[1] === s2c);
  // ISIN keys keep their case
  const i1 = snap("a1", "2026-01-01", [line("Alpha Beta Gamma", 5, { isin: "INE0001", instrumentKey: "isin:INE0001" })]), i2 = snap("a1", "2026-02-01", [line("Alpha Beta Gamma Ltd", 5, { instrumentKey: "name:alpha beta gamma ltd" })]);
  const ic = buildFundCards([i1, i2], emptyLinks(), deps);
  ok("a fund that gains an ISIN key is offered, and the key written keeps the ISIN's case", ic.length === 1 && answerFundCard([i1, i2], [], emptyLinks(), ic[0], FUND_YES).snapshots[1].holdings[0].instrumentKey === "isin:INE0001");
  ok("two different ISINs are never paired", pairHoldings([line("Alpha Growth Fund", 10, { isin: "INE1", instrumentKey: "name:a" })], [line("Alpha Growth Fund", 10, { isin: "INE2", instrumentKey: "name:b" })]).cards.length === 0);

  // ---- tiers and refusals
  const sold = pairHoldings([line("ABC Bluechip Equity Fund", 100)], [line("ABC Bluechip Equity Fund Direct Plan", 62)]);
  ok("the second tier: a strong name match still asks when the units changed by a lot, and says so", sold.cards.length === 1 && Math.abs(sold.cards[0].unitGap - 0.38) < 0.001);
  const tier2 = buildFundCards([snap("a1", "2026-01-01", [line("ABC Bluechip Equity Fund", 100)]), snap("a1", "2026-02-01", [line("ABC Bluechip Equity Fund Direct Plan", 62, { instrumentKey: "name:abc bluechip equity fund direct plan" })])], emptyLinks(), deps);
  ok("the tier 2 card shows the unit change and records nothing about why", tier2.length === 1 && /−38\.00%/.test(tier2[0].why) && /Nothing is recorded about why/.test(tier2[0].why) && !/sold|charge|switch/i.test(tier2[0].why.replace("Nothing is recorded about why the units changed.", "")));
  ok("a weak name match with different units is not offered", pairHoldings([line("ABC Bluechip Equity Fund", 100)], [line("XYZ Gold Savings Fund", 62)]).cards.length === 0);
  ok("a fund sold and a different one bought is not paired", pairHoldings([line("ABC Bluechip Equity Fund", 100)], [line("SOME NEW FUND", 300)]).cards.length === 0);
  ok("scheme E against scheme C is never paired, even with equal units", pairHoldings([line("ICICI PRU SCHEME E - TIER I", 100)], [line("NPS TRUST ICICI PRU SCHEME C - TIER I DIRECT", 100)]).cards.length === 0);
  ok("Regular against Direct plan is never paired (different funds)", pairHoldings([line("ABC Flexi Cap Fund Regular", 100)], [line("ABC Flexi Cap Fund Direct", 100)]).cards.length === 0);
  ok("Growth against IDCW is never paired", pairHoldings([line("ABC Flexi Cap Fund Growth", 100)], [line("ABC Flexi Cap Fund IDCW", 100)]).cards.length === 0);
  ok("a plan word on only one side is not a clash (Protean added DIRECT)", pairHoldings([line("ICICI PRU SCHEME E - TIER I", 100)], [line("NPS TRUST ICICI PRU SCHEME E - TIER I DIRECT", 99.9)]).cards.length === 1);
  const amb = pairHoldings([line("XYZ Large Cap Fund", 100), line("XYZ Mid Cap Fund", 100.4)], [line("XYZ Large Cap Direct", 100.1), line("XYZ Mid Cap Direct", 100.5)]);
  ok("look-alikes with near-equal units: nothing wrong is offered (held back)", amb.cards.filter((c) => /Large/.test(c.from.name) !== /Large/.test(c.to.name)).length === 0);
  const f1 = [line("Alpha Equity Fund", 10, { folioNumber: "F1" }), line("Beta Debt Fund", 20, { folioNumber: "F1" })], f2 = [line("Gamma Gold Fund", 10, { folioNumber: "F1", instrumentKey: "name:gamma" })];
  ok("a shared folio alone proves nothing", pairHoldings(f1, f2).cards.length === 0);
  ok("funds present in both statements under the same key are never offered", pairHoldings([line("Same Fund", 10)], [line("Same Fund", 5)]).cards.length === 0);

  // ---- the real Groww lines, reworded: made-up rewording, real names and units
  if (fs.existsSync(REAL)) {
    const d = JSON.parse(fs.readFileSync(REAL, "utf8")).data;
    const gw = d.holdingSnapshots.find((s) => (d.accounts.find((a) => a.id === s.accountId) || {}).nickname === "Groww").holdings;
    const reword = (n, i) => (i % 3 === 0 ? "GROWW " + n + " - DIRECT PLAN" : i % 3 === 1 ? n.replace(/ Fund/i, " Fund (Direct)") : n.toUpperCase() + " LTD");
    const next = gw.map((h, i) => ({ ...h, name: reword(h.name, i), instrumentKey: "name:" + reword(h.name, i).toLowerCase(), units: +(h.units * 0.999).toFixed(4) }));
    const r = pairHoldings(gw, next);
    const right = r.cards.filter((c) => gw.indexOf(c.from) === next.indexOf(c.to)).length;
    ok("the 50 real Groww lines, made-up rewordings: every card offered is the right pair, none wrong", r.cards.length > 0 && right === r.cards.length, { cards: r.cards.length, right, held: r.held.length });
    ok("the same, with units 40% lower on every line (a big sale on each): still no wrong pair", (() => { const big = next.map((h) => ({ ...h, units: h.units * 0.6 })); const x = pairHoldings(gw, big); return x.cards.length > 0 && x.cards.every((c) => gw.indexOf(c.from) === big.indexOf(c.to)); })());
  }

  if (fail) { console.log(fail + " failed"); process.exit(1); } else console.log("all pass");
})();
