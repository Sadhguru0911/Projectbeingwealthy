#!/usr/bin/env node
/**
 * V5.3e (backlog 571): one row per payee pile for the migration review file: what the book holds now, what the new logic proposes, and why the payee needs the person. Read-only.
 *   node tools/migrationReviewData.mjs <backup.json> <out.json>
 * Pile = the same key the commitment analysis uses (keyBefore). Expense rows only; Income, Investment and Transfers are not touched by the new classification.
 */
import fs from "fs"; import path from "path"; import { fileURLToPath, pathToFileURL } from "url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) { console.error("usage: node tools/migrationReviewData.mjs <backup.json> <out.json>"); process.exit(2); }
const imp = (rel) => import(pathToFileURL(path.join(root, rel)).href);
const { effectiveLabels, MIN_COMMITMENT_AMOUNT } = await imp("src/inference/effectiveLabels.js");
const { keyBefore } = await imp("src/model/commitmentCheck.js");
const { keyOfRow } = await imp("src/model/matchOf.js");
const { isCardSideTransfer } = await imp("src/inference/recurringStreams.js");
const { buildNecessityIndex, deriveNecessity } = await imp("src/inference/necessityDerive.js");
const { MERCHANT_LIBRARY_V4 } = await imp("src/inference/merchantLibrary.v4.js");
const { MERCHANT_LIBRARY_ADDITIONS } = await imp("src/inference/merchantLibrary.additions.js");
const d = (JSON.parse(fs.readFileSync(inPath, "utf8"))).data;
const app = fs.readFileSync(path.join(root, "src/App.jsx"), "utf8");
const i = app.indexOf("const MERCHANT_LIBRARY = ["), j = app.indexOf("...MERCHANT_LIBRARY_V4");
const inline = [...app.slice(i, j).matchAll(/^\s*\{ patterns: \[([^\]]*)\],.*$/gm)].map((m) => { const g = (k) => { const r = m[0].match(new RegExp(k + ': "([^"]*)"')); return r && r[1]; };
  return { merchant: "(App.jsx) " + m[1].split(",")[0].replace(/"/g, "").trim(), patterns: m[1].split(",").map((x) => x.replace(/"/g, "").trim()), category: g("category"), group: g("group"), necessity: g("necessity"), classificationConfidence: g("classificationConfidence"), frequencyClass: g("frequencyClass"), frequency: g("frequency") }; });
const entries = [...inline, ...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS];
const txns = d.transactions, asOf = txns.map((t) => (t.date || "").slice(0, 10)).filter(Boolean).sort().pop();
const eff = effectiveLabels({ transactions: txns, accounts: d.accounts || [], rules: d.rules || [], merchantAliases: d.merchantAliases || [], entries, asOf }).transactions;
const effById = new Map(eff.map((t) => [t.id, t])), index = buildNecessityIndex(entries), ruleById = new Map((d.rules || []).map((r) => [r.id, r]));
const cards = new Set((d.accounts || []).filter((a) => a.type === "creditCard").map((a) => a.id));
const mode = (xs) => { const m = new Map(); xs.filter((x) => x != null && x !== "").forEach((x) => m.set(x, (m.get(x) || 0) + 1)); const s = [...m].sort((a, b) => b[1] - a[1]); return s.length ? s[0][0] : null; };
const mix = (xs) => { const m = new Map(); xs.filter((x) => x != null && x !== "").forEach((x) => m.set(x, (m.get(x) || 0) + 1)); const s = [...m].sort((a, b) => b[1] - a[1]); return s.length === 0 ? null : s.length === 1 ? s[0][0] : s.map(([k, n]) => k + " (" + n + ")").join(", "); }; // one value, or every value with its row count when the pile is mixed
const piles = new Map();
for (const t of txns) {
  if (t.category !== "Expense" || !t.date || isCardSideTransfer(t, cards)) continue;
  const key = keyBefore(t, d.merchantAliases || []), p = piles.get(key) || { key, rows: [] };
  p.rows.push(t); piles.set(key, p);
}
const months = Math.max(1, new Set(txns.map((t) => (t.date || "").slice(0, 7))).size);
const out = [];
for (const p of piles.values()) {
  const rs = p.rows, es = rs.map((t) => effById.get(t.id)), first = rs[0];
  const names = [...new Set(rs.map((t) => keyOfRow(t) || t.merchant || t.description))];
  const group = d.merchantAliases.find((g) => g.type === "sameCommitment" && (g.variants || []).includes(first.merchant || first.description));
  const rule = mode(rs.map((t) => t.matchedRuleId)), r = rule && ruleById.get(rule);
  const nec = deriveNecessity({ name: names[0], direction: first.direction, group: r && r.group, necessity: mode(rs.map((t) => t.necessity)), frequencyClass: mode(es.map((t) => t.frequencyClass)), subCategory: first.subCategory }, index);
  const stored = { group: (r && r.group) || null, necessity: mix(rs.map((t) => t.necessity)), howOften: mix(rs.map((t) => t.frequencyClass)), repeats: mix(rs.map((t) => t.frequency)), control: mix(rs.map((t) => t.control)) };
  const prop = { necessity: mix(es.map((t) => t.necessity)), howOften: mix(es.map((t) => t.frequencyClass)), repeats: mix(es.map((t) => t.frequency)), control: mix(es.map((t) => t.control)) };
  const changed = { howOften: rs.filter((t, k) => (t.frequencyClass || null) !== (es[k].frequencyClass || null)).length, repeats: rs.filter((t, k) => (t.frequency || null) !== (es[k].frequency || null)).length, control: rs.filter((t, k) => (t.control || null) !== (es[k].control || null)).length, necessity: rs.filter((t, k) => (t.necessity || null) !== (es[k].necessity || null)).length };
  const reasons = [];
  if (!prop.necessity) reasons.push("No Necessary / Lifestyle: you decide");
  if (nec.entry && nec.entry.classificationConfidence === "Low") reasons.push("Library is Low: suggestion only, confirm");
  if (nec.entry && nec.entry.classificationConfidence === "Medium") reasons.push("Library is Medium: confirm");
  if (changed.howOften) reasons.push("How often changes on " + changed.howOften + " row(s)");
  if (changed.control) reasons.push("Control changes on " + changed.control + " row(s)");
  const hand = rs.filter((t) => t.handEdited).length;
  out.push({ payee: (group ? group.canonical + " (group)" : names[0]), members: names.length > 1 ? names.slice(0, 6).join("; ") + (names.length > 6 ? "; +" + (names.length - 6) + " more" : "") : "", rows: rs.length, rupees: Math.round(rs.reduce((n, t) => n + Math.abs(+t.amount || 0), 0)), first: rs.map((t) => t.date).sort()[0], last: rs.map((t) => t.date).sort().pop(),
    library: nec.entry ? nec.entry.merchant + " (" + (nec.entry.classificationConfidence || "?") + ")" : "", necessitySource: nec.source, handEdited: hand, stored, proposed: prop, changed, reasons });
}
out.sort((a, b) => (b.reasons.length ? 1 : 0) - (a.reasons.length ? 1 : 0) || b.rupees - a.rupees);
fs.writeFileSync(outPath, JSON.stringify({ asOf, months, piles: out }, null, 1));
console.log("piles", out.length, "| needing you", out.filter((x) => x.reasons.length).length, "| rupees needing you", out.filter((x) => x.reasons.length).reduce((n, x) => n + x.rupees, 0));
const c = {}; out.forEach((x) => x.reasons.forEach((r) => { const k = r.replace(/ on \d+ row\(s\)/, ""); c[k] = (c[k] || 0) + 1; })); console.log(c);
