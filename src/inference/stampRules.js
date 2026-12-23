/** Rule dates: createdAt when a rule first appears, updatedAt whenever its content changes. Rules saved before this existed stay undated. */
const STAMPS = ["createdAt", "updatedAt"];
const body = (r) => JSON.stringify(Object.keys(r).filter((k) => !STAMPS.includes(k)).sort().map((k) => [k, r[k]]));
export function stampRules(prev, next, nowIso) {
  if (!Array.isArray(next)) return next;
  const before = new Map((prev || []).map((r) => [r.id, r]));
  return next.map((r) => {
    const old = before.get(r.id);
    if (!old) return r.createdAt ? r : { ...r, createdAt: nowIso, updatedAt: nowIso };
    if (r === old) return r;
    const carried = { ...r, ...(old.createdAt && !r.createdAt ? { createdAt: old.createdAt } : {}), ...(old.updatedAt && !r.updatedAt ? { updatedAt: old.updatedAt } : {}) };
    return body(old) === body(r) ? carried : { ...carried, updatedAt: nowIso };
  });
}
