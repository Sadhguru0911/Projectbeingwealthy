/**
 * The change log of a transaction's label (backlog 432, built 17 Dec).
 *
 * Pure. Reads no clock and no store: the moment is passed in, and the new entries are handed back for the caller to put in
 * the store's `changes` collection. One entry per field that changed, in the shape the version 2 backup has had since V5.1:
 * { id, eventId, field, from, to, at, by } plus `ruleId` when a rule did it.
 *
 * Only a transaction that already exists is logged. A new row's first label is not a change; the drawer says how the row was
 * filed from the row itself. A change to anything but a label (amount, date, description) is never logged: those do not change.
 *
 * `by` says what changed it:
 *   you     the person tagged or edited the row (the row says handEdited)
 *   rule    a rule labelled it (the caller says so, or the row now names a different rule)
 *   engine  the app's own reading labelled it (labelSource engine, or nothing else explains it)
 */

/** The fields that make up a transaction's label, as the screens hold them, with the words the drawer uses. */
export const LABEL_FIELDS = {
  category: "Category", subCategory: "Sub-category", group: "Group", control: "Control", necessity: "Necessity",
  frequency: "How often", frequencyClass: "Kind of spend", purpose: "Purpose", linkedAccountId: "Linked account", merchant: "Name",
};

const same = (a, b) => (a == null || a === "" ? null : a) === (b == null || b === "" ? null : b);

/** What changed the label, from the two versions of the row. `said` is the cause the caller knows, if it does. */
export function causeOf(prev, next, said) {
  if (said === "rule" || said === "engine" || said === "you") return said;
  if (next.labelSource === "engine" && prev.labelSource !== "engine") return "engine";
  if (next.handEdited === true) return "you";
  if (next.matchedRuleId && next.matchedRuleId !== prev.matchedRuleId) return "rule";
  if (next.labelSource === "engine") return "engine";
  return next.matchedRuleId ? "rule" : "engine";
}

/**
 * The entries for every transaction whose label changed between two lists.
 * @param prevList  the list before (old shape)
 * @param nextList  the list after
 * @param opts      { at: ISO moment, cause?: "you"|"rule"|"engine", ruleId?: string, taken?: (id) => boolean }
 */
export function labelChanges(prevList, nextList, opts) {
  const o = opts || {}, at = o.at;
  if (!at || !Array.isArray(prevList) || !Array.isArray(nextList)) return [];
  const before = new Map();
  for (const p of prevList) if (p && p.id != null && !before.has(p.id)) before.set(p.id, p);
  const out = [];
  const used = new Set();
  for (const n of nextList) {
    if (!n || n.id == null) continue;
    const p = before.get(n.id);
    if (!p || p === n) continue;
    const fields = Object.keys(LABEL_FIELDS).filter((f) => !same(p[f], n[f]));
    if (!fields.length) continue;
    const by = causeOf(p, n, o.cause);
    const ruleId = by === "rule" ? (o.ruleId || n.matchedRuleId || null) : null;
    for (const f of fields) {
      let id = `chg-${n.id}-${at}-${f}`, k = 1;
      while (used.has(id) || (typeof o.taken === "function" && o.taken(id))) id = `chg-${n.id}-${at}-${f}-${++k}`;
      used.add(id);
      out.push({ id, eventId: n.id, field: f, from: p[f] == null || p[f] === "" ? null : p[f], to: n[f] == null || n[f] === "" ? null : n[f], at, by, ...(ruleId ? { ruleId } : {}) });
    }
  }
  return out;
}

/** The history of one row, newest first: entries made together (same moment, same cause) are one line group. */
export function historyOf(changes, eventId) {
  const mine = (Array.isArray(changes) ? changes : Object.values(changes || {})).filter((c) => c && c.eventId === eventId);
  const groups = new Map();
  for (const c of mine) {
    const k = `${c.at}|${c.by}|${c.ruleId || ""}`;
    if (!groups.has(k)) groups.set(k, { at: c.at, by: c.by, ruleId: c.ruleId || null, lines: [] });
    groups.get(k).lines.push({ field: c.field, label: LABEL_FIELDS[c.field] || c.field, from: c.from == null ? null : c.from, to: c.to == null ? null : c.to });
  }
  const order = Object.keys(LABEL_FIELDS);
  return [...groups.values()].sort((a, b) => String(b.at).localeCompare(String(a.at))).map((g) => ({ ...g, lines: g.lines.sort((x, y) => order.indexOf(x.field) - order.indexOf(y.field)) }));
}
