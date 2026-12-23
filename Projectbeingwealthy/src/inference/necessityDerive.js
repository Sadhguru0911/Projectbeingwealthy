/**
 * V5.3e step 4 (backlog 534): what necessity (Necessary / Lifestyle) a spending row would get, and from where. Pure; nothing in the app calls it yet.
 *
 * Order of trust, strongest first:
 *   stored        the row already carries `necessity` (the person's answer, or an earlier derivation that was confirmed) - kept as it is
 *   library entry the library entry that reads the payee name (`entry.necessity`)
 *   library group the group the row's rule carries, when the library's entries in that group agree (at least `GROUP_AGREE` of them)
 *   none          nothing to go on: the row stays without necessity, and Review asks
 * The old Household / Personal tag is NOT a source. It answered a different question (whose spend), so it is returned as `hint` for the dry run's cross-tab and nothing else.
 *
 * `derivedControl` = controlFor(necessity, the row's frequencyClass), so the dry run can set it beside the stored control.
 */
import { containsWords, wordsOf } from "../model/matchOf.js";
import { NECESSITY, controlFor } from "./libraryNecessity.js";

export const GROUP_AGREE = 0.75;

/** Index of the library's Expense entries: the entries, and for each group the necessity its entries agree on (null where they do not). */
export function buildNecessityIndex(libraryEntries) {
  const entries = (libraryEntries || []).filter((e) => e && e.category === "Expense" && NECESSITY.includes(e.necessity));
  const byGroup = new Map();
  for (const e of entries) {
    if (!e.group) continue;
    const g = byGroup.get(e.group) || { Necessary: 0, Lifestyle: 0 };
    g[e.necessity]++; byGroup.set(e.group, g);
  }
  const groupDefault = new Map();
  for (const [group, c] of byGroup) {
    const total = c.Necessary + c.Lifestyle, top = c.Necessary >= c.Lifestyle ? "Necessary" : "Lifestyle";
    groupDefault.set(group, { necessity: c[top] / total >= GROUP_AGREE ? top : null, counts: c });
  }
  return { entries, groupDefault };
}

/** The first library entry that reads this name (a sign on the entry must agree with the direction, "debit" or "credit"). Same words-in-order test the other library tools use. */
export function entryFor(index, name, direction) {
  const hay = wordsOf(name || "");
  if (!hay.length) return null;
  return index.entries.find((e) => (!direction || !e.sign || e.sign === direction) && (e.patterns || []).some((p) => containsWords(hay, p))) || null;
}

/** row: { name, direction, group, necessity, frequencyClass, subCategory } -> { necessity, source, entry, derivedControl, hint } */
export function deriveNecessity(row, index) {
  const hint = row.subCategory || null;
  const done = (necessity, source, entry) => ({ necessity, source, entry: entry || null, derivedControl: controlFor(necessity, row.frequencyClass), hint });
  if (NECESSITY.includes(row.necessity)) return done(row.necessity, "stored");
  const entry = entryFor(index, row.name, row.direction);
  if (entry) return done(entry.necessity, "library entry", entry);
  const g = row.group && index.groupDefault.get(row.group);
  if (g && g.necessity) return done(g.necessity, "library group");
  return done(null, "none");
}
