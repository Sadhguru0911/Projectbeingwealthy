/**
 * Numbers by reference (backlog #42, step 1). Pure.
 * The model is told to write {{metric_id}} wherever it means a figure from the core pack; the app fills the value in (renderRefs).
 * Anything written as a literal number is checked against the pack (checkNumbers): it must be a value the pack holds, in any ordinary
 * rendering (₹6,41,792 / ₹6.42L / 642K), a date the pack holds, or a number the person themselves typed in their question.
 * Not checked: numbers written as words ("three"), and the sign of a number.
 */
const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatINR(n) { const a = Math.round(Math.abs(n)); return (n < 0 ? "−" : "") + "₹" + a.toLocaleString("en-IN"); }
export function formatDate(iso, asOf) {
  const y = iso.slice(0, 4), d = parseInt(iso.slice(8, 10), 10), m = MN[parseInt(iso.slice(5, 7), 10) - 1];
  return d + " " + m + (asOf && y !== asOf.slice(0, 4) ? " " + y : "");
}
export function formatMetric(m, asOf) {
  if (m.unit === "inr") return formatINR(m.value);
  if (m.unit === "date") return formatDate(m.value, asOf);
  if (m.unit === "pct") return Math.round(m.value) + "%";
  return String(m.value);
}

/** Replace {{id}} with the pack's value. Unknown ids are left visible and reported. */
export function renderRefs(text, pack) {
  const unknown = [];
  const out = String(text).replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (all, id) => {
    const m = pack.metrics[id.toLowerCase()];
    if (!m) { unknown.push(id); return all; }
    return formatMetric(m, pack.asOf);
  });
  return { text: out, unknown };
}

const MULT = { k: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7, crores: 1e7 };

function dateSets(pack) {
  const iso = new Set(), dm = new Set(), years = new Set([pack.asOf.slice(0, 4)]);
  const addIso = (v) => { if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) { iso.add(v); dm.add(parseInt(v.slice(8, 10), 10) + " " + MN[parseInt(v.slice(5, 7), 10) - 1]); years.add(v.slice(0, 4)); } };
  Object.values(pack.metrics).forEach((m) => { if (m.unit === "date") addIso(m.value); });
  if (pack.coverage) [pack.coverage.from, pack.coverage.to].forEach((k) => { if (typeof k === "string") { years.add(k.slice(0, 4)); } });
  return { iso, dm, years };
}

/** The literal numbers in `text` that are not dates already known to the pack. */
export function literalNumbers(text, pack) {
  const { iso, dm, years } = dateSets(pack);
  let t = String(text);
  t = t.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (all, d) => (iso.has(d) ? " " : all));
  t = t.replace(/\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?: (\d{4}))?\b/g, (all, d, m, y) => (dm.has(parseInt(d, 10) + " " + m) && (!y || years.has(y)) ? " " : all));
  t = t.replace(/^\s*\d+[.)]\s/gm, " ");
  const out = [];
  const re = /(?:−|-)?(?:₹|Rs\.?\s?)?(\d[\d,]*(?:\.\d+)?)\s?(crores?|cr|lakhs?|l|k)?\b(%?)/gi;
  let m;
  while ((m = re.exec(t))) {
    const digits = m[1].replace(/,/g, ""), dec = (digits.split(".")[1] || "").length;
    const suffix = m[2] ? m[2].toLowerCase() : "";
    if (/^\d{4}$/.test(digits) && years.has(digits) && !m[2] && !m[3]) continue;
    out.push({ raw: m[0].trim(), value: parseFloat(digits) * (MULT[suffix] || 1), tol: 0.5 * Math.pow(10, -dec) * (MULT[suffix] || 1), pct: !!m[3] });
  }
  return out;
}

/** @param extra numbers the person typed in their own question (allowed back). */
export function checkNumbers(text, pack, extra) {
  const allowed = Object.values(pack.metrics).filter((m) => typeof m.value === "number").map((m) => ({ v: Math.abs(m.value), pct: m.unit === "pct" }));
  (extra || []).forEach((n) => allowed.push({ v: Math.abs(n), pct: null }));
  const unknown = [];
  for (const lit of literalNumbers(text, pack)) {
    const hit = allowed.some((a) => (a.pct === null || a.pct === lit.pct) && Math.abs(a.v - lit.value) <= Math.max(lit.tol, 0.5));
    if (!hit) unknown.push(lit.raw);
  }
  return { ok: unknown.length === 0, unknown };
}

/** Numbers the person typed in a question, so the answer may repeat them ("can I afford ₹50,000?"). */
export function numbersIn(question) { return literalNumbers(question, { asOf: "0000-00-00", metrics: {}, coverage: null }).map((x) => x.value); }

/** Fill references, then check the rest. */
export function finalizeAnswer(rawText, pack, question) {
  const r = renderRefs(rawText, pack);
  const c = checkNumbers(rawText.replace(/\{\{[^}]*\}\}/g, " "), pack, numbersIn(question || ""));
  return { text: r.text, ok: r.unknown.length === 0 && c.ok, problems: { unknownRefs: r.unknown, unknownNumbers: c.unknown } };
}

/** Whole counts up to 12 written plainly ("3 months", "2 of 5") are not checked: they are counts, and checking them only produces noise. */
const isSmallCount = (raw) => /^\d{1,2}$/.test(raw.trim()) && parseInt(raw, 10) <= 12;

/** A structured answer (object of strings and string lists): fill references in every string, then check the rest.
 *  `bundleNums` are the numbers of the data bundle sent alongside the pack, which the answer may also repeat. */
export function finalizeStructured(structured, pack, question, bundleNums) {
  const unknownRefs = [], raws = [];
  const fix = (s) => { const r = renderRefs(s, pack); r.unknown.forEach((u) => unknownRefs.push(u)); raws.push(String(s).replace(/\{\{[^}]*\}\}/g, " ")); return r.text; };
  const walk = (v) => (typeof v === "string" ? fix(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
  const out = walk(structured);
  const c = checkNumbers(raws.join("\n"), pack, numbersIn(question || "").concat(bundleNums || []));
  const unknownNumbers = c.unknown.filter((u) => !isSmallCount(u));
  return { structured: out, ok: unknownRefs.length === 0 && unknownNumbers.length === 0, problems: { unknownRefs, unknownNumbers } };
}
