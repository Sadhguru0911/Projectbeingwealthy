/** Tests for the statement-name matcher (A5; D12). Run: node src/profile/nameMatch.test.cjs
 *  The names in the first block are the real ones in the person's saved backups. */
(async () => {
  const assert = require("assert");
  const N = await import("./nameMatch.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const cmp = (a, b) => N.compareNames(a, b);
  const me = ["Mr. Sameer Gupta", "SAMEER GUPTA"];

  t("the real names: the same person written two ways is a full match", () => {
    assert.strictEqual(cmp("Mr. Sameer Gupta", "SAMEER GUPTA").result, "full");
    assert.strictEqual(N.matchHolders("SAMEER GUPTA", me).result, "full");
    assert.strictEqual(N.matchHolders("GUPTA SAMEER", me).result, "full");
  });
  t("the real names: the wife is no match, the daughter shares the surname only and leans 'someone else'", () => {
    assert.strictEqual(N.matchHolders("Mrs. Ankita Agrawal", me).result, "none");
    const d = N.matchHolders("Miss Shambhavi Agrawal Gupta", me);
    assert.strictEqual(d.result, "partial"); assert.strictEqual(d.shared, "surname"); assert.strictEqual(d.lean, "other");
    assert.strictEqual(cmp("Miss Shambhavi Agrawal Gupta", "Mrs. Ankita Agrawal").shared, "other", "a shared middle word says nothing: no lean");
    assert.strictEqual(cmp("Miss Shambhavi Agrawal Gupta", "Mrs. Ankita Agrawal").lean, null);
  });
  t("titles, capitals, punctuation and word order do not matter", () => {
    for (const x of ["MR SAMEER GUPTA", "sameer  gupta", "Sh. Sameer Gupta", "Gupta, Sameer", "Dr. SAMEER GUPTA."]) assert.strictEqual(cmp(x, "Sameer Gupta").result, "full", x);
  });
  t("a dropped middle name or an initial is the same person; a lone initial is not enough", () => {
    assert.strictEqual(cmp("Sam K Rao", "Sam Kumar Rao").result, "full");
    assert.strictEqual(cmp("Sam Rao", "Sam Kumar Rao").result, "full");
    assert.strictEqual(cmp("S Rao", "Sam Rao").result, "partial", "S could be Sam or Sunil");
    assert.strictEqual(cmp("S Rao", "Rohan Mehta").result, "none");
    assert.strictEqual(cmp("S K", "Sunil Kumar").result, "none");
  });
  t("different people: no match", () => {
    assert.strictEqual(cmp("Rohan Mehta", "Priya Sharma").result, "none");
    assert.strictEqual(cmp("", "Priya Sharma").result, "none");
  });
  t("partial: a shared first name leans 'me' (a new surname), a shared surname leans 'someone else'", () => {
    const a = cmp("Priya Rao", "Priya Sharma"); assert.deepStrictEqual([a.result, a.shared, a.lean], ["partial", "first", "me"]);
    const b = cmp("Rahul Sharma", "Priya Sharma"); assert.deepStrictEqual([b.result, b.shared, b.lean], ["partial", "surname", "other"]);
  });
  t("what follows S/O, W/O, D/O is a relative's name and is cut", () => {
    assert.strictEqual(cmp("RAHUL SHARMA S/O RAMESH GUPTA", "Ramesh Gupta").result, "none");
    assert.strictEqual(cmp("RAHUL SHARMA S/O RAMESH GUPTA", "Rahul Sharma").result, "full");
    assert.deepStrictEqual(N.nameWords("Smt. Priya Rao W/o Rahul Rao"), ["priya", "rao"]);
    assert.deepStrictEqual(N.nameWords("Priya D / O Anil"), ["priya"]);
  });
  t("Mohd and Md are part of a name, not titles", () => {
    assert.deepStrictEqual(N.nameWords("Mohd Irfan Khan"), ["mohd", "irfan", "khan"]);
    assert.strictEqual(cmp("Mohd Irfan Khan", "Mohd Salim Khan").result, "partial");
  });
  t("joint holders are split and each is checked; the printed first is the primary", () => {
    assert.deepStrictEqual(N.splitHolders("SAMEER GUPTA AND ANKITA AGRAWAL"), ["SAMEER GUPTA", "ANKITA AGRAWAL"]);
    assert.deepStrictEqual(N.splitHolders("Sameer Gupta & Ankita Agrawal"), ["Sameer Gupta", "Ankita Agrawal"]);
    assert.deepStrictEqual(N.splitHolders("Sameer Gupta; Ankita Agrawal"), ["Sameer Gupta", "Ankita Agrawal"]);
    const j = N.matchHolders("ANKITA AGRAWAL & SAMEER GUPTA", me);
    assert.strictEqual(j.result, "full"); assert.strictEqual(j.matchedHolder, "SAMEER GUPTA"); assert.strictEqual(j.primary, "ANKITA AGRAWAL"); assert.deepStrictEqual(j.coHolders, ["ANKITA AGRAWAL"]);
    const k = N.matchHolders("Ankita Agrawal and Shambhavi Gupta", me);
    assert.strictEqual(k.result, "partial"); assert.strictEqual(k.matchedHolder, "Shambhavi Gupta");
  });
  t("no name printed, or no name of the person's known yet", () => {
    assert.strictEqual(N.matchHolders("", me).result, "unnamed");
    assert.strictEqual(N.matchHolders(null, me).result, "unnamed");
    assert.strictEqual(N.matchHolders("Sameer Gupta", []).result, "none", "with no confirmed name there is nothing to match");
  });
  t("the same name with the very same words however few is a full match", () => {
    assert.strictEqual(cmp("Sameer", "SAMEER").result, "full");
    assert.strictEqual(cmp("Sameer", "Sameer Gupta").result, "partial", "one word against two is not enough");
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.log("FAILED:", e.message); console.log(e.stack.split("\n").slice(0, 5).join("\n")); process.exit(1); });
