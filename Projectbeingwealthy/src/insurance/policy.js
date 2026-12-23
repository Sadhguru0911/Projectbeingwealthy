/** Policy reader (#247). Pure: no React, no storage, no network.
 *  Turns what Gemini returned for one policy document into a policy the person can review. Nothing is guessed:
 *  a value that is not the right kind (date, money) is dropped, a number printed in full is masked. A value that comes with no quote is KEPT but marked unquoted (22 Oct: the reader had returned bare values and
 *  every one was silently dropped); a money or number whose digits are not in its quote is kept and marked, so a sum the reader worked out itself shows up as unchecked.
 *  Every kept field remembers its quote, page, source document and whether it was read or entered. */
export { POLICY_PROMPT } from "./policyPrompt.js";

/** Phase 1 single fields, in the order they are shown. [key, label, kind, path in Gemini's answer] */
export const POLICY_FIELDS = [
  ["insurer", "Insurer", "text", ["identity", "insurer"]],
  ["product", "Product", "text", ["identity", "product_name"]],
  ["plan", "Plan or variant", "text", ["identity", "variant_or_plan"]],
  ["policyNumber", "Policy number", "policyNumber", ["identity", "policy_number"]],
  ["group", "Group", "group", ["identity", "insurance_group"]],
  ["type", "Type", "type", ["identity", "insurance_type"]],
  ["statusPrinted", "Status as printed", "text", ["identity", "status_as_printed"]],
  ["sumInsured", "Sum assured or insured", "money", ["cover", "sum_assured_or_insured"]],
  ["totalCover", "Total cover printed", "money", ["cover", "total_cover_printed"]],
  ["structure", "Structure", "text", ["cover", "structure"]],
  ["deductible", "Deductible", "money", ["cover", "deductible"]],
  ["coPayPercent", "Co-payment %", "number", ["cover", "co_payment_percent"]],
  ["roomRent", "Room-rent limit", "text", ["cover", "room_rent_limit"]],
  ["basePremium", "Base premium", "money", ["premium", "base_premium"]],
  ["tax", "Tax on premium", "money", ["premium", "tax_total"]],
  ["totalPremium", "Total premium", "money", ["premium", "total_premium"]],
  ["frequency", "Payment frequency", "text", ["premium", "payment_frequency_as_printed"]],
  ["dueMonthOrDay", "Due month or day", "text", ["premium", "premium_due_month_or_day"]],
  ["nextDue", "Next due date", "date", ["premium", "next_due_date"]],
  ["payingTerm", "Premium paying term", "duration", ["premium", "premium_paying_term"]],
  ["grace", "Grace period", "duration", ["premium", "grace_period"]],
  ["lastPremiumDue", "Last premium due date", "date", ["premium", "last_premium_due_date"]],
  ["paymentMethod", "Payment method as printed", "text", ["premium", "payment_method_as_printed"]],
  ["start", "Start date", "date", ["term", "start_date"]],
  ["policyTerm", "Policy term", "duration", ["term", "policy_term"]],
  ["endOrRenewal", "End or renewal date", "date", ["term", "end_date_or_renewal_date"]],
  ["maturity", "Maturity date", "date", ["term", "maturity_date"]],
  ["renewable", "Renewable", "text", ["term", "renewable"]],
  ["lockIn", "Lock-in", "duration", ["term", "lock_in"]],
];
/** Lists, shown under the single fields. [key, label, path] */
export const POLICY_LISTS = [
  ["people", "People named", ["people"]],
  ["riders", "Riders and add-ons", ["cover", "riders_and_add_ons"]],
  ["layers", "Cover layers", ["cover", "cover_layers"]],
  ["waiting", "Waiting periods", ["cover", "waiting_periods"]],
  ["bonus", "Bonus or additions", ["cover", "bonus_or_cumulative_additions"]],
  ["inclusions", "What it covers", ["cover", "inclusions"], 60],
  ["exclusions", "What it does not cover", ["cover", "exclusions"], 80],
  ["limits", "Other limits", ["cover", "other_limits"]],
  ["payouts", "Payouts", ["benefits_that_pay_out", "payout_schedule"]],
];

export const EXCLUSION_KINDS = ["waiting_period", "permanent", "conditional", "other"];
export const EXCLUSION_LABELS = { waiting_period: "Not covered until a waiting period has passed", permanent: "Not covered", conditional: "Covered only on a condition", other: "Other exclusions" };
const GROUPS = ["life", "health", "general"];
const TYPES = ["term", "whole_life", "endowment", "money_back", "ulip", "annuity_or_pension", "individual_health", "family_floater", "top_up", "critical_illness", "motor_car", "motor_two_wheeler", "home", "travel", "personal_accident", "other"];
export const TYPE_LABELS = { term: "Term", whole_life: "Whole life", endowment: "Endowment", money_back: "Money-back", ulip: "ULIP", annuity_or_pension: "Annuity or pension", individual_health: "Individual health", family_floater: "Family floater", top_up: "Top-up", critical_illness: "Critical illness", motor_car: "Motor (car)", motor_two_wheeler: "Motor (two-wheeler)", home: "Home", travel: "Travel", personal_accident: "Personal accident", other: "Other" };
export const GROUP_LABELS = { life: "Life", health: "Health", general: "General" };

const get = (o, path) => path.reduce((x, k) => (x && typeof x === "object" ? x[k] : undefined), o);

/** A safety net, not the main control (the prompt asks for last 4 only): a run of 10 or more digits, or a letters-and-digits code of 8 or more characters, keeps only its last 4.
 *  Dates and rupee amounts are left alone. */
export function maskLongNumbers(s) {
  return String(s).replace(/\d{10,}|\b(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{8,}\b/g, (t) => "XXXX" + t.slice(-4));
}
const maskQuote = (q) => (typeof q === "string" ? maskLongNumbers(q).slice(0, 300) : "");
const isIso = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const toNumber = (v) => { if (typeof v === "number" && Number.isFinite(v)) return v; if (typeof v === "string" && /^[\d,]+(\.\d+)?$/.test(v.trim())) return Number(v.replace(/,/g, "")); return null; };

/** One value of the given kind, or null (the value is not the right kind: dropped, not repaired). */
export function cleanValue(kind, v) {
  if (v === null || v === undefined || v === "") return null;
  if (kind === "date") return isIso(v) ? v : null;
  if (kind === "money" || kind === "number") return toNumber(v);
  if (kind === "group") return GROUPS.includes(v) ? v : null;
  if (kind === "type") return TYPES.includes(v) ? v : null;
  if (kind === "policyNumber") { const s = String(v).trim(); return s ? s.slice(0, 40) : null; }
  if (kind === "last4") { const s = String(v).replace(/[^A-Za-z0-9]/g, ""); return s ? s.slice(-4) : null; }
  if (kind === "duration") {
    if (typeof v === "string") return v.trim() ? { value: v.trim().slice(0, 40), unit: null } : null;
    if (typeof v === "object") { const n = toNumber(v.value); const val = n !== null ? n : (typeof v.value === "string" && v.value.trim() ? v.value.trim().slice(0, 40) : null); return val === null ? null : { value: val, unit: typeof v.unit === "string" ? v.unit : null }; }
    if (typeof v === "number") return { value: v, unit: null };
    return null;
  }
  return typeof v === "string" ? v.trim().slice(0, 200) : (typeof v === "number" ? String(v) : null);
}

/** Duration fields come back as {value, unit} inside the {value, quote, page} wrapper, or flat; accept both. */
function unwrapField(kind, raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return { value: cleanValue(kind, raw), quote: "", page: null };
  if ("quote" in raw || "page" in raw) {
    const inner = kind === "duration" && raw.value && typeof raw.value === "object" ? raw.value : (kind === "duration" && "unit" in raw ? { value: raw.value, unit: raw.unit } : raw.value);
    return { value: cleanValue(kind, inner), quote: raw.quote, page: raw.page };
  }
  if (kind === "duration") return { value: cleanValue(kind, raw), quote: raw.quote, page: raw.page };
  return { value: cleanValue(kind, raw.value), quote: raw.quote, page: raw.page };
}

/** Role words (as printed) → fixed role. Anything else stays as printed. */
export function roleOf(roleAsPrinted) {
  const t = String(roleAsPrinted || "").toLowerCase();
  if (/applicant|proposer|policy ?holder|policy owner|^self$|^owner/.test(t)) return "policyholder";
  if (/life assured|insured|member|assured/.test(t)) return "insured";
  if (/nominee/.test(t)) return "nominee";
  if (/appointee/.test(t)) return "appointee";
  return "other";
}
/** Relation words → the household groups (me / partner / children / parents / other). Unplaceable stays 'other', never guessed. */
export function relationGroup(relation) {
  const t = String(relation || "").toLowerCase().trim();
  if (!t) return null;
  if (/^(self|myself|proposer|policy ?holder|applicant)$/.test(t)) return "me";
  if (/spouse|wife|husband|partner/.test(t)) return "partner";
  if (/\b(son|daughter|child|children|kid)\b/.test(t)) return "children";
  if (/father|mother|parent|dad|mom|mum/.test(t)) return "parents";
  return "other";
}

/** A list item is kept when it has a quote, or (22 Oct) when it at least has a name or label: it is then marked unquoted. */
function cleanList(raw, cap) {
  if (!Array.isArray(raw)) return [];
  const named = (x) => (typeof x.name === "string" && x.name.trim()) || (typeof x.label === "string" && x.label.trim());
  return raw.filter((x) => x && typeof x === "object" && ((typeof x.quote === "string" && x.quote.trim()) || named(x))).slice(0, cap || 30).map((x) => {
    const o = {}, hasQuote = typeof x.quote === "string" && x.quote.trim();
    Object.keys(x).forEach((k) => { const v = x[k]; if (k === "quote") o.quote = maskQuote(v); else if (v === null || v === undefined) return; else if (typeof v === "string") o[k] = maskLongNumbers(v).slice(0, 200); else if (typeof v === "number" || typeof v === "boolean") o[k] = v; });
    if (!hasQuote) { o.quote = ""; o.unquoted = true; }
    return o;
  });
}

const NA_RE = /^(not applicable|n\/?a|nil|none|not available)$/i;
/** Text the document prints in place of a real name or relation (ZZZ, XXXX, NA, test): shown as printed, never saved as a person. */
export const looksPlaceholder = (s) => typeof s === "string" && (/^\s*([a-z])\1+\s*$/i.test(s) || /^\s*(n\/?a|nil|none|test|dummy|abc|xyz|not (applicable|available))\s*$/i.test(s));
const numbersIn = (s) => (String(s).match(/\d[\d,]*(\.\d+)?/g) || []).map((t) => Number(t.replace(/,/g, "")));

/** Gemini's answer → { fields, lists, checks, ... }. Dropped: any value with no quote, any value of the wrong kind. */
export function readPolicy(answer, doc) {
  const a = answer && typeof answer === "object" ? answer : {};
  const fields = {};
  const dropped = [], unquoted = [], numberNotInQuote = [];
  POLICY_FIELDS.forEach(([key, label, kind, path]) => {
    const rawField = get(a, path), classified = kind === "group" || kind === "type"; // the reader sorts the policy into a fixed list; no printed words are needed, and the person sees it before saving
    let f = unwrapField(kind, rawField);
    // "Not applicable", "NA", "Nil" printed in place of an amount or a date is a printed answer, not a missing one.
    const rawVal = rawField && typeof rawField === "object" && !Array.isArray(rawField) ? rawField.value : rawField;
    const na = !classified && typeof rawVal === "string" && NA_RE.test(rawVal.trim());
    if (na) f = { value: rawVal.trim(), quote: rawField && typeof rawField === "object" ? rawField.quote : "", page: rawField && typeof rawField === "object" ? rawField.page : null };
    if (!f || f.value === null) { if (rawVal !== null && rawVal !== undefined && rawVal !== "" && !(typeof rawVal === "object")) dropped.push(label); return; } // a value was given but is not the right kind (a date not in YYYY-MM-DD, words where a number belongs)
    // The policy number is kept in full (the person asked for it; the screens hide it behind an eye). Every other quote is masked.
    const quote = key === "policyNumber" ? String(f.quote || "").slice(0, 300) : maskQuote(f.quote);
    const isUnquoted = !quote.trim() && !classified;
    if (isUnquoted) unquoted.push(label);
    const mismatch = !na && !isUnquoted && (kind === "money" || kind === "number") && typeof f.value === "number" && !numbersIn(quote).some((x) => Math.abs(x - f.value) < 0.005);
    if (mismatch) numberNotInQuote.push(label);
    fields[key] = { value: f.value, quote, page: typeof f.page === "number" ? f.page : null, source: "read", doc: doc || null, ...(classified && !quote.trim() ? { classified: true } : {}), ...(isUnquoted ? { unquoted: true } : {}), ...(mismatch ? { quoteMismatch: true } : {}), ...(na ? { na: true } : {}) };
  });
  if (!fields.policyNumber) { // an older answer that gave only the last 4
    const old = unwrapField("last4", get(a, ["identity", "policy_number_last4"]));
    if (old && old.value && typeof old.quote === "string" && old.quote.trim()) fields.policyNumberLast4 = { value: old.value, quote: maskQuote(old.quote), page: typeof old.page === "number" ? old.page : null, source: "read", doc: doc || null };
  }
  const lists = {};
  POLICY_LISTS.forEach(([key, , path, cap]) => {
    let items = cleanList(get(a, path), cap);
    if (key === "people") items = items.map((p) => ({ ...p, role: roleOf(p.role_as_printed), relationGroup: relationGroup(p.relation_as_printed), ...(looksPlaceholder(p.name) || looksPlaceholder(p.relation_as_printed) ? { placeholder: true } : {}) }));
    if (key === "exclusions") items = items.map((x) => ({ ...x, kind: EXCLUSION_KINDS.includes(x.kind) ? x.kind : "other" }));
    if (items.length) lists[key] = items;
  });
  const checks = [];
  const pt = fields.payingTerm && fields.payingTerm.value, lt = fields.policyTerm && fields.policyTerm.value;
  if (pt && lt && typeof pt.value === "number" && typeof lt.value === "number" && pt.unit === lt.unit && pt.value > lt.value) checks.push("The premium paying term (" + pt.value + ") is longer than the policy term (" + lt.value + "). Check both against the document.");
  if (fields.start && fields.endOrRenewal && fields.start.value > fields.endOrRenewal.value) checks.push("The start date is after the end date. Check both against the document.");
  (Array.isArray(a.contradictions) ? a.contradictions : []).slice(0, 10).forEach((c) => { if (c && c.what) checks.push("The document disagrees with itself: " + maskLongNumbers(String(c.what)).slice(0, 160)); });
  const docType = typeof a.document_type === "string" ? a.document_type : "unclear";
  return { fields, lists, checks, dropped, unquoted, numberNotInQuote, documentType: docType, schedulePages: Array.isArray(a.pages_with_policy_schedule) ? a.pages_with_policy_schedule.filter((n) => typeof n === "number") : [] };
}

/** The policy as saved on its account: only what the person kept. Entered values are marked entered. */
export function buildPolicy(reading, edits, doc) {
  const fields = {};
  Object.keys(reading.fields).forEach((k) => {
    if (edits && edits.removed && edits.removed[k]) return;
    fields[k] = reading.fields[k];
  });
  if (edits && edits.values) Object.keys(edits.values).forEach((k) => { const v = edits.values[k]; if (v === "" || v === null || v === undefined) return; fields[k] = { value: v, quote: "", page: null, source: "entered", doc: doc || null }; });
  return { fields, lists: reading.lists || {}, checks: reading.checks || [], docs: doc ? [doc] : [], savedAt: doc && doc.at };
}

/** The summary of protection, as plain facts (no verdicts): what the policy says it covers, for how much, for how long, and what it counts and lists as not covered.
 *  Built only from what was read and kept; a line is left out when its facts are not there. */
export function protectionSummary(policy) {
  const f = (policy && policy.fields) || {}, L = (policy && policy.lists) || {}, out = [];
  const val = (k, kind) => (f[k] ? fmtValue(kind, f[k].value) : null);
  const si = val("sumInsured", "money"), tc = val("totalCover", "money");
  if (si) out.push("Sum insured " + si + (f.totalCover && !f.totalCover.quoteMismatch && !f.totalCover.unquoted && tc ? "; total cover printed " + tc : "") + ".");
  if (L.bonus && L.bonus.length) out.push("Bonus or additions: " + L.bonus.map((b) => listLine("bonus", b)).join("; ") + ".");
  if (f.start && f.endOrRenewal) out.push("Valid " + fmtDate(f.start.value) + " to " + fmtDate(f.endOrRenewal.value) + ".");
  if (f.totalPremium) out.push("Premium " + val("totalPremium", "money") + (f.frequency ? ", " + String(f.frequency.value).toLowerCase() : "") + ".");
  if (f.deductible) out.push("Deductible: " + val("deductible", "money") + ".");
  if (f.coPayPercent) out.push("Co-payment: " + (typeof f.coPayPercent.value === "number" ? f.coPayPercent.value + "%" : f.coPayPercent.value) + ".");
  if (L.inclusions && L.inclusions.length) {
    const inc = L.inclusions, withLimit = inc.filter((x) => limitText(x)).length;
    out.push(inc.length + (inc.length === 1 ? " item is" : " items are") + " listed as covered, " + withLimit + " with a sub-limit.");
  }
  if (L.waiting && L.waiting.length) out.push(L.waiting.length + (L.waiting.length === 1 ? " waiting period is" : " waiting periods are") + " listed.");
  if (L.exclusions && L.exclusions.length) {
    const by = {}; L.exclusions.forEach((x) => { by[x.kind] = (by[x.kind] || 0) + 1; });
    out.push(L.exclusions.length + (L.exclusions.length === 1 ? " exclusion is" : " exclusions are") + " listed (" + EXCLUSION_KINDS.filter((k) => by[k]).map((k) => by[k] + " " + EXCLUSION_LABELS[k].toLowerCase()).join(", ") + ").");
  }
  return out;
}

/** Last 4 characters of the policy number, whichever way it was stored. */
export function last4Of(policy) {
  const f = (policy && policy.fields) || {};
  if (f.policyNumber && f.policyNumber.value) return String(f.policyNumber.value).replace(/[^A-Za-z0-9]/g, "").slice(-4);
  return f.policyNumberLast4 ? f.policyNumberLast4.value : "";
}
/** The number with all but the last 4 characters hidden. */
export function hiddenNumber(v) { const s = String(v || ""); return s.length <= 4 ? s : "\u2022".repeat(Math.min(s.length - 4, 12)) + s.slice(-4); }

export const fmtMoney = (n) => "\u20B9" + Number(n).toLocaleString("en-IN");
export function fmtDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return iso || "";
  const [y, m, d] = iso.split("-"); return Number(d) + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1] + " " + y;
}
const amt = (v) => (typeof v === "number" ? fmtMoney(v) : v);
/** The sub-limit of an included item in plain words: the printed words when there are any, else the printed numbers. */
export function limitText(it) {
  if (it.limit_as_printed) return it.limit_as_printed;
  const parts = [typeof it.limit_percent_of_sum_insured === "number" && "up to " + it.limit_percent_of_sum_insured + "% of the sum insured", typeof it.limit_max_amount === "number" && "maximum " + fmtMoney(it.limit_max_amount), it.limit_period];
  return parts.filter(Boolean).join(", ");
}
/** One readable line for an item of a list (people, riders, layers, waiting periods, bonus, limits, payouts). */
export function listLine(key, it, who) {
  const j = (a) => a.filter((x) => x !== undefined && x !== null && x !== false && x !== "").join(" \u00B7 ");
  // who = { name, relationLabel, age:{age,at} } looked up from the profile; a policy keeps no name, relation or age of its own
  if (key === "people" && it.placeholder && !who) return j([it.role_as_printed, "placeholder text is printed on the policy; not saved as a person"]);
  if (key === "people") return j([(who && who.name) || it.name, it.role_as_printed, who ? who.relationLabel : (it.relation_as_printed && it.relation_as_printed + (it.relation_to_as_printed ? " of " + it.relation_to_as_printed : "")), who && who.age ? "age " + who.age.age + " as of " + fmtDate(who.age.at) : (typeof it.age === "number" && "age " + it.age + (it.age_basis === "at_entry" ? " at entry" : it.age_basis === "on_document_date" ? " on the document date" : "")), typeof it.share_percent === "number" && it.share_percent + "% share"]);
  if (key === "riders") return j([it.name, it.opted === true ? "opted" : it.opted === false ? "not opted" : null, it.sum_or_benefit !== undefined && amt(it.sum_or_benefit), typeof it.premium === "number" && "premium " + fmtMoney(it.premium)]);
  if (key === "layers") return j([it.name, amt(it.amount)]);
  if (key === "waiting") return j([it.name, it.duration !== undefined && it.duration + (it.unit ? " " + it.unit : "")]);
  if (key === "bonus") return j([it.name, it.amount_or_percent !== undefined && amt(it.amount_or_percent), it.as_of_date && "as of " + fmtDate(it.as_of_date)]);
  if (key === "limits") return j([it.name, it.value !== undefined && amt(it.value)]);
  if (key === "inclusions") return j([it.name, it.covered === false && "not covered", limitText(it), it.waiting_period_as_printed && "waiting period: " + it.waiting_period_as_printed]);
  if (key === "exclusions") return j([it.name, it.detail && it.detail !== it.name && it.detail, it.duration !== undefined && it.duration !== "" && it.duration + (it.unit ? " " + it.unit : "")]);
  if (key === "payouts") return j([it.when_as_printed || (it.years_from_commencement !== undefined && "year " + it.years_from_commencement), it.kind, it.amount !== undefined && amt(it.amount), typeof it.percent_of_sum_assured === "number" && it.percent_of_sum_assured + "% of sum assured"]);
  return j(Object.keys(it).filter((k) => k !== "quote" && k !== "page").map((k) => it[k]));
}

export function accountFromPolicy(policy, id) {
  const insurer = policy.fields.insurer && policy.fields.insurer.value;
  const product = policy.fields.product && policy.fields.product.value;
  return { id, institution: insurer || "Insurance", nickname: product || insurer || "Insurance policy", type: "insurance", uploadHistory: [{ importedAt: policy.savedAt, fileName: policy.docs[0] && policy.docs[0].name, kind: "policy" }], policy };
}

export function fmtValue(kind, v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "string" && (kind === "money" || kind === "number" || kind === "date")) return v; // printed words such as "Not applicable"
  if (kind === "money") return fmtMoney(v);
  if (kind === "date") return fmtDate(v);
  if (kind === "type") return TYPE_LABELS[v] || v;
  if (kind === "group") return GROUP_LABELS[v] || v;
  if (kind === "duration") return typeof v === "object" ? v.value + (v.unit ? " " + v.unit : "") : String(v);
  if (kind === "number") return String(v);
  return String(v);
}
