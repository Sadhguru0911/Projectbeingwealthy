/** Pacing and the profile store (backlog #189). Pure.
 *  Store: { answers:{key:{value,source,at}}, state:{key:{skips,snoozeUntil,parked,never}} }.
 *  Rules: at most `slots` (two, less any profile cards already open) at a time; a skipped question returns after 14 days, then 45, and then every 45 days (never parked, 0.9.12.0);
 *  "never" (the person's own "Stop asking", offered from the third ask) is final on Home but the Profile screen can still answer it; answered questions never return; blocked-by-something beats data-triggered beats background. */
import { ORDER, TIER_SCORE, key, subjectsFor, isDue, learn } from "./questions.js";

export const emptyProfileStore = () => ({ answers: {}, state: {} });
const DAY = 86400000;
const iso = (now) => (typeof now === "string" ? now : new Date(now).toISOString());

export function recordAnswer(qa, k, value, source, now) {
  const st = { ...(qa.state || {}) }; delete st[k];
  return { answers: { ...(qa.answers || {}), [k]: { value, source: source || "asked", at: iso(now) } }, state: st };
}
export function skip(qa, k, now) {
  const cur = (qa.state || {})[k] || {}; const skips = (cur.skips || 0) + 1;
  const next = { ...cur, skips, snoozeUntil: new Date(new Date(iso(now)).getTime() + [14, 45][Math.min(skips, 2) - 1] * DAY).toISOString() };
  return { ...qa, state: { ...(qa.state || {}), [k]: next } };
}
/** A short pause that does not count as a skip (the person said yes and went off to do it). */
export function snooze(qa, k, now, days) {
  const cur = (qa.state || {})[k] || {};
  return { ...qa, state: { ...(qa.state || {}), [k]: { ...cur, snoozeUntil: new Date(new Date(iso(now)).getTime() + days * DAY).toISOString() } } };
}
/** The person takes an answer back: the question is unanswered again and its pauses are cleared. */
export function removeAnswer(qa, k) {
  const a = { ...(qa.answers || {}) }, st = { ...(qa.state || {}) }; delete a[k]; delete st[k];
  return { ...qa, answers: a, state: st };
}
export function never(qa, k) { return { ...qa, state: { ...(qa.state || {}), [k]: { ...((qa.state || {})[k] || {}), never: true } } }; }

/** The questions to show now, best first, at most `slots`. Each: { k, id, subject, tier, score, form }. */
export function pickQuestions(ctx, qa, { slots = 2 } = {}) {
  if (slots <= 0) return [];
  const c = { ...ctx, answers: qa.answers || {} }, st = qa.state || {}, nowIso = c.asOf + "T23:59:59.999Z";
  const items = [];
  ORDER.forEach((id, order) => subjectsFor(id, c).forEach((subject) => {
    const k = key(id, subject); const s = st[k] || {};
    if (c.answers[k] || s.never) return;
    if (s.snoozeUntil && s.snoozeUntil > nowIso) return;
    if (!isDue(id, c, subject)) return;
    const form = learn(id, c, subject); if (form.form === "known") return;
    items.push({ k, id, subject, tier: form.tier, score: TIER_SCORE[form.tier], form, order, skips: s.skips || 0, value: (c.accountValue || {})[subject] || 0 });
  }));
  items.sort((a, b) => b.score - a.score || a.order - b.order || b.value - a.value);
  return items.slice(0, slots);
}
