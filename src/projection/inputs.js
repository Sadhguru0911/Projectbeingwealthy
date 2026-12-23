/** Builds the long-term outlook's inputs from what the app knows (backlog #184). Pure.
 *  Uses cash and market-linked accounts only (bank balances, demat, mutual funds incl. NPS and ULIP); PF, gold and property are reported as left out.
 *  What the person told the app (age, retirement age, which account is locked; emergency money comes from the Emergency fund goal) comes from the profile store; the rest is learned from the data. */
import { typicalMonths } from "../ask/askEngine.js";
import { ageOf, retirementAgeOf, lockKind, key } from "../profile/questions.js";

const TAX = /\be-?tax\b|\bitd ?tax\b|income ?tax|advance ?tax|\btin ?nsdl|\bnsdl.{0,12}tin\b/i;
const years = (fromIso, toIso) => (new Date(toIso) - new Date(fromIso)) / (365.25 * 86400000);

export function projectionInputs(f) {
  const qa = (f.profile && f.profile.profileQA && f.profile.profileQA.answers) || {}, ctx = { asOf: f.asOf, answers: qa, accounts: f.accounts };
  const age = ageOf(ctx), retirementAge = retirementAgeOf(ctx), val = (k) => (qa[k] && qa[k].value) || null;
  const tm = f.firstMonth && f.lastMonth ? typicalMonths(f) : { months: 0, income: { average: 0 }, spending: { average: 0 } }, months = Math.max(1, tm.months);
  const tax = (f.transactions || []).filter((t) => t.direction === "debit" && TAX.test((t.merchant || "") + " " + (t.description || ""))).reduce((s, t) => s + t.amount, 0) / months;
  const notes = [], toConfirm = [], buckets = [];
  const bank = f.netWorth && Number.isFinite(f.netWorth.bankTotal) ? f.netWorth.bankTotal : f.cash;
  if (Number.isFinite(bank) && bank > 0) buckets.push({ id: "cash", label: "Bank balances", value: bank, kind: "cash" });
  (f.holdings || []).forEach((h) => {
    if (!(h.current > 0)) return;
    const acc = (f.accounts || []).find((a) => a.id === h.id) || { id: h.id, type: "mutualFund", nickname: h.account, institution: h.institution };
    const kind = lockKind(acc, h.names || []), label = h.account || acc.nickname || h.id;
    let lockedUntilAge = null;
    const p20 = val(key("P20", h.id)), p21 = val(key("P21", h.id));
    const locked = (p20 && (p20.access === "locked" || p20.access === "partly")) || kind === "nps" || kind === "ulip";
    if (locked) {
      if (p21 && p21.untilAge) lockedUntilAge = p21.untilAge;
      else if (p21 && p21.untilDate && age !== null) lockedUntilAge = Math.max(age, Math.round(age + years(f.asOf, p21.untilDate)));
      else if (kind === "nps") { lockedUntilAge = 60; notes.push(label + " is counted as locked until age 60 (NPS rule); confirm on Home."); }
      else if (kind === "ulip") { notes.push(label + " is counted as available: its lock-in end is not recorded. If it is still locked, tell the app when it ends."); toConfirm.push(label + " lock-in end"); }
    }
    const em = Math.min(h.current, ((f.emergencyByAccount || {})[h.id]) || 0); // the part of this account assigned to the Emergency fund goal
    if (em > 0) {
      buckets.push({ id: h.id + ":e", label: label + " (emergency)", value: em, kind: "emergency" });
      if (h.current - em > 0) buckets.push({ id: h.id, label, value: h.current - em, kind: "growth", lockedUntilAge });
    } else buckets.push({ id: h.id, label, value: h.current, kind: "growth", lockedUntilAge });
  });
  const other = f.netWorth && Number.isFinite(f.netWorth.otherInvestmentsValue) ? f.netWorth.otherInvestmentsValue : 0;
  if (other > 0) notes.push("Left out: provident fund, gold, property and other assets worth about " + Math.round(other) + ". Only cash and market-linked assets are used.");
  if (tm.months < 6) notes.push("Averages come from only " + tm.months + " month" + (tm.months === 1 ? "" : "s") + " of data.");
  return { age, retirementAge, planningAge: val("P03") && val("P03").age, incomeStopAge: val("P06") && val("P06").age, inflation: f.retirementInflation,
    incomeMonthly: tm.income.average, spendMonthly: tm.spending.average, taxMonthly: tax, buckets, notes, toConfirm, monthsUsed: tm.months, otherAssets: other };
}
