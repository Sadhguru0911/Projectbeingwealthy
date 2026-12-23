/** Family records in the profile store (PROFILE_MODEL.md section 3). Pure.
 *  A record lives in qa.answers under the key "F:<id>" in the usual form { value, source, at }.
 *  value = { relation: "partner"|"children"|"parents"|"other", name: string|null, age: {age, at}|null, placeholder: boolean, from: {accountId}|null, confirmed: boolean }.
 *  A placeholder is a household tick with no name yet ("has children"). The first named person of that relation fills it; it never tells us how many there are. */
export const GROUPS = ["partner", "children", "parents", "other"];
const PREFIX = "F:";
import { normName, isMyName } from "./names.js";
export { normName };
const iso = (now) => (typeof now === "string" ? now : new Date(now).toISOString());

export function records(answers) {
  return Object.keys(answers || {}).filter((k) => k.startsWith(PREFIX) && answers[k] && answers[k].value)
    .map((k) => ({ id: k.slice(PREFIX.length), key: k, ...answers[k].value, source: answers[k].source, at: answers[k].at }));
}
const put = (qa, id, value, source, now) => ({ ...qa, answers: { ...(qa.answers || {}), [PREFIX + id]: { value, source, at: iso(now) } } });
const drop = (qa, id) => { const a = { ...(qa.answers || {}) }; delete a[PREFIX + id]; return { ...qa, answers: a }; };

/** The household ticks (me/partner/children/parents/other) become placeholders. Never removes a named person; removes a tick's placeholder only when it is still unnamed. */
export function syncHousehold(qa, household, now) {
  let next = qa; const recs = records(qa.answers);
  GROUPS.forEach((g) => { // the household question stores the Children tick as "kids", so both count
    const has = recs.filter((r) => r.relation === g);
    if (household && (household[g] || (g === "children" && household.kids))) { if (!has.length) next = put(next, "h-" + g, { relation: g, name: null, age: null, placeholder: true, from: null, confirmed: true }, "asked", now); }
    else has.filter((r) => r.placeholder).forEach((r) => { next = drop(next, r.id); });
  });
  return next;
}

/** The household answer as the screens read it, worked out from the records. `answered` is passed through. */
export function householdView(answers) {
  const v = { me: true }; records(answers).forEach((r) => { v[r.relation] = true; }); return v;
}

/** One person from a document. Returns { qa, id, doubt }. Everyone named is recorded; a doubt is kept on the record so the person can be asked (never guessed).
 *  - same name already there: age brought forward if newer, nothing duplicated
 *  - an unnamed placeholder of that relation: filled
 *  - doubt "relation_unknown": the relation fits none of partner/children/parents/other
 *  - doubt "second_partner": a different partner is already named
 *  - doubt "not_ticked": the household was answered and that relation was not ticked
 *  - otherwise added as a new, unconfirmed record */
export function addPerson(qa, person, { accountId, householdAnswered, now }) {
  const rel = GROUPS.includes(person.relation) ? person.relation : null, key = normName(person.name);
  if (!key) return { qa, id: null, doubt: null };
  const recs = records(qa.answers), from = accountId ? { accountId } : null;
  const same = recs.find((r) => r.name && normName(r.name) === key);
  if (same) {
    const newer = person.age && (!same.age || String(person.age.at) > String(same.age.at));
    return { qa: newer ? put(qa, same.id, { relation: same.relation, name: same.name, age: person.age, placeholder: false, from: same.from, confirmed: same.confirmed, doubt: same.doubt || null, printed: same.printed || person.printed || null }, same.source, now) : qa, id: same.id, doubt: same.doubt || null };
  }
  const id = "p-" + key.replace(/ /g, "-");
  const make = (relation, doubt) => ({ qa: put(qa, id, { relation, name: person.name, age: person.age || null, placeholder: false, from, confirmed: false, doubt, printed: person.printed || null }, "policy", now), id, doubt });
  if (!rel) return make("other", "relation_unknown");
  const ph = recs.find((r) => r.relation === rel && r.placeholder);
  if (ph) return { qa: put(qa, ph.id, { relation: rel, name: person.name, age: person.age || null, placeholder: false, from, confirmed: false, doubt: null, printed: person.printed || null }, "policy", now), id: ph.id, doubt: null };
  if (rel === "partner" && recs.some((r) => r.relation === "partner" && r.name)) return make(rel, "second_partner");
  if (householdAnswered && !recs.some((r) => r.relation === rel)) return make(rel, "not_ticked");
  return make(rel, null);
}

/** The person says "yes, that is right": confirmed, no doubt. */
export function confirmPerson(qa, id, now) {
  const r = records(qa.answers).find((x) => x.id === id); if (!r) return qa;
  return put(qa, id, { ...valueOf(r), confirmed: true, doubt: null }, "confirmed", now);
}
/** The person says how this person is related. An unnamed placeholder of that relation is not needed any more once a named person is there. */
export function setRelation(qa, id, relation, now) {
  const r = records(qa.answers).find((x) => x.id === id); if (!r || !GROUPS.includes(relation)) return qa;
  let next = put(qa, id, { ...valueOf(r), relation, confirmed: true, doubt: null }, "confirmed", now);
  records(next.answers).filter((x) => x.placeholder && x.relation === relation && x.id !== id).forEach((x) => { next = drop(next, x.id); });
  return next;
}
const valueOf = (r) => ({ relation: r.relation, name: r.name, age: r.age, placeholder: !!r.placeholder, from: r.from, confirmed: r.confirmed, doubt: r.doubt || null, printed: r.printed || null });
/** Named people from a document that the person has not yet confirmed or that carry a doubt, oldest first. */
export function pendingPeople(answers) {
  return records(answers).filter((r) => r.name && !r.placeholder && !isMyName(answers, r.name) && (r.confirmed === false || r.doubt)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
/** Household groups the person has confirmed through named people. Added to the ticks they gave; never replaces them. */
export function confirmedGroups(answers) {
  const v = {}; records(answers).filter((r) => r.name && !r.placeholder && r.confirmed === true && !r.doubt && !isMyName(answers, r.name)).forEach((r) => { v[r.relation] = true; }); return v;
}
