/** Profile pack (backlog #176): what the app does not know yet, and what the person has told it. Pure.
 *  Reads three sources today (backlog #178 will make them one store): the knowledge store's open findings, what the person told the app
 *  (household, priorities), and review-card answers. Evidence samples (raw description text) are never included. */
import { activeKnowledgeItems } from "../../inference/knowledgeStore.js";
import { ageOf, retirementAgeOf } from "../../profile/questions.js";

const day = (v) => (typeof v === "number" ? new Date(v).toISOString().slice(0, 10) : typeof v === "string" ? v.slice(0, 10) : null);
const conf = (n) => (n >= 0.9 ? "high" : n >= 0.6 ? "medium" : "low");

export function profilePack(f) {
  const pr = f.profile || {}, ks = f.knowledge || { items: {}, pending: [] };
  const items = Object.values(ks.items || {}), open = activeKnowledgeItems({ ...ks, items: ks.items || {} }, f.asOf);
  const byKind = {}; open.forEach((i) => { byKind[i.type] = (byKind[i.type] || 0) + 1; });
  const answers = pr.cardAnswers || [];
  const notKnown = [];
  if (!(f.cushion > 0)) notKnown.push({ what: "your comfortable cash cushion", why: "without it the app cannot say whether the lowest point is a problem" });
  if (!f.goal) notKnown.push({ what: "a goal", why: "goal questions need a target and a date" });
  if (!pr.householdAnswered) notKnown.push({ what: "who is in your household", why: "affordability and savings advice depends on who relies on the money" });
  if (!(pr.priorities && pr.priorities.length)) notKnown.push({ what: "your top priorities", why: "so advice can lean the way you want" });
  const qa = (pr.profileQA && pr.profileQA.answers) || {}, pctx = { asOf: f.asOf, answers: qa, accounts: f.accounts };
  const age = ageOf(pctx), retAge = retirementAgeOf(pctx);
  if (age === null) notKnown.push({ what: "your age", why: "long-term and retirement answers need how many years you have" });
  else if (retAge === null) notKnown.push({ what: "the age you want to retire", why: "it sets how many years you have to build up your money" });
  if (f.months < 3) notKnown.push({ what: "enough history for a forecast", why: "the forecast needs 3 months of transactions" });
  if (f.cash === null || f.cash === undefined) notKnown.push({ what: "a verified bank balance", why: "cash today cannot be stated without one" });
  return { component: "profile", scope: null, period: { id: "today", label: "Today", from: f.asOf, to: f.asOf, partial: false }, as_of: f.asOf, tier: 2,
    definitions: { you_told_me: "What the person has told the app themselves: household and priorities, with the date each was answered. Also the answers to the questions about income, tax filing, risk and insurance (choices only), and age in a five-year band (never the birth date), retirement age, and how many accounts are marked locked or emergency money.",
      review_answers: "How many review-card questions the person has answered (counts only).",
      open_findings: "Things the app noticed and is waiting on, for example a payment pattern with no matching account. Titles only; the transactions behind them are not sent.",
      not_known: "What the app does not know yet, and why each matters." },
    data: {
      you_told_me: { household_answered: !!pr.householdAnswered, household: pr.household ? Object.keys(pr.household).filter((k) => pr.household[k]) : [], priorities: pr.priorities || [], age_band: age === null ? null : Math.floor(age / 5) * 5 + " to " + (Math.floor(age / 5) * 5 + 4), retirement_age: retAge, planning_age: (qa.P03 && qa.P03.value && qa.P03.value.age) || null, earning_until_age: (qa.P06 && qa.P06.value && qa.P06.value.age) || null,
        income_type: (qa.P05 && qa.P05.value && qa.P05.value.choice) || null, tax_filing: (qa.P45 && qa.P45.value && qa.P45.value.choice) || null,
        risk: { if_investments_fall_a_quarter: (qa.P30 && qa.P30.value && qa.P30.value.choice) || null, need_money_in: (qa.P31 && qa.P31.value && qa.P31.value.choice) || null, style: (qa.P32 && qa.P32.value && qa.P32.value.choice) || null, stayed_invested_in_a_fall: (qa.P35 && qa.P35.value && qa.P35.value.choice) || null },
        explain_style: (qa.P50 && qa.P50.value && qa.P50.value.choice) || null,
        owns_outside_the_app: (qa.P24 && qa.P24.value && qa.P24.value.choices) || null,
        insurance_said: { life: (qa.P41 && qa.P41.value && qa.P41.value.choice) || null, health: (qa.P42 && qa.P42.value && qa.P42.value.choice) || null },
        accounts_marked_locked: Object.entries(qa).filter(([k, v]) => k.startsWith("P20:") && v.value && v.value.access === "locked").length, accounts_with_emergency_fund_holdings: Object.values(f.emergencyByAccount || {}).filter((v) => v > 0).length, answered_on: Object.fromEntries(Object.entries(pr.profileAt || {}).map(([k, v]) => [k, day(v)])) },
      review_answers: { count: answers.length, repeat_answers: answers.filter((a) => String(a.key).startsWith("repeat:")).length },
      open_findings: { count: open.length, by_kind: byKind, items: open.slice(0, 8).map((i) => ({ kind: i.type, title: i.claim && i.claim.title, confidence: conf(i.inference && i.inference.confidence) })),
        dismissed: items.filter((i) => i.resolution && i.resolution.state === "dismissed").length, resolved: items.filter((i) => i.resolution && i.resolution.state === "resolved").length,
        pending_accounts: (ks.pending || []).filter((n) => !n.declined).map((n) => n.name) },
      not_known: notKnown } };
}
