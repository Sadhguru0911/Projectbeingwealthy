/** Profile questions (backlog #189, #190). Pure: no React, no storage.
 *  One registry. Each question first tries to LEARN its answer from the person's own data (learn()); only what the data cannot say is asked.
 *  Slice 1: P01 date of birth, P02 retirement age, P13 no-retirement-goal offer, P20 can it be taken out, P21 locked until. (P22, the per-account emergency question, was retired: emergency money now comes from the Emergency fund goal.)
 *  Wording is in plain language (see PROFILE_QUESTIONS.md v3). Answers live in the profile store (pacing.js) as { value, source, at }.
 *  ctx = { asOf:'YYYY-MM-DD', months, answers:{key:{value,source,at}}, goals:[{type}], accounts:[{id,type,nickname,institution,assetSubtype}],
 *          holdingNames:{accountId:[string]}, accountValue:{accountId:number} } */


export const TIER_SCORE = { A: 0.7, B: 0.55, C: 0.3 };
export const ORDER = ["P01", "P02", "P03", "P06", "P13", "P14", "P05", "P20", "P21", "P30", "P31", "P32", "P35", "P41", "P42", "P45", "P23", "P24", "P34", "P43", "P43e", "P44", "P50"];
import { records } from "./family.js";
export const key = (id, subject) => (subject ? id + ":" + subject : id);

const yearsBetween = (fromIso, toIso) => {
  const a = new Date(fromIso), b = new Date(toIso);
  let y = b.getUTCFullYear() - a.getUTCFullYear();
  if (b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate())) y--;
  return y;
};

/** Age today, from a date of birth, or from an age given on some day (moved forward by the years since).
 *  A policy that prints the person's age writes it here as P01 (source policy) when it is saved; nothing is read through from the policy. */
export function ageOf(ctx) {
  const a = ctx.answers && ctx.answers.P01; const v = a && a.value;
  if (!v) return null;
  if (v.dob) return yearsBetween(v.dob, ctx.asOf);
  if (typeof v.age === "number") return v.age + Math.max(0, yearsBetween((a.at || ctx.asOf).slice(0, 10), ctx.asOf));
  return null;
}
export function retirementAgeOf(ctx) { const a = ctx.answers && ctx.answers.P02; return a && a.value && typeof a.value.age === "number" ? a.value.age : null; }

/** What kind of money an account holds, from the words on it and in its holdings. Names only; nothing is sent anywhere. */
export function lockKind(acc, names) {
  const text = [acc.nickname, acc.institution, acc.assetSubtype, ...(names || [])].filter(Boolean).join(" ");
  if (/\bnps\b|national pension|\bpran\b|protean/i.test(text)) return "nps";
  if (/\bulip\b|unit[- ]?linked|tata aia|hdfc life|sbi life|max life|icici pru\w* life|bajaj allianz life|sun life insurance/i.test(text)) return "ulip";
  if (/\bppf\b|public provident/i.test(text)) return "ppf";
  if (/\bepf\b|\bpf\b|provident/i.test(text) || acc.assetSubtype === "PF") return "pf";
  if (acc.type === "demat" || acc.type === "mutualFund") {
    const n = (names || []).filter(Boolean);
    if (n.length && n.every((x) => /liquid|overnight|money market|ultra short|arbitrage/i.test(x))) return "liquid";
    return "regular";
  }
  if (acc.type === "otherInvestment") return "other";
  return "none";
}
const LOCKED = new Set(["nps", "ulip", "ppf", "pf"]);
const label = (acc) => acc.nickname || acc.institution || "this account";
const investmentAccounts = (ctx) => (ctx.accounts || []).filter((a) => a.type === "demat" || a.type === "mutualFund" || a.type === "otherInvestment");
const kindOf = (ctx, acc) => lockKind(acc, (ctx.holdingNames || {})[acc.id]);
const acct = (ctx, id) => (ctx.accounts || []).find((a) => a.id === id);
const answered = (ctx, k) => !!(ctx.answers && ctx.answers[k] && ctx.answers[k].value !== undefined);

/** Effective answer: what the person said, else what the data says. Never invents. */
export function effective(id, ctx, subject) {
  const k = key(id, subject); if (answered(ctx, k)) return { value: ctx.answers[k].value, source: ctx.answers[k].source };
  if (id === "P20") {
    const a = acct(ctx, subject); if (!a) return null; const kind = kindOf(ctx, a);
    if (LOCKED.has(kind)) return { value: { access: "locked" }, source: "inferred", because: kind.toUpperCase() + " money is locked in by its rules" };
    if (kind === "regular" || kind === "liquid") return { value: { access: "anytime" }, source: "inferred", because: "stocks and mutual funds can be sold any time" };
  }
  return null;
}
const isLocked = (ctx, subject) => { const e = effective("P20", ctx, subject); return !!(e && e.value && (e.value.access === "locked" || e.value.access === "partly")); };

/** Subjects a question applies to (an account, or none). */
export function subjectsFor(id, ctx) {
  if (id === "P20" || id === "P21" || id === "P23") return investmentAccounts(ctx).map((a) => a.id);
  if (id === "P43" || id === "P43e") return (ctx.accounts || []).filter((a) => a.type === "debt").map((a) => a.id);
  if (id === "P44") return (ctx.accounts || []).filter((a) => a.type === "creditCard").map((a) => a.id);
  if (id === "P34") return ctx.topHolding ? [ctx.topHolding.key] : [];
  return [null];
}

/** People in the household as the profile holds them: a ticked group (placeholder) or a confirmed named person. */
const hasChildren = (ctx) => records(ctx.answers).some((r) => r.relation === "children" && (r.placeholder || r.confirmed === true));
const hasDependants = (ctx) => records(ctx.answers).some((r) => (r.relation === "children" || r.relation === "parents" || r.relation === "partner") && (r.placeholder || r.confirmed === true));
/** A saved policy of that group (life or health) already answers the cover question. */
const hasPolicy = (ctx, group) => (ctx.accounts || []).some((a) => a.type === "insurance" && a.policy && a.policy.fields && a.policy.fields.group && a.policy.fields.group.value === group);

/** Is this question worth asking now? Trigger and dependencies only; pacing decides how many reach the screen. */
export function isDue(id, ctx, subject) {
  if ((ctx.months || 0) < 1) return false; // never during first import: the person must already have seen a first result
  if (id === "P01") return !answered(ctx, "P01") && ageOf(ctx) === null;
  const age = ageOf(ctx);
  if (id === "P02") return age !== null && !answered(ctx, "P02");
  if (id === "P13") {
    if (age === null || (ctx.goals || []).some((g) => g.type === "retirement") || answered(ctx, "P13")) return false;
    const ra = retirementAgeOf(ctx);
    return age >= 40 || (ra !== null && ra - age <= 25);
  }
  if (id === "P03" || id === "P06") return age !== null && answered(ctx, "P02") && !answered(ctx, id);
  if (id === "P05") return (ctx.months || 0) >= 2 && !answered(ctx, id);
  if (id === "P14") return hasChildren(ctx) && !(ctx.goals || []).some((g) => g.type === "education") && !answered(ctx, id);
  if (id === "P30" || id === "P31" || id === "P32" || id === "P35") return investmentAccounts(ctx).length > 0 && !answered(ctx, id) && (id !== "P35" || (ctx.months || 0) >= 2);
  if (id === "P41") return hasDependants(ctx) && !answered(ctx, id) && !hasPolicy(ctx, "life");
  if (id === "P42") return hasDependants(ctx) && !answered(ctx, id) && !hasPolicy(ctx, "health");
  if (id === "P45") return (ctx.months || 0) >= 2 && !answered(ctx, id);
  if (id === "P24") return (ctx.months || 0) >= 2 && !answered(ctx, id) && !(ctx.accounts || []).some((x) => x.type === "otherInvestment");
  if (id === "P50") return !!ctx.askUsed && !answered(ctx, id);
  if (id === "P34") return !!ctx.topHolding && subject === ctx.topHolding.key && ctx.topHolding.pct > 25 && !answered(ctx, key(id, subject)); // 25 percent of market assets is the agreed point (v2 list)
  if (id === "P23") return (ctx.goals || []).length > 0 && !!acct(ctx, subject) && ((ctx.accountValue || {})[subject] || 0) > 0 && !answered(ctx, key(id, subject));
  if (id === "P43") return !!acct(ctx, subject) && !answered(ctx, key(id, subject));
  if (id === "P43e") return !!acct(ctx, subject) && !((ctx.debtInfo || {})[subject] && (ctx.debtInfo || {})[subject].end) && !answered(ctx, key(id, subject));
  if (id === "P44") return !!acct(ctx, subject) && !answered(ctx, key(id, subject));
  const a = acct(ctx, subject); if (!a) return false;
  const kind = kindOf(ctx, a);
  if (id === "P20") return !answered(ctx, key("P20", subject)) && kind === "other";
  if (id === "P21") return !answered(ctx, key("P21", subject)) && isLocked(ctx, subject) && kind !== "pf";
  return false;
}

const WHY = {
  P01: "Your age sets how long your money has to grow, so retirement and long-term answers can be worked out. Stays on this device.",
  P02: "It sets how many years you have to build up your money.",
  P13: "A retirement goal lets the app tell you whether you are on track. It takes about a minute.",
  P20: "Money you can take out any time counts towards what you can spend. Locked money does not.",
  P21: "So the app knows when this money becomes yours to use.",
  P03: "Planning for too long is safer than too short. It sets how long your money has to last.",
  P06: "It sets how many years you can keep adding to your money.",
  P05: "It tells the app how much to trust your forecast from one month to the next.",
  P14: "A goal for your children's education tells you how much to put aside each month.",
  P30: "It shows how much ups and downs you can live with, so advice does not push you into more than you can stomach.",
  P31: "Money needed soon is kept safer than money you will not touch for years.",
  P32: "It helps the app suggest ranges that suit you.",
  P35: "What you did last time is the best guide to what you will do next time.",
  P41: "So the app can tell whether your family is covered if something happens to you.",
  P42: "So the app can tell whether a hospital bill would fall on your savings.",
  P45: "It decides which deductions count when the app shows your tax.",
  P23: "Money set aside for a goal is counted towards that goal.",
  P24: "Your net worth is more complete with what you own outside the app.",
  P34: "So the app knows whether to point it out when one holding grows large.",
  P43: "A rate that changes with the bank's rate can move your EMI or how long the loan runs.",
  P43e: "So the app knows when your EMI stops.",
  P44: "So the cash calendar can show the bill and the day payment is due.",
  P50: "So answers are the length and shape you find useful.",
};
const ASK_AGE = { type: "age", placeholder: "Age" };

/** The form this question takes right now: 'known' (no card, the data already answers), 'confirm' (a statement with Yes / Change), or 'ask'. */
export function learn(id, ctx, subject, opts) {
  const base = { id, subject: subject || null, why: WHY[id] };
  if (id === "P01") return { ...base, form: "ask", tier: "A", title: "When were you born?", input: { type: "dobOrAge" }, notSure: false };
  if (id === "P02") return { ...base, form: "ask", tier: "A", title: "At what age do you want to retire?", input: { ...ASK_AGE, suggestion: 60 }, notSure: true };
  if (id === "P13") return { ...base, form: "ask", tier: "B", title: "You haven't set a retirement goal. Want to set one now?", input: { type: "choice", options: [{ id: "yes", label: "Yes, set it up" }, { id: "later", label: "Remind me later" }, { id: "no", label: "No thanks" }] }, notSure: false, offer: "retirementGoal" };
  const ch = (opts, extra) => ({ type: "choice", options: opts.map(([i, l]) => ({ id: i, label: l })), ...(extra || {}) });
  const NS = ["notsure", "Not sure"];
  if (id === "P03") return { ...base, form: "ask", tier: "C", title: "Up to what age should your money last?", input: ch([["85", "85"], ["90", "90"], ["95", "95"], NS]), notSure: false };
  if (id === "P06") return { ...base, form: "ask", tier: "C", title: "Until what age do you expect to earn?", input: { ...ASK_AGE, suggestion: 70 }, notSure: true };
  if (id === "P05") return { ...base, form: "ask", tier: "C", title: "How does your income usually come in?", input: ch([["fixed", "Same every month (salary)"], ["bonus", "Salary plus bonus or incentives"], ["business", "Business, changes month to month"], ["commission", "Commission or per project"], ["pension_rent", "Pension or rent"], ["multiple", "More than one of these"]]) };
  if (id === "P14") return { ...base, form: "ask", tier: "B", title: "You have children in your household but no education goal. Want to plan for it?", input: ch([["yes", "Yes, set it up"], ["later", "Remind me later"], ["no", "No thanks"]]) };
  if (id === "P30") return { ...base, form: "ask", tier: "B", title: "Say your investments fall by a quarter within a few months. What would you most likely do?", input: ch([["sell_all", "Sell everything"], ["sell_some", "Sell some"], ["hold", "Do nothing and wait"], ["buy_more", "Invest more"], NS]) };
  if (id === "P31") return { ...base, form: "ask", tier: "B", title: "When will you need most of the money you invest?", input: ch([["lt3", "Under 3 years"], ["3to5", "3 to 5 years"], ["5to10", "5 to 10 years"], ["gt10", "After 10 years"]]) };
  if (id === "P32") return { ...base, form: "ask", tier: "C", title: "Which would you choose?", input: ch([["steady", "Steady, with lower returns"], ["mix", "A mix of both"], ["growth", "Higher returns, with bigger ups and downs"], NS]) };
  if (id === "P35") return { ...base, form: "ask", tier: "C", title: "Have you stayed invested through a big market fall, like March 2020? What did you do?", input: ch([["stayed", "Stayed invested"], ["sold_some", "Sold some"], ["sold_most", "Sold most or all"], ["bought_more", "Bought more"], ["none", "I haven't been through one"]]) };
  if (id === "P41") return { ...base, form: "ask", tier: "C", title: "Do you have life insurance for your family?", input: ch([["term", "Yes, pure cover (term)"], ["investing", "Yes, one that also invests (endowment, ULIP, money-back)"], ["no", "No"], NS]) };
  if (id === "P42") return { ...base, form: "ask", tier: "C", title: "What health insurance do you have?", input: ch([["employer", "Only through my employer"], ["own", "My own policy"], ["both", "Both"], ["none", "None"], NS]) };
  if (id === "P45") return { ...base, form: "ask", tier: "B", title: "How do you file your income tax?", input: ch([["old", "Old way (with deductions like 80C and 80D)"], ["new", "New way (lower rates, fewer deductions)"], ["someone", "Someone else files it for me"], NS]) };
  if (id === "P24") return { ...base, form: "ask", tier: "C", title: "Do you own anything that isn't in the app?", input: { type: "multi", options: [{ id: "property", label: "Property" }, { id: "gold", label: "Gold" }, { id: "pf", label: "PF or EPF" }, { id: "other", label: "Something else" }, { id: "none", label: "None", exclusive: true }] }, notSure: true };
  if (id === "P50") return { ...base, form: "ask", tier: "B", title: "When something needs your attention, how should we explain it?", input: ch([["numbers", "Just the numbers"], ["options", "A few options with pros and cons"], ["first", "Tell me what to do first"], ["detail", "Full detail"], ["simple", "Keep it short and simple"]]) };
  if (id === "P34") { const h = ctx.topHolding; if (!h) return { ...base, form: "known" }; return { ...base, form: "ask", tier: "B", title: h.name + " is " + Math.round(h.pct) + "% of your investments. How do you feel about that?", input: ch([["fine", "Fine with it"], ["worried", "A bit worried"], ["uncomfortable", "Not comfortable"], NS]) }; }
  const a = acct(ctx, subject); if (!a) return { ...base, form: "known" };
  const nm = label(a), kind = kindOf(ctx, a);
  if (id === "P23") return { ...base, form: "ask", tier: "C", title: "Is the money in " + nm + " for something particular?", input: ch([...(ctx.goals || []).slice(0, 4).map((g) => [g.id, g.name || g.type]), ["none", "Nothing in particular"]]) };
  if (id === "P43") { const di = (ctx.debtInfo || {})[subject]; return { ...base, form: "ask", tier: "B", title: "Does the interest rate on " + nm + " stay the same, or change with the bank's rate?", because: di && di.end ? "Your schedule shows " + (di.rate !== null ? "about " + di.rate.toFixed(1) + "% a year and " : "") + "the loan ending " + di.end + "." : undefined, input: ch([["fixed", "Stays the same"], ["floating", "Changes"], NS]) }; }
  if (id === "P43e") return { ...base, form: "ask", tier: "B", title: "In which year does " + nm + " end?", input: { type: "year", placeholder: "Year, e.g. 2038" }, notSure: true };
  if (id === "P44") return { ...base, form: "ask", tier: "B", title: "When is the bill date of " + nm + ", and when is payment due?", input: { type: "twoDays" }, notSure: true };
  if (id === "P20") {
    if (!(opts && opts.ask) && effective("P20", ctx, subject)) return { ...base, form: "known" }; // opts.ask: the Profile screen asks it anyway, to let the person change what was worked out
    return { ...base, form: "ask", tier: "B", title: "Can you take out the money in " + nm + " whenever you want?", input: { type: "choice", options: [{ id: "anytime", label: "Yes, any time" }, { id: "locked", label: "Only after a date or age" }, { id: "partly", label: "Some of it" }] }, notSure: true };
  }
  if (id === "P21") {
    if (kind === "nps") return { ...base, form: "confirm", tier: "B", title: "Your " + nm + " is locked until you are 60. Is that right?", because: "NPS money is kept until retirement age, with limited early withdrawal.", input: { type: "age", placeholder: "Age" }, suggestion: { untilAge: 60 }, changeLabel: "Different age", notSure: true };
    if (kind === "ppf") return { ...base, form: "ask", tier: "B", title: "In which year did you open your PPF?", because: "A PPF is locked for 15 years from the year it was opened.", input: { type: "year", placeholder: "Year" }, notSure: true };
    return { ...base, form: "ask", tier: "B", title: "Until when is " + nm + " locked?", because: kind === "ulip" ? "A ULIP is locked in for the first years after each premium." : undefined, input: { type: "dateOrAge" }, notSure: true };
  }
  return { ...base, form: "known" };
}
