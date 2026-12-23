/**
 * The residue of a translation (backlog 352, version 2 step V5.1).
 *
 * V5 moves the app from lists of old records to the model, one step at a time, while
 * the screens still read the old records. For that to lose nothing, each old record
 * has to come back out of the model exactly as it went in. The model defines some of
 * an old record's fields, and not all of them; some it defines differently (a time
 * stamp becomes a day, a missing field becomes a default).
 *
 * The residue is what is left over: every key whose value the model's own fields do
 * not reproduce. It is worked out by comparing the original record with what the
 * model alone would give back, so it can never miss a field, whatever the old record
 * happens to carry, and it is empty for a record the model fully describes.
 *
 * It is scaffolding and is deleted at V5.9. A step that moves a field into the model
 * (so it is written through the store) removes that field from the residue first.
 * `inventory` below reports which keys still live in residue, which is the list of
 * what the model does not describe yet.
 */

export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => k in b && deepEqual(a[k], b[k]));
}

/** Equality as the invariant reads it: a false flag and an absent one are the same,
 *  at any depth. Used by the tests and by the checks that decide whether a record
 *  round-trips. */
export function deepEqualLoose(a, b) {
  const strip = (v) => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === "object") {
      const o = {};
      for (const k of Object.keys(v)) if (v[k] !== undefined && v[k] !== false) o[k] = strip(v[k]);
      return o;
    }
    return v;
  };
  return deepEqual(strip(a), strip(b));
}

/** The reserved key listing fields the old record did not have but the model would
 *  give back, so they are taken out again when the old record is rebuilt. */
export const ABSENT = "__absent";

/**
 * @param original      the old record as the app held it
 * @param reconstructed what the model's own fields give back for it
 * @returns the residue object, or undefined when the model reproduces the record exactly
 */
export function residueOf(original, reconstructed) {
  const out = {};
  const absent = [];
  for (const k of Object.keys(original)) {
    if (original[k] === undefined) continue;
    // Decided 28 Oct: a flag set to false and a flag never set are read the same by
    // every screen, so a false the model does not hold is not worth keeping.
    if (original[k] === false && reconstructed[k] === undefined) continue;
    if (!deepEqualLoose(original[k], reconstructed[k])) out[k] = original[k];
  }
  for (const k of Object.keys(reconstructed)) {
    if (reconstructed[k] === undefined) continue;
    if (!(k in original) || original[k] === undefined) absent.push(k);
  }
  if (absent.length) out[ABSENT] = absent;
  return Object.keys(out).length ? out : undefined;
}

/** The old record: what the model gives back, then the residue laid over it. */
export function restore(reconstructed, residue) {
  const out = { ...reconstructed };
  if (residue) {
    for (const k of Object.keys(residue)) if (k !== ABSENT) out[k] = residue[k];
    for (const k of residue[ABSENT] || []) delete out[k];
  }
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

/** Which keys live in residue, and on how many records, for a list of entities that
 *  carry a `legacy` field. This is the to-do list for V5.9. */
export function inventory(entities) {
  const counts = {};
  for (const e of entities) {
    if (!e.legacy) continue;
    for (const k of Object.keys(e.legacy)) {
      const key = k === ABSENT ? "(removed on the way out: " + e.legacy[ABSENT].join(", ") + ")" : k;
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  return counts;
}
