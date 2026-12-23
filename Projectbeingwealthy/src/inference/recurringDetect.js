/**
 * V5.3c.1: the recurring detector (backlog 479; RULE_MATCH_MODEL.md sections 11 item 15 and 16).
 *
 * Today a commitment's frequency is a stored class: it is typed on a rule, answered on a "Does this repeat?" card, or read by the labeller from
 * ONE import's dates (`cadenceOf`, which never says Quarterly) and then copied onto the rule and every later row. This reads the dates of a whole
 * pile (the rows that are "the same thing") and says how often it really repeats.
 *
 *   Monthly, Quarterly, Semi-Annual, Annual   the gaps between its payments sit around that period
 *   Irregular                                  it happens, but not on a period (or several times a month: an allowance, not a bill)
 *   Not enough history                         too few payments to say (Monthly and Quarterly need three; Semi-Annual and Annual two)
 *
 * A gap of about two periods is a missed or late payment, not the end of the pattern: it counts as fitting, as long as at least half of the gaps (and two, when there are more than one) are one period.
 * The person's own answer (typed on a rule, or a "Does this repeat?" answer) always wins over what is detected: `effectiveFrequency`.
 *
 * Pure. Dates are ISO strings (YYYY-MM-DD). Nothing here reads or writes the store; it is not wired to any screen yet (V5.3c.1).
 */

export const DETECTED = ["Monthly", "Quarterly", "Semi-Annual", "Annual"];
export const NOT_ENOUGH = "Not enough history";

// The band of days between two payments that reads as one period, and the payments needed before the period can be claimed.
export const PERIODS = [
  { frequency: "Monthly", days: 30.4, lo: 20, hi: 42, min: 3 },
  { frequency: "Quarterly", days: 91.3, lo: 70, hi: 112, min: 3 },
  { frequency: "Semi-Annual", days: 182.6, lo: 150, hi: 215, min: 2 },
  { frequency: "Annual", days: 365, lo: 320, hi: 410, min: 2 },
];
const FIT_SHARE = 0.66; // of the gaps must fit the period (one missed payment among three gaps is allowed)
const MAX_PER_MONTH = 1.5; // more payments than this per active month on average: an allowance, not a bill

const dayNumber = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

/** One gap against one period: 1 = it is one period, 2 = it is two (one payment missed), 0 = neither. */
function periodsIn(gap, p) {
  if (gap >= p.lo && gap <= p.hi) return 1;
  if (gap >= p.lo * 2 - 4 && gap <= p.hi * 2 + 4) return 2;
  return 0;
}

/**
 * How often a pile repeats, from its dates.
 * @param dates  the dates of the pile's rows (any order; the same day twice counts once for the gaps)
 * @returns { frequency, occurrences, days, medianGap, fit, confidence }  frequency is one of DETECTED, "Irregular" or NOT_ENOUGH
 */
export function detectFrequency(dates) {
  const all = (dates || []).filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)).sort();
  const occurrences = all.length;
  const days = [...new Set(all.map((d) => d.slice(0, 10)))].map(dayNumber);
  const base = { occurrences, days: days.length, medianGap: null, fit: null, confidence: null };
  if (days.length < 2) return { ...base, frequency: NOT_ENOUGH };
  const gaps = days.slice(1).map((d, i) => d - days[i]);
  const medianGap = median(gaps);
  const months = new Set(all.map((d) => d.slice(0, 7))).size;
  const out = { ...base, medianGap };
  if (occurrences / months > MAX_PER_MONTH) return { ...out, frequency: "Irregular" }; // several a month: spend, not a bill
  let best = null;
  for (const p of PERIODS) {
    const kinds = gaps.map((g) => periodsIn(g, p));
    const fitting = kinds.filter((k) => k > 0).length, single = kinds.filter((k) => k === 1).length;
    if (!fitting || single < Math.min(kinds.length, Math.max(2, Math.ceil(kinds.length / 2)))) continue; // a payment missed once is fine; a pattern shown only by one gap and a missed payment is not enough
    const fit = fitting / gaps.length;
    if (fit >= FIT_SHARE && (!best || fit > best.fit || (fit === best.fit && Math.abs(medianGap - p.days) < Math.abs(medianGap - best.p.days)))) best = { p, fit };
  }
  if (!best) return { ...out, frequency: gaps.length < 2 ? NOT_ENOUGH : "Irregular" };
  const confidence = gaps.length >= 5 && best.fit >= 0.85 ? "High" : gaps.length >= 3 ? "Medium" : "Low";
  if (days.length < best.p.min) return { ...out, fit: best.fit, frequency: NOT_ENOUGH };
  return { ...out, frequency: best.p.frequency, fit: best.fit, confidence };
}

/**
 * What a pile's frequency is: the person's own answer if there is one (typed on a rule, or answered on a card), else what the dates say.
 * @param detected  the result of detectFrequency
 * @param own       { frequency } or null: the person's answer
 * @returns { frequency, source }  source is "person" or "detected"
 */
export function effectiveFrequency(detected, own) {
  if (own && own.frequency) return { frequency: own.frequency, source: "person" };
  return { frequency: detected ? detected.frequency : NOT_ENOUGH, source: "detected" };
}

/** A pile counts as recurring (a commitment) when its frequency is one of the four periods. */
export const isRecurringFrequency = (frequency) => DETECTED.includes(frequency);

/**
 * The read-only before and after of a detector over a book: for every pile, what the stored classification says and what the dates say.
 * @param piles  [{ key, name, rows: [{ date, frequencyClass, frequency }] }]
 * @returns { piles, agree, newlyRecurring, noLongerRecurring, changedFrequency, list }
 */
export function compareWithStored(piles) {
  const list = piles.map((p) => {
    const d = detectFrequency(p.rows.map((r) => r.date));
    const recurringRows = p.rows.filter((r) => r.frequencyClass === "Recurring");
    const storedRecurring = recurringRows.length > p.rows.length / 2;
    const freqs = recurringRows.map((r) => r.frequency).filter(Boolean), tally = {};
    freqs.forEach((f) => { tally[f] = (tally[f] || 0) + 1; });
    const storedFrequency = storedRecurring ? (Object.entries(tally).sort((a, b) => b[1] - a[1])[0] || [null])[0] : null;
    const detectedRecurring = isRecurringFrequency(d.frequency);
    const kind = storedRecurring && detectedRecurring ? (storedFrequency === d.frequency ? "agree" : "changedFrequency")
      : storedRecurring ? "noLongerRecurring" : detectedRecurring ? "newlyRecurring" : "agree";
    return { key: p.key, name: p.name, rows: p.rows.length, storedRecurring, storedFrequency, detected: d.frequency, medianGap: d.medianGap, confidence: d.confidence, kind };
  });
  const n = (k) => list.filter((x) => x.kind === k).length;
  return { piles: list.length, agree: n("agree"), newlyRecurring: n("newlyRecurring"), noLongerRecurring: n("noLongerRecurring"), changedFrequency: n("changedFrequency"), list };
}
