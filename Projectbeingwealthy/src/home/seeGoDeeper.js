/** What the six "Go deeper" tiles on See show (backlog 795; sketch row "Cash Flow, Investments, Debt, Goals, Protection, Coverage"). Pure.
 *  Each function takes plain inputs that App.jsx already works out for the detail screens, so the tile and the screen it opens cannot disagree.
 *  A tile is { big, bigsub, lines: [[label, value]], chips: [{label, tone}], go }. */
import { inr, monthLong, dayShort } from "./seeModel.js";

const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
const list = (a) => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const signed = (n) => (n < 0 ? "-" : "+") + inr(Math.abs(n));
const shortDay = (d, today) => { const t = dayShort(d); return today && d.slice(0, 4) === today.slice(0, 4) ? t.slice(0, -5) : t; };

/** Cash Flow: what the forecast expects for the rest of this month (decided 17 Dec: "This month's forecast"). From the day after the last day of the month there is no "rest", so it reads the next month.
 *  net = cash on the month's last day less cash today. Income = every inflow the forecast dates in the window. Expense = everything else that leaves, so Income plus Expense is exactly the net.
 *  largest = the biggest single bill the forecast dates in the window. projection: computeCashProjection's answer. Null when there is no forecast. */
export function cashFlowTile(projection, today) {
  if (!projection || !projection.dailyStates || !projection.dailyStates.length) return null;
  const days = projection.dailyStates;
  let key = today.slice(0, 7), win = days.filter((d) => d.date.slice(0, 7) === key);
  const lastOfMonth = win.length ? win[win.length - 1].date : null;
  if (win.length < 2 || (lastOfMonth && today >= lastOfMonth)) { const [y, m] = key.split("-").map(Number); key = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); win = days.filter((d) => d.date.slice(0, 7) === key); }
  if (!win.length) return null;
  const startBalance = projection.actualCashState, end = win[win.length - 1].balance, net = Math.round((end - startBalance) * 100) / 100;
  let income = 0, largest = null;
  win.forEach((d) => {
    (d.events || []).forEach((e) => { if (e.amount > 0) income += e.amount; else if (e.amount < 0 && (!largest || e.amount < largest.amount)) largest = { name: e.name, amount: e.amount }; });
    if ((d.plannedDelta || 0) > 0) income += d.plannedDelta;
  });
  income = Math.round(income); const expense = Math.round(net) - income;
  const partial = key === today.slice(0, 7);
  return { month: key, label: (partial ? "Expected for the rest of " : "Expected for ") + monthLong(key), big: inr(net), bigNum: net,
    lines: [["Income", signed(income)], ["Expense", signed(expense)]], chips: largest ? [{ label: largest.name + " " + inr(-largest.amount) + " is the largest", tone: "neutral" }] : [], go: "cashflow" };
}

/** Investments: worth now, put in, and the split by kind. positions: [{ kind: "Mutual Funds" | "Equity / Demat", value, invested, asOf }] from each account's latest reading; otherValue: other investments (deposits and the like); oldWarn: the coverage line's warning. */
// The put-in figure covers market investments only, so the sub-line sets it against their worth, not the total (backlog 817).
export function investmentsTile({ positions, otherValue, oldWarn, today }) {
  const ps = positions || [], worth = ps.reduce((s, p) => s + p.value, 0) + (otherValue || 0), put = ps.reduce((s, p) => s + (p.invested || 0), 0);
  if (!ps.length && !(otherValue > 0)) return { big: "Nothing yet", bigsub: "No investments on file", lines: [], chips: [{ label: "Add a statement", tone: "neutral" }], go: "investments" };
  const kinds = []; ps.forEach((p) => { const k = kinds.find((x) => x.kind === p.kind); if (k) k.value += p.value; else kinds.push({ kind: p.kind, value: p.value }); });
  kinds.sort((a, b) => b.value - a.value);
  const lines = kinds.map((k) => [k.kind, inr(k.value)]); if (otherValue > 0) lines.push(["Other investments", inr(otherValue)]);
  const dated = ps.map((p) => p.asOf).filter(Boolean).sort();
  return { big: inr(worth), bigsub: put > 0 ? "Market investments: put in " + inr(put) + ", worth " + inr(ps.reduce((t, p) => t + p.value, 0)) : "Worth " + inr(worth), lines: lines.slice(0, 3), chips: dated.length ? [{ label: "Oldest reading " + shortDay(dated[0], today), tone: oldWarn ? "attn" : "neutral" }] : [], go: "investments" };
}

/** Debt: what is still owed. cards: credit card dues; loans: loans still owed; toAdd: loans paid from the bank with no summary yet (named by Debt). */
export function debtTile({ cards, loans, toAdd }) {
  const total = (cards || 0) + (loans || 0);
  return { big: inr(total), bigsub: "Total still owed", lines: [["Credit cards", inr(cards || 0)], ["Loans", inr(loans || 0)]], chips: toAdd > 0 ? [{ label: plural(toAdd, "loan", "loans") + " to add", tone: "attn" }] : [], go: "debt" };
}

/** Goals: how many, what is still needed each month to be on track, what goes in now, and which are behind or on track.
 *  goals: [{ name, status: "behind" | "onTrack" | "other" }] for the goals that have a plan; short: the Emergency fund when it is not fully funded; going / still: the same monthly totals the Goals screen's "Can you afford all of it?" bar shows. */
export function goalsTile({ count, going, still, goals, short }) {
  if (!count) return { big: "No goals yet", bigsub: "Nothing to track yet", lines: [], chips: [{ label: "Set a target", tone: "neutral" }], go: "goals" };
  const behind = (goals || []).filter((g) => g.status === "behind").map((g) => g.name), ok = (goals || []).filter((g) => g.status === "onTrack").map((g) => g.name);
  // short: [{ name, pct }] goals saved for from money already held (the Emergency fund) that are not fully funded yet (backlog 831). They have no monthly plan, so they are not "Behind"; they are said apart.
  const shortGoals = (short || []).filter((x) => x && x.name && x.pct < 100);
  return { big: plural(count, "goal", "goals"), bigsub: still > 0 ? inr(still) + " a month still needed to be on track" : shortGoals.length ? "Nothing more needed each month for goals with a plan" : "Nothing more needed each month to be on track",
    lines: [["Going to goals now", inr(going || 0) + " a month"]], chips: [...(behind.length ? [{ label: "Behind: " + list(behind), tone: "attn" }] : []), ...shortGoals.map((x) => ({ label: "Short: " + x.name + ", " + Math.round(x.pct) + "% funded", tone: "attn" })), ...(ok.length ? [{ label: "On track: " + list(ok), tone: "good" }] : [])], go: "goals" };
}

/** Protection: policies on file, the next premium due, and the sums insured. policies: [{ group, sumInsured, totalPremium, nextDue, endsOn }] (numbers and ISO dates; null when not printed). */
export function protectionTile({ policies, today }) {
  const ps = policies || [];
  if (!ps.length) return { big: "No policies", bigsub: "Nothing on file yet", lines: [], chips: [{ label: "Add a policy", tone: "neutral" }], go: "protection" };
  const groups = {}; ps.forEach((p) => { const g = (p.group || "other").toLowerCase(); groups[g] = (groups[g] || 0) + 1; });
  const names = Object.keys(groups).sort((a, b) => groups[b] - groups[a] || (a < b ? -1 : 1)), bigsub = names.length === 1 ? (ps.length === 2 ? "Both " : ps.length > 2 ? "All " : "") + names[0] + " insurance" : names.map((g) => groups[g] + " " + g).join(", ");
  const due = ps.filter((p) => p.nextDue && p.nextDue >= today).sort((a, b) => (a.nextDue < b.nextDue ? -1 : 1))[0];
  const sums = ps.map((p) => p.sumInsured).filter((n) => typeof n === "number" && n > 0), shown = sums.slice(0, 3).map(inr), more = sums.length - shown.length;
  const ended = ps.filter((p) => p.endsOn && p.endsOn < today).length;
  const lines = [["Next premium", due ? (due.totalPremium ? inr(due.totalPremium) + " on " : "Due ") + dayShort(due.nextDue) : "No due date on file"]];
  if (sums.length) lines.push(["Sum insured", list(shown) + (more > 0 ? " and " + more + " more" : "")]);
  return { big: plural(ps.length, "policy", "policies"), bigsub, lines, chips: [ended > 0 ? { label: plural(ended, "policy has", "policies have") + " ended", tone: "attn" } : { label: "Up to date", tone: "good" }], go: "protection" };
}

/** Coverage: how many accounts need a look, from the coverage summary and view rows. rows: coverage view rows ({ group, status }). */
export function coverageTile({ summary, rows }) {
  const s = summary || { total: 0, gaps: 0, unknown: 0 }, need = (s.gaps || 0) + (s.unknown || 0);
  if (!s.total) return { big: "Nothing yet", bigsub: "No accounts to check", lines: [], chips: [], go: "coverage" };
  const need_ = (g) => (rows || []).filter((r) => r.group === g && (r.status === "gap" || r.status === "unknown")).length;
  const stm = need_("statements"), hold = need_("holdings") + need_("valued"), oth = (rows || []).filter((r) => (r.status === "gap" || r.status === "unknown") && !["statements", "holdings", "valued"].includes(r.group)).length;
  const lines = []; const nl = (n) => n + (n === 1 ? " needs a look" : " need a look");
  if (stm) lines.push(["Statements", nl(stm)]); if (hold) lines.push(["Holdings", nl(hold)]); if (oth > 0) lines.push(["Other", nl(oth)]);
  // With nothing to look at it reads "6 of 6, up to date" - "0 of 6 need a look" read as if something were wrong (backlog 830).
  return { big: need === 0 ? s.total + " of " + s.total : need + " of " + s.total, bigsub: need === 0 ? "up to date" : need === 1 ? "needs a look" : "need a look", lines, chips: [need > 0 ? { label: "Needs a look", tone: "attn" } : { label: "All up to date", tone: "good" }], go: "coverage" };
}
