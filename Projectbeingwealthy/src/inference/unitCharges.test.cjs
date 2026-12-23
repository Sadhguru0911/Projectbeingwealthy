// Backlog 636 (V5.4a step 2): "Did charges take these units?" for an NPS or ULIP account whose units fell between two statements.
(async () => {
  const fs = require("fs");
  const { chargeKindOf, chargeFalls, buildChargeCards, answerChargeCard, CH_OWN, CH_NO } = await import("./unitCharges.js");
  const { buildFundCards, answerFundCard, FUND_YES } = await import("./fundNames.js");
  const { emptyLinks, normalizeLinks } = await import("./merchantGroups.js");
  let fail = 0; const ok = (n, c, d) => { if (c) console.log("ok -", n); else { fail++; console.log("FAIL:", n, d === undefined ? "" : JSON.stringify(d).slice(0, 500)); } };
  const deps = (accounts) => ({ fmtDate: (d) => d, fmtMoney: (n) => String(n), accounts });
  const line = (name, units, price, o = {}) => ({ name, units, currentPrice: price, currentValue: units * price, investedValue: units * price * 0.8, isin: "", folioNumber: "", instrumentKey: "name:" + name.toLowerCase(), ...o });
  const snap = (accountId, asOfDate, holdings) => ({ id: "s_" + accountId + asOfDate, accountId, asOfDate, holdings });
  const NPS = { id: "n1", nickname: "My NPS", type: "mutualFund", assetSubtype: "NPS" };

  // kind
  ok("an NPS account is told by the funds' printed names", chargeKindOf(NPS, [snap("n1", "2026-03-31", [line("ICICI PRUDENTIAL PENSION FUND SCHEME E - TIER I", 10, 5)])]) === "NPS");
  ok("a ULIP account is told by the ULIF fund code", chargeKindOf({ id: "u1" }, [snap("u1", "2026-03-31", [line("Whole Life Mid Cap Equity Fund (ULIF 009 04/01/07 WLMCE 105)", 10, 5)])]) === "ULIP");
  ok("the account's own subtype wins and is enough", chargeKindOf({ id: "x", assetSubtype: "NPS" }, []) === "NPS" && chargeKindOf({ id: "x", assetSubtype: "ULIP" }, []) === "ULIP");
  ok("an ordinary mutual fund account is neither", chargeKindOf({ id: "g" }, [snap("g", "2026-03-31", [line("ICICI Prudential BHARAT 22 FOF Direct Growth", 10, 5)])]) === null);

  // falls
  const A = snap("n1", "2026-03-31", [line("Fund E", 1000, 50), line("Fund C", 500, 40), line("Fund G", 200, 30)]);
  const B = snap("n1", "2026-08-31", [line("Fund E", 990, 60), line("Fund C", 500, 41), line("Fund G", 199.5, 31)]);
  const f = chargeFalls(A, B);
  ok("the fall is the units fallen times the NEW price, per fund, rounded to paise", f.lines.length === 2 && f.lines[0].amount === 600 && f.lines[1].amount === 15.5 && f.total === 615.5, f);
  ok("a fund whose units did not change is not listed", !f.lines.some((l) => l.name === "Fund C"));
  const C = snap("n1", "2026-08-31", [line("Fund E", 990, 60), line("Fund C", 520, 41), line("Fund G", 200, 31)]);
  const f2 = chargeFalls(A, C);
  ok("a fund whose units rose is a warning, not part of the amount", f2.gains.length === 1 && f2.gains[0] === "Fund C" && f2.total === 600, f2);
  ok("a fund only one statement holds is ignored", chargeFalls(A, snap("n1", "2026-08-31", [line("Fund E", 990, 60), line("Fund Z", 5, 5)])).total === 600);
  ok("the old price is used only when the new line has no price and no value", chargeFalls(snap("n1", "d1", [line("Fund E", 100, 10)]), snap("n1", "d2", [line("Fund E", 99, 0, { currentValue: 0 })])).total === 0);

  // the card
  const aliases = [{ id: "mg1", canonical: "Bank Charges", type: "category", variants: ["Bank Fee"] }, { id: "mg2", canonical: "Income - Dividend", type: "category", variants: [] }];
  const cards = buildChargeCards([A, B], emptyLinks(), aliases, deps([NPS]));
  ok("one card for the one pair, naming the account, both dates and the estimate", cards.length === 1 && cards[0].amount === 615.5 && /My NPS/.test(cards[0].meta) && /2026-03-31/.test(cards[0].meta) && /615.5/.test(cards[0].why) && /estimate/.test(cards[0].why), cards[0]);
  ok("the card shows each fund's fall, price and amount", cards[0].chargeRows.length === 2 && /−10 units/.test(cards[0].chargeRows[0].text) && /600/.test(cards[0].chargeRows[0].text), cards[0].chargeRows);
  ok("the group offered is Bank Charges when the person has it", cards[0].groupName === "Bank Charges" && cards[0].choices[0] === "Yes, file under Bank Charges" && cards[0].choices[1] === CH_OWN && cards[0].choices[2] === CH_NO, cards[0].choices);
  ok("without a Bank Charges group the card offers Investment charges", buildChargeCards([A, B], emptyLinks(), [], deps([NPS]))[0].groupName === "Investment charges");
  ok("a warning is added when other funds gained units", /1 other fund/.test(buildChargeCards([A, C], emptyLinks(), aliases, deps([NPS]))[0].why));
  ok("a single snapshot or an ordinary fund account is never asked", buildChargeCards([A], emptyLinks(), aliases, deps([NPS])).length === 0 && buildChargeCards([snap("g", "d1", [line("Some Fund", 10, 5)]), snap("g", "d2", [line("Some Fund", 9, 5)])], emptyLinks(), aliases, deps([{ id: "g" }])).length === 0);
  ok("a fall worth less than a rupee is not asked", buildChargeCards([snap("n1", "d1", [line("PENSION FUND SCHEME E", 1000, 0.001)]), snap("n1", "d2", [line("PENSION FUND SCHEME E", 999, 0.001)])], emptyLinks(), aliases, deps([NPS])).length === 0);

  // answers
  const txns0 = [{ id: "t1", amount: 5 }];
  const yes = answerChargeCard(txns0, aliases, emptyLinks(), cards[0], cards[0].choices[0]);
  const row = yes.transactions.find((t) => t.id === "chg_n1_2026-08-31");
  ok("Yes: one expense on the account, dated the new statement, debit, One-Time, Necessary, Personal, an estimate", yes.transactions.length === 2 && row && row.amount === 615.5 && row.date === "2026-08-31" && row.accountId === "n1" && row.direction === "debit" && row.category === "Expense" && row.frequencyClass === "One-Time" && row.control === null && row.necessity === "Necessary" && row.purpose === "Personal" && row.estimate === true && row.merchant === "NPS charges", row);
  ok("Yes: the merchant joins the Bank Charges group, which keeps its other names", yes.merchantAliases.find((g) => g.canonical === "Bank Charges").variants.join() === "Bank Fee,NPS charges" && yes.merchantAliases.length === 2);
  ok("Yes: the answer is remembered and the card is not asked again", yes.links.fundLinks.charges["n1|2026-03-31|2026-08-31"] === "yes" && buildChargeCards([A, B], yes.links, yes.merchantAliases, deps([NPS])).length === 0);
  ok("Yes without a Bank Charges group makes one with the merchant in it", (() => { const c = buildChargeCards([A, B], emptyLinks(), [], deps([NPS]))[0]; const r = answerChargeCard([], [], emptyLinks(), c, c.choices[0]); return r.merchantAliases.length === 1 && r.merchantAliases[0].canonical === "Investment charges" && r.merchantAliases[0].variants[0] === "NPS charges"; })());
  const own = answerChargeCard(txns0, aliases, emptyLinks(), cards[0], CH_OWN);
  ok("Yes, choose the group: the expense is written with no group and the groups are untouched, so the ordinary card asks", own.transactions.length === 2 && own.merchantAliases === aliases && own.links.fundLinks.charges["n1|2026-03-31|2026-08-31"] === "yes");
  const no = answerChargeCard(txns0, aliases, emptyLinks(), cards[0], CH_NO);
  ok("No: nothing written, remembered, not asked again", no.transactions === txns0 && no.merchantAliases === aliases && buildChargeCards([A, B], no.links, aliases, deps([NPS])).length === 0);
  const later = answerChargeCard(txns0, aliases, emptyLinks(), cards[0], "Not now");
  ok("Not now: nothing changes", later.transactions === txns0 && later.merchantAliases === aliases && later.links.fundLinks === undefined || JSON.stringify(normalizeLinks(later.links).fundLinks.charges) === "{}");
  ok("answering Yes twice writes the expense once", answerChargeCard(yes.transactions, yes.merchantAliases, yes.links, cards[0], cards[0].choices[0]).transactions.length === 2);

  // a reworded fund waits for its same-fund answer
  const W = snap("n1", "2026-08-31", [line("NPS TRUST A/C Fund E DIRECT", 990, 60)]);
  const P = snap("n1", "2026-03-31", [line("Fund E", 1000, 50)]);
  ok("a fund reworded between the statements is not charged until the same-fund question is answered", buildChargeCards([P, W], emptyLinks(), aliases, deps([NPS])).length === 0 && buildFundCards([P, W], emptyLinks(), deps([NPS])).length === 1);
  { const fc = buildFundCards([P, W], emptyLinks(), deps([NPS]))[0]; const r = answerFundCard([P, W], [], emptyLinks(), fc, FUND_YES);
    const c = buildChargeCards(r.snapshots, r.links, aliases, deps([NPS]));
    ok("after Yes to the same-fund card the charge card appears for the joined fund", c.length === 1 && c[0].amount === 600, c); }

  // the real book: Protean (NPS), Tata AIA (ULIP, one snapshot), Groww (not asked)
  const REAL = "/tmp/being-wealthy-backup-2026-11-18.migrated.json";
  if (fs.existsSync(REAL)) {
    const d = JSON.parse(fs.readFileSync(REAL, "utf8")).data;
    const dd = deps(d.accounts);
    ok("real book: no charge card is offered while the three Protean funds are still unanswered", buildChargeCards(d.holdingSnapshots, emptyLinks(), d.merchantAliases, dd).length === 0);
    let cur = { snapshots: d.holdingSnapshots, goals: [], links: emptyLinks() };
    for (let i = 0; i < 3; i++) { const c = buildFundCards(cur.snapshots, cur.links, dd)[0]; cur = answerFundCard(cur.snapshots, cur.goals, cur.links, c, FUND_YES); }
    const cs = buildChargeCards(cur.snapshots, cur.links, d.merchantAliases, dd);
    ok("real book: after the same-fund answers exactly one charge card, on Protean, filed under Bank Charges, a few thousand rupees", cs.length === 1 && /Protean/.test(cs[0].meta) && cs[0].groupName === "Bank Charges" && cs[0].amount > 1000 && cs[0].amount < 5000 && cs[0].chargeRows.length === 3, cs.map((c) => [c.meta, c.amount, c.groupName]));
    const r = answerChargeCard(d.transactions, d.merchantAliases, cur.links, cs[0], cs[0].choices[0]);
    ok("real book: Yes adds exactly one expense, and nothing else in the book changes", r.transactions.length === d.transactions.length + 1 && r.transactions.slice(0, d.transactions.length).every((t, i) => t === d.transactions[i]) && r.merchantAliases.filter((g, i) => g !== d.merchantAliases[i]).length === 1);
    ok("real book: Tata AIA (one snapshot) and Groww are never asked", !cs.some((c) => /Tata|Groww/.test(c.meta)));
  } else console.log("skip - real book not present");
  console.log(fail ? fail + " FAILED" : "all pass"); process.exit(fail ? 1 : 0);
})();
