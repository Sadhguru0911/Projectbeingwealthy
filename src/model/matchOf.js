/**
 * V5.3b.2: the matcher for the Match model (RULE_MATCH_MODEL.md sections 6, 8, 13 to 18).
 *
 * Pure. It reads a line (the counterparty key, the remark, the whole description) against Matches and says which one wins.
 * Nothing in the app calls it yet: the wiring is V5.3b.3. Today's matcher (`matchRule` in App.jsx) is untouched.
 *
 * What a Match reads
 *   - `text` is the counterparty text; `remark` is the remark text; either or both. When both are there, both must hit.
 *   - `mode` applies to both texts. "contains": the words of the text appear in the line's words as whole words, in order,
 *     one after the other. "equals": the line's words are exactly the text's words; for a remark, the same words in any
 *     order, each once (what a remark rule has always meant: `RAPIDO` alone is a different remark from `RAPIDO COMMUNITE`).
 *   - It is never the other way round: a short key does not hit a longer text. ZERODHA hits ZERODHA BROKING LTD; a line
 *     that says only ZERODHA does not hit the text ZERODHA BROKING LTD.
 *   - The counterparty of a line is its key (the cleaned name the reader gave). A line with no key is read by its whole
 *     description for "contains", and cannot hit an "equals" text (there is no name to be equal to).
 *
 * Which Match wins when several hit (decided 12 and 13 Nov), in this order:
 *   1. a Match with a remark beats one without (remark beats person-only);
 *   2. typed beats taught beats library (the person's own typing outranks what was learned);
 *   3. equals beats contains;
 *   4. the longer text beats the shorter (more characters; the sum when a Match has both texts);
 *   5. the id, so the answer never depends on the order of the list.
 */

import { aiKeyFor, aiNameUsable } from "../inference/aiMerchant.js";
import { remarkOf } from "../inference/remark.js";
import { dividendRead } from "../inference/dividendRead.js";

export const wordsOf = (s) => String(s == null ? "" : s).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().split(" ").filter(Boolean);

/** `needle` words appear in `hay` as whole words, in order, one after the other. An empty needle never hits. */
export function containsWords(hay, needle) {
  const h = Array.isArray(hay) ? hay : wordsOf(hay), n = Array.isArray(needle) ? needle : wordsOf(needle);
  if (!n.length || n.length > h.length) return false;
  for (let i = 0; i + n.length <= h.length; i++) {
    let ok = true;
    for (let j = 0; j < n.length; j++) if (h[i + j] !== n[j]) { ok = false; break; }
    if (ok) return true;
  }
  return false;
}
const sameWordSet = (a, b) => { const x = new Set(a), y = new Set(b); return x.size > 0 && x.size === y.size && [...x].every((w) => y.has(w)); };
const sameWordsInOrder = (a, b) => a.length > 0 && a.length === b.length && a.every((w, i) => w === b[i]);

/** The payer of a dividend credit whose text prints a tag (FNL 2025 26, FNLDIV202526, DIV070826): the name without the tag (backlog 493). Empty otherwise. */
const payerOfTagged = (t) => { const r = dividendRead(t.description); return r && r.tag ? wordsOf(r.payer).join(" ") : ""; };
/** The counterparty the bank printed on the line, as key words (backlog 624, step 5; RULE_MATCH_MODEL.md 27.7), or "" when there is none worth using: no printed counterparty,
 *  one the reader marked cut short, under 3 characters, or only digits (a phone number). A UPI handle is kept as printed (`8447049060@PTYES` is `8447049060 PTYES`). */
export const printedKeyOfRow = (t) => {
  const p = (t && t.parts) || {};
  if (p.cutShort) return "";
  const w = wordsOf(p.counterpartyName).join(" ");
  return w.length >= 3 && !/^\d+$/.test(w.replace(/ /g, "")) ? w : "";
};
/** The match key worked out from the row's own fields: re-derived from the AI name (so a key cleaned by a newer rule is used), else the stored one, else the merchant.
 *  A row marked `printedKey` (the person said yes to the bank's printed name, or it is the same text anyway) uses the printed counterparty when it has no usable AI name.
 *  A dividend credit that prints a tag has its payer read from the text, so the tag never ends up inside the key (`PRAJ FNL`) and a payer glued
 *  to its tag (`BLUESTARFNLDIV202526`) still gets a key. Used to WRITE a row's saved Match key (matchKeys.js) and for a row that has none yet. */
export const derivedKeyOfRow = (t) => {
  const stored = (t.aiMerchant && aiKeyFor(t.aiMerchant, t.description)) || t.aiKey || "";
  const payer = payerOfTagged(t);
  if (payer && (!stored || (stored !== payer && stored.startsWith(payer + " ")))) return payer;
  return stored || (aiNameUsable(t) ? wordsOf(t.aiMerchant).join(" ") : "") || (t.printedKey ? printedKeyOfRow(t) : "") || wordsOf(t.merchant).join(" "); // printedKey: the person chose the printed name (step 5)
};

/** The app's record of Match keys, { id: { id, text, role, source } } (backlog 620, step 2; role and source, backlog 624). App.jsx hands it over whenever it changes. A module-level hand-over keeps the
 *  twenty places that read a row's key (the matcher, the library, the piles) from each needing a new argument. Empty by default, so tests and tools that never set it
 *  read every key as they always did. */
let keyBook = null;
export const setMatchKeyBook = (book) => { keyBook = book || null; };

/** The match key of a row: the key SAVED on the row (`matchKeyId`, RULE_MATCH_MODEL.md 26.2) when it has one on record, else the one worked out from its fields.
 *  A saved key is never re-derived, so reading it costs a lookup, and it changes only when a key is rewritten on purpose (never as a side effect of matching). */
export const keyOfRow = (t) => {
  const saved = t.matchKeyId && keyBook && keyBook[t.matchKeyId];
  return saved && saved.text ? saved.text : derivedKeyOfRow(t);
};
/** The remark of a row worked out from its own fields: the app's own plain reader first, then the dividend reader's (final or interim, the year), then what the AI stored.
 *  Used to WRITE a row's saved remark key (matchKeys.js) and for a row that has none yet. */
export const derivedRemarkOfRow = (t) => remarkOf(t.description) || ((dividendRead(t.description) || {}).remark) || (t.parts && t.parts.remark) || "";
/** Where a row's remark came from, for the key written from it (backlog 624, step 2): "bank text" when the app read it from the line (the plain reader, the dividend reader),
 *  "ai read" when only the AI's remark part has it, "" when the row has no remark. */
export const remarkSourceOfRow = (t) => (remarkOf(t.description) || (dividendRead(t.description) || {}).remark ? "bank text" : (t.parts && t.parts.remark ? "ai read" : ""));
/** The remark of a row: the remark key SAVED on the row (`remarkKeyId`, RULE_MATCH_MODEL.md 27.3) when it has one on record, else the one worked out from its fields.
 *  Like the payee key it is read, never re-derived, so a test costs a lookup. `remarkKeyId` "" is the mark "checked, the row has no remark" (backlog 624): read as no remark,
 *  with no work. Absent or null means not written yet, and the row is read as it always was. */
export const remarkOfRow = (t) => {
  if (t.remarkKeyId === "") return "";
  const saved = t.remarkKeyId && keyBook && keyBook[t.remarkKeyId];
  return saved && saved.text ? saved.text : derivedRemarkOfRow(t);
};
/** A transaction as the matcher reads it. */
export const lineOf = (t) => ({ key: keyOfRow(t), remark: remarkOfRow(t), description: t.description || "" });

/** Does this Match hit this line? */
export function matchHits(match, line) {
  if (!match) return false;
  const hasText = !!(match.text && wordsOf(match.text).length), hasRemark = !!(match.remark && wordsOf(match.remark).length);
  if (!hasText && !hasRemark) return false;
  if (hasText) {
    const text = wordsOf(match.text), key = wordsOf(line.key);
    if (match.mode === "equals") { if (!sameWordsInOrder(key, text)) return false; }
    else if (!containsWords(key.length ? key : wordsOf(line.description), text)) return false;
  }
  if (hasRemark) {
    const rem = wordsOf(line.remark), want = wordsOf(match.remark);
    if (match.mode === "equals" ? !sameWordSet(rem, want) : !containsWords(rem, want)) return false;
  }
  return true;
}

const SOURCE_RANK = { typed: 0, taught: 1, library: 2 };
const sizeOf = (m) => wordsOf(m.text).join(" ").length + wordsOf(m.remark).join(" ").length;
/** Sort key: smaller wins. */
export const rankOf = (m) => [m.remark && wordsOf(m.remark).length ? 0 : 1, SOURCE_RANK[m.source] ?? 3, m.mode === "equals" ? 0 : 1, -sizeOf(m)];
export function compareMatches(a, b) {
  const x = rankOf(a), y = rankOf(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return String(a.id).localeCompare(String(b.id));
}

/** Every Match that hits the line, best first. `matches` is a list or an object keyed by id. */
export function matchesOf(matches, line) {
  const list = Array.isArray(matches) ? matches : Object.values(matches || {});
  return list.filter((m) => matchHits(m, line)).sort(compareMatches);
}
/** The Match that wins for the line, or null. */
export const matchOf = (matches, line) => matchesOf(matches, line)[0] || null;

/** The rule that applies to a line: the winning Match's rule (a rule is one Match and one classification, `rule.matchId`). */
export function ruleOf(rules, matches, line) {
  const m = matchOf(matches, line);
  if (!m) return null;
  return (Array.isArray(rules) ? rules : Object.values(rules || {})).find((r) => r.matchId === m.id) || null;
}
