/**
 * Goals follow real money by TAGGING holdings (backlog 787, agreed 16 Dec). A goal holds a list of tagged holdings, each with the
 * share of it that counts for this goal (whole holding by default). Pure: no screen, no storage.
 * Stored as allocations (DATA_MODEL.md 3.5); the screens' goal reads them as assignedInstrumentKeys plus assignedShares ({key: percent},
 * only for a part of a holding).
 */

/** Goals whose tags still count. An achieved or archived goal has let its holdings go. */
export const holdsTags = (g) => g && g.state !== "achieved" && g.state !== "archived";

/** The percent of a holding that counts for this goal (100 when no share is stored). */
export function sharePct(goal, key) {
  const s = goal && goal.assignedShares ? goal.assignedShares[key] : undefined;
  return typeof s === "number" && s > 0 && s < 100 ? s : 100;
}

/** The goal's tags as { key: percent }. */
export function tagsOf(goal) {
  const out = {};
  for (const k of (goal && goal.assignedInstrumentKeys) || []) out[k] = sharePct(goal, k);
  return out;
}

/** The goal's patch for a tag map: keys, and shares only where it is a part. */
export function tagPatch(tags) {
  const keys = Object.keys(tags || {});
  const shares = {};
  for (const k of keys) if (tags[k] > 0 && tags[k] < 100) shares[k] = tags[k];
  return { assignedInstrumentKeys: keys, assignedShares: Object.keys(shares).length ? shares : undefined };
}

/** How much of each holding other goals already count, in percent: { key: percent }. */
export function takenElsewhere(goals, exceptId) {
  const out = {};
  for (const g of goals || []) {
    if (g.id === exceptId || !holdsTags(g)) continue;
    for (const k of g.assignedInstrumentKeys || []) out[k] = (out[k] || 0) + sharePct(g, k);
  }
  return out;
}

/** What is left of a holding for a goal, in percent (never below 0). */
export const availablePct = (taken, key) => Math.max(0, 100 - ((taken && taken[key]) || 0));

/** The value of a set of tags against a holdings list: each holding's value times its share. */
export function valueOfTags(tags, holdings) {
  const byKey = {};
  for (const h of holdings || []) byKey[h.instrumentKey] = h;
  let invested = 0, current = 0, missing = 0;
  for (const [k, pct] of Object.entries(tags || {})) {
    const h = byKey[k];
    if (!h) { missing++; continue; }
    invested += (Number(h.investedValue) || 0) * pct / 100;
    current += (Number(h.currentValue) || 0) * pct / 100;
  }
  const r = (n) => Math.round(n * 100) / 100;
  return { invested: r(invested), current: r(current), growth: r(current - invested), missing };
}
