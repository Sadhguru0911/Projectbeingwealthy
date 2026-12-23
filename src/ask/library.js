/** Question library for Ask by components (backlog #176 step 6). Pure. Each question is a ready cell: component + lens (+ optional slots the person fills).
 *  A picked question needs no placing call. Instant or AI follows from the lens, and a question the data cannot answer is shown greyed with the reason. */
import { validatePlan } from "./plan.js";
import { formatINR } from "./numberCheck.js";

export const QUESTIONS = [
  { id: "cash1", component: "cash", lens: "what_is_it", text: "Where is my cash right now?" },
  { id: "cash2", component: "cash", lens: "compare", text: "Is my cash enough for a normal month?" },
  { id: "fc1", component: "forecast", lens: "what_is_it", text: "When is my cash lowest in the next 90 days?" },
  { id: "fc2", component: "forecast", lens: "next_due", text: "What big bills land in the next 30 days?", period: "next_30_days" },
  { id: "fc3", component: "forecast", lens: "why_changed", text: "Why does my cash dip in the next 90 days?" },
  { id: "sp1", component: "spending", lens: "total", text: "How much did I spend [period]?", slots: ["period"], period: "this_month" },
  { id: "sp2", component: "spending", lens: "biggest_items", text: "What is my biggest category [period]?", slots: ["period"], period: "last_3_months" },
  { id: "sp3", component: "spending", lens: "trend", text: "How has [category] trended [period]?", slots: ["category", "period"], period: "last_6_months" },
  { id: "sp4", component: "spending", lens: "biggest_items", text: "Which merchants drive [category]?", slots: ["category"], period: "last_3_months" },
  { id: "sp5", component: "spending", lens: "compare", text: "How does this month compare with normal?", period: "last_3_months" },
  { id: "sp6", component: "spending", lens: "unusual", text: "What is unusual in my spending this month?", period: "this_month" },
  { id: "sp7", component: "spending", lens: "why_changed", text: "Why did [category] change?", slots: ["category"], period: "last_3_months" },
  { id: "sp8", component: "spending", lens: "what_if", text: "Where could I cut spending?", period: "last_3_months", voice: "decide" },
  { id: "in1", component: "income", lens: "total", text: "How much came in [period]?", slots: ["period"], period: "this_month" },
  { id: "in2", component: "income", lens: "trend", text: "Is my income steady?", period: "last_6_months" },
  { id: "in3", component: "income", lens: "why_changed", text: "Why did my income change?", period: "last_3_months" },
  { id: "sv1", component: "savings", lens: "what_is_it", text: "What is my savings rate?", period: "last_3_months" },
  { id: "sv2", component: "savings", lens: "trend", text: "How much is left each month?", period: "last_6_months" },
  { id: "sv3", component: "savings", lens: "why_changed", text: "Why did my savings change?", period: "last_3_months" },
  { id: "bl1", component: "bills", lens: "what_is_it", text: "What do I pay every month in total?" },
  { id: "bl2", component: "bills", lens: "next_due", text: "What is due next?" },
  { id: "bl3", component: "bills", lens: "unusual", text: "Which repeating items might I have forgotten?" },
  { id: "ch1", component: "channels", lens: "total", text: "How did my money move [period]?", slots: ["period"], period: "last_3_months" },
  { id: "ac1", component: "accounts", lens: "what_is_it", text: "What did each account do [period]?", slots: ["period"], period: "last_3_months" },
  { id: "db1", component: "debt", lens: "what_is_it", text: "What do I owe on cards and loans?" },
  { id: "db2", component: "debt", lens: "next_due", text: "When is my next EMI?" },
  { id: "iv1", component: "invest", lens: "what_is_it", text: "What do I hold in investments?" },
  { id: "iv2", component: "invest", lens: "trend", text: "Am I investing every month?" },
  { id: "nw1", component: "networth", lens: "what_is_it", text: "What is my net worth?" },
  { id: "nw2", component: "networth", lens: "why_changed", text: "What moved my net worth?" },
  { id: "gl1", component: "goals", lens: "what_is_it", text: "How are my goals set?" },
  { id: "gl2", component: "goals", lens: "should_i", text: "Am I on track for my goal?", voice: "decide" },
  { id: "am1", component: "cash", lens: "can_i_afford", text: "Can I afford [amount] now?", slots: ["amount"], voice: "decide", with: [{ component: "forecast", lens: "what_is_it" }] },
  { id: "am2", component: "invest", lens: "what_if", text: "What if I invest [amount] more every month?", slots: ["amount"], voice: "decide", with: [{ component: "savings", lens: "what_is_it", period: "last_3_months" }] },
  { id: "am3", component: "spending", lens: "what_if", text: "What if I cut spending by [amount] a month?", slots: ["amount"], period: "last_3_months", voice: "decide", with: [{ component: "savings", lens: "what_is_it", period: "last_3_months" }] },
  { id: "pj1", component: "projection", lens: "what_is_it", text: "Will my money last?" },
  { id: "pj2", component: "projection", lens: "trend", text: "What will my money look like over the years?" },
  { id: "pj3", component: "projection", lens: "what_if", text: "What if my returns are lower than I assume?", voice: "decide" },
  { id: "pr1", component: "profile", lens: "what_is_it", text: "What does the app not know about me yet?" },
];

const PHRASE = { this_month: "this month", last_month: "last month", this_fy: "this financial year", last_fy: "last financial year", since_start: "since the first statement", next_30_days: "in the next 30 days", next_90_days: "in the next 90 days" };
export const periodPhrase = (id) => PHRASE[id] || (/^last_(\d+)_months$/.test(id) ? "over the last " + id.split("_")[1] + " months" : "in this period");
const kindOfLens = (cat, lens) => { const l = cat.lenses.find((x) => x.id === lens); return l ? l.kind : "ai"; };

/** The question with its slots filled by `picks` ({category, period} as the labels/ids chosen). Unfilled slots stay as [slot]. */
export function fillQuestion(q, picks, cat) {
  const p = picks || {};
  let t = q.text;
  if (q.slots && q.slots.includes("category") && p.category) t = t.replace("[category]", p.category);
  if (q.slots && q.slots.includes("amount") && p.amount > 0) t = t.replace("[amount]", formatINR(Number(p.amount)));
  if (q.slots && q.slots.includes("period")) { t = t.replace("[period]", periodPhrase(p.period || q.period)); }
  return t;
}

/** The cell for a question, checked against the catalogue the same way a placed question is. Null when it cannot be used. */
export function cellOf(q, picks, cat) {
  const p = picks || {};
  const raw = { component: q.component, lens: q.lens, period: p.period || q.period };
  if (q.slots && q.slots.includes("category")) { if (!p.category) return null; raw.category = p.category; }
  if (q.slots && q.slots.includes("amount") && !(Number(p.amount) > 0)) return null;
  const v = validatePlan({ cells: [raw, ...(q.with || [])], voice: q.voice || "explain" }, cat);
  const first = v.cells.find((c) => c.component === q.component);
  return first ? { cell: first, cells: v.cells, voice: v.voice, unavailable: null } : { cell: null, cells: [], voice: v.voice, unavailable: v.unavailable[0] || null };
}

/** { usable, reason, kind } for the list: kind is "instant" or "ai"; reason explains a greyed question. */
export function questionStatus(q, cat) {
  const comp = cat.components.find((c) => c.id === q.component);
  const kind = q.voice === "decide" ? "ai" : kindOfLens(cat, q.lens);
  if (!comp) return { usable: false, reason: "unknown component", kind };
  if (comp.status === "empty" || comp.status === "not_built") return { usable: false, reason: (comp.label + ": " + (comp.why || "not available")) + (comp.how_to_add ? ". " + comp.how_to_add : ""), kind };
  if (q.period && q.period.startsWith("next_") && !cat.periods.find((x) => x.id === q.period && x.available)) return { usable: false, reason: "needs more history for the forecast", kind };
  return { usable: true, reason: null, kind };
}

export const questionsFor = (component) => QUESTIONS.filter((q) => q.component === component);

/** What is happening in the person's data, as a few plain signals. `build(component, periodId)` returns a pack (the app passes buildPackFor with its facts). Nothing leaves the device. */
export function signalsOf(f, build) {
  const out = [], safe = (c, p) => { try { return build(c, p); } catch (e) { return null; } };
  const sp = safe("spending", "last_3_months"), inc = safe("income", "last_3_months"), fc = safe("forecast", "next_90_days"), bl = safe("bills", null);
  if (sp && sp.data && sp.data.latest_vs_average_pct >= 20) out.push({ id: "spend_up", boosts: ["sp5", "sp6", "sp7", "sp2"], reason: "Spending is up " + Math.round(sp.data.latest_vs_average_pct) + "% on your usual" });
  if (inc && inc.data && inc.data.latest_vs_average_pct <= -15) out.push({ id: "income_down", boosts: ["in3", "in2"], reason: "Income is down " + Math.round(-inc.data.latest_vs_average_pct) + "% on your usual" });
  if (fc && fc.data && fc.data.lowest_point && fc.data.lowest_point.balance < Math.max(f.cushion || 0, 0)) out.push({ id: "cash_tight", boosts: ["fc1", "fc3", "cash2"], reason: "Your forecast dips below your cushion" });
  if (bl && bl.data && (bl.data.items || []).some((i) => i.next_expected && i.next_expected <= addDays(f.asOf, 7))) out.push({ id: "bill_due", boosts: ["bl2"], reason: "Something is due in the next 7 days" });
  return out;
}
function addDays(iso, n) { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

/** Questions ordered: usable first, then ones a signal points at (with the reason), then Instant before AI, then the library's own order. */
export function rankQuestions(qs, cat, signals) {
  const sig = signals || [];
  return qs.map((q, i) => { const st = questionStatus(q, cat), s = sig.filter((x) => x.boosts.includes(q.id)); return { q, i, usable: st.usable, kind: st.kind, score: s.length, reason: s.length ? s[0].reason : null }; })
    .sort((a, b) => (b.usable - a.usable) || (b.score - a.score) || ((a.kind === "instant" ? 0 : 1) - (b.kind === "instant" ? 0 : 1)) || (a.i - b.i))
    .map((x) => ({ q: x.q, reason: x.reason }));
}
