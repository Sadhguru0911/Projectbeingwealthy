/**
 * A rule that names a group is linked to it by the group's id (backlog 365, version 2 step V5.3).
 *
 * The screens still say it by name: a rule's `group` is the group's name, and a group is a list of merchant
 * names. The model keeps the id beside the name, in `classification.groupId`, and keeps it in step:
 *
 *   a rule written naming a group that exists      links to it (by name, ignoring case)
 *   a group written under a new name               the rules linked to it by id follow it to the new name
 *   a group that goes                              the rules linked to it lose the link and keep the name
 *                                                  (only a person's own delete clears the name: reviewOps)
 *   a group written that a rule's name now matches the rule links to it
 *
 * The id is not shown to the old lists: oldRule() leaves it out, so what the screens read is unchanged and the
 * round trip store -> lists -> store still holds. Pure; a rule that does not change is the same object.
 * Scaffolding with project.js: when the screens read the model directly (V5.9) the link is the only thing a rule keeps.
 */

import { projectRules, seedProjection } from "./project.js";

const lower = (v) => String(v == null ? "" : v).toLowerCase();

/**
 * Brings every rule's group link in step with the groups the store holds.
 * @param renames  optional Map of group id -> new name, for groups just renamed
 * @returns the same store when nothing needed to change
 */
export function linkRulesToGroups(store, renames) {
  const rules = (store && store.rules) || {}, groups = (store && store.groups) || {};
  const byName = new Map();
  for (const g of Object.values(groups)) if (g && g.name && !byName.has(lower(g.name))) byName.set(lower(g.name), g.id);

  let out = null, before = null;
  for (const [id, r] of Object.entries(rules)) {
    const c = r && r.classification;
    if (!c) continue;
    let name = c.group, gid = c.groupId;
    if (gid && renames && renames.has(gid) && groups[gid]) name = renames.get(gid);
    if (gid && !groups[gid]) gid = undefined;
    if (!gid && name) gid = byName.get(lower(name));
    if (name === c.group && gid === c.groupId) continue;
    const classification = { ...c, group: name, groupId: gid };
    if (classification.group === undefined) delete classification.group;
    if (classification.groupId === undefined) delete classification.groupId;
    const next = { ...r, classification };
    if (name === c.group) {
      // only the link changed: the rule the screens read is the same one, so hand back the same object
      if (!before) before = new Map(projectRules(store).filter((x) => x && x.id != null).map((x) => [x.id, x]));
      const was = before.get(id);
      if (was) seedProjection("rules", next, was);
    }
    if (!out) out = { ...rules };
    out[id] = next;
  }
  return out ? { ...store, rules: out } : store;
}

/**
 * What is wrong with the links between rules and groups. Empty when all is well.
 * A rule that names a group that exists must be linked to it; a link must point at a group that exists and whose
 * name is the rule's name.
 */
export function ruleGroupProblems(store) {
  const out = [];
  const groups = (store && store.groups) || {};
  const byName = new Set(Object.values(groups).map((g) => lower(g.name)));
  for (const r of Object.values((store && store.rules) || {})) {
    const c = r && r.classification;
    if (!c) continue;
    if (c.groupId && !groups[c.groupId]) out.push(`rule ${r.id} is linked to a group that is not there`);
    else if (c.groupId && lower(groups[c.groupId].name) !== lower(c.group)) out.push(`rule ${r.id} is linked to "${groups[c.groupId].name}" but names "${c.group}"`);
    else if (!c.groupId && c.group && byName.has(lower(c.group))) out.push(`rule ${r.id} names the group "${c.group}" but is not linked to it`);
  }
  return out;
}
