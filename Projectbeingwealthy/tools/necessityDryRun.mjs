#!/usr/bin/env node
/**
 * V5.3e step 4 (backlog 534): what necessity every spending row would get, read-only.
 *
 *   node tools/necessityDryRun.mjs <backup.json> [out.json]
 *
 * For each Expense row: the necessity src/inference/necessityDerive.js gives (library entry, else the group the row's rule carries, else none), the control that necessity and the row's stored
 * "How often" would give, and how both sit beside today's Household / Personal tag and today's stored control. Prints counts (rows and rupees) and writes the detail to out.json. Changes nothing.
 * The nine entries kept inline in App.jsx are read from the source text and tried first, as the app does.
 */
import fs from "fs";
import { MERCHANT_LIBRARY_V4 } from "../src/inference/merchantLibrary.v4.js";
import { MERCHANT_LIBRARY_ADDITIONS } from "../src/inference/merchantLibrary.additions.js";
import { buildNecessityIndex, deriveNecessity } from "../src/inference/necessityDerive.js";
import { keyBefore } from "../src/model/commitmentCheck.js";
import { keyOfRow } from "../src/model/matchOf.js";

const [, , inPath, outPath] = process.argv;
if (!inPath) { console.error("usage: node tools/necessityDryRun.mjs <backup.json> [out.json]"); process.exit(2); }
const b = JSON.parse(fs.readFileSync(inPath, "utf8")); const d = b.data || b;
const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const i = app.indexOf("const MERCHANT_LIBRARY = ["), j = app.indexOf("...MERCHANT_LIBRARY_V4");
const inline = [...app.slice(i, j).matchAll(/^\s*\{ patterns: \[([^\]]*)\],.*$/gm)].map((m) => {
  const g = (k) => { const r = m[0].match(new RegExp(k + ': "([^"]*)"')); return r && r[1]; };
  return { merchant: "(App.jsx) " + m[1].split(",")[0].replace(/"/g, "").trim(), patterns: m[1].split(",").map((x) => x.replace(/"/g, "").trim()), category: g("category"), group: g("group"), necessity: g("necessity"), frequencyClass: g("frequencyClass"), frequency: g("frequency") };
});
const index = buildNecessityIndex([...inline, ...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS]);
const rulesById = new Map((d.rules || []).map((r) => [r.id, r]));
const rows = (d.transactions || []).filter((t) => t.category === "Expense");
const tally = (m, k, amt) => { const e = m[k] || (m[k] = { rows: 0, amount: 0 }); e.rows++; e.amount += amt; };
const by = { source: {}, necessity: {}, crossTag: {}, controlShift: {}, group: {} }, unknown = new Map(), detail = [];
for (const t of rows) {
  const r = t.matchedRuleId && rulesById.get(t.matchedRuleId);
  const name = keyOfRow(t) || t.merchant || t.description, amt = Math.abs(Number(t.amount) || 0);
  const x = deriveNecessity({ name, direction: t.direction, group: r && r.group, necessity: t.necessity, frequencyClass: t.frequencyClass, subCategory: t.subCategory }, index);
  const stored = t.control || "None", tag = x.hint || "None";
  tally(by.source, x.source, amt); tally(by.necessity, x.necessity || "none", amt);
  tally(by.crossTag, (x.necessity || "none") + " | tag " + tag, amt);
  tally(by.controlShift, "stored " + stored + " -> derived " + (x.derivedControl || "none"), amt);
  if (!x.necessity) { const k = keyBefore(t, d.merchantAliases || []); const u = unknown.get(k) || { name, rows: 0, amount: 0, tags: {} }; u.rows++; u.amount += amt; u.tags[tag] = (u.tags[tag] || 0) + 1; unknown.set(k, u); }
  detail.push({ id: t.id, date: (t.date || "").slice(0, 10), name, amount: amt, tag, stored, frequencyClass: t.frequencyClass || null, necessity: x.necessity, source: x.source, entry: x.entry && x.entry.merchant, group: r && r.group || null, derivedControl: x.derivedControl });
  if (x.necessity && r && r.group) tally(by.group, r.group + " | " + x.necessity, amt);
}
const unknownList = [...unknown.values()].sort((a, c) => c.amount - a.amount);
const out = { expenseRows: rows.length, expenseAmount: rows.reduce((s, t) => s + Math.abs(Number(t.amount) || 0), 0), ...by, unknownPiles: unknownList.length, unknown: unknownList, detail };
if (outPath) fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
const show = (title, m) => { console.log("\n" + title); Object.entries(m).sort((a, c) => c[1].rows - a[1].rows).forEach(([k, v]) => console.log("  " + k.padEnd(46) + String(v.rows).padStart(5) + " rows" + String(Math.round(v.amount)).padStart(11) + " Rs")); };
console.log("Expense rows", out.expenseRows, "| total Rs", Math.round(out.expenseAmount));
show("By source", by.source); show("By necessity", by.necessity); show("Necessity against today's Household / Personal tag", by.crossTag); show("Control: stored now -> what necessity x stored How often would give", by.controlShift);
console.log("\nNo necessity: " + out.unknownPiles + " piles. Largest 15:"); unknownList.slice(0, 15).forEach((u) => console.log("  " + (u.name || "").slice(0, 34).padEnd(36) + String(u.rows).padStart(4) + " rows" + String(Math.round(u.amount)).padStart(10) + " Rs  tags " + JSON.stringify(u.tags)));
