/** Moves the personal facts a policy printed into the profile (PROFILE_MODEL.md section 4). Pure.
 *  After this the policy keeps, per person, only its own facts (role, share, insured-since) and a reference `personId` ("me" or a family record id).
 *  Name, age and relation live in the profile only. Safe to run again: an item that already has no name is left alone. */
import { addPerson, normName } from "../profile/family.js";
import { relationOnPolicy } from "./people.js";
import { recordAnswer } from "../profile/pacing.js";
import { NAMES_KEY, namesOf, isMyName } from "../profile/names.js";
export { NAMES_KEY, namesOf };


const ageOn = (policy, x) => {
  if (typeof x.age !== "number" || x.age <= 0 || x.age > 110) return null;
  const f = policy.fields || {}, readOn = (policy.docs && policy.docs[0] && policy.docs[0].at) || policy.savedAt;
  const at = x.age_basis === "on_document_date" ? readOn : ((f.start && f.start.value) || readOn);
  return /^\d{4}-\d{2}-\d{2}/.test(at || "") ? { age: x.age, at: at.slice(0, 10) } : null;
};
const KEEP = ["role", "role_as_printed", "share_percent", "insured_with_insurer_since"];

export function movePeopleToProfile(accounts, qa, { householdAnswered, now }) {
  let q = qa, changed = false;
  const out = (accounts || []).map((a) => {
    const pol = a && a.type === "insurance" && a.policy, list = pol && pol.lists && pol.lists.people;
    if (!Array.isArray(list) || !list.some((x) => x && x.name)) return a;
    changed = true;
    const people = list.map((x) => {
      if (!x || !x.name) return x;
      if (x.placeholder) { const ph = { placeholder: true }; KEEP.forEach((k) => { if (x[k] !== undefined) ph[k] = x[k]; }); return ph; } // text such as ZZZ is not a person: no profile record is made and the name is not kept
      const age = ageOn(pol, x), rel = relationOnPolicy(x), isMe = rel === "me"; // the policyholder, or someone the policy calls Self
      let personId;
      if (isMe || namesOf(q.answers).some((n) => normName(n) === normName(x.name))) {
        personId = "me";
        if (isMe) {
          const names = namesOf(q.answers); if (!names.some((n) => normName(n) === normName(x.name))) q = { ...q, answers: { ...q.answers, [NAMES_KEY]: { value: { ...((q.answers[NAMES_KEY] && q.answers[NAMES_KEY].value) || {}), names: [...names, x.name], candidates: (((q.answers[NAMES_KEY] && q.answers[NAMES_KEY].value) || {}).candidates || []).filter((c) => normName(c.name) !== normName(x.name)) }, source: "policy", at: now } } };
          if (age && !(q.answers && q.answers.P01)) q = recordAnswer(q, "P01", { age: age.age }, "policy", age.at);
        }
      } else {
        const r = addPerson(q, { name: x.name, relation: rel, age, printed: x.relation_as_printed || null }, { accountId: a.id, householdAnswered, now });
        q = r.qa; personId = r.id;
      }
      const kept = { personId }; KEEP.forEach((k) => { if (x[k] !== undefined) kept[k] = x[k]; }); return kept;
    });
    return { ...a, policy: { ...pol, lists: { ...pol.lists, people } } };
  });
  return { accounts: out, qa: q, changed };
}

/** What the profile knows about a person a policy refers to: { name, relationLabel, age } (for showing the policy's people). */
export function whoIs(answers, personId, labels) {
  if (personId === "me") return { name: namesOf(answers)[0] || "You", relationLabel: "You", age: answers && answers.P01 && answers.P01.value && typeof answers.P01.value.age === "number" ? { age: answers.P01.value.age, at: String(answers.P01.at || "").slice(0, 10) } : null };
  const r = answers && answers["F:" + personId] && answers["F:" + personId].value; if (!r) return null;
  if (r.name && isMyName(answers, r.name)) return whoIs(answers, "me", labels); // a family record that turned out to be the person
  return { name: r.name || "", relationLabel: (labels && labels[r.relation]) || r.relation, age: r.age || null };
}
