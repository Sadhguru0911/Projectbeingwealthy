/**
 * Build a model store from the app's live state (backlog 352, version 2 step V4).
 *
 * At this step the app still SAVES version 1 data; the screens read the model built
 * from it. That is scaffolding, deliberately: it lets one screen at a time move onto
 * the selectors without changing where anything is stored. Step V5 turns it round,
 * when the importers start writing through the store directly and this file goes.
 *
 * It is the same translation the backup importer does, so there is one mapping and
 * not two that can drift. The only difference is where the data comes from.
 */

import { importV1Backup } from "./importV1.js";

/**
 * @param state the live arrays, in the same shape the backup's `data` section has
 * @returns { store, report } - the report carries the gaps and anything not carried over
 */
export function modelFromAppState(state) {
  return importV1Backup({ beingWealthyBackup: true, version: 1, data: state || {} });
}

/** Which net-worth line each account type belongs to, matching what the screens
 *  have always shown. */
const LINE_OF = {
  bank: "bankTotal",
  creditCard: "creditCardOwed",
  demat: "marketTrackedValue",
  mutualFund: "marketTrackedValue",
  otherInvestment: "otherInvestmentsValue",
  debt: "totalDebt",
};

/**
 * Net worth, broken down the way the screens show it, worked out from dated
 * readings rather than from a balance stored on the account.
 *
 * `fallbackAccounts` covers one real gap. An account may carry `lastKnownBalance`
 * with no dated reading behind it — a balance typed in by hand, and what the demo
 * data and the golden fixtures use. The model will not invent a date for it, so
 * rather than drop the money the figure is used as it is and counted in
 * `undated`. That is the honest treatment: the amount is real, its date is not
 * known, and the caller can say so.
 */
export function netWorthByType(store, selectors, date, fallbackAccounts) {
  const out = { bankTotal: 0, creditCardOwed: 0, marketTrackedValue: 0, otherInvestmentsValue: 0, totalDebt: 0 };
  const undated = [], dated = [];
  const fallback = new Map((fallbackAccounts || []).map((a) => [a.id, a]));

  for (const account of Object.values(store.accounts)) {
    const line = LINE_OF[account.type];
    if (!line) continue;                       // insurance holds no balance of its own
    if (account.status === "closed") continue; // a closed account takes no part

    const b = selectors.balanceOn(store, account.id, date);
    if (b.value != null) {
      out[line] += b.value;
      dated.push({ accountId: account.id, value: b.value, asOf: b.asOf, ageDays: b.ageDays });
      continue;
    }
    const legacy = fallback.get(account.id);
    const stored = legacy && typeof legacy.lastKnownBalance === "number" ? legacy.lastKnownBalance : null;
    if (stored != null) {
      out[line] += stored;
      undated.push({ accountId: account.id, value: stored });
    }
  }

  const round = (n) => Math.round(n * 100) / 100;
  const totalAssets = round(out.bankTotal + out.marketTrackedValue + out.otherInvestmentsValue);
  const totalLiabilities = round(out.creditCardOwed + out.totalDebt);
  return {
    ...out, totalAssets, totalLiabilities,
    netWorth: round(totalAssets - totalLiabilities),
    dated, undated,
  };
}

/**
 * The same lines as `netWorthByType`, but each account rolled back one reading -
 * the "vs last snapshot" comparison (version 2 step V4, backlog 404).
 *
 * It keeps the rule the screen has always used, and the rule is worth stating
 * because it is easy to misread. "Previous" is not a date. Each account steps back
 * to its own second-latest reading, so an account read weekly steps back a week and
 * one read quarterly steps back a quarter. An account with only one reading
 * contributes the same figure to both sides, which shows no change from it rather
 * than inventing a past it never had.
 *
 * Debt is not rolled back at all, by the same reasoning: a loan has no "previous
 * snapshot" event the way an import does, so it is held constant on both sides and
 * the caller supplies it.
 *
 * Two lines are left to the caller and returned as 0 here: debt, for the reason
 * above, and other investments, because the importer does not carry those entries
 * into the model yet. Leaving the second one out is deliberate. The fallback this
 * function uses for an account with no readings at all is today's stored balance,
 * and for a comparison against the past that is the one wrong answer - it would
 * report no change on an account that had in fact moved. Better to leave that line
 * where it works until the importer reaches it.
 */
export function netWorthByTypePrevious(store, selectors, fallbackAccounts) {
  const out = { bankTotal: 0, creditCardOwed: 0, marketTrackedValue: 0, otherInvestmentsValue: 0, totalDebt: 0 };
  const fallback = new Map((fallbackAccounts || []).map((a) => [a.id, a]));
  const rolledBack = [], single = [], notCarried = [];

  for (const account of Object.values(store.accounts)) {
    const line = LINE_OF[account.type];
    if (!line || line === "totalDebt") continue;   // insurance holds nothing; debt is held constant
    if (line === "otherInvestmentsValue") { notCarried.push({ accountId: account.id }); continue; }
    if (account.status === "closed") continue;

    const readings = selectors.positionsOf(store, account.id);
    if (readings.length === 0) {
      const legacy = fallback.get(account.id);
      if (legacy && typeof legacy.lastKnownBalance === "number") out[line] += legacy.lastKnownBalance;
      continue;
    }
    const pick = readings.length >= 2 ? readings[readings.length - 2] : readings[readings.length - 1];
    out[line] += pick.value;
    (readings.length >= 2 ? rolledBack : single).push({ accountId: account.id, asOf: pick.asOf });
  }

  return { ...out, rolledBack, single, notCarried };
}

/**
 * What is invested and what it is worth across the demat and mutual fund accounts,
 * from each account's latest reading on or before a date (version 2 step V4,
 * backlog 404). Each account contributes the statement's own printed totals, the
 * same figures the portfolio screens have always summed, and each carries its date.
 * An account with no reading contributes nothing and is listed in `missing`.
 */
export function investmentsOn(store, selectors, date) {
  let invested = 0, current = 0;
  const dated = [], missing = [];
  for (const account of Object.values(store.accounts)) {
    if (account.type !== "demat" && account.type !== "mutualFund") continue;
    const p = selectors.latestPositionOn(store, account.id, date);
    if (!p) { missing.push({ accountId: account.id }); continue; }
    current += p.value;
    invested += typeof p.investedValue === "number" ? p.investedValue : 0;
    dated.push({ accountId: account.id, asOf: p.asOf, ageDays: selectors.daysBetween(p.asOf, date) });
  }
  return { invested, current, dated, missing };
}

/**
 * Cash across the bank accounts, worked out from dated readings (version 2 step V4,
 * backlog 404).
 *
 * The same rule the screens have always used: if any open bank account has no figure
 * that can be established, the total is not reported at all, because a partial total
 * read as a complete one is worse than no total. What is new is that the answer also
 * carries the date each figure is from, so a screen can say what the number stands on
 * instead of implying it is today's.
 *
 * Note what it deliberately does NOT do, unlike `netWorthByType`: it accepts no
 * hand-typed fallback balance. Net worth has always leaned on lastKnownBalance, so
 * allowing it there preserves the figure; cash never has, and the difference is not
 * cosmetic. Cash drives advice - whether money is free to park, whether the month
 * runs short - and advice built on a balance nobody can date is advice built on a
 * guess. An account with no establishable figure makes the total unreportable, and
 * the screens then say so instead of advising.
 */
export function cashOn(store, selectors, date) {
  let total = 0, known = true, oldestAsOf = null, oldestAccountId = null;
  const dated = [], undated = [];

  for (const account of Object.values(store.accounts)) {
    if (account.type !== "bank") continue;
    // A closed account holds no cash from the day it closed, and none before it existed.
    const openOn = account.status !== "closed" || (!!account.closedOn && date < account.closedOn);
    if (!openOn) continue;

    const b = selectors.balanceOn(store, account.id, date);
    if (b.value != null) {
      total += b.value;
      dated.push({ accountId: account.id, value: b.value, asOf: b.asOf, ageDays: b.ageDays });
      if (b.asOf && (oldestAsOf === null || b.asOf < oldestAsOf)) { oldestAsOf = b.asOf; oldestAccountId = account.id; }
      continue;
    }
    known = false;
  }

  return {
    value: known ? Math.round(total * 100) / 100 : null,
    date, oldestAsOf, oldestAccountId,
    oldestAgeDays: oldestAsOf ? selectors.daysBetween(oldestAsOf, date) : null,
    dated, undated,
  };
}

/**
 * What a screen needs to show how current its figures are.
 *
 * Returns the net worth reading plus, for each account, the date its figure is from
 * and how old that is — and, where a stretch is covered by no statement, the dates
 * that are missing. A total built from readings taken on different days has no
 * single as-of date, so the oldest is named rather than inventing one.
 */
export function asOfSummary(store, selectors, date) {
  const n = selectors.netWorthOn(store, date);
  const rows = Object.values(store.accounts)
    .filter((a) => a.class !== "none" && a.status !== "closed")
    .map((a) => {
      const b = selectors.balanceOn(store, a.id, date);
      return {
        accountId: a.id, nickname: a.nickname || a.id, type: a.type, class: a.class,
        value: b.value, asOf: b.asOf, ageDays: b.ageDays,
        uncovered: b.uncovered || null, note: b.note, complete: b.complete,
      };
    })
    .sort((x, y) => (x.asOf || "") .localeCompare(y.asOf || ""));

  return {
    date,
    netWorth: n.value, assets: n.assets, liabilities: n.liabilities,
    complete: n.complete, oldestAsOf: n.oldestAsOf, oldestAgeDays: n.oldestAgeDays,
    currentCount: rows.filter((r) => r.ageDays === 0).length,
    accountCount: rows.length,
    rows,
    missing: n.missing,
  };
}

/**
 * The store built from the old lists holds no loan anchors, because the lists never carried them (a loan account summary is written straight into the
 * app's one store). Where a screen reads debt from such a rebuilt store, the anchors, their terms and the loan adjustments are carried over from the real
 * store so the plan can be read. Nothing else is taken from it, and the real store is not changed.
 */
export function carryLoanAnchors(rebuilt, real) {
  if (!real || !rebuilt) return rebuilt;
  const anchorIds = Object.keys(real.positions || {}).filter((id) => id.startsWith("loananchor:"));
  const hasAdj = Object.keys(real.loanAdjustments || {}).length > 0;
  if (!anchorIds.length && !hasAdj) return rebuilt;
  const positions = { ...rebuilt.positions }, loanTerms = { ...rebuilt.loanTerms };
  anchorIds.forEach((id) => { positions[id] = real.positions[id]; if (real.loanTerms && real.loanTerms[id]) loanTerms[id] = real.loanTerms[id]; });
  // The lender statements kept with a loan are carried too (731 step 6): a statement printed after the summary that shows another rate or EMI is read from them.
  const documents = { ...(rebuilt.documents || {}) };
  Object.keys(real.documents || {}).forEach((id) => { if (real.documents[id] && real.documents[id].kind === "loanStatement") documents[id] = real.documents[id]; });
  return { ...rebuilt, positions, loanTerms, documents, loanAdjustments: { ...(rebuilt.loanAdjustments || {}), ...(real.loanAdjustments || {}) } };
}
