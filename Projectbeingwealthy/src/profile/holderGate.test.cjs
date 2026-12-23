/** Tests for the statement gate (A5; D11 to D14). Run: node src/profile/holderGate.test.cjs */
(async () => {
  const assert = require("assert");
  const G = await import("./holderGate.js"); const L = await import("./familyLimit.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const me = ["Mr. Sameer Gupta", "SAMEER GUPTA"];
  t("the person's own statement is filed under them", () => { const g = G.holderGate("SAMEER GUPTA", me); assert.strictEqual(g.action, "file"); assert.deepStrictEqual(g.coHolders, []); });
  t("a joint account with the person in it is filed under them, the others kept as text", () => {
    const g = G.holderGate("ANKITA AGRAWAL & SAMEER GUPTA", me); assert.strictEqual(g.action, "file"); assert.deepStrictEqual(g.coHolders, ["ANKITA AGRAWAL"]);
  });
  t("no name printed: imported under the person", () => assert.strictEqual(G.holderGate("", me).action, "unnamed"));
  t("someone else's name is blocked; a relative sharing the surname is asked, leaning 'someone else'", () => {
    assert.strictEqual(G.holderGate("Mrs. Ankita Agrawal", me).action, "block");
    const g = G.holderGate("Miss Shambhavi Agrawal Gupta", me); assert.strictEqual(g.action, "ask"); assert.strictEqual(g.lean, "other");
  });
  t("the same first name under another surname is asked, leaning 'me'", () => { const g = G.holderGate("Sameer Rao", me); assert.strictEqual(g.action, "ask"); assert.strictEqual(g.lean, "me"); });
  t("with no confirmed name yet the first statement asks 'is that you?'", () => { const g = G.holderGate("SAMEER GUPTA", []); assert.strictEqual(g.action, "ask"); assert.strictEqual(g.first, true); assert.strictEqual(g.name, "SAMEER GUPTA"); });
  t("the other holders go onto the new account, matched by institution; nothing is guessed among several", () => {
    const pend = { institution: "HDFC Bank", names: ["ANKITA AGRAWAL"], knownIds: new Set(["a1"]), at: 1000 };
    const accts = [{ id: "a1", institution: "Bank" }, { id: "a2", institution: "HDFC Bank" }, { id: "a3", institution: "ICICI Bank" }];
    const r = G.attachCoHolders(accts, pend, 2000);
    assert.deepStrictEqual(r.accounts.map((a) => a.coHolderNames), [undefined, ["ANKITA AGRAWAL"], undefined]); assert.strictEqual(r.done, true);
    const one = G.attachCoHolders([accts[0], { id: "a9", institution: "HDFC BANK LTD" }], { ...pend, institution: "Unknown" }, 2000);
    assert.deepStrictEqual(one.accounts[1].coHolderNames, ["ANKITA AGRAWAL"], "a single new account takes them even when the institution is not clear");
    const many = G.attachCoHolders([accts[0], { id: "x", institution: "P" }, { id: "y", institution: "Q" }], { ...pend, institution: "Unknown" }, 2000);
    assert.strictEqual(many.accounts.some((a) => a.coHolderNames), false); assert.strictEqual(many.done, true);
    assert.strictEqual(G.attachCoHolders([accts[0]], pend, 2000).done, false, "no new account yet: keep waiting");
    assert.strictEqual(G.attachCoHolders(accts, pend, 1000 + 16 * 60 * 1000).done, true, "after 15 minutes the names are dropped");
    assert.strictEqual(G.attachCoHolders(accts, null, 2000).accounts, accts);
  });
  t("nobody can add a second person yet, on any plan", () => { for (const tier of ["free", "licensed", "premium"]) assert.strictEqual(L.canAddAnotherPerson(tier), false); });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.log("FAILED:", e.message); console.log(e.stack.split("\n").slice(0, 5).join("\n")); process.exit(1); });
