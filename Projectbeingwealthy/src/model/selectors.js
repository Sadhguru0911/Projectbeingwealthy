/**
 * The one place that reads (backlog 352, version 2 step V1).
 *
 * Pure functions over a store. Nothing here reads the clock: a selector that needs
 * a date is given one, so the same store and the same date always give the same
 * answer. DATA_MODEL.md 2.3 and 2.4 are the design.
 *
 * The rule these all follow: a figure that was not computed is never reported. A
 * balance that cannot be established comes back as null with the reason, not as
 * zero, and not as a number rolled forward through events whose effect is unknown.
 * Nothing here computes a rate of interest or a rate of return.
 */

import { isDay } from "./schema.js";
import { applyEvents, isMarket } from "./movement.js";
import { generatePlan, detectEmiMode, checkAnchorConsistency, endDateCheck } from "./loanPlan.js";

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const byAsOf = (a, b) => (a.asOf < b.asOf ? -1 : a.asOf > b.asOf ? 1 : 0);

function inRange(day, range) {
  if (!range) return true;
  if (range.from && day < range.from) return false;
  if (range.to && day > range.to) return false;
  return true;
}

const DAY = 86400000;
const utc = (day) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));

/** Whole days from one calendar day to another, negative if the second is earlier. */
export function daysBetween(from, to) {
  if (!isDay(from) || !isDay(to)) return null;
  return Math.round((utc(to) - utc(from)) / DAY);
}

/** The day after, as a calendar day. */
function nextDay(day) {
  return new Date(utc(day) + DAY).toISOString().slice(0, 10);
}

/** The day before, as a calendar day. */
function prevDay(day) {
  return new Date(utc(day) - DAY).toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Coverage                                                            */
/* ------------------------------------------------------------------ */

/**
 * The span a coverage record actually establishes.
 *
 * What the document claims is the authority. The rows it happened to contain are
 * the fallback, and a weaker one: a statement whose last row falls on the 27th
 * still covers the month to the 31st, so judging coverage by rows invents gaps
 * wherever a month ends quietly (DATA_MODEL.md 2.5).
 */
export function spanOf(coverage) {
  if (!coverage) return null;
  if (coverage.claimedFrom && coverage.claimedTo) return { from: coverage.claimedFrom, to: coverage.claimedTo };
  if (coverage.observedFrom && coverage.observedTo) return { from: coverage.observedFrom, to: coverage.observedTo };
  return null;
}

/** Every coverage record for one account, as resolved spans, earliest first and
 *  merged where they touch or overlap. */
export function coveredSpansOf(store, accountId) {
  const spans = Object.values(store.coverage || {})
    .filter((c) => c.accountId === accountId)
    .map(spanOf)
    .filter(Boolean)
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));

  const merged = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s.from <= nextDay(last.to)) {
      if (s.to > last.to) last.to = s.to;
    } else {
      merged.push({ from: s.from, to: s.to });
    }
  }
  return merged;
}

/** Whether the app holds any coverage record at all for this account. Absence of
 *  records is not absence of coverage: it means nothing is known either way, and
 *  nothing may be asserted from it. */
export function coverageKnownFor(store, accountId) {
  return coveredSpansOf(store, accountId).length > 0;
}

/**
 * The stretches between two dates, inclusive, that no source covers.
 *
 * Returns an empty list when the whole span is covered, and null when the app has
 * no coverage records for the account at all — which is different from covered,
 * and callers must treat it as such.
 */
export function coverageGaps(store, accountId, from, to) {
  if (!isDay(from) || !isDay(to) || to < from) return [];
  const spans = coveredSpansOf(store, accountId);
  if (!spans.length) return null;
  const gaps = [];
  let cursor = from;
  for (const s of spans) {
    if (s.to < cursor) continue;
    if (s.from > cursor) gaps.push({ from: cursor, to: s.from <= to ? new Date(utc(s.from) - DAY).toISOString().slice(0, 10) : to });
    cursor = nextDay(s.to);
    if (cursor > to) break;
  }
  if (cursor <= to) gaps.push({ from: cursor, to });
  return gaps.filter((g) => g.from <= g.to && g.from <= to);
}

/* ------------------------------------------------------------------ */
/* Events and positions                                                */
/* ------------------------------------------------------------------ */

/** Every event in one account, oldest first, optionally within { from, to }
 *  (inclusive on both ends, as a statement period is). */
export function eventsOf(store, accountId, range) {
  return Object.values(store.events)
    .filter((e) => e.accountId === accountId && inRange(e.date, range))
    .sort(byDate);
}

/**
 * Every balance reading for the account AS A WHOLE, oldest first.
 *
 * A holding's reading carries the same accountId, so it would otherwise be picked
 * up here and counted as if it were the account's own balance — one demat account
 * with fifty holdings would then appear fifty-one times over. Readings of a holding
 * are reached through holdingPositionsOf.
 */
export function positionsOf(store, accountId, range) {
  return Object.values(store.positions)
    .filter((p) => p.accountId === accountId && !p.holdingId && (!range || inRange(p.asOf, range)))
    .sort(byAsOf);
}

/** Every reading of one holding, oldest first: units and value on each date. */
export function holdingPositionsOf(store, holdingId, range) {
  return Object.values(store.positions)
    .filter((p) => p.holdingId === holdingId && (!range || inRange(p.asOf, range)))
    .sort(byAsOf);
}

/** The most recent reading on or before a date, or null. */
export function latestPositionOn(store, accountId, date) {
  const all = positionsOf(store, accountId).filter((p) => p.asOf <= date);
  return all.length ? all[all.length - 1] : null;
}

/* ------------------------------------------------------------------ */
/* Balances                                                            */
/* ------------------------------------------------------------------ */

/**
 * The account's value on a date: the latest reading on or before that date, plus
 * the events between that reading and the date.
 *
 * The return is an object, not a number, because how a balance was arrived at
 * matters as much as the figure. A caller that wants to show a balance should also
 * show how old the reading is.
 *
 * @returns { value, asOf, basis, eventsApplied, unknownEvents, complete, note }
 *          value is null when no reading exists on or before the date: a balance
 *          cannot be built from movements alone without an opening to start from.
 */
export function balanceOn(store, accountId, date) {
  const account = store.accounts[accountId];
  const none = (note) => ({ accountId, value: null, asOf: null, asked: date, ageDays: null, basis: "none", eventsApplied: 0, unknownEvents: 0, complete: false, coverageKnown: coverageKnownFor(store, accountId), note });
  if (!account) return none("no such account");
  if (!isDay(date)) return none("the date must be a real calendar day (YYYY-MM-DD)");

  const position = latestPositionOn(store, accountId, date);
  if (!position) return none("no balance reading on or before this date");

  const after = eventsOf(store, accountId, { from: position.asOf, to: date })
    // An event on the same day as the reading is already inside it: a statement's
    // closing balance includes that day's rows.
    .filter((e) => e.date > position.asOf);

  // A market account's value moves on its own between readings, and growth is the
  // remainder, never known from events. Rolling a reading forward would turn a
  // guess into a figure, so the reading itself is the answer and the events after
  // it are reported but not applied.
  if (isMarket(account.type)) {
    return {
      accountId, value: position.value, asOf: position.asOf, asked: date, ageDays: daysBetween(position.asOf, date),
      basis: "position", eventsApplied: 0, unknownEvents: 0, complete: after.length === 0,
      coverageKnown: coverageKnownFor(store, accountId),
      note: after.length ? `${after.length} movement(s) after this reading are not applied: growth between readings is not known` : null,
    };
  }

  // Rolling a reading forward assumes nothing happened that the app did not see.
  // That only holds where the days in between are actually covered by a source.
  // Finding no movements is not the same as knowing none occurred: a credit card
  // billed to the 24th says nothing about the 25th to the 31st until the next
  // statement arrives (DATA_MODEL.md 6).
  const gaps = coverageGaps(store, accountId, nextDay(position.asOf), date);
  if (gaps && gaps.length) {
    // The reading itself is real, so it is returned — dated, aged, and with the
    // uncovered stretch named. Returning nothing would throw away a figure the app
    // genuinely holds, which is the opposite error to the one being fixed here.
    // What was wrong before was calling this the balance ON the date asked, with
    // nothing to say a week of it was never seen. The caller shows the date.
    // Everything up to the day the coverage runs out is still known, so the
    // movements that far are applied and the answer is dated there, rather than
    // falling all the way back to the reading and discarding a month of events
    // the app does have.
    const lastCovered = prevDay(gaps[0].from);
    const usable = lastCovered >= position.asOf
      ? after.filter((e) => e.date <= lastCovered)
      : [];
    const rolled = usable.length ? applyEvents(account.type, position.value, usable) : { value: position.value, applied: 0, unknown: 0 };
    const asOf = usable.length ? lastCovered : position.asOf;
    const g = gaps.map((x) => (x.from === x.to ? x.from : `${x.from} to ${x.to}`)).join(", ");
    return {
      accountId, value: rolled.unknown ? null : rolled.value, asOf, asked: date, ageDays: daysBetween(asOf, date),
      basis: usable.length ? "position+events" : "position",
      eventsApplied: rolled.applied, unknownEvents: rolled.unknown, complete: false, coverageKnown: true,
      uncovered: gaps,
      note: `as at ${asOf}: no statement covers ${g}, so the balance on ${date} is not established`,
    };
  }

  if (!after.length) {
    return {
      accountId, value: position.value, asOf: position.asOf, asked: date, ageDays: daysBetween(position.asOf, date),
      basis: "position", eventsApplied: 0, unknownEvents: 0, complete: true, coverageKnown: gaps !== null, note: null,
    };
  }

  const { value, applied, unknown } = applyEvents(account.type, position.value, after);
  return {
    accountId, value: unknown ? null : value, asOf: date, asked: date, ageDays: 0,
    basis: "position+events", eventsApplied: applied, unknownEvents: unknown,
    complete: unknown === 0, coverageKnown: gaps !== null,
    note: unknown ? `${unknown} movement(s) have no classification saying what they do to this account, so the balance was not computed` : null,
  };
}

/** The balance as at a given day, which the caller supplies. There is no "today"
 *  inside the model: the clock belongs to the caller. */
export function currentBalance(store, accountId, asOfDay) {
  return balanceOn(store, accountId, asOfDay);
}

/* ------------------------------------------------------------------ */
/* Interest                                                            */
/* ------------------------------------------------------------------ */

/**
 * Interest credited to an account in a period: one function for a bank account's
 * interest transactions, an FD's interest events and a PF passbook's interest line
 * (DATA_MODEL.md 3.6).
 *
 * This sums what was credited. It does not compute a rate, and a rate printed on a
 * statement is an attribute of the account, never worked out from these figures.
 */
export function interestCredited(store, accountId, range) {
  const rows = eventsOf(store, accountId, range).filter((e) => {
    const c = e.classification;
    return !!c && c.category === "Income" && c.subCategory === "Interest";
  });
  return { accountId, amount: rows.reduce((s, e) => s + e.amount, 0), count: rows.length, events: rows };
}

/* ------------------------------------------------------------------ */
/* Net worth                                                           */
/* ------------------------------------------------------------------ */

/**
 * Net worth on a date: assets less liabilities, from each account's balance on
 * that date.
 *
 * Accounts whose class is "none" are skipped. An insurance policy holds no balance
 * of the person's own: a ULIP's fund value reaches net worth through the investment
 * account its statement creates, which is what stops the same money being counted
 * twice (DATA_MODEL.md 6).
 *
 * An account whose balance could not be established is listed in `missing` and left
 * out of the total, and `complete` is false. A partial total is never presented as
 * a whole one.
 */
export function netWorthOn(store, date) {
  const included = [], missing = [], skipped = [];
  let assets = 0, liabilities = 0;

  for (const account of Object.values(store.accounts)) {
    if (account.class === "none") { skipped.push({ accountId: account.id, reason: "holds no balance of its own" }); continue; }
    if (account.status === "closed") { skipped.push({ accountId: account.id, reason: "closed" }); continue; }
    const b = balanceOn(store, account.id, date);
    if (b.value == null) { missing.push({ accountId: account.id, reason: b.note }); continue; }
    if (account.class === "liability") liabilities += b.value; else assets += b.value;
    included.push({ accountId: account.id, class: account.class, value: b.value, asOf: b.asOf, ageDays: b.ageDays, complete: b.complete });
  }

  // A total built from several readings has no single as-of date. Reporting one
  // would be a claim nobody can stand behind, so the oldest reading it leaned on
  // is named instead, and every account carries its own date and age. There is no
  // "stale" flag: that would need a threshold, and the app sets none.
  const dated = included.filter((i) => i.asOf);
  const oldest = dated.length ? dated.reduce((a, b) => (a.asOf <= b.asOf ? a : b)) : null;

  return {
    date, assets, liabilities, value: assets - liabilities,
    included, missing, skipped,
    oldestAsOf: oldest ? oldest.asOf : null,
    oldestAgeDays: oldest ? oldest.ageDays : null,
    notCurrent: included.filter((i) => i.ageDays > 0).map((i) => ({ accountId: i.accountId, asOf: i.asOf, ageDays: i.ageDays })),
    complete: missing.length === 0 && included.every((i) => i.complete),
  };
}

/* ------------------------------------------------------------------ */
/* Months                                                              */
/* ------------------------------------------------------------------ */

/** The accounting month a date falls in, as "2026-03". The calendar, not data, so
 *  it is worked out rather than stored (DATA_MODEL.md 2.5). */
export function monthOf(day) {
  return isDay(day) ? day.slice(0, 7) : null;
}

/** First and last day of a month written as "2026-03". */
export function monthRange(month) {
  if (typeof month !== "string" || !/^\d{4}-\d{2}$/.test(month)) return null;
  const y = +month.slice(0, 4), m = +month.slice(5, 7);
  if (m < 1 || m > 12) return null;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { from: `${month}-01`, to: last };
}

/** Every month from one to another, inclusive. */
export function monthsBetween(fromMonth, toMonth) {
  const a = monthRange(fromMonth), b = monthRange(toMonth);
  if (!a || !b || b.to < a.from) return [];
  const out = [];
  let y = +fromMonth.slice(0, 4), m = +fromMonth.slice(5, 7);
  for (;;) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    out.push(key);
    if (key === toMonth) break;
    m += 1; if (m > 12) { m = 1; y += 1; }
    if (out.length > 1200) break; // a century, as a guard against a bad range
  }
  return out;
}

/**
 * How much of one month a source covers.
 *
 * "unknown" is not "none": it means the app holds no coverage record for this
 * account at all and can say nothing either way. A holdings account is always
 * unknown, because a snapshot is a point in time and covers no span.
 */
export function coverageOfMonth(store, accountId, month) {
  const r = monthRange(month);
  if (!r) return "unknown";
  const gaps = coverageGaps(store, accountId, r.from, r.to);
  if (gaps === null) return "unknown";
  if (!gaps.length) return "covered";
  const days = daysBetween(r.from, r.to) + 1;
  const uncovered = gaps.reduce((s, g) => s + daysBetween(g.from, g.to) + 1, 0);
  return uncovered >= days ? "none" : "partial";
}

/**
 * One account month by month: what moved, what it was worth at month end, and
 * whether the month is actually covered.
 *
 * The coverage column is the part totals alone cannot give. A month with no rows
 * that is covered was a quiet month, which is a fact about the person's money; a
 * month with no rows that is not covered says nothing about their money, and
 * counting it as zero drags every average down.
 */
export function byMonth(store, accountId, range) {
  const events = eventsOf(store, accountId, range);
  const months = range && range.from && range.to
    ? monthsBetween(monthOf(range.from), monthOf(range.to))
    : events.length
      ? monthsBetween(monthOf(events[0].date), monthOf(events[events.length - 1].date))
      : [];

  return months.map((month) => {
    const r = monthRange(month);
    const rows = events.filter((e) => e.date >= r.from && e.date <= r.to);
    const inward = rows.filter((e) => e.direction === "in").reduce((s, e) => s + e.amount, 0);
    const outward = rows.filter((e) => e.direction === "out").reduce((s, e) => s + e.amount, 0);
    const interest = rows
      .filter((e) => e.classification && e.classification.category === "Income" && e.classification.subCategory === "Interest")
      .reduce((s, e) => s + e.amount, 0);
    const close = balanceOn(store, accountId, r.to);
    return {
      month, from: r.from, to: r.to,
      inward, outward, interest, count: rows.length,
      closing: close.value, closingAsOf: close.asOf, closingAgeDays: close.ageDays, closingNote: close.note,
      coverage: coverageOfMonth(store, accountId, month),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Financial year                                                      */
/* ------------------------------------------------------------------ */

/** The Indian financial year a date falls in, as "2026-27". April to March: this is
 *  how the year is set by law, not a setting. */
export function fyOf(day) {
  if (!isDay(day)) return null;
  const year = Number(day.slice(0, 4)), month = Number(day.slice(5, 7));
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** The first and last day of a financial year written as "2026-27". */
export function fyRange(fy) {
  if (typeof fy !== "string" || !/^\d{4}-\d{2}$/.test(fy)) return null;
  const start = Number(fy.slice(0, 4));
  return { from: `${start}-04-01`, to: `${start + 1}-03-31` };
}

/** Everything in one account grouped by financial year, which is what a tax year
 *  needs: interest credited, money in, money out (backlog 360, 361). */
export function byFinancialYear(store, accountId) {
  const out = {};
  for (const e of eventsOf(store, accountId)) {
    const fy = fyOf(e.date);
    if (!fy) continue;
    if (!out[fy]) out[fy] = { fy, events: [], inward: 0, outward: 0, interest: 0 };
    const row = out[fy];
    row.events.push(e);
    if (e.direction === "in") row.inward += e.amount; else row.outward += e.amount;
    const c = e.classification;
    if (c && c.category === "Income" && c.subCategory === "Interest") row.interest += e.amount;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Lots                                                                */
/* ------------------------------------------------------------------ */

/**
 * Purchase lots for one holding, with redemptions matched against them oldest
 * first (backlog 361).
 *
 * Only events that carry units are used, because a lot is a quantity: an amount
 * alone cannot be matched against a later sale. Whether a gain is short or long
 * term is set by law and read as printed, never worked out here.
 *
 * @returns { lots, unmatchedRedemptions, unitsHeld }
 *          each lot: { eventId, date, units, unitsRemaining, amount, costPerUnit }
 *          costPerUnit is the purchase amount divided by its own units - a figure
 *          from that one purchase, not an assumed or averaged price.
 */
export function lotsOf(store, holdingId) {
  const holding = store.holdings[holdingId];
  if (!holding) return { lots: [], unmatchedRedemptions: [], unitsHeld: 0 };

  const rows = Object.values(store.events)
    .filter((e) => e.holdingId === holdingId && e.classification && e.classification.category === "Investment")
    .sort(byDate);

  const lots = [];
  const unmatchedRedemptions = [];

  for (const e of rows) {
    const units = typeof e.units === "number" && Number.isFinite(e.units) ? e.units : null;
    if (units == null || units <= 0) continue; // a movement with no quantity cannot form or reduce a lot

    if (e.classification.subCategory === "Add") {
      lots.push({
        eventId: e.id, date: e.date, units, unitsRemaining: units,
        amount: typeof e.amount === "number" ? e.amount : null,
        costPerUnit: typeof e.amount === "number" && units > 0 ? e.amount / units : null,
      });
      continue;
    }

    if (e.classification.subCategory === "Redemption") {
      let left = units;
      for (const lot of lots) {
        if (left <= 0) break;
        if (lot.unitsRemaining <= 0) continue;
        const take = Math.min(lot.unitsRemaining, left);
        lot.unitsRemaining -= take;
        left -= take;
      }
      if (left > 0) unmatchedRedemptions.push({ eventId: e.id, date: e.date, units: left });
    }
  }

  return { lots, unmatchedRedemptions, unitsHeld: lots.reduce((s, l) => s + l.unitsRemaining, 0) };
}

/* ------------------------------------------------------------------ */
/* Loans (V5.5)                                                        */
/* ------------------------------------------------------------------ */

const ANCHOR_PREFIX = "loananchor:";
const monthOfRow = (r) => r.period || (r.dueDate ? String(r.dueDate).slice(0, 7) : null);

/**
 * A loan's instalments, one per month: { "YYYY-MM": row }. Where two schedule documents cover one month the later import is read, which is how the app
 * has always merged them. A row that only moves the balance (a disbursement or a prepayment) is not an instalment and is left out.
 */
export function loanInstalments(store, accountId) {
  return mergeInstalments(store, (r) => r.accountId === accountId);
}

/** The instalments of every loan together, one per month, the later import winning a month. No longer how Home reads "the debt" (it sums each loan, backlog 692); kept for anything that wants the merged months. */
export function loanInstalmentsAll(store, exclude) {
  return mergeInstalments(store, exclude ? (r) => !exclude.has(r.accountId) : () => true);
}

function mergeInstalments(store, keep) {
  const rows = Object.values(store.loanScheduleRows || {})
    .filter((r) => keep(r) && (r.kind == null || r.kind === "instalment") && monthOfRow(r))
    .sort((a, b) => (a.importedAt || 0) - (b.importedAt || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const merged = {};
  rows.forEach((r) => { merged[monthOfRow(r)] = r; });
  return merged;
}

/**
 * Where a loan stands on a day, read from its schedule rows: the outstanding at the end of the current month's row, what has been paid in principal and
 * interest up to it, and the next instalment. This is the same answer the Debt and Net Worth screens have always worked out from the saved schedules
 * (`computeDebtSummary`), read from the model instead; the twin test holds the two together.
 *
 * `expectedPeriods`, when given, is how many months the saved schedules hold for this loan. If the model holds a different number (a row it refused, for
 * instance) the answer is null, so the caller keeps the old figure instead of showing a different one.
 */
export function loanSummary(store, accountId, todayStr, opts) {
  // From the day of the latest anchor on or before `todayStr`, the loan is read from the plan that anchor starts (V5.5 step 6); before it, and for a loan with no
  // anchor, from the saved schedule as always.
  const fromAnchor = anchorSummary(store, accountId, todayStr);
  if (fromAnchor) return fromAnchor;
  return summaryOf(loanInstalments(store, accountId), todayStr, opts);
}

/** The accounts that have at least one anchor. */
export function loansWithAnchor(store) {
  const ids = new Set();
  Object.values(store.positions || {}).forEach((p) => { if (String(p.id).startsWith(ANCHOR_PREFIX)) ids.add(p.accountId); });
  return ids;
}

const planCache = new WeakMap(); // a store is never changed in place, so the plan from one anchor of one store is worked out once
function planOfAnchor(store, accountId, anchor) {
  let m = planCache.get(store);
  if (!m) { m = new Map(); planCache.set(store, m); }
  const key = anchor.id;
  if (!m.has(key)) m.set(key, loanPlan(store, accountId, { onOrBefore: anchor.asOfDate }));
  return m.get(key);
}

const r2 = (n) => Math.round(n * 100) / 100;

/**
 * A loan's summary on a day, from the plan its latest anchor starts. The same shape the schedule gives (`summaryOf`), plus where it came from:
 * `source: "anchor"`, the anchor's date and state, whether the figure is an estimate (any month after the anchor's own month is worked out, not read),
 * the rate the plan ran on and the month it ends. Null when the loan has no anchor on or before the day, or when the plan cannot be worked out for a month
 * after the anchor (then the saved schedule is read, as before).
 */
function anchorSummary(store, accountId, todayStr) {
  const anchor = loanAnchor(store, accountId, todayStr);
  if (!anchor) return null;
  const aP = anchor.asOfDate.slice(0, 7), dP = String(todayStr).slice(0, 7);
  const lp = planOfAnchor(store, accountId, anchor);
  const rows = lp && lp.plan && !lp.plan.error ? lp.plan.rows : [];
  if (dP > aP && rows.length === 0) return null;
  // `pending`: lump sums seen in the bank, noted by the person, not yet in a summary, that no figure uses (a disbursement). They are notes.
  const pending = ((lp && lp.pending) || []).filter((a) => a.effectiveDate && a.effectiveDate <= String(todayStr)).map((a) => ({ id: a.id, kind: a.kind, amount: a.amount, effectiveDate: a.effectiveDate }));
  // `provisional`: part-payments and extra disbursements the person confirmed from the bank that the figures here already include, until a newer summary confirms them (731). They are not in the outstanding of the
  // summary's own day, so on or before the anchor's month nothing is applied; from their date on, the outstanding and the interest after it use them.
  const provisional = ((lp && lp.provisional) || []).filter((a) => a.effectiveDate && a.effectiveDate <= String(todayStr)).map((a) => ({ id: a.id, kind: a.kind, amount: a.amount, effectiveDate: a.effectiveDate }));
  const base = { hasData: true, source: "anchor", anchorDate: anchor.asOfDate, anchorState: anchor.state, rate: lp ? lp.rate : null, planEnd: lp && lp.plan ? lp.plan.endPeriod : null, estimated: dP > aP, pending, provisional };
  const known = anchor.principalRecovered != null && anchor.interestRecovered != null;
  const upTo = rows.filter((r) => r.period <= dP);
  let outstanding, asOfPeriod;
  if (dP <= aP) { outstanding = anchor.outstanding; asOfPeriod = aP; }
  else {
    const row = upTo.length ? upTo[upTo.length - 1] : null;
    if (row) { outstanding = row.closingBalance; asOfPeriod = row.period; }
    else return null;
  }
  // The plan takes a payment from the opening of the month after its date, so a part-payment made this month is not yet in this month's row. The outstanding today still
  // falls by it: the person paid it. (The month's interest stays as the plan worked it out; the next month's uses the lower balance.)
  const startOf = (d) => { const y = +String(d).slice(0, 4), m = +String(d).slice(5, 7), n = y * 12 + (m - 1) + (String(d).slice(8, 10) === "01" ? 0 : 1); return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`; };
  // A part-payment lowers it; a disbursement the person confirmed (740) raises it.
  const stillToCome = provisional.filter((a) => startOf(a.effectiveDate) > asOfPeriod).reduce((s2, a) => s2 + (a.kind === "disbursement" ? -a.amount : a.amount), 0);
  if (stillToCome !== 0) outstanding = Math.max(0, outstanding - stillToCome);
  const cumP = (anchor.principalRecovered || 0) + upTo.reduce((s2, r) => s2 + r.principal, 0);
  const cumI = (anchor.interestRecovered || 0) + upTo.reduce((s2, r) => s2 + r.interest, 0);
  const future = rows.filter((r) => r.period > dP);
  const next = future.length ? future[0] : null;
  return {
    ...base, currentOutstanding: r2(outstanding), asOfPeriod,
    cumulativePrincipalPaid: r2(cumP), cumulativeInterestPaid: r2(cumI), cumulativeKnown: known,
    nextEmiPeriod: next ? next.period : null, nextEmiAmount: next ? next.emi || null : null,
    totalPeriods: upTo.length + future.length, loanComplete: outstanding <= 0 || (future.length === 0 && rows.length > 0 && !!base.planEnd),
  };
}

/**
 * Several loans' summaries added together: what Home's debt line shows (backlog 692, 6 Dec). Each loan is read on its own and the figures are summed, the way Net
 * Worth and the Debt screen do. Home used to put every saved schedule into one pile with one row per month, so two loans with a row for the same month counted once.
 * One loan gives that loan's own summary unchanged. The next EMI is the earliest month any loan has one next, summed over the loans due in that month.
 * @param list  summaries from `loanSummary` (or the app's own fallback for one loan); ones with no data are left out
 */
export function sumLoanSummaries(list) {
  const parts = (list || []).filter((x) => x && x.hasData);
  if (!parts.length) return { hasData: false };
  if (parts.length === 1) return parts[0];
  const sum = (k) => r2(parts.reduce((s2, x) => s2 + (x[k] || 0), 0));
  const nextP = parts.map((x) => x.nextEmiPeriod).filter(Boolean).sort()[0] || null;
  return {
    hasData: true, ...(parts.some((x) => x.source === "anchor") ? { source: "anchor" } : {}),
    currentOutstanding: sum("currentOutstanding"), asOfPeriod: parts.map((x) => x.asOfPeriod).filter(Boolean).sort().slice(-1)[0] || null,
    cumulativePrincipalPaid: sum("cumulativePrincipalPaid"), cumulativeInterestPaid: sum("cumulativeInterestPaid"),
    nextEmiPeriod: nextP, nextEmiAmount: nextP ? r2(parts.filter((x) => x.nextEmiPeriod === nextP).reduce((s2, x) => s2 + (x.nextEmiAmount || 0), 0)) || null : null,
    totalPeriods: Math.max(...parts.map((x) => x.totalPeriods || 0)), loanComplete: parts.every((x) => x.loanComplete),
  };
}

/** The summary of every loan together (Home's debt figure): each loan read on its own, from its plan where it has an anchor and from its saved schedule otherwise, then summed. */
export function loanSummaryAll(store, todayStr) {
  const ids = new Set(loansWithAnchor(store));
  Object.values(store.loanScheduleRows || {}).forEach((r) => { if (r.accountId && (r.kind == null || r.kind === "instalment") && monthOfRow(r)) ids.add(r.accountId); });
  return sumLoanSummaries([...ids].sort().map((id) => loanSummary(store, id, todayStr)));
}

function summaryOf(merged, todayStr, opts) {
  const periods = Object.keys(merged).sort();
  if (opts && typeof opts.expectedPeriods === "number" && opts.expectedPeriods !== periods.length) return null;
  if (periods.length === 0) return { hasData: false };
  const todayPeriod = String(todayStr).slice(0, 7);
  const pastOrCurrent = periods.filter((p) => p <= todayPeriod);
  const currentPeriod = pastOrCurrent.length > 0 ? pastOrCurrent[pastOrCurrent.length - 1] : periods[0];
  let cumPrincipal = 0, cumInterest = 0;
  periods.filter((p) => p <= currentPeriod).forEach((p) => { cumPrincipal += merged[p].principal || 0; cumInterest += merged[p].interest || 0; });
  const futurePeriods = periods.filter((p) => p > currentPeriod);
  const next = futurePeriods.length > 0 ? merged[futurePeriods[0]] : null;
  return {
    hasData: true,
    currentOutstanding: Math.round(merged[currentPeriod].closingBalance * 100) / 100,
    asOfPeriod: currentPeriod,
    cumulativePrincipalPaid: Math.round(cumPrincipal * 100) / 100,
    cumulativeInterestPaid: Math.round(cumInterest * 100) / 100,
    nextEmiPeriod: next ? futurePeriods[0] : null,
    nextEmiAmount: next ? next.instalment || null : null,
    totalPeriods: periods.length,
    loanComplete: futurePeriods.length === 0,
  };
}

/** The terms and timing a loan was last saved with: the newest schedule document's record, with anything it left out filled from an older one. */
export function loanTermsOf(store, accountId) {
  // The terms a loan account summary gave belong to its anchor (loanAnchor), not to the schedule's own terms read here.
  const recs = Object.values(store.loanTerms || {}).filter((t) => t.accountId === accountId && !String(t.id).startsWith(ANCHOR_PREFIX)).sort((a, b) => (a.importedAt || 0) - (b.importedAt || 0));
  if (!recs.length) return null;
  const out = {};
  recs.forEach((r) => Object.keys(r).forEach((k) => { if (k !== "id") out[k] = r[k]; }));
  return out;
}

/* ------------------------------------------------------------------ */
/* The loan anchor and the forward plan (V5.5 step 3, backlog 699, 703)  */
/* ------------------------------------------------------------------ */

/**
 * A loan's adjustments, oldest effective date first (a ranged one by the start of its range). Two sources feed the one list: the records in
 * `loanAdjustments`, and the disbursement and prepayment rows of the loan's saved schedules, read here as printed adjustments (source scheduleRow, id
 * "adj:<row id>", never stored a second time). A stored record that points at the same row (`sourceRef`) is the one used.
 */
export function loanAdjustmentsOf(store, accountId) {
  const stored = Object.values(store.loanAdjustments || {}).filter((a) => a.accountId === accountId);
  const seen = new Set(stored.filter((a) => a.source === "scheduleRow" && a.sourceRef).map((a) => a.sourceRef));
  const fromRows = Object.values(store.loanScheduleRows || {})
    .filter((r) => r.accountId === accountId && (r.kind === "disbursement" || r.kind === "prepayment") && typeof r.adjustment === "number" && r.adjustment !== 0 && !seen.has(r.id))
    .map((r) => {
      const date = r.dueDate || r.periodFrom || (r.period ? r.period + "-01" : null);
      return date ? { id: "adj:" + r.id, accountId, kind: r.kind, effectiveDate: date, amount: Math.abs(r.adjustment), source: "scheduleRow", sourceRef: r.id, state: "printed", ...(r.documentId ? { documentId: r.documentId } : {}) } : null;
    })
    .filter(Boolean);
  const day = (a) => a.effectiveDate || a.effectiveFrom || "";
  return stored.concat(fromRows).sort((a, b) => (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : a.id < b.id ? -1 : 1));
}

/**
 * The anchors a loan has, oldest first: each is the Position a loan account summary gave (outstanding, its state, principal and interest recovered) with the
 * dated terms that summary printed. A later summary adds an anchor and never overwrites an earlier one.
 */
export function loanAnchors(store, accountId) {
  return Object.values(store.positions || {})
    .filter((p) => p.accountId === accountId && String(p.id).startsWith(ANCHOR_PREFIX))
    .sort(byAsOf)
    .map((p) => {
      const terms = (store.loanTerms || {})[p.id] || {};
      const b = p.breakdown || {};
      return {
        id: p.id, accountId, asOfDate: p.asOf, outstanding: p.value, state: p.state, documentId: p.documentId,
        principalRecovered: b.principalRecovered != null ? b.principalRecovered : null, interestRecovered: b.interestRecovered != null ? b.interestRecovered : null,
        terms,
      };
    });
}

/** The latest anchor, or the latest on or before `onOrBefore` (YYYY-MM-DD) when one is given. Null when the loan has none. */
export function loanAnchor(store, accountId, onOrBefore) {
  const all = loanAnchors(store, accountId).filter((a) => !onOrBefore || a.asOfDate <= onOrBefore);
  return all.length ? all[all.length - 1] : null;
}

/**
 * The forward plan from a loan's latest anchor, derived on read and never stored. It reads only adjustments a document or the person has confirmed
 * (state printed, confirmed or derived, with an exact date): one that is still pending (seen in the bank, not yet in a summary) does not change the plan
 * and is returned in `pending` so a screen can say "paid on <date>, not yet in the outstanding". A ranged adjustment is returned in `notApplied`: its date
 * is not known to the month, so the plan does not guess it.
 *
 * The rate the plan runs on is the rate as of the summary date, where the summary printed one; a different current rate is returned in `rateDiffers`
 * and is not applied, because its date is not known (a rate change reaches the plan with a revised summary). The EMI mode is read from the summary
 * (detectEmiMode) unless `opts.mode` says; `opts.decimals` and `opts.maxMonths` pass through to the generator.
 *
 * @returns null when the loan has no anchor; otherwise { anchor, rate, emi, mode, modeBasis, plan, consistency, endCheck, rateDiffers, pending, provisional, notApplied }
 */
export function loanPlan(store, accountId, opts) {
  const o = opts || {};
  const anchor = loanAnchor(store, accountId, o.onOrBefore);
  if (!anchor) return null;
  const t = anchor.terms || {};
  const own = loanTermsOf(store, accountId) || {};
  const rate = t.rateAsOfSummary != null ? t.rateAsOfSummary : t.currentRate != null ? t.currentRate : null;
  const emi = t.currentEmi != null ? t.currentEmi : null;
  const remainingMonths = t.remainingMonths != null ? t.remainingMonths : null;
  const det = detectEmiMode({ firstEmiDate: t.firstEmiDate || own.firstEmiDate, asOfDate: anchor.asOfDate, originalTermMonths: t.originalTermMonths || own.originalTermMonths, remainingMonths });
  const mode = o.mode === "tenureFixed" || o.mode === "emiFixed" ? o.mode : det.mode;
  // An adjustment dated on or before the anchor is already in it; a ranged one counts only while its range reaches past the anchor.
  const all = loanAdjustmentsOf(store, accountId).filter((a) => (a.effectiveDate != null ? a.effectiveDate > anchor.asOfDate : (a.effectiveTo || "9999") > anchor.asOfDate));
  // A part-payment the person confirmed from a bank debit (state pending, source bankDebit, an exact date), or an additional disbursement confirmed from a lender credit (source bankCredit; 740, 9 Dec), applies PROVISIONALLY (731, 8 Dec, reversing 704): the balance falls and
  // the interest after it is worked out on the lower balance at the last known rate. It is returned in `provisional`, and the screens label what it moves. A summary dated after
  // it already counts it (the filter above drops it), so the summary's outstanding wins. opts.provisional === false reads the plan without it (the drift check works on the bare plan).
  const isProv = (a) => o.provisional !== false && a.state === "pending" && a.effectiveDate != null && ((a.kind === "prepayment" && a.source === "bankDebit") || (a.kind === "disbursement" && a.source === "bankCredit"));
  const provisional = all.filter(isProv);
  const pending = all.filter((a) => a.state === "pending" && !isProv(a));
  const notApplied = all.filter((a) => a.state !== "pending" && a.effectiveDate == null).map((a) => ({ ...a, why: "its date is a range, not a day" }));
  const usable = all.filter((a) => (a.state !== "pending" || isProv(a)) && a.effectiveDate != null).map((a) => ({
    kind: a.kind, effectiveDate: a.effectiveDate, id: a.id,
    ...(a.kind === "disbursement" || a.kind === "prepayment" ? { amount: a.amount } : { value: a.value }),
    ...(a.emi != null ? { emi: a.emi } : {}), ...(a.months != null ? { months: a.months } : {}),
  }));
  const plan = generatePlan({ asOfDate: anchor.asOfDate, outstanding: anchor.outstanding, rate, emi, remainingMonths }, { mode, adjustments: usable, decimals: o.decimals, maxMonths: o.maxMonths });
  const consistency = checkAnchorConsistency({ outstanding: anchor.outstanding, rate, emi, remainingMonths });
  const endCheck = t.endDate ? endDateCheck(plan, t.endDate) : null;
  const rateDiffers = t.currentRate != null && t.rateAsOfSummary != null && t.currentRate !== t.rateAsOfSummary ? { current: t.currentRate, asOfSummary: t.rateAsOfSummary } : null;
  return { anchor, rate, emi, mode, modeBasis: det.basis, plan, consistency, endCheck, rateDiffers, pending, provisional, notApplied };
}
