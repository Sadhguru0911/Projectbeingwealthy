/**
 * The Match key of a row (RULE_MATCH_MODEL.md section 26; backlog 620, step 1; decided 25 Nov).
 *
 * Every row holds one Match key: the text the row is matched on, and where it came from (its `source`, RULE_MATCH_MODEL.md 27.2; backlog 624, step 1).
 *   source "ai read"               the cleaned name the AI read (the row has an AI name)
 *   source "bank text"             the app's own name from the bank line, for a row the AI gave no name (the old type "merchant")
 *   source "counterparty printed"  the counterparty the bank printed; not written yet (a later step, with a preview)
 *   source "user created"          parked (no screen makes one yet)
 * The row carries `matchKeyId`; the key itself (id, text, role, source) is kept once in the app's `matchKeys` setting, many rows pointing at one key.
 * Step 2 (backlog 624, RULE_MATCH_MODEL.md 27.3, 27.4): a key has a `role`, "payee" (all of the above) or "remark". A row that has a remark also carries `remarkKeyId`,
 * a key with role "remark" holding exactly the remark text the matcher read before. Its source is "bank text" (the app read it from the line) or "ai read" (only the AI's remark part has it).
 * A row checked and found to have no remark carries `remarkKeyId: ""` (so the matcher does not look again); absent or null means not written yet.
 * Step 3: a row whose key is "bank text" (the AI gave no name) also carries `keyReason`, why (keyReason.js); it is for Review and changes no match.
 * A key's id keeps the word it was made with (ai, merchant), so the same name read the same way is still the same key and no saved id moves.
 *
 * Step 1 wrote the key; step 2 (matchOf.js `keyOfRow`) reads it. The text written is exactly what the matcher read before, so reading it changes no result.
 * A key already on a row is never rewritten here: a re-read that changes a key shows a preview first (26.5), a later step.
 *
 * Pure.
 */
import { derivedKeyOfRow, derivedRemarkOfRow, remarkSourceOfRow, printedKeyOfRow, wordsOf } from "../model/matchOf.js";
import { withKeyReason } from "./keyReason.js";
import { aiNameUsable } from "./aiMerchant.js";

const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** The word a key's id carries for each source: the word the key was first made with, so no saved id changes. A word that is not a source (an old type) is used as it is. */
const ID_WORD = { "ai read": "ai", "bank text": "merchant", "counterparty printed": "printed", "user created": "user created" };
/** The key's source for each old type value. */
const OLD_TYPE = { ai: "ai read", merchant: "bank text", "user created": "user created" };

/** A stable id for a key: its source and its text. The same name read the same way is the same key, wherever and whenever it is made. */
export const matchKeyId = (source, text) => "mk_" + slug(ID_WORD[source] || source) + "_" + slug(text);
/** The id of a remark key: the words the matcher compares (upper case, one space between), so two remarks the matcher reads the same are one key. */
export const remarkKeyId = (source, text) => "mk_remark_" + slug(ID_WORD[source] || source) + "_" + wordsOf(text).join("_").toLowerCase();

/** The record of keys with `source` in place of the old `type` (a book saved before step 1 of 624 holds `type`) and with a `role` (a record with none is a payee key:
 *  remark keys are only made with their role). The same object comes back when nothing needs changing. */
export function normalizeMatchKeys(book) {
  const keys = book || {};
  let out = null;
  for (const [id, k] of Object.entries(keys)) {
    if (!k) continue;
    const needSource = !k.source && k.type, needRole = !k.role;
    if (!needSource && !needRole) continue;
    const { type, ...rest } = k;
    out = out || { ...keys };
    out[id] = { ...rest, ...(needSource ? { source: OLD_TYPE[type] || type } : { ...(type !== undefined ? { type } : {}) }), ...(needRole ? { role: "payee" } : {}) };
  }
  return out || keys;
}

/** The key a row is matched on right now, or null when it has no name at all. */
export function matchKeyOfRow(t) {
  const text = derivedKeyOfRow(t); // always worked out from the row, never from a saved key: this is what writes one
  if (!text) return null;
  const source = aiNameUsable(t) ? "ai read" : t.printedKey && printedKeyOfRow(t) ? "counterparty printed" : "bank text"; // an AI name that failed the check is not the key (27.6); the printed counterparty is (27.7)
  return { id: matchKeyId(source, text), text, role: "payee", source };
}

/** The remark key a row has right now, or null when it has no remark. The text is exactly what the matcher read before (`derivedRemarkOfRow`), so saving it changes no match. */
export function remarkKeyOfRow(t) {
  const text = derivedRemarkOfRow(t);
  if (!text) return null;
  const source = remarkSourceOfRow(t);
  return { id: remarkKeyId(source, text), text, role: "remark", source };
}

/**
 * Gives every row that has no Match key one, and every row that has not been checked for a remark either its remark key or the mark "" (no remark). A row that already has them, with the key on record, is left exactly as it is.
 * `keys` is the app's record of keys, { [id]: { id, text, role, source } }. Returns { transactions, matchKeys, changed } (changed counts rows written); both lists come back as they were when nothing changed.
 */
export function withMatchKeys(transactions, keys) {
  const known = keys || {};
  let nextKeys = null, changed = 0;
  const record = (k) => { if (!known[k.id] && !(nextKeys && nextKeys[k.id])) nextKeys = { ...(nextKeys || known), [k.id]: k }; };
  const out = transactions.map((t) => {
    let patch = null;
    // Step 5: a row with no usable AI name whose key text IS the printed counterparty already: only the source changes (bank text to counterparty printed). No match changes, so no card.
    if (!t.printedKey && !aiNameUsable(t)) { const pk = printedKeyOfRow(t); if (pk && pk === derivedKeyOfRow(t)) { t = { ...t, printedKey: true }; patch = { printedKey: true }; } }
    if (!(t.matchKeyId && known[t.matchKeyId] && !(patch && patch.printedKey))) {
      const k = matchKeyOfRow(t);
      if (k) { record(k); patch = { ...(patch || {}), matchKeyId: k.id }; }
    }
    if (t.remarkKeyId !== "" && !(t.remarkKeyId && known[t.remarkKeyId])) {
      const r = remarkKeyOfRow(t);
      if (r) record(r);
      patch = { ...(patch || {}), remarkKeyId: r ? r.id : "" };
    }
    // Step 3: why the row has no AI-read key (keyReason.js). Kept in step with the row's own fields; a row with an AI name carries none.
    const base = patch ? { ...t, ...patch } : t;
    const withReason = withKeyReason(base);
    if (withReason === t) return t;
    changed++;
    return withReason;
  });
  return { transactions: changed ? out : transactions, matchKeys: nextKeys || known, changed };
}
