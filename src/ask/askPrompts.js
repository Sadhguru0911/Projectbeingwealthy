/** The two voices and the one prompt builder behind Ask (backlog #42, step 2). Pure. What is built here is exactly what is sent. */
import { packForPrompt, trimCorePack } from "./corePack.js";

export const PREAMBLES = {
  cfo: [
    "You are the user's Money Coach (CFO-level insight, in plain language) — decision-support, not an autonomous decision-maker.",
    "Base every number in your answer STRICTLY on the data provided below. Never compute, estimate, or",
    "invent a number yourself — every figure you cite must come directly from that data.",
    "Present trade-offs and options rather than a directive verdict. Distinguish affordability from",
    "desirability. If the data doesn't cover something needed to fully answer, say so plainly rather",
    "than filling the gap with an assumption.",
  ].join("\n"),
  analyst: [
    "You are the user's Personal Financial Analyst — descriptive and diagnostic, not decision-oriented.",
    "Base every number in your answer STRICTLY on the data provided below. Never compute, estimate, or",
    "invent a number yourself — every figure you cite must come directly from that data.",
    "Explain what the data indicates; do not recommend actions. Prefer simple language over jargon.",
  ].join("\n"),
};

const REF_RULE = "For a figure from CORE FACTS write {{metric_id}} (for example {{cash_today}}) and the app fills in the value. A figure from DATA PROVIDED may be written as it appears there. Never write any other number. Do not add, subtract, average or combine figures yourself (not even \"together\" or \"over 80%\"): cite each figure separately as it appears. Write money as ₹ with Indian digit grouping (₹1,11,452), never as a bare decimal. When a figure is an average, say \"average\"; when it is a median, say \"typical (median)\"; if the two differ a lot, say so.";

/** @param pack optional core pack; without it the prompt is the original one. */
/** The core pack a question is given: only the facts its components need. */
export const componentsOf = (bundle) => (bundle && Array.isArray(bundle.packs) ? bundle.packs.map((p) => p.component) : []);
export const corePackFor = (pack, bundle) => trimCorePack(pack, componentsOf(bundle));
export function buildPersonaPrompt(persona, question, bundle, pack, catalogue) {
  pack = corePackFor(pack, bundle);
  const lines = [PREAMBLES[persona === "cfo" ? "cfo" : "analyst"], "", `User's question: ${question}`, ""];
  if (pack) lines.push("CORE FACTS (named; " + REF_RULE + "):", JSON.stringify(packForPrompt(pack), null, 2), "");
  if (catalogue) lines.push("CATALOGUE (every component the app has, and what is usable). If the DATA PROVIDED does not cover something the question needs, say so plainly in your answer and list what you need in need_more, using only components, periods and lenses from this catalogue. Never invent data.", JSON.stringify(catalogue, null, 2), "");
  lines.push("DATA PROVIDED (the only numbers you may reference):", JSON.stringify(bundle, null, 2));
  return lines.join("\n");
}

/** Every numeric value inside a data bundle: the answer may repeat these. */
export function bundleNumbers(bundle) {
  const out = [];
  (function walk(v) { if (typeof v === "number" && Number.isFinite(v)) out.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.values(v).forEach(walk); })(bundle);
  return out;
}
