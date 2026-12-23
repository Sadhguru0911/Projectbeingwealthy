/**
 * The catalogue (backlog #176, step 2): one page, built from the live data, that tells the AI every component the app has, whether THIS
 * person has it, how much history it covers, and how to add what is missing. Names and availability only: no amounts. Pure.
 * Statuses: available | partial (with what is missing) | empty (with how to add it) | not_built (the app cannot build this pack yet).
 * With this the AI never has to guess what exists: it can only ask for components listed here.
 */
import { PACK_BUILDERS, spendLabel } from "./packs.js";
import { billsPack } from "./bills.js";
import { debtPack, investPack, networthPack, goalsPack } from "./wealth.js";
import { projectionPack } from "./projection.js";
import { ageOf } from "../../profile/questions.js";
import { profilePack } from "./profile.js";
import { PERIOD_IDS, resolvePeriod } from "./periods.js";
import { channelsPack } from "./packs.js";
import { isCountedSpend } from "../spendRule.js";

export const BUILDERS = { ...PACK_BUILDERS, bills: billsPack, profile: profilePack, debt: debtPack, invest: investPack, networth: networthPack, goals: goalsPack, projection: projectionPack };
export function buildPackFor(component, f, periodId, scope) { const b = BUILDERS[component]; return b ? b(f, periodId, scope) : null; }

export const LENSES = [
  { id: "what_is_it", label: "What is it", kind: "instant" }, { id: "total", label: "Total", kind: "instant" }, { id: "biggest_items", label: "Biggest items", kind: "instant" },
  { id: "compare", label: "How does it compare (as numbers)", kind: "instant" }, { id: "trend", label: "How has it trended", kind: "instant" }, { id: "next_due", label: "What is next due", kind: "instant" },
  { id: "why_changed", label: "Why did it change", kind: "ai" }, { id: "unusual", label: "What is unusual", kind: "ai" }, { id: "what_if", label: "What if", kind: "ai" },
  { id: "can_i_afford", label: "Can I afford it", kind: "ai" }, { id: "should_i", label: "Should I", kind: "ai" },
];

const DEFS = [
  { id: "cash", label: "Cash today", means: "Money in the bank accounts today and the person's cushion.", lenses: ["what_is_it", "compare", "can_i_afford"] },
  { id: "forecast", label: "Cash forecast", means: "Projected daily cash for the next 30 to 90 days: lowest point, biggest outflows and inflows.", lenses: ["what_is_it", "biggest_items", "next_due", "why_changed", "what_if", "can_i_afford"] },
  { id: "spending", label: "Spending", means: "Counted spending by month, category, merchant group, source (bank, card, cash) and control; card statement periods.", lenses: ["total", "biggest_items", "compare", "trend", "why_changed", "unusual", "what_if"] },
  { id: "income", label: "Income", means: "Money in by month and source, and how steady it is.", lenses: ["total", "compare", "trend", "why_changed", "unusual", "what_if"] },
  { id: "savings", label: "Savings", means: "Income minus spending per month and the savings rate.", lenses: ["what_is_it", "compare", "trend", "why_changed", "what_if"] },
  { id: "bills", label: "Bills and learned patterns", means: "Everything that repeats (bills, EMIs, SIPs, income, card payments) with cadence, usual amount, confidence and next expected date.", lenses: ["what_is_it", "biggest_items", "next_due", "why_changed", "unusual"] },
  { id: "channels", label: "Payment channels", means: "How money moved: UPI, card, auto-debit, ATM cash, bank transfer, cheque.", lenses: ["total", "compare", "trend"] },
  { id: "accounts", label: "Accounts", means: "Each account's money in and out and the months it covers.", lenses: ["what_is_it", "compare"] },
  { id: "debt", label: "Cards and debt", means: "Card outstanding, EMIs, loans, due dates.", lenses: ["what_is_it", "next_due", "should_i"] },
  { id: "invest", label: "Investments", means: "Invested value, monthly contributions, consistency.", lenses: ["what_is_it", "trend", "should_i", "what_if"] },
  { id: "networth", label: "Net worth", means: "What the person owns minus what they owe, and what moved it.", lenses: ["what_is_it", "trend", "why_changed"] },
  { id: "goals", label: "Goals", means: "Target, date, planned monthly amount and progress.", lenses: ["what_is_it", "why_changed", "what_if", "should_i"] },
  { id: "projection", label: "Long-term outlook", means: "Whether cash and market-linked assets last to a planning age: income at its average until an age, spending and tax rising with inflation, four return cases, with every assumption shown.", lenses: ["what_is_it", "trend", "what_if", "should_i"] },
  { id: "profile", label: "What the app does not know yet", means: "What the person has told the app, open findings and gaps.", lenses: ["what_is_it"] },
];

function status(id, f) {
  const hasTx = (f.transactions || []).length > 0, months = f.months || 0;
  const thin = months < 3 ? { status: "partial", why: "only " + months + " month" + (months === 1 ? "" : "s") + " of history", how_to_add: "Upload more statements" } : null;
  const need = (why, how) => ({ status: "empty", why, how_to_add: how });
  if (!BUILDERS[id]) return { status: "not_built", why: "the app cannot build this pack yet" };
  switch (id) {
    case "spending": case "income": case "savings": return !hasTx ? need("no transactions yet", "Upload a bank statement") : thin || { status: "available" };
    case "cash": return f.cash === null || f.cash === undefined ? need("no verified bank balance", "Upload a bank statement that shows a balance") : { status: "available" };
    case "forecast": return !f.projection || !f.projection.dailyStates || !f.projection.dailyStates.length ? need(months < 3 ? "needs 3 months of history" : "no forecast could be built", "Upload more statements") : { status: "available" };
    case "debt": return (f.accounts || []).some((a) => a.type === "creditCard") || (f.debt && f.debt.hasData) ? { status: "available" } : need("no cards or loans added", "Add a credit card or a loan");
    case "invest": return (f.holdings || []).length || (f.netWorth && f.netWorth.otherInvestmentsValue > 0) || (f.transactions || []).some((t) => t.category === "Investment") ? { status: "available" } : need("no holdings or investment transactions", "Upload a holdings statement");
    case "networth": return f.netWorth && (f.netWorth.totalAssets || f.netWorth.totalLiabilities) ? { status: "available" } : need("no balances or holdings recorded", "Upload statements that show balances");
    case "projection": return ageOf({ asOf: f.asOf, accounts: f.accounts, answers: (f.profile && f.profile.profileQA && f.profile.profileQA.answers) || {} }) === null ? need("your age is not known yet", "Answer the age question on Home") : months < 1 ? need("no spending recorded yet", "Upload a bank statement") : thin || { status: "available" };
    case "goals": return (f.goals || []).length ? { status: "available" } : need("no goal set", "Set a goal");
    case "accounts": return (f.accounts || []).length ? { status: "available" } : need("no accounts added", "Add an account");
    case "bills": return (f.commitments || []).length ? (thin ? { ...thin, why: "patterns are still being learned: " + thin.why } : { status: "available" }) : need("no repeating items recognised yet", "Upload at least 3 months of statements");
    case "channels": { if (!hasTx) return need("no transactions yet", "Upload a bank statement"); const c = channelsPack(f, "since_start"); const u = c.data ? c.data.unclassified_share_pct : 0; return u > 40 ? { status: "partial", why: u + "% of spending shows no recognisable channel" } : { status: "available" }; }
    default: return { status: "available" };
  }
}

function scopesFor(id, f) {
  const spend = (f.transactions || []).filter((t) => isCountedSpend(f, t));
  if (id === "spending") return { categories: [...new Set(spend.map((t) => spendLabel(t)))].sort().slice(0, 40), groups: (f.aliases || []).map((g) => g.canonical).slice(0, 40), sources: ["Bank", "Credit card", "Cash withdrawn"] };
  if (id === "accounts") return { accounts: (f.accounts || []).map((a) => a.nickname || a.id) };
  return null;
}

export function buildCatalogue(f) {
  const months = [...new Set((f.transactions || []).map((t) => t.date.slice(0, 7)))].sort();
  const fm = months[0];
  const comps = DEFS.map((d) => ({ id: d.id, label: d.label, means: d.means, ...status(d.id, f), lenses: d.lenses, scopes: scopesFor(d.id, f) || undefined }));
  const fcOk = comps.find((c) => c.id === "forecast").status === "available";
  const periods = PERIOD_IDS.map((id) => {
    const p = resolvePeriod(id, f.asOf, fm);
    if (p.forward) return { id, label: p.label, available: fcOk, ...(fcOk ? {} : { why: "no forecast yet" }) };
    const have = p.months.filter((k) => months.includes(k)).length;
    return { id, label: p.label, available: have > 0, months_with_data: have, months_in_period: p.months.length, ...(have === 0 ? { why: "no data in this period" } : have < p.months.length ? { note: (p.months.length - have) + " month(s) missing" } : {}) };
  });
  return { as_of: f.asOf, history: { months: months.length, from: fm || null, to: months[months.length - 1] || null }, components: comps, periods, lenses: LENSES,
    rules: ["Ask only for components and periods listed here.", "A component marked empty or not_built cannot be used: say what the person can add.", "Never state a number that is not in a pack you were given."] };
}
