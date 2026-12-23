// Backlog 620, step 2: the matcher reads a row's saved Match key. Run: node src/model/savedKey.test.cjs
const path = require("path"); const { pathToFileURL } = require("url");
(async () => {
  const M = await import(pathToFileURL(path.join(__dirname, "matchOf.js")).href);
  const K = await import(pathToFileURL(path.join(__dirname, "../inference/matchKeys.js")).href);
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const row = { id: "a", description: "UPI/BLINKIT/123", merchant: "Blinkit", aiMerchant: "Blinkit Commerce Pvt Ltd", aiKey: "BLINKIT" };
  M.setMatchKeyBook(null);
  const derived = M.derivedKeyOfRow(row);
  ok("with no key book a row is read as it always was", M.keyOfRow(row) === derived && M.keyOfRow({ ...row, matchKeyId: "mk_x" }) === derived, derived);
  M.setMatchKeyBook({ mk_x: { id: "mk_x", text: "SAVED NAME", source: "user created" } });
  ok("a row with a saved key on record is read by it, not re-derived", M.keyOfRow({ ...row, matchKeyId: "mk_x" }) === "SAVED NAME");
  ok("a row without a saved key is still derived", M.keyOfRow(row) === derived);
  ok("a row whose key id is not on record falls back to deriving", M.keyOfRow({ ...row, matchKeyId: "mk_gone" }) === derived);
  ok("the matcher's line carries the saved key", M.lineOf({ ...row, matchKeyId: "mk_x" }).key === "SAVED NAME");
  ok("a Match hits on the saved key, not on the row's other names", M.matchHits({ text: "SAVED NAME", mode: "equals" }, M.lineOf({ ...row, matchKeyId: "mk_x" })) && !M.matchHits({ text: "BLINKIT", mode: "equals" }, M.lineOf({ ...row, matchKeyId: "mk_x" })));
  M.setMatchKeyBook(null);
  const w = K.withMatchKeys([row], {}); M.setMatchKeyBook(w.matchKeys);
  ok("a key written by withMatchKeys reads back as the derived text (so reading it changes no match)", M.keyOfRow(w.transactions[0]) === derived);
  ok("writing a key never reads a saved one (a stale id cannot feed itself)", (() => { M.setMatchKeyBook({ mk_old: { id: "mk_old", text: "STALE", source: "ai read" } }); const r = K.matchKeyOfRow({ ...row, matchKeyId: "mk_old" }); return r.text === derived; })());
  // Step 2 of 624: the matcher reads a row's saved remark key the same way.
  const upi = { id: "r", description: "UPI/605624527991/ZZ SHOP/zz@ybl/YESB0YESUPI/123/FOOD/605624527991/Bengaluru", merchant: "Zz Shop", aiMerchant: "ZZ SHOP", aiKey: "ZZ SHOP" };
  M.setMatchKeyBook(null);
  const dr = M.derivedRemarkOfRow(upi);
  ok("with no key book a row's remark is read as it always was", /food/i.test(dr) && M.remarkOfRow(upi) === dr && M.remarkOfRow({ ...upi, remarkKeyId: "mk_remark_x" }) === dr, dr);
  M.setMatchKeyBook({ mk_remark_x: { id: "mk_remark_x", text: "SAVED REMARK", role: "remark", source: "bank text" } });
  ok("a row with a saved remark key on record is read by it, not re-derived", M.remarkOfRow({ ...upi, remarkKeyId: "mk_remark_x" }) === "SAVED REMARK");
  ok("a row without one, or whose key is not on record, is still derived", M.remarkOfRow(upi) === dr && M.remarkOfRow({ ...upi, remarkKeyId: "mk_gone" }) === dr);
  ok("the line the matcher reads carries the saved remark", M.lineOf({ ...upi, remarkKeyId: "mk_remark_x" }).remark === "SAVED REMARK");
  const w2 = K.withMatchKeys([upi], {}); M.setMatchKeyBook(w2.matchKeys);
  ok("a remark key written by withMatchKeys reads back as the derived text (so reading it changes no match)", M.remarkOfRow(w2.transactions[0]) === dr && M.lineOf(w2.transactions[0]).remark === dr);
  ok("remarkKeyId \"\" is read as no remark, whatever the line says (checked once); null or absent is read from the line", M.remarkOfRow({ ...upi, remarkKeyId: "" }) === "" && M.remarkOfRow({ ...upi, remarkKeyId: null }) === dr);
  M.setMatchKeyBook(null);
  console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
