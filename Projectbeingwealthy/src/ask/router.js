/**
 * Ask router (backlog #42, step 2). Pure: no network, no React.
 * Decides, for a free-text question, WHICH of the ten existing question kinds it is (and so which data bundle to build) and WHICH voice
 * answers it: Explain (what happened, the Analyst prompt) or Decide (what to do, the Money Coach prompt).
 * Local rules first (instant, nothing leaves the device). Only when they cannot tell does a small AI step run, and it is given the question,
 * today's date and the category NAMES only - never an amount, merchant or balance from the person's data.
 */
export const INTENTS = {
  "monthly-summary": { persona: "analyst", label: "How you did this month" },
  "expenses-increased": { persona: "analyst", label: "Why spending went up" },
  "spending-more": { persona: "analyst", label: "Where you are spending more" },
  "savings-rate-fell": { persona: "analyst", label: "Why your savings rate fell" },
  "cash-flow-changed": { persona: "analyst", label: "How your cash flow changed" },
  "category-spend": { persona: "analyst", label: "Where money goes in one category" },
  "financial-leaks": { persona: "analyst", label: "Your biggest leaks" },
  "investing-consistency": { persona: "analyst", label: "How steadily you invest" },
  "afford-amount": { persona: "cfo", label: "Whether you can afford an amount" },
  "goal-tracking": { persona: "cfo", label: "How your goal is tracking" },
};

const MULT = { k: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7, crores: 1e7 };

/** An amount the person typed: "₹50,000", "50k", "2 lakh". A bare small number is not taken as money. */
export function parseAmount(q) {
  const re = /(₹|rs\.?\s?)?(\d[\d,]*(?:\.\d+)?)\s?(crores?|cr|lakhs?|l|k)?\b/gi;
  let m;
  while ((m = re.exec(String(q)))) {
    const n = parseFloat(m[2].replace(/,/g, "")) * (m[3] ? MULT[m[3].toLowerCase()] : 1);
    if (Number.isFinite(n) && (m[1] || m[3] || n >= 1000) && !/^(19|20)\d\d$/.test(m[2])) return n;
  }
  return null;
}

function categoryIn(q, categories) {
  const s = String(q).toLowerCase();
  const hit = (categories || []).filter((c) => c && s.includes(String(c).toLowerCase())).sort((a, b) => b.length - a.length)[0];
  return hit || null;
}

/** Rules that can be sure. Returns null when they cannot. */
export function routeLocal(question, categories) {
  const q = String(question || "").toLowerCase().trim();
  if (!q) return null;
  const ret = (intent, extra) => ({ intent, persona: INTENTS[intent].persona, source: "rules", params: {}, ...(extra || {}) });
  if (/\bafford\b|can i (spend|buy|pay)|should i (buy|spend|take|get|pay)|worth (it|buying)/.test(q)) return ret("afford-amount", { params: { amount: parseAmount(q) } });
  if (/\bgoals?\b/.test(q)) return ret("goal-tracking");
  const cat = categoryIn(q, categories);
  if (cat) return ret("category-spend", { params: { category: cat } });
  if (/leak|wast|unnecessary|cut back|subscriptions?/.test(q)) return ret("financial-leaks");
  if (/invest|sip\b|mutual fund/.test(q)) return ret("investing-consistency");
  if (/saving/.test(q) && /(rate|fell|drop|lower|less|down)/.test(q)) return ret("savings-rate-fell");
  if (/cash ?flow/.test(q)) return ret("cash-flow-changed");
  if (/where.*(spending|spent).*more|spending more/.test(q)) return ret("spending-more");
  if (/(expenses?|spending|spent)/.test(q) && /(increase|rose|risen|up\b|higher|jump|why)/.test(q)) return ret("expenses-increased");
  if (/how did i do|summary|this month|how am i doing/.test(q)) return ret("monthly-summary");
  return null;
}

const ROUTE_SCHEMA = {
  type: "OBJECT",
  properties: {
    intent: { type: "STRING", enum: [...Object.keys(INTENTS), "none"] },
    category: { type: "STRING", nullable: true },
    amount: { type: "NUMBER", nullable: true },
  },
  required: ["intent"],
};
export { ROUTE_SCHEMA };

/** The whole of what the classifier is sent. Shown to the person as it is. */
export function routePrompt(question, categories, today) {
  return [
    "Sort a question about personal money into one of these kinds. Answer 'none' if it fits none of them.",
    ...Object.entries(INTENTS).map(([id, v]) => `- ${id}: ${v.label}`),
    "For category-spend, set category to exactly one of the category names below. For afford-amount, set amount to the rupee amount the person wrote, else null.",
    "Category names: " + (categories || []).join(", "),
    "Today: " + today,
    "Question: " + question,
  ].join("\n");
}

/** Accept only an answer that is one of our kinds, with a category from our list. */
export function readRoute(obj, categories) {
  if (!obj || typeof obj !== "object" || !INTENTS[obj.intent]) return null;
  const intent = obj.intent, params = {};
  if (intent === "category-spend") {
    const c = (categories || []).find((x) => String(x).toLowerCase() === String(obj.category || "").toLowerCase());
    if (!c) return null; params.category = c;
  }
  if (intent === "afford-amount") params.amount = typeof obj.amount === "number" && obj.amount > 0 ? obj.amount : null;
  return { intent, persona: INTENTS[intent].persona, source: "ai", params };
}

export const OUT_OF_SCOPE = "I can answer questions about how you did this month, where spending went up, where it goes in a category, your savings rate, cash flow, leaks, how steadily you invest, whether you can afford an amount, and how a goal is tracking. Try one of those, or pick one from the prompt list.";

/**
 * @param opts.categories category names; opts.classify async (prompt, schema) => parsed JSON (the AI step), may be absent (no key);
 * opts.forcedPersona "analyst" | "cfo" when the person chose Explain or Decide themselves.
 * @returns {{intent:string|null, persona:string, source:string, params:Object, sent?:string}}
 */
export async function resolveRoute(question, opts) {
  const o = opts || {};
  let r = routeLocal(question, o.categories);
  if (!r && o.classify) {
    const prompt = routePrompt(question, o.categories, o.today || "");
    try { r = readRoute(await o.classify(prompt, ROUTE_SCHEMA), o.categories); if (r) r.sent = prompt; } catch (e) { r = null; }
  }
  if (!r) return { intent: null, persona: o.forcedPersona || "analyst", source: "none", params: {} };
  if (r.intent === "afford-amount" && !r.params.amount) return { ...r, needsAmount: true, persona: o.forcedPersona || r.persona };
  return { ...r, persona: o.forcedPersona || r.persona };
}
