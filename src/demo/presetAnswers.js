/**
 * The three payments of Asha's that no merchant library can settle by itself: her domestic help (a UPI payment to a person) and her society maintenance
 * (a payment to her apartment association). In her story she has already told the app what they are, once, so the demo files them
 * the way a real person's answer would (backlog 808/832): Household help, and Bills and utilities (both Necessary and Committed), and her monthly SIP is an investment.
 * Pure. The answers have the shape a card answer has, so the labeller treats them like any other answer.
 */
import { stripHandle } from "../inference/onboardingResult.js";

// Her monthly SIP (to Zerodha) is the third: the library is only "Low" confident that a Zerodha debit is an investment, so a person is asked; Asha has said yes.
const SIP_PATCH = { category: "Investment", sub1: null, control: null, group: "Equities & Brokerage", groupType: "category" };
const PRESET = [
  { match: /ASHA HELP/i, label: "Household help" },
  { match: /GREENFIELD APARTMENTS/i, label: "Bills & utilities" },
  { match: /ZERODHA BROKING SIP/i, label: "Investment (SIP)", patch: SIP_PATCH },
];

/** The answers for whichever of the preset bills appear in `rows`; `engine.normalizeMerchant` makes the key the labeller looks answers up by. */
export function presetAnswers(rows, engine) {
  const out = [], seen = new Set();
  for (const p of PRESET) {
    const row = (rows || []).find((r) => p.match.test(r.description));
    if (!row) continue;
    const key = row.aiKey || engine.normalizeMerchant(stripHandle(row.description));
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p.patch ? { key, label: p.label, patch: p.patch } : { key, label: p.label });
  }
  return out;
}

/** The answers to label with: the preset ones, then the ones the person gave (a person's own answer for the same merchant wins). */
export function withPresetAnswers(rows, engine, answers) {
  const given = answers || [];
  return [...presetAnswers(rows, engine).filter((a) => !given.some((g) => g.key === a.key)), ...given];
}
