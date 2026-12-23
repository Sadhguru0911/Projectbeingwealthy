/**
 * What Home reads from the Debt screen (backlog 750 step 4; DEBT_SCREEN_DESIGN.md section 3). Pure: nothing here reads a store or the screen.
 * The Debt screen captures each loan and shows it; Home takes the same figures and says what they add up to, in three places:
 *   See        a Debt tile: what is owed, the EMIs a month, the last EMI, and how it compares with a month ago.
 *   Understand this month's EMIs split into interest and principal, what the figures rest on, and what is not known.
 *   Explore    one live line on the Debt tile.
 * Nothing is invented: a figure the loans do not give is left out and said so.
 *
 * @param a.loans  one per loan with data: { id, name, institution, owed, owedMonthAgo, emi, lastPeriod, complete, source ("anchor" | "schedule"), anchorDate, rate, estimated, provisional (count), monthRow }
 *   owedMonthAgo is null when the loan's data does not reach back a month; monthRow is this month's plan row { emi, principal, interest } or null
 * @param a.notKnown  [{ id, name }] loans whose EMIs leave the bank but that have no summary or schedule yet
 * @param a.today  "YYYY-MM-DD"
 * @param a.money  formats a rupee amount
 * @returns null when there is nothing to say (no loan and nothing unknown), else
 *   { count, owed, emiPerMonth, emiCount, lastPeriod, change, changeWords, provisional, thisMonth, basis, notKnown, exploreLine }
 */
import { monthYear } from "./debtCard.js";

const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

export function debtHomeOf(a) {
  const x = a || {}, money = x.money || ((n) => String(n));
  const loans = (x.loans || []).filter(Boolean), notKnown = x.notKnown || [];
  if (!loans.length && !notKnown.length) return null;
  const open = loans.filter((l) => !l.complete);
  const owed = loans.reduce((s, l) => s + (l.owed || 0), 0);
  const emis = open.filter((l) => typeof l.emi === "number" && l.emi > 0);
  const emiPerMonth = emis.reduce((s, l) => s + l.emi, 0);
  const ends = open.map((l) => l.lastPeriod).filter(Boolean).sort();
  const lastPeriod = ends.length ? ends[ends.length - 1] : null;

  // against a month ago: only when every loan reaches back that far, so the two totals cover the same loans
  const everyAgo = loans.length > 0 && loans.every((l) => typeof l.owedMonthAgo === "number");
  const change = everyAgo ? Math.round(loans.reduce((s, l) => s + l.owed - l.owedMonthAgo, 0)) : null;
  const changeWords = change === null ? "No comparison with a month ago yet."
    : change === 0 ? "The same as a month ago."
    : money(Math.abs(change)) + (change < 0 ? " lower" : " higher") + " than a month ago.";

  // this month's EMIs: interest and principal, only over the loans that have this month's row; the loans left out are named so the total is never read as everything
  const withRow = open.filter((l) => l.monthRow && typeof l.monthRow.emi === "number");
  const missing = open.filter((l) => !(l.monthRow && typeof l.monthRow.emi === "number"));
  const thisMonth = withRow.length ? {
    emi: withRow.reduce((s, l) => s + l.monthRow.emi, 0),
    interest: withRow.reduce((s, l) => s + (l.monthRow.interest || 0), 0),
    principal: withRow.reduce((s, l) => s + (l.monthRow.principal || 0), 0),
    loans: withRow.length, leftOut: missing.map((l) => l.name),
  } : null;

  const provisional = loans.reduce((s, l) => s + (l.provisional || 0), 0);
  const basis = loans.map((l) => ({
    id: l.id, name: l.name,
    text: l.source === "anchor"
      ? "the lender's loan summary of " + (x.day ? x.day(l.anchorDate) : l.anchorDate) + (l.estimated ? ", months since worked out" + (typeof l.rate === "number" ? " at " + l.rate + "%" : "") : "")
      : "the schedule you imported",
  }));

  const parts = [];
  if (loans.length) parts.push(plural(loans.length, "loan", "loans") + ", " + money(owed) + " owed");
  if (lastPeriod) parts.push("last EMI " + monthYear(lastPeriod));
  if (notKnown.length) parts.push(plural(notKnown.length, "loan", "loans") + " to add");
  return { count: loans.length, owed, emiPerMonth, emiCount: emis.length, lastPeriod, change, changeWords, provisional, thisMonth, basis, notKnown, exploreLine: parts.join(" · ") };
}
