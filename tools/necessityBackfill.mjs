#!/usr/bin/env node
/**
 * V5.3e step 4 (backlog 534): write a backup whose Expense rows carry `necessity`, from a backup the person took.
 *
 *   node tools/necessityBackfill.mjs <backup.json> <out.json>
 *
 * Same derivation as tools/necessityDryRun.mjs (library entry, else the row's rule group when its library entries agree). A row that already has a necessity keeps it; a row with none
 * to derive stays without (Review's card asks). Only `necessity` on Expense rows is written: no rule, no other field, no handEdited flag changes, and the tool checks that before it writes.
 * The person restores <out.json> in the app (Settings, Restore). The backup they took is never touched. Nothing in the app reads the field yet (step 5).
 */
import fs from "fs";
import { MERCHANT_LIBRARY_V4 } from "../src/inference/merchantLibrary.v4.js";
import { MERCHANT_LIBRARY_ADDITIONS } from "../src/inference/merchantLibrary.additions.js";
import { buildNecessityIndex, deriveNecessity } from "../src/inference/necessityDerive.js";
import { keyOfRow } from "../src/model/matchOf.js";

const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) { console.error("usage: node tools/necessityBackfill.mjs <backup.json> <out.json>"); process.exit(2); }
if (inPath === outPath) { console.error("the output must be a different file from the backup"); process.exit(2); }
const backup = JSON.parse(fs.readFileSync(inPath, "utf8"));
if (!backup || !backup.beingWealthyBackup || !backup.data) { console.error("not a Being Wealthy backup (version 1 shape: { beingWealthyBackup, data })"); process.exit(2); }
const d = backup.data;
const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const i = app.indexOf("const MERCHANT_LIBRARY = ["), j = app.indexOf("...MERCHANT_LIBRARY_V4");
const inline = [...app.slice(i, j).matchAll(/^\s*\{ patterns: \[([^\]]*)\],.*$/gm)].map((m) => {
  const g = (k) => { const r = m[0].match(new RegExp(k + ': "([^"]*)"')); return r && r[1]; };
  return { merchant: "(App.jsx) " + m[1].split(",")[0].replace(/"/g, "").trim(), patterns: m[1].split(",").map((x) => x.replace(/"/g, "").trim()), category: g("category"), group: g("group"), necessity: g("necessity") };
});
const index = buildNecessityIndex([...inline, ...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS]);
const rulesById = new Map((d.rules || []).map((r) => [r.id, r]));
const report = { expenseRows: 0, alreadyHad: 0, fromLibraryEntry: 0, fromLibraryGroup: 0, leftWithout: 0 };
const transactions = (d.transactions || []).map((t) => {
  if (t.category !== "Expense") return t;
  report.expenseRows++;
  if (t.necessity === "Necessary" || t.necessity === "Lifestyle") { report.alreadyHad++; return t; }
  const r = t.matchedRuleId && rulesById.get(t.matchedRuleId);
  const x = deriveNecessity({ name: keyOfRow(t) || t.merchant || t.description, direction: t.direction, group: r && r.group }, index);
  if (!x.necessity) { report.leftWithout++; return t; }
  if (x.source === "library entry") report.fromLibraryEntry++; else report.fromLibraryGroup++;
  return { ...t, necessity: x.necessity };
});
// the only difference from the backup is `necessity` on Expense rows
const before = d.transactions || [];
if (transactions.length !== before.length) throw new Error("row count changed");
transactions.forEach((t, k) => { const o = before[k]; const keys = new Set([...Object.keys(o), ...Object.keys(t)]); keys.delete("necessity"); for (const key of keys) if (JSON.stringify(o[key]) !== JSON.stringify(t[key])) throw new Error("row " + o.id + " changed in " + key); });
const out = { ...backup, exportedAt: new Date().toISOString(), data: { ...d, transactions } };
fs.writeFileSync(outPath, JSON.stringify(out));
console.log(JSON.stringify(report));
console.log("written:", outPath);
