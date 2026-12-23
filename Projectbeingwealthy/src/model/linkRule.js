/**
 * Only a Transfer or an Investment can name a linked account (backlog 483, decided 13 Nov).
 *
 * The importer enforces this for every list the screens write (importV1.js), and the
 * validator refuses a record that breaks it (schema.js). This file is for a store that
 * already exists: one saved before the rule, or read from a version 2 backup made before
 * it. Such a store may hold an Expense or an Income event, or a rule, that names a linked
 * account the screens never showed. The account is taken off; nothing else on the record
 * changes. Pure. Returns the very store it was given when there is nothing to take off.
 */
import { canCarryLink } from "./schema.js";

const stale = (c) => !!(c && typeof c === "object" && c.linkedAccountId && c.category && !canCarryLink(c.category, c.subCategory));

/** The ids of the events and rules in a store that name a linked account their category cannot have. */
export function impossibleLinkIds(store) {
  const out = { events: [], rules: [] };
  if (!store || typeof store !== "object") return out;
  for (const [id, e] of Object.entries(store.events || {})) if (e && stale(e.classification)) out.events.push(id);
  for (const [id, r] of Object.entries(store.rules || {})) if (r && stale(r.classification)) out.rules.push(id);
  return out;
}

export function removeImpossibleLinks(store) {
  const ids = impossibleLinkIds(store);
  if (!ids.events.length && !ids.rules.length) return store;
  const strip = (rec) => { const { linkedAccountId, ...rest } = rec.classification; return { ...rec, classification: rest }; };
  const events = ids.events.length ? { ...store.events } : store.events;
  const rules = ids.rules.length ? { ...store.rules } : store.rules;
  ids.events.forEach((id) => { events[id] = strip(store.events[id]); });
  ids.rules.forEach((id) => { rules[id] = strip(store.rules[id]); });
  return { ...store, events, rules };
}
