/**
 * V5.3e step 3 (backlog 529, 532, 533, 539; CLASSIFICATION_MODEL.md section 5): detector v2. REPORT-ONLY: nothing here is wired to a screen, a rule or the forecast.
 *
 * `recurringDetect.js` (v1) reads the dates of one pile and says how often it repeats. Three real cases from the 13 Nov backup showed what it cannot do:
 *   - a pile that holds several bills (Google Play: 130 on the 10th and 149 on the 16th; Cred: card bills on the 5th and on the 27th) looks like "twice a month" and is called Irregular;
 *   - a late or missed bill breaks the pattern (Airtel 26 May, 10 Jul, 10 Aug; Sbi Cards 27 Mar, 29 Jun, 27 Jul; bank charges on the 5th with a quarter missing);
 *   - nothing says when a repeating bill has stopped (Guddu: Mar, Apr, May, then nothing) or when a pattern appears where the library expects none (Sai Ram Condiments, a shop).
 *
 * What this adds, all pure:
 *   detectTolerant(dates)        v1's answer, plus: a late payment (up to 48 days for a monthly bill, 130 for a quarterly one) and up to three missed periods are tolerated when 3 or more
 *                                payments exist, the confidence is then at most Medium, and one gap must still sit in the plain band. A bill that keeps to one day of the month
 *                                (within 3 days either side) may miss up to three periods.
 *   analysePile splits       when the whole pile is not a pattern, it tries streams by amount (the same amount within 1%, 4 or more times, on a plain period) or by day of the month (a window of 8 days,
 *                                4 or more times, together at least 60% of the pile), and keeps the split that gives the most payments to streams that are a pattern. Several a month is never a pattern, in a stream or out of it.
 *   analysePile({ rows, prior, asOf })  streams + the two optional cards:
 *                                stillExpected (532): a repeating stream is overdue (more than 1.5 periods since its last payment; 2.5 when it has missed payments before);
 *                                isRecurring (533): the dates show a pattern and the library does not expect Recurring (Irregular, nothing, or no entry), so the person is asked once; one card per pile, 532 first.
 *   isCardSideTransfer(t, cardIds)  the guard of 539: a Transfer row on a credit card account is the other half of a bank payment and is never a second payment.
 *
 * The library prior ({ frequencyClass, frequency, source }) is an input, never a decision: no prior, or a pile with too few dates, never makes anything recurring on its own.
 * Dates are ISO strings (YYYY-MM-DD). Amounts are numbers.
 */
import { detectFrequency, PERIODS, DETECTED, NOT_ENOUGH } from "./recurringDetect.js";

const FIT_SHARE = 0.66, MAX_PER_MONTH = 1.5, STREAM_MAX_PER_MONTH = 1.2;
const LATE_HI = { Monthly: 48, Quarterly: 130 }; // a late payment still reads as one period
const MISS3 = 12; // days either side of three periods
const DOM_TOLERANCE = 3; // a bill that keeps to a day of the month: every payment within this many days of the middle one
const WINDOW = 8; // a day-of-month stream spans at most this many days
const MIN_STREAM = 3, MIN_AMOUNT_STREAM = 4, MIN_TOLERANT_STREAM = 4, DAY_STREAMS_COVER = 0.6;

const dayNumber = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
const dom = (iso) => +iso.slice(8, 10);
const circ = (a, b) => { const d = Math.abs(a - b) % 31; return Math.min(d, 31 - d); };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const clean = (dates) => (dates || []).filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)).map((d) => d.slice(0, 10)).sort();

/** Do all the payments keep to one day of the month (within DOM_TOLERANCE of the middle day, wrapping the month end)? */
export function keepsADay(dates) {
  const ds = clean(dates).map(dom); if (ds.length < 3) return false;
  const mid = median(ds);
  return ds.every((d) => circ(d, mid) <= DOM_TOLERANCE);
}

/**
 * v1's reading of the dates, widened for late and missed payments (see the file header).
 * @returns { frequency, occurrences, days, medianGap, fit, confidence, tolerated, keepsADay } frequency is one of DETECTED, "Irregular" or NOT_ENOUGH
 */
export function detectTolerant(dates) {
  const all = clean(dates);
  const base = detectFrequency(all);
  const days = [...new Set(all)].map(dayNumber);
  const anchored = keepsADay(all);
  if (DETECTED.includes(base.frequency)) return { ...base, tolerated: false, keepsADay: anchored };
  if (days.length < 3) return { ...base, tolerated: false, keepsADay: anchored };
  const months = new Set(all.map((d) => d.slice(0, 7))).size;
  if (all.length / months > MAX_PER_MONTH) return { ...base, tolerated: false, keepsADay: anchored }; // several a month: spend, not a bill
  const gaps = days.slice(1).map((d, i) => d - days[i]);
  let best = null;
  for (const p of PERIODS) {
    if (days.length < Math.max(3, p.min)) continue;
    const late = LATE_HI[p.frequency] || 0;
    const kinds = gaps.map((g) => {
      if (g >= p.lo && g <= p.hi) return "single";
      if (late && g > p.hi && g <= late) return "late";
      if (g >= p.lo * 2 - 4 && g <= p.hi * 2 + 4) return "miss";
      if (g >= p.days * 3 - MISS3 && g <= p.days * 3 + MISS3) return "miss3";
      return "no";
    });
    const single = kinds.filter((k) => k === "single").length, lates = kinds.filter((k) => k === "late").length;
    const fitting = kinds.filter((k) => k !== "no").length, fit = fitting / gaps.length;
    if (fit < FIT_SHARE || single < 1) continue; // one gap must sit in the plain band
    const enough = single + lates >= Math.min(gaps.length, Math.max(2, Math.ceil(gaps.length / 2)));
    if (!(enough || anchored)) continue; // late payments are tolerated; a pattern that exists only as missed payments is not, unless the bill keeps to one day
    if (!best || fit > best.fit || (fit === best.fit && single > best.single)) best = { p, fit, single };
  }
  if (!best) return { ...base, tolerated: false, keepsADay: anchored };
  return { ...base, frequency: best.p.frequency, fit: best.fit, confidence: "Medium", tolerated: true, keepsADay: anchored };
}

const monthsOf = (dates) => new Set(dates.map((d) => d.slice(0, 7))).size;
const perMonth = (dates) => dates.length / monthsOf(dates);

/** The streams a split would make, by amount (the same amount within 2%) or by day of the month (windows of up to WINDOW days). Each stream: { kind, rows } with 3 or more payments. */
function candidateSplits(rows) {
  const byAmount = []; // groups of near-equal amounts
  [...rows].sort((a, b) => a.amount - b.amount).forEach((r) => {
    const g = byAmount.find((x) => Math.abs(r.amount - x.amount) <= 0.01 * Math.max(Math.abs(x.amount), 1));
    if (g) g.rows.push(r); else byAmount.push({ amount: r.amount, rows: [r] });
  });
  const amount = byAmount.filter((g) => g.rows.length >= MIN_AMOUNT_STREAM).map((g) => ({ kind: "amount", rows: g.rows }));
  const byDay = [...rows].sort((a, b) => dom(a.date) - dom(b.date));
  const windows = []; let cur = null;
  byDay.forEach((r) => { const d = dom(r.date); if (cur && d - cur.start <= WINDOW - 1) cur.rows.push(r); else { cur = { start: d, rows: [r] }; windows.push(cur); } });
  if (windows.length > 1) { const first = windows[0], last = windows[windows.length - 1]; if (circ(dom(last.rows[last.rows.length - 1].date), dom(first.rows[0].date)) <= 1 && last !== first) { first.rows.push(...last.rows); windows.pop(); } } // the month end meets the month start
  const day = windows.filter((w) => w.rows.length >= MIN_STREAM).map((w) => ({ kind: "dayOfMonth", rows: w.rows }));
  return { amount, day };
}

const periodOf = (frequency) => PERIODS.find((p) => p.frequency === frequency);

function describe(kind, rows) {
  const dates = rows.map((r) => r.date).sort(), amts = rows.map((r) => r.amount);
  const d = detectTolerant(dates), mid = median(dates.map(dom));
  return { kind, count: rows.length, first: dates[0], last: dates[dates.length - 1], dayOfMonth: Math.round(mid), amountMin: Math.min(...amts), amountMax: Math.max(...amts),
    frequency: d.frequency, confidence: d.confidence, tolerated: !!d.tolerated, medianGap: d.medianGap, perMonth: Math.round(perMonth(dates) * 100) / 100, _gaps: gapsOf(dates) };
}
const gapsOf = (dates) => { const ds = [...new Set(dates)].map(dayNumber); return ds.slice(1).map((d, i) => d - ds[i]); };

/**
 * One pile: its streams and cards.
 * @param rows   [{ date, amount }]  (card-side transfers already removed, see isCardSideTransfer)
 * @param prior  { frequencyClass, frequency, source } from the library, or null
 * @param asOf   ISO date: how far the statements go (the latest transaction in the book), for "overdue"
 * @param declared  true when the person has already answered for this pile (typed or taught on a rule, or edited by hand): the dates then never ask "is this recurring?" (declared wins over observed)
 * @returns { frequency, confidence, split, streams: [stream], other, cards: { stillExpected: [..], isRecurring: null|{..} }, prior }
 */
export function analysePile({ rows, prior = null, asOf = null, declared = false }) {
  const good = (rows || []).filter((r) => r && /^\d{4}-\d{2}-\d{2}/.test(String(r.date)) && Number.isFinite(+r.amount)).map((r) => ({ date: String(r.date).slice(0, 10), amount: +r.amount }));
  const whole = describe("whole", good);
  // a stream cut out of a bigger pile is held to a higher bar than a whole pile, because equal amounts and a shared day of the month turn up by chance in a shop:
  // an amount stream needs 4 payments of the same amount (within 1%) on a plain period; a day-of-month stream needs 4 (tolerance allowed) and, together, must explain most of the pile (see below)
  const claimed = (s) => DETECTED.includes(s.frequency) && (s.kind === "whole" ? s.perMonth <= MAX_PER_MONTH : s.perMonth <= STREAM_MAX_PER_MONTH && s.count >= MIN_TOLERANT_STREAM && (s.kind !== "amount" || !s.tolerated));
  let streams = [whole], other = 0, split = false;
  if (!claimed(whole) && good.length >= MIN_STREAM * 2) {
    const { amount, day } = candidateSplits(good);
    const score = (list) => list.map((c) => describe(c.kind, c.rows)).filter(claimed);
    const a = score(amount), d = score(day);
    const total = (l) => l.reduce((n, s) => n + s.count, 0);
    const dayCovers = total(d) >= DAY_STREAMS_COVER * good.length;
    const pick = total(a) >= (dayCovers ? total(d) : 0) ? a : d;
    if (pick.length && (pick === a || dayCovers)) { streams = pick.sort((x, y) => (x.dayOfMonth - y.dayOfMonth)); other = good.length - total(pick); split = true; }
  }
  const live = streams.filter(claimed);
  const main = live.slice().sort((x, y) => y.count - x.count)[0] || null;
  const frequency = main ? main.frequency : whole.frequency;
  const confidence = main ? main.confidence : null;
  const cards = { stillExpected: [], isRecurring: null };
  if (asOf) for (const s of live) {
    const p = periodOf(s.frequency), sinceLast = dayNumber(asOf) - dayNumber(s.last);
    const missedBefore = s._gaps.some((g) => g > p.hi);
    const limit = p.days * (missedBefore ? 2.5 : 1.5);
    if (sinceLast > limit) cards.stillExpected.push({ stream: s.kind === "whole" ? "the pile" : (s.kind === "amount" ? "about " + Math.round(s.amountMin) : "around the " + s.dayOfMonth + "th"), frequency: s.frequency, last: s.last, daysSinceLast: Math.round(sinceLast), limitDays: Math.round(limit) });
  }
  // 533: the dates show a pattern and the library does not expect one (Irregular, expects nothing, or no entry). One card per pile: "still expected?" comes first.
  if (live.length && !declared && !cards.stillExpected.length && !(prior && prior.frequencyClass === "Recurring")) cards.isRecurring = { frequency, confidence, library: prior ? (prior.frequencyClass ? "library expects " + prior.frequencyClass : "library expects nothing") : "no library entry" };
  return { frequency, confidence, split, streams: streams.map(({ _gaps, ...s }) => s), other, cards, prior };
}

/** 539: a Transfer row on a credit card account is the card's side of a bank payment, never a second payment. */
export const isCardSideTransfer = (t, cardIds) => !!t && t.category === "Transfer" && !!cardIds && cardIds.has(t.accountId);

export { NOT_ENOUGH };
