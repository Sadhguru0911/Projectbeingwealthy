// Tests for what the Act page shows (backlog 801). Run: node src/home/actModel.test.cjs
// Made-up findings. Each rule has a case: where a finding goes, the hero, the rail words, the count, the records and the history.
(async () => {
  const A = await import("./actModel.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const inr = (n) => "\u20B9" + Math.round(n).toLocaleString("en-IN");

  const dip = { title: "Dip", body: "", why: "lowest" }, goalAlert = { title: "Trip", body: "", why: "goal", lane: "alerts" }, card = { title: "Card bill", why: "card", lane: "alerts" };
  const idle = { title: "Free cash", inlineType: "freeCash", lane: "B" }, learner = { title: "Recurring changed", learner: "L44", lane: "B", cta: "Open recurring" };
  const stale = { title: "AU Bank", inlineType: "staleAccount", staleAcct: { id: "acc1" }, lane: "questions" }, rich = { title: "Want to make the picture richer?", id: "k1", items: [] };
  const policy = { title: "Policy ended", lane: "C" };
  const c = A.classify({ attention: [dip, goalAlert, card], steps: [idle, learner, stale, rich, policy] });
  check("the dip is the hero", c.hero.kind + ":" + c.hero.item.title, "dip:Dip");
  check("other forecast alerts stay in Alerts, the dip is not repeated", c.alerts.map((x) => x.title), ["Trip", "Card bill"]);
  check("things answered in place are Questions", c.questions.map((x) => x.title), ["AU Bank"]);
  check("bill findings stay in Next steps with the rest", c.steps.map((x) => x.title), ["Recurring changed", "Want to make the picture richer?"]);
  check("idle cash goes to the rail's threatening row, policies to protecting", [c.rail.threat.map((x) => x.title), c.rail.protect.map((x) => x.title), c.rail.build.length], [["Free cash"], ["Policy ended"], 0]);
  const c1 = A.classify({ attention: [], steps: [{ title: "Idle", learner: "L16", lane: "B" }, { title: "No emergency fund", learner: "L27x", lane: "A" }, { title: "Spend up", learner: "L40", lane: "B", cta: "Open" }] });
  check("idle cash and goal findings go to the rail, bill and spending findings stay in Next steps", [c1.rail.threat.length + c1.rail.build.length, c1.steps.map((x) => x.title)], [2, ["Spend up"]]);
  const c2 = A.classify({ attention: [goalAlert], steps: [stale] });
  check("with no dip the first alert is the hero", c2.hero.kind + ":" + c2.hero.item.title, "alert:Trip");
  const c3 = A.classify({ attention: [], steps: [stale, rich] });
  check("with no alerts the first question is the hero", [c3.hero.kind, c3.questions.length, c3.steps.length], ["question", 0, 1]);
  check("nothing at all: no hero", A.classify({ attention: [], steps: [] }).hero, null);

  // keys
  check("a stale account is keyed by the account", A.keyOf(stale), "stale:acc1");
  check("a knowledge item is keyed by its id", A.keyOf(rich), "k1");
  check("the nearest dip is always keyed the same", A.keyOf({ title: "A dip around 2027-03-16", why: "lowest" }), "dip");
  check("a profile question is keyed by its code", A.keyOf({ profileQ: { k: "P07" } }), "profile:P07");
  check("anything else is keyed by its title", A.keyOf({ title: "Add earlier months" }), "t:Add earlier months");

  // hero
  const proj = { projectedMinimumCash: 47720, projectedMinimumCashDate: "2027-03-16" };
  const h = A.dipHero({ projection: proj, cashBuffer: 150000, plannedSpends: [{ date: "2027-03-05", outflow: 60000 }, { date: "2027-04-12", outflow: 60000 }, { date: "2027-03-20", outflow: 0 }], inr });
  check("hero says the gap and the date", h.headline, "Close a \u20B91,02,280 gap by 2027-03-16.");
  check("hero counts planned spends near the dip", [h.near, /One planned spend sits near that date/.test(h.text)], [1, true]);
  check("no hero text when the cash stays above the cushion", A.dipHero({ projection: { projectedMinimumCash: 200000, projectedMinimumCashDate: "2027-03-16" }, cashBuffer: 150000, inr }), null);
  check("no hero text without a cushion", A.dipHero({ projection: proj, cashBuffer: 0, inr }), null);

  // rail
  const rows = A.railRows({ rail: c.rail, coverage: { need: 9, total: 11, oldest: 139 }, policies: [{ name: "ReAssure 2.0", group: "health", endsOn: "2027-05-30" }, { name: "National Mediclaim", group: "health", endsOn: "2027-02-21" }], today: "2026-12-17" });
  check("rail rows in order", rows.map((r) => r.id), ["data", "threat", "build", "protect"]);
  check("data row names the oldest", /9 of 11 accounts need a newer statement or reading, the oldest is 139 days old/.test(rows[0].text), true);
  check("a lane with a finding lists it", rows[1].items.length, 1);
  check("an empty lane says so in the sketch's words", /^Nothing here yet\. When the app finds a way to grow your money/.test(rows[2].text), true);
  const rows2 = A.railRows({ rail: A.classify({ attention: [], steps: [] }).rail, coverage: { need: 0, total: 3 }, policies: [{ name: "ReAssure 2.0", endsOn: "2027-05-30" }, { name: "National Mediclaim", endsOn: "2027-02-21" }], today: "2026-12-17" });
  check("protecting says which policies are up to date", rows2[3].text, "Nothing here yet. Your two policies are up to date: ReAssure 2.0 through 2027-05-30 and National Mediclaim through 2027-02-21.");
  check("up to date data row is green", rows2[0].chip, { label: "Up to date", tone: "good" });

  // sorting and counts
  check("sorting lines are counted once each", A.sortingCount({ deck: { count: 12, shorts: 2, combines: 3, fundNames: 0 }, uncategorizedCount: 41 }), 3);
  check("no sorting, no lines", A.sortingCount({ deck: null, uncategorizedCount: 0 }), 0);
  const recs = { read: [{}], dismissed: [{}, {}] };
  check("the count is every unread item, each once", A.actCounts({ hero: c.hero, alerts: c.alerts, questions: c.questions, steps: c.steps, rail: c.rail, sorting: 3, records: recs }), { unread: 1 + 2 + 1 + 2 + 2 + 3, read: 1, dismissed: 2, done: 3, total: 14 });
  check("nothing to do: zero", A.actCounts({ hero: null, alerts: [], questions: [], steps: [], rail: { threat: [], build: [], protect: [] }, sorting: 0, records: null }).unread, 0);

  // records
  const kn = {
    a: { id: "a", claim: { title: "Add SBI Card" }, status: "dismissed", resolution: { resolvedAt: "2026-12-10T00:00:00Z" }, userInteraction: {}, updatedAt: "2026-12-10T00:00:00Z" },
    b: { id: "b", claim: { title: "Add a loan" }, status: "unresolved", userInteraction: { snoozedUntil: "2027-01-10T00:00:00Z" }, updatedAt: "2026-12-11T00:00:00Z" },
    c: { id: "c", claim: { title: "Add Zerodha" }, status: "resolved", resolution: { resolvedAt: "2026-12-05T00:00:00Z" }, userInteraction: {}, updatedAt: "2026-12-05T00:00:00Z" },
    d: { id: "d", claim: { title: "Add Groww" }, status: "unresolved", userInteraction: { snoozedUntil: "2026-12-01T00:00:00Z" }, updatedAt: "2026-11-01T00:00:00Z" },
  };
  const hist = [{ key: "stale:acc1", title: "AU Bank", outcome: "answered", at: "2026-12-16T00:00:00Z" }, { key: "profile:P01", title: "Retire at?", outcome: "dismissed", at: "2026-12-12T00:00:00Z" }, { key: "a", title: "dup of a", outcome: "answered", at: "2026-12-12T00:00:00Z" }];
  const r = A.recordsOf({ knowledge: kn, history: hist, unreadKeys: [], now: "2026-12-17T00:00:00Z" });
  check("dismissed: a dismissed and a snoozed knowledge item and a skipped question, newest first", r.dismissed.map((x) => x.key), ["profile:P01", "b", "a"]);
  check("read: an answered question and a resolved knowledge item", r.read.map((x) => x.key), ["stale:acc1", "c"]);
  check("an item whose snooze has ended is not listed", [...r.read, ...r.dismissed].some((x) => x.key === "d"), false);
  check("a knowledge record wins over a history line for the same key", r.dismissed.find((x) => x.key === "a").title, "Add SBI Card");
  check("only knowledge items can be put back", [r.dismissed[0].canPutBack, r.dismissed[1].canPutBack], [false, true]);
  check("an item back in the list is not also in Read or Dismissed", A.recordsOf({ knowledge: kn, history: hist, unreadKeys: ["a", "stale:acc1"], now: "2026-12-17T00:00:00Z" }).dismissed.map((x) => x.key), ["profile:P01", "b"]);

  // history
  let l = A.addHistory([], { key: "x", title: "X", outcome: "answered", at: "1" });
  l = A.addHistory(l, { key: "y", title: "Y", outcome: "dismissed", at: "2" });
  l = A.addHistory(l, { key: "x", title: "X again", outcome: "dismissed", at: "3" });
  check("newest first, and the same item replaces its older line", l.map((x) => x.key + ":" + x.outcome), ["x:dismissed", "y:dismissed"]);
  check("history is capped", A.addHistory(Array.from({ length: 100 }, (_, i) => ({ key: "k" + i })), { key: "new" }).length, 100);
  check("a line with no key is ignored", A.addHistory(l, {}), l);
  check("later, never, skip and snooze put an item off; the rest answer it", ["later", "never", "skip", "snooze", "statement", "closed", "unchanged"].map(A.outcomeOfChoice), ["dismissed", "dismissed", "dismissed", "dismissed", "answered", "answered", "answered"]);

  check("a local pause hides the item until the day passes", [...A.pausedKeys([{ key: "dip", local: true, until: "2027-01-16T00:00:00Z" }, { key: "old", local: true, until: "2026-12-01T00:00:00Z" }, { key: "other", until: "2027-02-01T00:00:00Z" }], "2026-12-17")], ["dip"]);
  const lr = A.recordsOf({ knowledge: {}, history: [{ key: "dip", title: "Dip", outcome: "dismissed", at: "2026-12-17T00:00:00Z", local: true, until: "2027-01-16T00:00:00Z" }], unreadKeys: [], now: "2026-12-17T00:00:00Z" });
  check("a local pause can be put back and says until when", [lr.dismissed[0].canPutBack, lr.dismissed[0].until], [true, "2027-01-16T00:00:00Z"]);

  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
