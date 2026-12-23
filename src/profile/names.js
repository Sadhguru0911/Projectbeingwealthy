/** Names the person appears under (PROFILE_MODEL.md section 5). Pure. One entry in the profile store, key "N:names":
 *  value = { names: [confirmed names], candidates: [{ name, from }], rejected: [names that are not the person's] }.
 *  A name printed on a statement is only a candidate until the person says it is theirs (it may be a spouse's statement). Only confirmed names are used to recognise the person. */
export const NAMES_KEY = "N:names";
export const normName = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const val = (answers) => { const v = answers && answers[NAMES_KEY] && answers[NAMES_KEY].value; return { names: (v && v.names) || [], candidates: (v && v.candidates) || [], rejected: (v && v.rejected) || [] }; };
export const namesOf = (answers) => val(answers).names;
const has = (list, name) => list.some((n) => normName(n && n.name !== undefined ? n.name : n) === normName(name));
const put = (qa, v, source, now) => ({ ...qa, answers: { ...(qa.answers || {}), [NAMES_KEY]: { value: v, source: (qa.answers && qa.answers[NAMES_KEY] && qa.answers[NAMES_KEY].source) || source, at: typeof now === "string" ? now : new Date(now).toISOString() } } });

/** A name read from a statement. Ignored if already known, already a candidate, or already said not to be the person's. */
export function addNameCandidate(qa, name, from, now) {
  const n = String(name || "").replace(/\s+/g, " ").trim(); if (!n || n.length < 3) return qa;
  const v = val(qa.answers); if (has(v.names, n) || has(v.candidates, n) || has(v.rejected, n)) return qa;
  return put(qa, { ...v, candidates: [...v.candidates, { name: n, from: from || null }] }, "statement", now);
}
export function confirmName(qa, name, now) {
  const v = val(qa.answers); if (!has(v.candidates, name)) return qa;
  const c = v.candidates.find((x) => normName(x.name) === normName(name));
  return put(qa, { ...v, names: [...v.names, c.name], candidates: v.candidates.filter((x) => x !== c) }, "confirmed", now);
}
export function rejectName(qa, name, now) {
  const v = val(qa.answers); const c = v.candidates.find((x) => normName(x.name) === normName(name)); if (!c) return qa;
  return put(qa, { ...v, candidates: v.candidates.filter((x) => x !== c), rejected: [...v.rejected, c.name] }, "confirmed", now);
}
/** The person says a name is theirs without it having waited as a candidate (A5: asked at upload). A name said earlier not to be theirs is taken back. */
export function acceptName(qa, name, now) {
  const n = String(name || "").replace(/\s+/g, " ").trim(); if (!n) return qa;
  const v = val(qa.answers);
  const names = has(v.names, n) ? v.names : [...v.names, n];
  const next = { ...v, names, candidates: v.candidates.filter((x) => normName(x.name) !== normName(n)), rejected: v.rejected.filter((x) => normName(x) !== normName(n)) };
  return put(qa, next, "confirmed", now);
}
/** The first name waiting for a yes or no. */
export const pendingName = (answers) => val(answers).candidates[0] || null;
/** A name the person confirmed as theirs, or null. Used to see that a family record is really the person. */
export const isMyName = (answers, name) => has(val(answers).names, name);
