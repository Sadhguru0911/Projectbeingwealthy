// Match key on the row (backlog 620, step 1). Pure checks. Run: node src/inference/matchKeys.test.cjs
const path = require("path"); const { pathToFileURL } = require("url");
(async () => {
  const { matchKeyId, matchKeyOfRow, withMatchKeys, normalizeMatchKeys, remarkKeyOfRow, remarkKeyId } = await import(pathToFileURL(path.join(__dirname, "matchKeys.js")).href);
  const { keyOfRow, remarkOfRow: remarkOfRowFn } = await import(pathToFileURL(path.join(__dirname, "../model/matchOf.js")).href);
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ai = { id: "a", description: "UPI/BLINKIT/123", merchant: "Blinkit", aiMerchant: "BLINKIT", aiKey: "BLINKIT" };
  const noAi = { id: "b", description: "ATM WDL 1234", merchant: "Atm Wdl" };
  const empty = { id: "c", description: "", merchant: "" };
  ok("a row with an AI name has an ai-read key, the text the matcher reads", (() => { const k = matchKeyOfRow(ai); return k.source === "ai read" && !("type" in k) && k.text === keyOfRow(ai) && k.text === "BLINKIT" && k.id === "mk_ai_blinkit"; })(), matchKeyOfRow(ai));
  ok("a row with no AI name falls back to the bank-text key", (() => { const k = matchKeyOfRow(noAi); return k.source === "bank text" && k.text === keyOfRow(noAi) && k.id === "mk_merchant_" + k.text.toLowerCase().replace(/[^a-z0-9]+/g, "_"); })(), matchKeyOfRow(noAi));
  ok("a row with no name at all has no key", matchKeyOfRow(empty) === null);
  ok("the same name read the same way is the same key id; another source is another key", matchKeyId("ai read", "Blink It") === matchKeyId("ai read", "BLINK  IT") && matchKeyId("ai read", "X") !== matchKeyId("bank text", "X"));
  ok("a key id keeps the word it was made with, so no saved id moves (ai read = ai, bank text = merchant)", matchKeyId("ai read", "Blinkit") === "mk_ai_blinkit" && matchKeyId("bank text", "ATM WDL") === "mk_merchant_atm_wdl" && matchKeyId("user created", "Mine") === "mk_user_created_mine");
  const r = withMatchKeys([ai, { ...ai, id: "a2" }, noAi, empty], {});
  ok("every named row gets matchKeyId; rows with the same key share it", r.transactions[0].matchKeyId === r.transactions[1].matchKeyId && !!r.transactions[2].matchKeyId && !r.transactions[3].matchKeyId, r.transactions.map((t) => t.matchKeyId));
  ok("each key is recorded once, with id, text and source", Object.keys(r.matchKeys).length === 2 && Object.values(r.matchKeys).every((k) => k.id && k.text && k.source && !("type" in k)), r.matchKeys);
  ok("changed counts the rows written (the row with no name at all is marked checked for a remark)", r.changed === 4 && r.transactions[3].remarkKeyId === "" && !r.transactions[3].matchKeyId, r.changed);
  const again = withMatchKeys(r.transactions, r.matchKeys);
  ok("a second run changes nothing and returns the same lists", again.changed === 0 && again.transactions === r.transactions && again.matchKeys === r.matchKeys);
  const kept = withMatchKeys([{ ...ai, matchKeyId: "mk_user_created_mine", remarkKeyId: "" }], { mk_user_created_mine: { id: "mk_user_created_mine", text: "MINE", source: "user created" } });
  ok("a key already on a row, and on record, is never rewritten", kept.changed === 0 && kept.transactions[0].matchKeyId === "mk_user_created_mine");
  const orphan = withMatchKeys([{ ...ai, matchKeyId: "mk_ai_gone" }], {});
  ok("a row whose key is not on record gets it written again", orphan.changed === 1 && orphan.transactions[0].matchKeyId === "mk_ai_blinkit" && !!orphan.matchKeys.mk_ai_blinkit);
  const tagged = { id: "d", description: "NACH CR PRAJ FNL 2025 26 DIV", merchant: "Praj Fnl", aiMerchant: "PRAJ FNL", aiKey: "PRAJ FNL" };
  ok("the text is whatever the matcher reads today (the dividend payer, never the tag), so the saved key changes no match", matchKeyOfRow(tagged).text === keyOfRow(tagged), { saved: matchKeyOfRow(tagged).text, read: keyOfRow(tagged) });
  // A book saved with `type` (backlog 620) is read with `source` in its place; ids, texts and the rows never move (backlog 624).
  const old = { mk_ai_blinkit: { id: "mk_ai_blinkit", text: "BLINKIT", type: "ai" }, mk_merchant_atm_wdl: { id: "mk_merchant_atm_wdl", text: "ATM WDL", type: "merchant" }, mk_user_created_mine: { id: "mk_user_created_mine", text: "MINE", type: "user created" } };
  const mig = normalizeMatchKeys(old);
  ok("old type ai / merchant / user created become source ai read / bank text / user created", mig.mk_ai_blinkit.source === "ai read" && mig.mk_merchant_atm_wdl.source === "bank text" && mig.mk_user_created_mine.source === "user created" && Object.values(mig).every((k) => !("type" in k)), mig);
  ok("migration keeps every id and text", Object.keys(mig).join() === Object.keys(old).join() && Object.values(mig).every((k) => k.id && k.text === old[k.id].text));
  ok("migration does not change the book it was given", old.mk_ai_blinkit.type === "ai" && !("source" in old.mk_ai_blinkit));
  const now = { mk_ai_x: { id: "mk_ai_x", text: "X", role: "payee", source: "ai read" } };
  ok("a book already on source comes back as the same object, an empty or missing book as an empty one", normalizeMatchKeys(now) === now && Object.keys(normalizeMatchKeys(undefined)).length === 0 && Object.keys(normalizeMatchKeys(null)).length === 0);
  ok("a record that already holds source is left alone while an old one beside it is changed", (() => { const m = normalizeMatchKeys({ a: { id: "a", text: "A", source: "user created" }, b: { id: "b", text: "B", type: "ai" } }); return m.a.source === "user created" && m.b.source === "ai read"; })());
  ok("a record with no role is a payee key after migration; a record that has one keeps it", (() => { const m = normalizeMatchKeys({ a: { id: "a", text: "A", source: "ai read" }, b: { id: "b", text: "B", source: "bank text", role: "remark" } }); return m.a.role === "payee" && m.b.role === "remark"; })());
  ok("a payee key now carries role payee", matchKeyOfRow(ai).role === "payee");
  // Step 3 (backlog 624): why a row has no AI-read key.
  const rk = withMatchKeys([ai, noAi, empty], {});
  ok("a row with an AI name has no keyReason; a row with none carries one (and the key is unchanged)", !("keyReason" in rk.transactions[0]) && rk.transactions[1].keyReason === "no name printed" && rk.transactions[2].keyReason === "no name printed" && rk.transactions[1].matchKeyId === withMatchKeys([noAi], {}).transactions[0].matchKeyId, rk.transactions.map((t) => t.keyReason));
  const gained = withMatchKeys([{ ...rk.transactions[1], aiMerchant: "ATM", aiKey: "ATM" }], rk.matchKeys);
  ok("when a row later has an AI name the reason is taken off on the next run", gained.changed === 1 && !("keyReason" in gained.transactions[0]));
  ok("a second run changes nothing, reasons included", withMatchKeys(rk.transactions, rk.matchKeys).changed === 0);
  // Step 2 (backlog 624): the remark key.
  const upi = { id: "u1", description: "UPI/605624527991/ZZ SHOP/zz@ybl/YESB0YESUPI/123/FOOD/605624527991/Bengaluru", merchant: "Zz Shop", aiMerchant: "ZZ SHOP", aiKey: "ZZ SHOP" };
  const upi2 = { ...upi, id: "u2" }, other = { ...upi, id: "u3", description: "UPI/605624527992/ZZ SHOP/zz@ybl/YESB0YESUPI/123/Food/605624527992/Bengaluru" };
  const ru = remarkKeyOfRow(upi);
  ok("a row with a remark has a remark key: role remark, source bank text, the text the matcher reads", !!ru && ru.role === "remark" && ru.source === "bank text" && ru.text === remarkOfRowFn(upi) && /food/i.test(ru.text), ru);
  ok("a row with no remark has no remark key", remarkKeyOfRow(empty) === null && remarkKeyOfRow({ id: "n", description: "ATM WDL 1234", merchant: "Atm Wdl" }) === null);
  ok("a remark only the AI's remark part has is source ai read", (() => { const k = remarkKeyOfRow({ id: "p", description: "ABC 123", merchant: "X", aiMerchant: "X", parts: { remark: "BATCH 77" } }); return !!k && k.source === "ai read" && k.text === "BATCH 77"; })());
  ok("the remark key id is its own space: the same words as a payee key are another key", remarkKeyId("bank text", "Food") !== matchKeyId("bank text", "Food") && remarkKeyId("bank text", "Food") === remarkKeyId("bank text", "FOOD"));
  const rr = withMatchKeys([upi, upi2, other, ai], {});
  ok("rows with the same remark share one remark key, and each has remarkKeyId beside matchKeyId", rr.transactions[0].remarkKeyId === rr.transactions[1].remarkKeyId && rr.transactions[0].remarkKeyId === rr.transactions[2].remarkKeyId && !!rr.transactions[0].matchKeyId, rr.transactions.map((t) => [t.matchKeyId, t.remarkKeyId]));
  ok("a row with no remark is marked checked: remarkKeyId is the empty string, not absent", rr.transactions[3].remarkKeyId === "");
  ok("a row marked checked is not looked at again, even if a remark is added to it later (a re-read clears the mark)", (() => { const marked = { ...ai, remarkKeyId: "", parts: { remark: "LATE" } }; const w = withMatchKeys([{ ...marked, matchKeyId: "mk_ai_blinkit" }], { mk_ai_blinkit: { id: "mk_ai_blinkit", text: "BLINKIT", role: "payee", source: "ai read" } }); const cleared = withMatchKeys([{ ...marked, matchKeyId: "mk_ai_blinkit", remarkKeyId: null }], { mk_ai_blinkit: { id: "mk_ai_blinkit", text: "BLINKIT", role: "payee", source: "ai read" } }); return w.changed === 0 && cleared.changed === 1 && !!cleared.transactions[0].remarkKeyId; })());
  const rem = Object.values(rr.matchKeys).filter((k) => k.role === "remark");
  ok("remark keys are on record with role remark", rem.length >= 1 && rem.every((k) => k.id && k.text && k.source), rem);
  const rr2 = withMatchKeys(rr.transactions, rr.matchKeys);
  ok("a second run changes nothing", rr2.changed === 0 && rr2.transactions === rr.transactions && rr2.matchKeys === rr.matchKeys);
  const onlyPayee = withMatchKeys([{ ...upi, matchKeyId: "mk_ai_zz_shop" }], { mk_ai_zz_shop: { id: "mk_ai_zz_shop", text: "ZZ SHOP", role: "payee", source: "ai read" } });
  ok("a row that has its payee key but no remark key gets only the remark key (a book saved before step 2)", onlyPayee.changed === 1 && onlyPayee.transactions[0].matchKeyId === "mk_ai_zz_shop" && !!onlyPayee.transactions[0].remarkKeyId);
  const stale = withMatchKeys([{ ...upi, remarkKeyId: "mk_remark_gone" }], {});
  ok("a row whose remark key is not on record gets it written again", stale.changed === 1 && stale.transactions[0].remarkKeyId !== "mk_remark_gone" && !!stale.matchKeys[stale.transactions[0].remarkKeyId]);
  // The keys and the row's matchKeyId travel through the store (what a restore and a reload use) unchanged.
  const { storeFromLists } = await import(pathToFileURL(path.join(__dirname, "../model/appStore.js")).href);
  const { projectTransactions } = await import(pathToFileURL(path.join(__dirname, "../model/project.js")).href);
  const rec = { mk_ai_x: { id: "mk_ai_x", text: "X", source: "ai read" } };
  const { store, report } = storeFromLists({ transactions: [{ id: "t1", date: "2026-11-02", description: "UPI/X/1", merchant: "X", amount: 5, accountId: "a", direction: "debit", matchKeyId: "mk_ai_x", remarkKeyId: "mk_remark_bank_text_food" }, { id: "t2", date: "2026-11-03", description: "UPI/X/2", merchant: "X", amount: 5, accountId: "a", direction: "debit", matchKeyId: "mk_ai_x", remarkKeyId: "", keyReason: "handle only" }], accounts: [{ id: "a", institution: "B", nickname: "B", type: "bank", uploadHistory: [] }], rules: [], merchantAliases: [], holdingSnapshots: [], goals: [], matchKeys: rec });
  ok("the key records and a row's matchKeyId survive the store", JSON.stringify(store.app.matchKeys) === JSON.stringify(rec) && projectTransactions(store)[0].matchKeyId === "mk_ai_x" && projectTransactions(store)[0].remarkKeyId === "mk_remark_bank_text_food" && projectTransactions(store)[1].remarkKeyId === "" && projectTransactions(store)[1].keyReason === "handle only" && !(report.problems || []).length, { app: store.app.matchKeys, problems: report.problems });
  // Backlog 624, step 4: an AI name that fails the check is not the key.
  const closeRow = { id: "c1", description: "NACH CR IW:\n20260710MA00010008747\nTATAPOWERDIV10072026\nHDFC0054100000918", merchant: "IW MA TATAPOWERDIV", aiMerchant: "TATAPOWER" };
  ok("a close AI name is still the key (ai read), the same text as before the tier check", (() => { const k = matchKeyOfRow(closeRow); return k && k.text === "TATAPOWER" && k.source === "ai read"; })(), matchKeyOfRow(closeRow));
  const badRow = { id: "b1", description: "UPI/123/RAMESH KUMAR/ramesh@ybl/YESB0YESUPI/9/PAY", merchant: "Ramesh Kumar", aiMerchant: "Blinkit" };
  ok("an unverified AI name is never the key: the key is the bank text, source bank text", (() => { const k = matchKeyOfRow(badRow); return k && k.source === "bank text" && k.text === "RAMESH KUMAR"; })(), matchKeyOfRow(badRow));
  ok("withMatchKeys gives the unverified row the reason AI name failed the check, and the close row none", (() => { const r = withMatchKeys([badRow, closeRow], {}); return r.transactions[0].keyReason === "AI name failed the check" && !("keyReason" in r.transactions[1]); })());
  console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
