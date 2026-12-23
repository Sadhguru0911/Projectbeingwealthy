/** Bills and learned patterns pack (backlog #176). Pure. What the app has learned repeats: bills, EMIs, SIPs, income, card-bill payments.
 *  Each item says how sure the app is. A card's "usual payment day" is learned from past payments; it is NOT the bank's due date. */
const r0 = (n) => Math.round(n);
const CONF = { High: "well established", Medium: "still learning", Low: "not enough history yet" };
const PER_MONTH = { Monthly: 1, Quarterly: 1 / 3, "Semi-Annual": 1 / 6, Annual: 1 / 12 };
const pad = (n) => String(n).padStart(2, "0");

/** The next date after (or on) asOf that falls on `day` of a month. A day past the month's end is clamped to the last day. */
export function nextMonthlyDate(asOf, day) {
  let y = parseInt(asOf.slice(0, 4), 10), m = parseInt(asOf.slice(5, 7), 10);
  for (let i = 0; i < 2; i++) {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate(), d = Math.min(day, last), iso = y + "-" + pad(m) + "-" + pad(d);
    if (iso >= asOf) return iso;
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return null;
}

export function billsPack(f) {
  const base = { component: "bills", scope: null, period: { id: "today", label: "Today", from: f.asOf, to: f.asOf, partial: false }, as_of: f.asOf, tier: 2 };
  const com = f.commitments || [];
  const definitions = {
    cadence: "How often the item repeats (Monthly, Quarterly, Semi-Annual, Annual).",
    usual_amount: "The typical amount: the median of past amounts when the app has seen it twice or more, otherwise the last amount.",
    amount_behavior: "Fixed = about the same each time; Variable = the amount tends to move; null = not enough history to say.",
    pattern_confidence: "How sure the app is about the amount pattern: well established, still learning, or not enough history yet.",
    usual_day_of_month: "The day of the month the item usually lands, learned from past dates.",
    is_card_payment: "True when the payment settles a credit card. Its usual day is the usual PAYMENT day, not the bank's due date (which the app does not record).",
    confirmed_by_you: "True when the person answered a review card about this item.",
    monthly_equivalent: "The usual amount spread to a month (quarterly / 3, annual / 12). null when the cadence is unknown." };
  if (!com.length) return { ...base, definitions, data: null, unavailable: "no repeating items recognised yet" };
  const ab = f.amountBehaviors || {}, cards = new Set((f.accounts || []).filter((a) => a.type === "creditCard").map((a) => a.id));
  const answers = new Set(((f.profile && f.profile.cardAnswers) || []).map((a) => a.key));
  const items = com.map((c) => {
    const b = ab[c.key], amt = b && b.medianAmount ? b.medianAmount : c.lastAmount, per = PER_MONTH[c.frequency] || null;
    const day = c.pattern && c.pattern.hasPattern && c.pattern.patternType === "dayOfMonth" ? c.pattern.expectedDay : null;
    return { name: c.name, kind: c.category || null, group: c.subCategory2 || null, cadence: c.frequency || null, usual_amount: r0(amt), last_amount: r0(c.lastAmount),
      amount_behavior: b && b.amountBehavior && b.amountBehavior !== "Not Yet Determined" ? b.amountBehavior : null, pattern_confidence: b && b.confidence ? CONF[b.confidence] : null,
      usual_day_of_month: day, occurrences: c.occurrenceCount, last_seen: c.lastSeenDate, next_expected: c.frequency === "Monthly" && day ? nextMonthlyDate(f.asOf, day) : null,
      is_card_payment: !!(c.linkedAccountId && cards.has(c.linkedAccountId)), confirmed_by_you: answers.has(c.key) || answers.has("repeat:" + c.key), monthly_equivalent: per ? r0(amt * per) : null };
  }).sort((a, b) => (b.monthly_equivalent || 0) - (a.monthly_equivalent || 0));
  const sum = (pred) => r0(items.filter(pred).reduce((s, x) => s + (x.monthly_equivalent || 0), 0));
  return { ...base, definitions, coverage: null, freshness_days: f.lastTxnDate ? Math.max(0, Math.round((new Date(f.asOf) - new Date(f.lastTxnDate)) / 86400000)) : null,
    data: { item_count: items.length, monthly_out_equivalent: sum((x) => x.kind !== "Income" && x.kind !== "Investment"), monthly_income_equivalent: sum((x) => x.kind === "Income"), monthly_investing_equivalent: sum((x) => x.kind === "Investment"), items: items.slice(0, 25) } };
}
