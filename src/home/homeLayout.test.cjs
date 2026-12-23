// Tests for the Home layout setting (backlog 795). Run: node src/home/homeLayout.test.cjs
(async () => {
  const L = await import("./homeLayout.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const C = L.SEE_CARDS, std = C.map((c) => c.id);
  check("no layout: standard order", L.orderedIds(C, undefined), std);
  check("no layout: every card shown", C.every((c) => L.isShown(C, undefined, c.id)), true);
  check("junk is the standard layout", L.normaliseLayout("junk"), { large: false });
  check("standard layout is recognised", [L.isStandard(undefined), L.isStandard({ large: false }), L.isStandard(L.resetLayout())], [true, true, true]);
  let l = L.moveCard(undefined, "see", C, "m2", -1);
  check("move up swaps with the card above", L.orderedIds(C, l.see).slice(4, 6), ["m2", "m1"]);
  check("moving the first card up does nothing", L.isStandard(L.moveCard(undefined, "see", C, "cash", -1)), true);
  check("moving the last card down does nothing", L.isStandard(L.moveCard(undefined, "see", C, "legend", 1)), true);
  l = L.setShown(l, "see", C, "t5", false);
  check("a hidden card is not shown", [L.isShown(C, l.see, "t5"), L.isShown(C, l.see, "t4")], [false, true]);
  check("a locked card cannot be hidden", L.isShown(C, L.setShown(undefined, "see", C, "ins", false).see, "ins"), true);
  check("showing a card again removes it from the hidden list", L.setShown(l, "see", C, "t5", true).see.hidden, {});
  check("the order survives hiding", L.orderedIds(C, l.see).indexOf("m2") < L.orderedIds(C, l.see).indexOf("m1"), true);
  check("large text is one switch for the whole app", [L.setLarge(l, true).large, L.setLarge(L.setLarge(l, true), false).large], [true, false]);
  check("reset is standard", L.isStandard(L.resetLayout()), true);
  // a saved order from an older app that did not know a card: the new card lands after the card before it
  const old = { order: std.filter((x) => x !== "m3") };
  check("a new card appears in its standard place", L.orderedIds(C, old), std);
  check("an id that is no longer a card is ignored", L.orderedIds(C, { order: ["gone", ...std] }), std);
  check("duplicates in a saved order are ignored", L.orderedIds(C, { order: ["m1", "m1", ...std] }).length, std.length);
  check("a hidden id that is not true is ignored", L.normaliseLayout({ see: { order: [], hidden: { cash: "yes", nw: true } } }), { large: false, see: { order: [], hidden: { nw: true } } });
  const AC = L.ACT_CARDS;
  check("Act has five cards and Do this next is the locked one", [AC.map((c) => c.id), AC.filter((c) => c.locked).map((c) => c.id)], [["guide", "next", "rail", "queue", "sort"], ["next"]]);
  const lh = L.setShown(undefined, "act", AC, "next", false);
  check("the warning card cannot be hidden, another can", [L.isShown(AC, lh.act, "next"), L.isShown(AC, L.setShown(undefined, "act", AC, "sort", false).act, "sort")], [true, false]);
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
