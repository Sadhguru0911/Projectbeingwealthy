/**
 * One coverage view: what the app sees for each money component, and where it has gaps
 * (DATA_MODEL.md 3.13, backlog 662).
 *
 * One shape for every account: it is covered through D, it should be covered through E, and
 * the gap is D to E. What "should be" means depends on how the account is known:
 *   statements  (bank, card)           today less a tolerance; a missing month in the middle is a gap too
 *   holdings    (demat, mutual fund)   a reading no older than the holdings limit
 *   valued      (other investments)    a value no older than its kind's shelf life (investmentKinds.js),
 *                                      or the person's own number for that account; an FD is due at maturity
 *   schedule    (loan)                 covered to the last instalment on the schedule; a loan with a loan account summary is a reading row
 *                                      instead: covered through the summary's as-of date, asked when that is older than the limit
 *                                      (COVERAGE_LIMITS.loanSummaryDays) or when a payment noted from the bank is not yet in a summary (backlog 696)
 *   policy      (insurance)            covered to the policy's end or maturity date
 *
 * Read-only and pure: it takes the app's data and today's date, writes nothing, reads no clock.
 * It reads the data the screens read today (accounts, transactions, holding snapshots, other
 * investment entries, loan schedules) because that is where the stale-statement card, and the
 * other-investment values, live; the model store is only needed for the month grid of a
 * statement account (its Coverage records) and is optional.
 *
 * A shelf life or limit is an assumption about how fast something moves, so it is worked out
 * when asked and never stored. Only the person's own number for one account is stored, on the
 * account, as `checkEveryDays`. A single reading creates no Coverage record (decided 26 Oct).
 *
 * The answers on offer are the ones the stale-statement card has always given (accounts/status.js):
 * add a statement, nothing has changed, closed, later. This view only says which apply; the
 * screens perform them.
 */
import { isOpen, lastActivity } from "../accounts/status.js";
import { daysBetween, coveredSpansOf, coverageOfMonth, monthOf, monthsBetween, loanAnchor, loanSummary } from "./selectors.js";
import { kindOf } from "./investmentKinds.js";

/** The limits for the groups that have no kind of their own. Bank and card stay at the 30 days the stale card has always used. */
export const COVERAGE_LIMITS = { statementDays: 30, holdingsDays: 90, undatedDepositDays: 365, loanSummaryDays: 90 };

const GROUP_OF_TYPE = { bank: "statements", creditCard: "statements", demat: "holdings", mutualFund: "holdings", otherInvestment: "valued", fd: "valued", debt: "schedule", insurance: "policy" };

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);
const day10 = (v) => (isDay(v) ? v.slice(0, 10) : null);
const maxDay = (list) => list.reduce((m, d) => (d && (m === null || d > m) ? d : m), null);
const addDays = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) + n * 86400000).toISOString().slice(0, 10);
const monthEnd = (ym) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (m) => MONTH_NAMES[+m.slice(5, 7) - 1];

/** The person's own number for one account, or the default for its group or kind. */
function limitFor(account, group, kind) {
  const own = Number(account.checkEveryDays);
  if (Number.isFinite(own) && own > 0) return { days: Math.round(own), own: true };
  if (group === "statements") return { days: COVERAGE_LIMITS.statementDays, own: false };
  if (group === "holdings") return { days: COVERAGE_LIMITS.holdingsDays, own: false };
  if (group === "valued") return { days: kind.staleAfterDays, own: false };
  return { days: null, own: false };
}

/** The date a policy runs to: its end or renewal date, else its maturity date (both are quoted field values). */
function policyEnd(account) {
  const f = (account.policy && account.policy.fields) || {};
  return maxDay([f.endOrRenewal && f.endOrRenewal.value, f.maturity && f.maturity.value].map(day10));
}

/**
 * @param data   { accounts, transactions, holdingSnapshots, otherInvestments, debtSchedules, store? }
 * @param today  YYYY-MM-DD, given by the caller
 * @param opts   { monthsBack: how many months the statement grid reaches back (default 12) }
 * @returns { rows, summary }
 */
export function coverageView(data, today, opts = {}) {
  const { accounts = [], transactions = [], holdingSnapshots = [], otherInvestments = [], debtSchedules = [], store = null } = data || {};
  const monthsBack = opts.monthsBack || 12;
  const rows = [];
  for (const account of accounts) {
    if (!isOpen(account)) continue;
    const group = GROUP_OF_TYPE[account.type];
    if (!group) continue;
    const kind = group === "valued" ? kindOf(account.type === "fd" ? "FD" : account.assetSubtype) : null;
    const lim = limitFor(account, group, kind);
    const snoozeUntil = day10(account.staleSnoozeUntil);
    const row = {
      accountId: account.id, nickname: account.nickname, type: account.type, group,
      kindLabel: kind ? kind.label : null, liquidity: kind ? kind.liquidity : null,
      lastUpdated: null, coveredThrough: null, nextCheck: null, ageDays: null,
      limitDays: lim.days, limitIsOwn: lim.own, pastLimit: false, status: "unknown", gapText: "", months: [], gaps: [], actions: [],
    };

    if (group === "statements") {
      // The last word on the account: a balance, a statement period or a transaction (what the stale card has always read).
      row.lastUpdated = lastActivity(account, transactions);
      const spans = store ? coveredSpansOf(store, account.id) : [];
      row.coveredThrough = spans.length ? spans[spans.length - 1].to : row.lastUpdated;
      row.nextCheck = row.lastUpdated ? addDays(row.lastUpdated, lim.days) : null;
      if (spans.length) {
        const thisMonth = monthOf(today), first = monthOf(spans[0].from);
        const all = monthsBetween(first, thisMonth);
        const shown = all.length > monthsBack ? all.slice(-monthsBack) : all;
        row.months = shown.map((m) => ({ month: m, state: coverageOfMonth(store, account.id, m) }));
        // A gap is a hole between two covered spans. Where the history starts, or the late part after the last span, is not a hole (the late part is the limit's job).
        const holeMonths = new Set();
        for (let i = 1; i < spans.length; i++) for (const m of monthsBetween(monthOf(addDays(spans[i - 1].to, 1)), monthOf(addDays(spans[i].from, -1)))) holeMonths.add(m);
        row.gaps = [...holeMonths].sort().map((m) => ({ month: m, state: coverageOfMonth(store, account.id, m) }));
      }
    } else if (group === "holdings") {
      row.lastUpdated = maxDay(holdingSnapshots.filter((s) => s.accountId === account.id).map((s) => day10(s.asOfDate)));
      row.coveredThrough = row.lastUpdated;
      row.nextCheck = row.lastUpdated ? addDays(row.lastUpdated, lim.days) : null;
    } else if (group === "valued") {
      row.lastUpdated = maxDay(otherInvestments.filter((e) => e.accountId === account.id).map((e) => day10(e.asOfDate)));
      row.coveredThrough = row.lastUpdated;
      const maturity = day10(account.maturityDate);
      if (maturity) { row.nextCheck = maturity; row.limitDays = null; }
      else if (row.lastUpdated) {
        row.limitDays = lim.days === null ? COVERAGE_LIMITS.undatedDepositDays : lim.days;
        row.nextCheck = addDays(row.lastUpdated, row.limitDays);
      }
    } else if (group === "schedule" && store && loanAnchor(store, account.id)) {
      const anchor = loanAnchor(store, account.id);
      const own = Number(account.checkEveryDays);
      row.loanReading = true;
      row.limitDays = Number.isFinite(own) && own > 0 ? Math.round(own) : COVERAGE_LIMITS.loanSummaryDays; row.limitIsOwn = Number.isFinite(own) && own > 0;
      row.lastUpdated = anchor.asOfDate; row.coveredThrough = anchor.asOfDate;
      row.nextCheck = addDays(anchor.asOfDate, row.limitDays);
      const sm = loanSummary(store, account.id, today);
      // A payment noted from the bank and not yet in a summary asks for a newer summary whether or not the figures already use it provisionally (731).
      row.pending = sm ? [...(sm.pending || []), ...(sm.provisional || [])] : [];
      // The span a lender's loan account statement covers (backlog 697): shown beside the summary, it does not change when the row asks for a newer summary.
      const spans = coveredSpansOf(store, account.id);
      if (spans.length) row.statementSpan = { from: spans[0].from, to: spans[spans.length - 1].to };
    } else if (group === "schedule") {
      const periods = debtSchedules.filter((s) => s.accountId === account.id).flatMap((s) => (s.entries || []).map((e) => e.period)).filter((p) => /^\d{4}-\d{2}$/.test(p || ""));
      row.coveredThrough = periods.length ? monthEnd(periods.sort()[periods.length - 1]) : null;
      row.nextCheck = row.coveredThrough;
    } else if (group === "policy") {
      row.coveredThrough = policyEnd(account);
      row.nextCheck = row.coveredThrough;
    }

    // Status: is today past the day the account should be covered through?
    const hasData = row.coveredThrough !== null || row.lastUpdated !== null;
    if (!hasData) {
      row.gapText = group === "schedule" ? "No schedule on file" : group === "policy" ? "No policy dates on file" : "Nothing on file yet";
    } else {
      const known = group === "schedule" || group === "policy" ? row.coveredThrough : row.lastUpdated;
      row.ageDays = daysBetween(known, today);
      row.pastLimit = row.nextCheck !== null && today > row.nextCheck;
      row.status = row.pastLimit ? "gap" : "current";
      if (row.pastLimit) {
        row.gapText = group === "statements" ? "Last word " + row.lastUpdated + " (" + row.ageDays + " days ago)"
          : group === "holdings" ? "Last reading " + row.lastUpdated + " (" + row.ageDays + " days ago)"
          : group === "schedule" && row.loanReading ? "Loan summary of " + row.lastUpdated + " (" + row.ageDays + " days ago)"
          : group === "schedule" ? "Schedule ended " + row.coveredThrough
          : group === "policy" ? "Policy ran to " + row.coveredThrough
          : day10(account.maturityDate) ? "Matured " + row.nextCheck
          : "Last value " + row.lastUpdated + " (" + row.ageDays + " days ago)";
      }
    }
    // A payment noted from the bank that no loan summary has confirmed yet is a reason to ask, whatever the summary's age (the reminder clears when a newer summary confirms it).
    if (row.loanReading && row.pending && row.pending.length) {
      const note = row.pending.map((p) => "\u20B9" + Math.round(p.amount).toLocaleString("en-IN") + " " + (p.kind === "prepayment" ? "paid" : "received from the lender") + " on " + p.effectiveDate).join("; ") + (row.pending.length === 1 ? " is" : " are") + " noted but not in your latest loan summary";
      row.gapText = (row.gapText ? row.gapText + ". " : "") + note;
      if (row.status === "current") row.status = "gap";
    }
    if (row.gaps.length) {
      row.gapText = (row.gapText ? row.gapText + ". " : "") + "Missing: " + row.gaps.map((g) => monthName(g.month)).join(", ");
      if (row.status === "current") row.status = "gap";
    }
    if (row.status === "gap" && snoozeUntil && snoozeUntil > today) row.status = "snoozed";

    // "Nothing has changed" confirms a balance, so a card (which keeps no balance of its own) is not offered it, as with the old stale card.
    row.actions = group === "statements" ? (account.type === "bank" ? ["upload", "unchanged", "closed", "later"] : ["upload", "closed", "later"])
      : group === "valued" ? ["updateValue", "unchanged", "closed", "later"]
      : row.loanReading ? ["summary", "closed", "later"]
      : ["upload", "closed", "later"];
    rows.push(row);
  }
  const order = { gap: 0, unknown: 1, snoozed: 2, current: 3 };
  rows.sort((a, b) => order[a.status] - order[b.status] || (b.ageDays || 0) - (a.ageDays || 0));
  const count = (s) => rows.filter((r) => r.status === s).length;
  return { rows, summary: { total: rows.length, current: count("current"), gaps: count("gap"), snoozed: count("snoozed"), unknown: count("unknown") } };
}
