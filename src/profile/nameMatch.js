/**
 * Does the name printed on a statement belong to the person? (A5; decision D12, 14 Dec 2026.)
 * Pure. A name is cleaned (capitals, punctuation, titles, "S/O"-style relatives, word order and initials do not matter)
 * and the real words are compared. Three results:
 *   full    every word of the shorter name is in the other, and at least two of them are whole words
 *           ("MR. SAM RAO", "Rao Sam K", "Sam Kumar Rao" are one person)
 *   partial at least one whole word is shared, but not enough to say ("Priya Sharma" and "Priya Rao"; "Rahul Sharma" and "Priya Sharma")
 *   none    no whole word in common (a lone initial is not enough: "S Rao" is not "Rohan Mehta")
 * A partial match also says which word is shared: the first name (the same person under a new surname is likely)
 * or the surname only (a relative is likely). `lean` is the answer to offer first: "me" or "other".
 */

// Titles and honorifics. A name part such as Mohd or Md is NOT a title: it stays.
const TITLES = new Set(["mr", "mrs", "ms", "miss", "mx", "dr", "prof", "shri", "shree", "sri", "smt", "shrimati", "kum", "kumari", "late", "master", "capt", "adv", "sh", "mst"]); // not "baby", "major", "ar" or "er": those can be part of a real name
// "Son of", "wife of" and so on: what follows is a relative's name, not the holder's.
const RELATIVE = /\b(?:s\s*\/\s*o|w\s*\/\s*o|d\s*\/\s*o|c\s*\/\s*o|h\s*\/\s*o|son of|wife of|daughter of|care of|husband of)\b.*$/i;
// Joint holders are written with these.
const JOINT = /\s+(?:and|jt|jt\.|jointly with)\s+|\s*&\s*|\s*\+\s*|\s*;\s*/i;

const asWords = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);

/** The real words of one name, in the order printed. */
export function nameWords(raw) {
  const cut = String(raw || "").replace(RELATIVE, " ");
  return asWords(cut).filter((w) => !TITLES.has(w) && !/^\d+$/.test(w));
}

/** The holders written in one printed string: "A and B", "A & B", "A, B". Each one is returned as printed, trimmed. */
export function splitHolders(raw) {
  const s = String(raw || "").replace(RELATIVE, " ").replace(/\s+/g, " ").trim();
  if (!s) return [];
  const parts = s.split(JOINT).map((p) => p.trim()).filter((p) => nameWords(p).length > 0);
  return parts.length ? parts : [];
}

const isInitial = (w) => w.length === 1;

/**
 * Compare two single names.
 * @returns {{result:"full"|"partial"|"none", shared:"first"|"surname"|"other"|null, lean:"me"|"other"|null}}
 */
export function compareNames(a, b) {
  const A = nameWords(a), B = nameWords(b);
  if (!A.length || !B.length) return { result: "none", shared: null, lean: null };
  const [short, long] = A.length <= B.length ? [A, B] : [B, A];
  const used = new Set(); let whole = 0, initials = 0, matched = 0;
  const pairs = [];
  for (const w of short) {
    // a whole word first, then an initial
    let i = long.findIndex((x, k) => !used.has(k) && x === w && !isInitial(w));
    if (i >= 0) { used.add(i); whole++; matched++; pairs.push([w, i]); continue; }
    i = long.findIndex((x, k) => !used.has(k) && ((isInitial(w) && x[0] === w) || (isInitial(x) && w[0] === x)));
    if (i >= 0) { used.add(i); initials++; matched++; pairs.push([w, i]); }
  }
  // Two names made of the very same words, however few, are the same name.
  const same = short.length === long.length && short.slice().sort().join(" ") === long.slice().sort().join(" ");
  if (matched === short.length && (whole >= 2 || same)) return { result: "full", shared: null, lean: "me" };
  if (whole >= 1) {
    // Which word is shared, if only one: the last word in both is a surname, the first word in both is a first name.
    if (whole === 1) {
      const w = pairs.find(([x]) => !isInitial(x))[0];
      const ia = A.indexOf(w), ib = B.indexOf(w);
      const lastA = ia === A.length - 1 && A.length > 1, lastB = ib === B.length - 1 && B.length > 1;
      const firstA = ia === 0 && A.length > 1, firstB = ib === 0 && B.length > 1;
      if (lastA && lastB) return { result: "partial", shared: "surname", lean: "other" };
      if (firstA && firstB) return { result: "partial", shared: "first", lean: "me" };
      return { result: "partial", shared: "other", lean: null };
    }
    return { result: "partial", shared: "other", lean: null };
  }
  return { result: "none", shared: null, lean: null };
}

const RANK = { full: 3, partial: 2, none: 1 };

/**
 * Check the holders printed on a statement against the names the person has confirmed as theirs.
 * @param printed   the string as printed (one or several holders)
 * @param myNames   the person's confirmed names
 * @returns {{holders:string[], result:"full"|"partial"|"none"|"unnamed", primary:string|null, coHolders:string[], matchedHolder:string|null, matchedMine:string|null, shared:string|null, lean:string|null}}
 *   `primary` is the first holder printed; `coHolders` are the other printed holders that are not the person.
 */
export function matchHolders(printed, myNames) {
  const holders = splitHolders(printed);
  if (!holders.length) return { holders: [], result: "unnamed", primary: null, coHolders: [], matchedHolder: null, matchedMine: null, shared: null, lean: null };
  let best = { result: "none", shared: null, lean: null }, bestHolder = null, bestMine = null;
  for (const h of holders) for (const m of myNames || []) {
    const c = compareNames(h, m);
    if (RANK[c.result] > RANK[best.result] || (c.result === best.result && c.result === "partial" && best.lean == null && c.lean)) { best = c; bestHolder = h; bestMine = m; }
  }
  return { holders, result: best.result, primary: holders[0], coHolders: best.result === "full" ? holders.filter((h) => h !== bestHolder) : [], matchedHolder: best.result === "none" ? null : bestHolder, matchedMine: best.result === "none" ? null : bestMine, shared: best.shared, lean: best.lean };
}
