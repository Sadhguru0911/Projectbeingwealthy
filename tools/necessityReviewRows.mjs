#!/usr/bin/env node
/**
 * V5.3e (backlog 571): every Expense row with its current labels and the proposed Necessary / Lifestyle, for the person to confirm or change. Read-only.
 *   node tools/necessityReviewRows.mjs <backup.json> <out.json>
 * Proposed Necessary / Lifestyle per row = stored > library entry (by the AI counterparty) > library group default > none (necessityDerive). The old Household / Personal tag is shown as a hint only.
 * Proposed How often / Repeats every / Control = what the analysis screens read (effectiveLabels), shown for information.
 */
import fs from "fs"; import path from "path"; import { fileURLToPath, pathToFileURL } from "url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) { console.error("usage: node tools/necessityReviewRows.mjs <backup.json> <out.json>"); process.exit(2); }
const imp = (rel) => import(pathToFileURL(path.join(root, rel)).href);
const { effectiveLabels } = await imp("src/inference/effectiveLabels.js");
const { keyOfRow } = await imp("src/model/matchOf.js");
const { buildNecessityIndex, deriveNecessity } = await imp("src/inference/necessityDerive.js");
const { MERCHANT_LIBRARY_V4 } = await imp("src/inference/merchantLibrary.v4.js");
const { MERCHANT_LIBRARY_ADDITIONS } = await imp("src/inference/merchantLibrary.additions.js");
const d = JSON.parse(fs.readFileSync(inPath, "utf8")).data;
const app = fs.readFileSync(path.join(root, "src/App.jsx"), "utf8");
const i = app.indexOf("const MERCHANT_LIBRARY = ["), j = app.indexOf("...MERCHANT_LIBRARY_V4");
const inline = [...app.slice(i, j).matchAll(/^\s*\{ patterns: \[([^\]]*)\],.*$/gm)].map((m) => { const g = (k) => { const r = m[0].match(new RegExp(k + ': "([^"]*)"')); return r && r[1]; };
  return { merchant: "(App.jsx) " + m[1].split(",")[0].replace(/"/g, "").trim(), patterns: m[1].split(",").map((x) => x.replace(/"/g, "").trim()), category: g("category"), group: g("group"), necessity: g("necessity"), classificationConfidence: g("classificationConfidence"), frequencyClass: g("frequencyClass"), frequency: g("frequency") }; });
const entries = [...inline, ...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS];
const txns = d.transactions, asOf = txns.map((t) => (t.date || "").slice(0, 10)).filter(Boolean).sort().pop();
const eff = effectiveLabels({ transactions: txns, accounts: d.accounts || [], rules: d.rules || [], merchantAliases: d.merchantAliases || [], entries, asOf }).transactions;
const effById = new Map(eff.map((t) => [t.id, t])), index = buildNecessityIndex(entries), ruleById = new Map((d.rules || []).map((r) => [r.id, r])), acct = new Map((d.accounts || []).map((a) => [a.id, a.name || a.id]));
const NECESSARY_GROUPS = new Set(["Rent", "School Fees", "Electricity", "Cooking Gas", "Insurance", "Income Taxes", "Health & Pharmacy", "Household Help", "PGA Maintenance", "Household & Maintenance"]);
const LIFESTYLE_GROUPS = new Set(["Shopping", "Eating Out", "Entertainment", "Travel", "Subscriptions", "Gift"]);
const NAME_NECESSARY = /\b(rent|school|academy|tuition|insurance|hospital|clinic|diagnostic|pharma|medical|doctor|dental|electric|bescom|water board|broadband|hardware|plumb|repair|e-?tax|income tax|\btin\b|gst)\b/i;
const NAME_LIFESTYLE = /(jewel|hotel|resort|restaurant|brasserie|brewing|brewery|cafe|dineout|eazydiner|myntra|michael kors|makemytrip|make my trip|timezone|airport retail|duty free|cinema|pvr|spa\b|salon|lounge|club|bar\b|pub\b)/i;
const groupOf = (t) => { const g = (d.merchantAliases || []).find((x) => (x.variants || []).includes(t.merchant || t.description)); return g ? g.canonical : ""; };
const guess = (mg, text) => NECESSARY_GROUPS.has(mg) ? ["Necessary", "my guess from your merchant group " + mg] : LIFESTYLE_GROUPS.has(mg) ? ["Lifestyle", "my guess from your merchant group " + mg] : NAME_LIFESTYLE.test(text) ? ["Lifestyle", "my guess from the name"] : NAME_NECESSARY.test(text) ? ["Necessary", "my guess from the name"] : ["", ""];
const rows = [];
for (const t of txns) {
  if (t.category !== "Expense") continue;
  const e = effById.get(t.id), r = t.matchedRuleId && ruleById.get(t.matchedRuleId), payee = keyOfRow(t) || t.merchant || t.description;
  const n = deriveNecessity({ name: payee, direction: t.direction, group: r && r.group, necessity: t.necessity, frequencyClass: t.frequencyClass, subCategory: t.subCategory }, index);
  const mg = groupOf(t); let pn = n.necessity || "", ps = n.necessity ? n.source : "", pg = false;
  if (!pn) { const [gn, gs] = guess(mg, payee + " " + (t.description || "")); if (gn) { pn = gn; ps = gs; pg = true; } }
  rows.push({ id: t.id, date: (t.date || "").slice(0, 10), account: acct.get(t.accountId) || t.accountId || "", payee, merchant: t.merchant || "", description: (t.description || "").replace(/\s+/g, " ").slice(0, 110), amount: Math.abs(+t.amount || 0),
    group: (r && r.group) || "", mgroup: mg, tag: t.subCategory || "", purpose: t.purpose || "",
    now: { necessity: t.necessity || "", howOften: t.frequencyClass || "", repeats: t.frequency || "", control: t.control || "" },
    proposed: { necessity: pn, guess: pg, source: ps, library: n.entry ? n.entry.merchant : "", confidence: n.entry ? n.entry.classificationConfidence || "" : "", howOften: e.frequencyClass || "", repeats: e.frequency || "", control: e.control || "" } });
}
const tot = new Map(); rows.forEach((x) => tot.set(x.payee, (tot.get(x.payee) || 0) + x.amount));
rows.forEach((x) => { x.payeeRows = rows.filter((y) => y.payee === x.payee).length; x.payeeTotal = Math.round(tot.get(x.payee)); });
rows.sort((a, b) => b.payeeTotal - a.payeeTotal || (a.payee < b.payee ? -1 : a.payee > b.payee ? 1 : 0) || (a.date < b.date ? -1 : 1));
fs.writeFileSync(outPath, JSON.stringify({ asOf, rows }, null, 1));
const c = (f) => rows.reduce((m, x) => { const k = f(x) || "(none)"; m[k] = (m[k] || 0) + 1; return m; }, {});
console.log("rows", rows.length, "| payees", tot.size, "| asOf", asOf);
console.log("proposed necessity", c((x) => x.proposed.necessity), "| source", c((x) => (x.proposed.source || "").replace(/ [A-Z&][\w &-]*$/, "")), "| confidence", c((x) => x.proposed.confidence));
