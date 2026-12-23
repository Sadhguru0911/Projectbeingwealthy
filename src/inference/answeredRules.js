/**
 * V5.3e (backlog 570, decided 19 Nov): a rule the person edited counts as their answer, the same as a rule they typed or taught.
 *
 *   isAnsweredRule(rule)            a typed or taught rule (source "user", or priority 1000 and over) or a rule marked `editedByYou`
 *   flagEditedRules(prev, next)     marks every rule whose match or classification the person changed between `prev` and `next` as `editedByYou`; the same list comes back when nothing changed
 *
 * `editedByYou` is the flag library rules already use (V5.3b.5); it travels with the rule as residue until V5.9 gives it a field (backlog 555). Priority is never changed: a learned rule's priority is its pattern's length
 * and it decides which rule wins a line, so raising some and not others would let a short rule beat a more specific one.
 * Not an edit: a new rule (it has no earlier version), a change to priority or dates only.
 */
import { EDIT_KEYS } from "./libraryRules.js";

export const isAnsweredRule = (r) => !!(r && (r.source === "user" || r.priority >= 1000 || r.editedByYou));

const same = (a, b) => (a == null || a === "" ? null : a) === (b == null || b === "" ? null : b);

export function flagEditedRules(prev, next) {
  if (!Array.isArray(next) || !Array.isArray(prev)) return next;
  const before = new Map(prev.map((r) => [r.id, r]));
  let changed = false;
  const out = next.map((r) => {
    const o = before.get(r.id);
    if (!o || o === r || r.editedByYou || EDIT_KEYS.every((k) => same(o[k], r[k]))) return r;
    changed = true;
    return { ...r, editedByYou: true };
  });
  return changed ? out : next;
}
