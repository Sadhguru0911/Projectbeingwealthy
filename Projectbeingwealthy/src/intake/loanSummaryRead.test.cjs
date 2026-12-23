/** V5.5 second pass, step 5 (backlog 701): the call to the reader, with fetch stubbed. Run: node src/intake/loanSummaryRead.test.cjs */
(async () => {
  const assert = require("assert");
  const M = await import("./loanSummaryRead.js");
  const S = await import("./loanSummary.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const answer = { loanType: "Home Loan", asOfDate: "30-SEP-2026", loanAmount: 1000000, principalRecovered: 100000, currentRatePercent: 8, emiAmount: 9000, remainingMonths: 100 };
  const stub = (body, ok = true, calls = []) => async (url, init) => { calls.push({ url, init }); return { ok, status: ok ? 200 : 429, json: async () => body }; };
  const good = { candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] };
  const img = [{ mimeType: "image/png", data: "AAAA" }, { mimeType: "image/jpeg", data: "BBBB" }];

  await t("the pages and the prompt go out with the key; the answer comes back cleaned", async () => {
    const calls = []; const r = await M.readLoanSummary(img, { apiKey: "k", model: "m1", fetchImpl: stub(good, true, calls) });
    assert.ok(calls[0].url.includes("/models/m1:generateContent")); assert.strictEqual(calls[0].init.headers["x-goog-api-key"], "k");
    const sent = JSON.parse(calls[0].init.body); const parts = sent.contents[0].parts;
    assert.deepStrictEqual(parts.slice(0, 2).map((p) => p.inlineData.mimeType), ["image/png", "image/jpeg"]); assert.strictEqual(parts[2].text, S.LOAN_SUMMARY_PROMPT);
    assert.ok(sent.generationConfig.responseSchema && sent.generationConfig.responseSchema.type === "OBJECT"); assert.strictEqual(sent.generationConfig.responseMimeType, "application/json");
    assert.deepStrictEqual(r.outstanding, { value: 900000, state: "derived" }); assert.strictEqual(r.asOfDate, "2026-09-30");
  });
  await t("a re-read adds the note after the prompt", async () => {
    const calls = []; await M.readLoanSummary(img, { apiKey: "k", note: "NOTE-X", fetchImpl: stub(good, true, calls) });
    const text = JSON.parse(calls[0].init.body).contents[0].parts.slice(-1)[0].text; assert.ok(text.startsWith(S.LOAN_SUMMARY_PROMPT) && text.endsWith("NOTE-X"));
  });
  await t("a fenced answer is read; no key, no pages, an HTTP error and an empty answer each say why", async () => {
    const fenced = { candidates: [{ content: { parts: [{ text: "```json\n" + JSON.stringify(answer) + "\n```" }] } }] };
    assert.strictEqual((await M.readLoanSummary(img, { apiKey: "k", fetchImpl: stub(fenced) })).loanType, "Home Loan");
    await assert.rejects(() => M.readLoanSummary(img, { fetchImpl: stub(good) }), /needs your Gemini key/);
    await assert.rejects(() => M.readLoanSummary([], { apiKey: "k", fetchImpl: stub(good) }), /no page/);
    await assert.rejects(() => M.readLoanSummary(img, { apiKey: "k", fetchImpl: stub({ error: { message: "quota" } }, false) }), /quota/);
    await assert.rejects(() => M.readLoanSummary(img, { apiKey: "k", fetchImpl: stub({ candidates: [{ content: { parts: [{ thought: true, text: "x" }] } }] }) }), /No usable response/);
  });
  console.log(pass + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
