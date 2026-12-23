/**
 * The one safety copy (MVP go-live plan A2; backlog 759).
 *
 * Before anything replaces the person's book (the book is brought up to a newer data
 * format on opening, a backup file is restored, or they go back to an earlier copy),
 * the book as it stands is kept here, in the same browser store the book itself lives
 * in. One copy only: a new one replaces the last. Going back keeps what it replaces in
 * the same way, so going back can be undone.
 *
 * Kept as two small collections beside the book's own, never inside it, so a store
 * written or restored never carries it and the book's own collections stay as they are:
 *   safetyCopy  { why, at, schemaVersion, store }   the whole copy
 *   safetyInfo  { why, at, schemaVersion }          what a screen needs to offer it
 * The copy is written first and the info second, so the info never points at nothing.
 *
 * Pure apart from the adapter it is given: no clock (`at` is passed in), no React.
 */

export const SAFETY_COPY = "safetyCopy";
export const SAFETY_INFO = "safetyInfo";
/** Collections in the adapter that are not the book. */
export const NOT_THE_BOOK = [SAFETY_COPY, SAFETY_INFO];

/** Why a copy was kept, in the words the screen uses after "before". */
export const WHY_WORDS = {
  update: "the update to the newer data format",
  restore: "you restored a backup",
  goback: "you went back to an earlier copy",
};

/** `store` with the review-card answers inside it. They are saved under a key of their own
 *  today (backlog 437), so a copy of the store alone would miss them. */
export function withCardAnswers(store, cardAnswers) {
  return { ...store, app: { ...(store.app || {}), cardAnswers: Array.isArray(cardAnswers) ? cardAnswers : [] } };
}

/** Is there anything in the book worth keeping a copy of? */
export function bookHasContent(store, recordCollections) {
  if (!store) return false;
  for (const n of recordCollections) if (store[n] && Object.keys(store[n]).length) return true;
  return !!(store.app && Object.keys(store.app).length);
}

/** Keep `store` as the safety copy. @returns true when both parts were written. */
export async function keepSafetyCopy(adapter, store, why, at) {
  if (!adapter || !store) return false;
  const info = { why, at, schemaVersion: store.schemaVersion };
  try {
    if (!(await adapter.putCollection(SAFETY_COPY, { ...info, store }))) return false;
    return !!(await adapter.putCollection(SAFETY_INFO, info));
  } catch { return false; }
}

/** What is kept, without the copy itself: { why, at, schemaVersion } or null. */
export async function readSafetyInfo(adapter) {
  if (!adapter) return null;
  try {
    const i = await adapter.getCollection(SAFETY_INFO);
    return i && typeof i === "object" && i.why && i.at ? i : null;
  } catch { return null; }
}

/** The whole copy: { why, at, schemaVersion, store } or null. */
export async function readSafetyCopy(adapter) {
  if (!adapter) return null;
  try {
    const c = await adapter.getCollection(SAFETY_COPY);
    return c && typeof c === "object" && c.store && typeof c.store === "object" ? c : null;
  } catch { return null; }
}
