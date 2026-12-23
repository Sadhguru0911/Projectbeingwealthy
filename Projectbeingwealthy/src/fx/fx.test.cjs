/** V5.7 step 8 (backlog 647, 659): the currency of a statement, the rate lookup (two calls, search or no search), its checks, and the conversion. Run: node src/fx/fx.test.cjs */
(async () => {
  const assert = require("assert");
  const C = await import("./fxCurrency.js"); const R = await import("./fxRate.js"); const A = await import("./fxAsk.js"); const V = await import("./fxConvert.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  await t("a printed code is taken as it is; a bare $ is never guessed and the person is asked; nothing printed is rupees", () => {
    assert.deepStrictEqual(C.readCurrency({ currencyCode: "usd" }), { code: "USD", isInr: false, needsAsk: false, symbol: null, choices: [] });
    const d = C.readCurrency({ currencyCode: null, currencyPrinted: "$" });
    assert.strictEqual(d.code, null); assert.ok(d.needsAsk); assert.deepStrictEqual(d.choices.slice(0, 3), ["USD", "CAD", "AUD"]);
    assert.ok(C.readCurrency({}).isInr); assert.ok(C.readCurrency({ currencyPrinted: "₹" }).isInr); assert.ok(C.readCurrency({ currencyCode: "INR" }).isInr);
    assert.deepStrictEqual(C.readCurrency({ currencyPrinted: "£" }).choices, ["GBP"]);
  });
  await t("a code beside a symbol wins; a code that is not three letters is not a code", () => {
    assert.strictEqual(C.readCurrency({ currencyCode: "CAD", currencyPrinted: "$" }).code, "CAD");
    assert.ok(C.readCurrency({ currencyCode: "dollars", currencyPrinted: "$" }).needsAsk);
  });

  await t("the search prompt names the code and the date, asks for one unit, never today's rate, and sends nothing about the person", () => {
    const p = R.rateSearchPrompt("USD", "2025-12-31");
    assert.ok(/1 USD on 2025-12-31/.test(p)); assert.ok(/FBIL reference rate/.test(p)); assert.ok(/nearest EARLIER working day/.test(p)); assert.ok(/ONE unit/.test(p)); assert.ok(/Do not use today's rate/.test(p));
    assert.ok(/RATE_DATE:/.test(p));
  });
  await t("the labelled lines are read, including commas, bold and a rupee sign", () => {
    const x = R.parseRateText("**RATE:** ₹89.9198\nRATE_DATE: 2025-12-31\nKIND: FBIL reference rate\nSOURCE: fbil.org.in");
    assert.deepStrictEqual(x, { rate: 89.9198, rateDate: "2025-12-31", kind: "FBIL reference rate", source: "fbil.org.in" });
    assert.strictEqual(R.parseRateText("RATE: 1,234.50\nRATE_DATE: 2025-12-30").rate, 1234.5);
    assert.strictEqual(R.parseRateText("I could not find it"), null); assert.strictEqual(R.parseRateText(null), null);
  });
  await t("the check: the date must be given, not after the statement, and not more than a week before it", () => {
    assert.ok(R.checkRate({ rate: 89.9, rateDate: "2025-12-31" }, "2025-12-31").ok);
    assert.ok(R.checkRate({ rate: 89.9, rateDate: "2025-12-29" }, "2025-12-31").ok);
    assert.ok(/after the statement date/.test(R.checkRate({ rate: 89.9, rateDate: "2026-01-02" }, "2025-12-31").problems[0]));
    assert.ok(/more than a week/.test(R.checkRate({ rate: 89.9, rateDate: "2025-12-01" }, "2025-12-31").problems[0]));
    assert.ok(!R.checkRate({ rate: 89.9, rateDate: null }, "2025-12-31").ok); assert.ok(!R.checkRate({ rate: -1, rateDate: "2025-12-31" }, "2025-12-31").ok); assert.ok(!R.checkRate({ rate: 1e7, rateDate: "2025-12-31" }, "2025-12-31").ok);
  });

  const reply = (text, chunks) => ({ status: 200, ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] }, groundingMetadata: chunks ? { groundingChunks: chunks } : undefined }] }) });
  const GOOD = "RATE: 89.9198\nRATE_DATE: 2025-12-31\nKIND: FBIL reference rate\nSOURCE: FBIL";
  await t("one call with search on and no schema: a grounded answer is 'search' and carries its sources; only the code and date were sent", async () => {
    const seen = []; const f = async (url, init) => { seen.push(JSON.parse(init.body)); return reply(GOOD, [{ web: { uri: "https://www.fbil.org.in/", title: "FBIL" } }, { web: { uri: "https://www.fbil.org.in/", title: "FBIL" } }]); };
    const r = await A.askRate("USD", "2025-12-31", "k", null, f);
    assert.ok(r.ok); assert.strictEqual(r.by, "search"); assert.strictEqual(r.rate, 89.9198); assert.deepStrictEqual(r.sources, [{ title: "FBIL", uri: "https://www.fbil.org.in/" }]);
    assert.strictEqual(seen.length, 1); assert.deepStrictEqual(seen[0].tools, [{ google_search: {} }]); assert.ok(!seen[0].generationConfig.responseSchema);
    assert.ok(!/GS|Goldman|Fidelity|\d{6,}/.test(JSON.stringify(seen[0].contents)));
  });
  await t("an answer with no page behind it is labelled an AI estimate, not a lookup", async () => {
    const r = await A.askRate("USD", "2025-12-31", "k", null, async () => reply(GOOD, []));
    assert.ok(r.ok); assert.strictEqual(r.by, "ai-estimate");
  });
  await t("search refused (HTTP 400): asked once more without the tool, and the rate is an AI estimate", async () => {
    const tools = []; let n = 0;
    const f = async (u, init) => { const b = JSON.parse(init.body); tools.push(!!b.tools); n++; return n === 1 ? { status: 400, ok: false, json: async () => ({}) } : reply(GOOD); };
    const r = await A.askRate("USD", "2025-12-31", "k", null, f);
    assert.deepStrictEqual(tools, [true, false]); assert.strictEqual(r.by, "ai-estimate"); assert.ok(r.ok);
  });
  await t("lines that cannot be read: a second call reads the number out of the first answer, with a schema and no search", async () => {
    const calls = []; let n = 0;
    const f = async (u, init) => { const b = JSON.parse(init.body); calls.push({ tools: !!b.tools, schema: !!b.generationConfig.responseSchema }); n++; return n === 1 ? reply("On 31 December 2025 the reference rate was about 89.92 rupees.", [{ web: { uri: "https://x.y" } }]) : reply(JSON.stringify({ rate: 89.92, rateDate: "2025-12-31", kind: "reference", source: "x" })); };
    const r = await A.askRate("USD", "2025-12-31", "k", null, f);
    assert.deepStrictEqual(calls, [{ tools: true, schema: false }, { tools: false, schema: true }]); assert.strictEqual(r.rate, 89.92); assert.strictEqual(r.by, "search");
  });
  await t("a rate for the wrong day is returned with the reason and is not ok", async () => {
    const r = await A.askRate("USD", "2025-12-31", "k", null, async () => reply("RATE: 90.1\nRATE_DATE: 2026-01-05", [{ web: { uri: "https://x.y" } }]));
    assert.ok(!r.ok); assert.ok(/after the statement date/.test(r.problems[0]));
  });
  await t("no answer at all gives a reason, never a rate", async () => {
    const r = await A.askRate("USD", "2025-12-31", "k", null, async () => ({ status: 500, ok: false, json: async () => ({}) }));
    assert.ok(!r.ok); assert.ok(r.problems.length === 1 && !("rate" in r));
  });

  // The Fidelity-shaped statement from OTHER_INVESTMENT_READER.md 12.1: FYIXX 24.720 @ 1.0000 = 24.72; GS 8.000 @ 879.0000 = 7,032.00, cost 1,163.22; total 7,056.72.
  const rows = () => [
    { name: "FIDELITY GOVERNMENT MONEY MARKET", ticker: "FYIXX", holdingKind: "core", units: 24.72, currentPrice: 1, currentValue: 24.72, investedValue: null, avgCost: null },
    { name: "GOLDMAN SACHS GROUP INC", ticker: "GS", holdingKind: "stock", units: 8, currentPrice: 879, currentValue: 7032, investedValue: 1163.22, avgCost: 145.4025 },
  ];
  await t("the conversion: each printed figure times the rate to the paisa, units untouched, the printed figures and the rate kept on every holding", () => {
    const fx = { code: "USD", rate: 89.9198, rateDate: "2025-12-31", kind: "FBIL reference rate", source: "FBIL", by: "search" };
    const out = V.convertHoldings(rows(), fx);
    assert.strictEqual(out[1].currentValue, Math.round(7032 * 89.9198 * 100) / 100); assert.strictEqual(out[1].investedValue, Math.round(1163.22 * 89.9198 * 100) / 100);
    assert.strictEqual(out[0].currentValue, Math.round(24.72 * 89.9198 * 100) / 100); assert.strictEqual(out[0].investedValue, null);
    assert.strictEqual(out[1].units, 8); assert.strictEqual(out[1].ticker, "GS");
    assert.deepStrictEqual(out[1].fx, { currency: "USD", rate: 89.9198, rateDate: "2025-12-31", kind: "FBIL reference rate", source: "FBIL", by: "search", printed: { avgCost: 145.4025, currentPrice: 879, investedValue: 1163.22, currentValue: 7032 } });
    const total = out.reduce((s, h) => s + h.currentValue, 0);
    assert.ok(Math.abs(total - V.convertTotal(7056.72, 89.9198)) <= 0.02, String(total));
    assert.strictEqual(V.sumPrinted(rows()), 7056.72);
  });
  await t("converting does not change the rows it was given, and a typed rate is shaped like a found one", () => {
    const before = JSON.stringify(rows()); const r = rows(); V.convertHoldings(r, { code: "USD", rate: 90, rateDate: "2025-12-31" }); assert.strictEqual(JSON.stringify(r), before);
    assert.strictEqual(R.typedRate("1,234.5", "2025-12-30").rate, 1234.5); assert.strictEqual(R.typedRate("1,234.5", "2025-12-30").by, "typed");
  });

  // The model: a ticker identifies a line that has no ISIN, and the printed figures and the rate ride on the holding through a save with no change to the model.
  const P = await import("../model/project.js"); const S = await import("../model/store.js"); const H = await import("../model/importHoldings.js");
  await t("a ticker, not the name, identifies a line with no ISIN; an ISIN still wins; lines with neither are keyed by name as before", () => {
    assert.strictEqual(P.instrumentIdOfHolding({ name: "EXAMPLE HOLDINGS INC COM", ticker: "exh" }), P.instrumentIdOfHolding({ name: "EXAMPLE HOLDINGS INC COM USD0.01", ticker: "EXH" }));
    assert.notStrictEqual(P.instrumentIdOfHolding({ name: "A", ticker: "EXH" }), P.instrumentIdOfHolding({ name: "A", ticker: "EXM" }));
    assert.strictEqual(P.instrumentIdOfHolding({ name: "A", ticker: "EXH", isin: "INE000A01010" }), "INE000A01010");
    assert.ok(P.instrumentIdOfHolding({ name: "A" }) !== P.instrumentIdOfHolding({ name: "B" }));
  });
  await t("a saved snapshot keeps each holding's fx block and ticker (printed figures, rate, day, source), and the seventh identity holds on the rupee lines", () => {
    const fx = { currency: "USD", rate: 89.9198, rateDate: "2025-12-31", kind: "FBIL reference rate", source: "FBIL", by: "search", printed: { currentValue: 7032, investedValue: 1163.22, currentPrice: 879, avgCost: null } };
    const rows = V.convertHoldings([{ name: "EXAMPLE HOLDINGS INC", ticker: "EXH", holdingKind: "stock", units: 8, currentPrice: 879, currentValue: 7032, investedValue: 1163.22, avgCost: null }], { code: "USD", rate: 89.9198, rateDate: "2025-12-31", kind: "FBIL reference rate", source: "FBIL", by: "search" });
    const total = rows[0].currentValue;
    const snapshot = { id: "s1", accountId: "acc1", asOfDate: "2025-12-31", importedAt: 1, batchId: "b1", instrumentType: "Equity", totalInvestedValue: rows[0].investedValue, totalCurrentValue: total, reconciled: true, holdings: rows };
    const r = H.importHoldings(S.emptyStore(), { account: { id: "acc1", institution: "Example Brokerage", nickname: "Example Brokerage", type: "demat" }, snapshot });
    assert.ok(r.ok, JSON.stringify(r.problems)); assert.ok(r.identity.ok);
    const back = P.projectSnapshots(r.store)[0].holdings[0];
    assert.strictEqual(back.currentValue, total); assert.strictEqual(back.ticker, "EXH"); assert.deepStrictEqual(back.fx, rows[0].fx); assert.deepStrictEqual(back.fx.printed, fx.printed);
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAIL:", e.stack || e.message); process.exit(1); });
