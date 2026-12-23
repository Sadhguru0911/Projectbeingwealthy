/** What the Act page shows, worked out from the app's own findings (backlog 801, "Home redesign"; built from the agreed sketch). Pure: nothing here reads the screen or storage.
 *  Where each finding goes (decided with the person, 17 Dec):
 *   - the nearest cash dip is "Do this next" (when there is none, the first alert, else the first question);
 *   - other forecast alerts are Alerts; things answered in place are Questions; the rest are Next steps;
 *   - findings in the lanes A, B and C go in the rail ("What the app sees"), EXCEPT findings about your bills (learners L40 to L45), which stay in Next steps, as sketched;
 *   - Unread is what is in the list now; Read and Dismissed come from the records the app already keeps (knowledge items) plus the optional "Act history" the person's own answers leave (cap HISTORY_CAP).
 *  The Act count is every unread item, each once: the hero, alerts, questions, next steps, rail findings and sorting lines. The "your data is out of date" row of the rail is a status, not an item, so it is not counted. */

export const HISTORY_CAP = 100;
/** Items answered in place on Home. */
export const QUESTION_TYPES = ["cashBuffer", "household", "priority", "staleAccount", "fdMaturity", "yearlyCheck", "nameConfirm", "familyConfirm", "profileQ"];
const RAIL_LANES = { B: "threat", A: "build", C: "protect" };

/** A stable key for an item, so a Read or Dismissed line can be matched with an item that comes back. */
export function keyOf(item) {
  if (!item) return "";
  if (item.why === "lowest") return "dip";
  if (item.staleAcct && item.staleAcct.id) return "stale:" + item.staleAcct.id;
  if (item.fdMaturity && item.fdMaturity.id) return "fd:" + item.fdMaturity.id;
  if (item.yearlyQ && item.yearlyQ.key) return "yearly:" + item.yearlyQ.key;
  if (item.profileQ && (item.profileQ.k || item.profileQ.id)) return "profile:" + (item.profileQ.k || item.profileQ.id);
  if (item.nameQ && item.nameQ.name) return "name:" + item.nameQ.name;
  if (item.familyQ && item.familyQ.id) return "family:" + item.familyQ.id;
  return item.id || (item.ids && item.ids[0]) || "t:" + item.title;
}

/** Findings about your bills and spending (learners L40 to L45) stay in Next steps, as sketched; every other finding in lane A, B or C is shown in the rail. */
const isBillFinding = (x) => /^L4[0-5]$/.test(x.learner || "");
const isRail = (x) => !!RAIL_LANES[x.lane] && !isBillFinding(x);

/** Sorts the findings Home holds into the cards of Act.
 *  attention: the forecast alerts and lane findings ({ title, body, id, evidence, why, lane }). steps: the next steps ({ ..., inlineType, learner }).
 *  Returns { hero: { kind: "dip"|"alert"|"question", item } | null, alerts, questions, steps, rail: { threat, build, protect } } (each a list of items). */
export function classify({ attention, steps }) {
  const att = attention || [], st = steps || [];
  const dip = att.findIndex((a) => a.why === "lowest");
  const rest = att.filter((_, i) => i !== dip);
  let alerts = rest.filter((x) => !isRail(x)), questions = st.filter((s) => !isRail(s) && QUESTION_TYPES.includes(s.inlineType)), next = st.filter((s) => !isRail(s) && !QUESTION_TYPES.includes(s.inlineType));
  const rail = { threat: [], build: [], protect: [] };
  [...rest, ...st].filter(isRail).forEach((x) => rail[RAIL_LANES[x.lane]].push(x));
  let hero = null;
  if (dip >= 0) hero = { kind: "dip", item: att[dip] };
  else if (alerts.length) { hero = { kind: "alert", item: alerts[0] }; alerts = alerts.slice(1); }
  else if (questions.length) { hero = { kind: "question", item: questions[0] }; questions = questions.slice(1); }
  return { hero, alerts, questions, steps: next, rail };
}

const add = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
const WORDS = ["No", "One", "Two", "Three", "Four", "Five"];

/** The hero when the nearest threat is a cash dip below the cushion: how big the gap is, when, and how many planned spends sit near it. null when there is no dip to describe. */
export function dipHero({ projection, cashBuffer, plannedSpends, inr, dayText }) {
  if (!projection || !(cashBuffer > 0)) return null;
  const low = projection.projectedMinimumCash, date = projection.projectedMinimumCashDate;
  if (!(low < cashBuffer) || !date) return null;
  const near = (plannedSpends || []).filter((p) => p && p.date && p.date <= add(date, 7) && p.date >= add(date, -30) && (p.outflow || 0) > 0).length;
  return { headline: "Close a " + inr(cashBuffer - low) + " gap by " + date + ".",
    text: "That is how far your cash falls below your " + inr(cashBuffer) + " cushion if nothing changes." + (near > 0 ? " " + (near === 1 ? "One planned spend sits" : (WORDS[near] || String(near)) + " planned spends sit") + " near that date." : ""),
    gap: cashBuffer - low, date, near };
}

/** The rail "What the app sees": the data row, then threatening, building and protecting. A lane with no finding says so in the sketch's words.
 *  policies: protectionInput rows ({ name, group, endsOn }). coverage: { need, total, oldest }. */
export function railRows({ rail, coverage, policies, today }) {
  const rows = [];
  if (coverage && coverage.total > 0) rows.push(coverage.need > 0
    ? { id: "data", icon: "see", tone: "ochre", title: "Your data is out of date", text: coverage.need + " of " + coverage.total + " accounts need a newer statement or reading" + (coverage.oldest ? ", the oldest is " + coverage.oldest + " days old" : "") + ". Until you add them, your cash picture may be wrong.", chip: { label: "Out of date", tone: "attn" }, action: { label: "Open Coverage", to: "coverage" } }
    : { id: "data", icon: "see", tone: "green", title: "Your data is up to date", text: "Every account has a recent enough statement or reading.", chip: { label: "Up to date", tone: "good" }, action: null });
  const lane = (id, icon, tone, title, items, empty, chip) => rows.push({ id, icon, tone, title, items, text: items.length ? null : empty, chip: items.length ? { label: "Worth a look", tone: "attn" } : chip, action: null });
  lane("threat", "alert", "ochre", "What is threatening it", rail.threat, "Nothing here right now. When the app finds something that could threaten your money, like cash sitting idle or a goal running behind, it shows up here.", { label: "Nothing to flag", tone: "neutral" });
  lane("build", "invest", "green", "What is building wealth", rail.build, "Nothing here yet. When the app finds a way to grow your money, like cash sitting idle or a goal that needs a boost, it will show up here.", { label: "Tip", tone: "info" });
  const ps = (policies || []), live = ps.filter((p) => p.endsOn && p.endsOn >= today), ended = ps.filter((p) => p.endsOn && p.endsOn < today);
  const liveText = live.length === 0 ? "" : (live.length === 1 ? "Your policy is" : "Your " + (WORDS[live.length] || String(live.length)).toLowerCase() + " policies are") + " up to date: " + live.slice(0, 3).map((p) => (p.name || "A policy") + " through " + p.endsOn).join(" and ") + ".";
  const endedText = ended.length ? plural(ended.length, "policy has", "policies have") + " ended: " + ended.slice(0, 3).map((p) => p.name || "A policy").join(", ") + "." : "";
  const protectText = ps.length === 0 ? "Nothing here yet. Add a policy and it shows here." : ["Nothing here yet.", liveText, endedText].filter(Boolean).join(" ");
  lane("protect", "protect", "slate", "What is protecting it", rail.protect, protectText, { label: ended.length ? "Has ended" : ps.length ? "Up to date" : "Nothing yet", tone: ended.length ? "attn" : ps.length ? "good" : "neutral" });
  return rows;
}

/** How many lines the Sorting card holds (each counted once), from the same facts the card is drawn from. */
export function sortingCount({ deck, uncategorizedCount }) {
  const d = deck || {};
  let n = d.count > 0 || uncategorizedCount > 0 ? 1 : 0;
  ["shorts", "libraryChanges", "printedNames", "fundNames", "charges", "lumpSums", "newerSummary", "libraryReviews", "combines"].forEach((k) => { if (d[k] > 0) n += 1; });
  return n;
}

/** The records of items no longer in the list. knowledge: the knowledge store's items (id, status, claim.title, resolution, userInteraction). history: the person's Act history (newest first). now: ISO.
 *  Returns { read: [...], dismissed: [...] }, newest first; each { key, title, at, outcome, until?, source: "knowledge"|"history", canPutBack }. A record whose item is in the list again (unreadKeys) is left out. */
export function recordsOf({ knowledge, history, unreadKeys, now }) {
  const un = new Set(unreadKeys || []), seen = new Set(), out = [];
  Object.values(knowledge || {}).forEach((it) => {
    if (!it || !it.claim || un.has(it.id)) return;
    const ui = it.userInteraction || {}, res = it.resolution || {}, snoozed = ui.snoozedUntil && ui.snoozedUntil > now;
    if (it.status === "dismissed") out.push({ key: it.id, title: it.claim.title, at: res.resolvedAt || it.updatedAt, outcome: "dismissed", source: "knowledge", canPutBack: true });
    else if (snoozed) out.push({ key: it.id, title: it.claim.title, at: it.updatedAt, outcome: "dismissed", until: ui.snoozedUntil, source: "knowledge", canPutBack: true });
    else if (it.status === "resolved") out.push({ key: it.id, title: it.claim.title, at: res.resolvedAt || it.updatedAt, outcome: "answered", source: "knowledge", canPutBack: false });
  });
  out.forEach((r) => seen.add(r.key));
  (history || []).forEach((h) => { if (!h || !h.key || un.has(h.key) || seen.has(h.key)) return; seen.add(h.key); out.push({ key: h.key, title: h.title, at: h.at, outcome: h.outcome === "dismissed" ? "dismissed" : "answered", until: h.until || null, source: "history", canPutBack: !!h.local }); });
  out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return { read: out.filter((r) => r.outcome === "answered"), dismissed: out.filter((r) => r.outcome === "dismissed") };
}

/** One new line for the history: newest first, the same item replaces its older line, at most HISTORY_CAP lines. */
export function addHistory(list, entry, cap = HISTORY_CAP) {
  if (!entry || !entry.key) return list || [];
  return [entry, ...(list || []).filter((h) => h && h.key !== entry.key)].slice(0, cap);
}
/** Keys of items the person put off here (a 30-day pause the app keeps itself, for items with no pause of their own): left out of Unread until the day passes. history: the Act history; today: YYYY-MM-DD. */
export function pausedKeys(history, today) {
  return new Set((history || []).filter((h) => h && h.local && h.until && h.until.slice(0, 10) > today).map((h) => h.key));
}
/** A choice that puts the item off (it comes back or stops asking) is "dismissed"; any other is an answer. */
export const outcomeOfChoice = (choice) => (choice === "later" || choice === "never" || choice === "skip" || choice === "snooze" ? "dismissed" : "answered");

/** The counts the tab badge and the progress line show. */
export function actCounts({ hero, alerts, questions, steps, rail, sorting, records }) {
  const railItems = rail ? rail.threat.length + rail.build.length + rail.protect.length : 0;
  const unread = (hero ? 1 : 0) + alerts.length + questions.length + steps.length + railItems + (sorting || 0);
  const done = (records ? records.read.length + records.dismissed.length : 0);
  return { unread, read: records ? records.read.length : 0, dismissed: records ? records.dismissed.length : 0, done, total: unread + done };
}
