#!/usr/bin/env node
/**
 * V5.3e (backlog 574): apply the person's reviewed necessity file to a backup, writing a NEW backup. The backup they took is never touched.
 *
 *   node tools/applyNecessityReview.mjs <backup.json> <reviewed.csv> <original-review-rows.json> <out.json> [report.json]
 *
 * The reviewed CSV is the "Expenses" sheet of necessity_review_rows_<date>.xlsx after the person filled it in (original-review-rows.json is the tool's own output for the same backup; it tells which rows the person changed).
 * Per row (matched by Row ID):
 *   necessity      = "YOUR answer" if given; else the proposed Necessary / Lifestyle (library or my guess: blank on a coloured row means accepted, as the person's own control edits show)
 *   frequencyClass = "Proposed: How often", frequency = "Proposed: Repeats every", control = "Proposed: Control" (the person edited these columns; blank = none)
 *   handEdited = true on a row the person changed (an answer, or an edit to How often, Repeats every or Control against what the file proposed), so a rule never writes over it
 * A row whose control is not what the rule gives for its necessity and How often (Necessary and Recurring: Committed; any other: Flexible; One-Time: none) is a conflict: it keeps the control the person typed and gets no necessity until they answer (listed in the report).
 * Nothing else changes: no rule, no other row, no other field. The tool checks that before it writes.
 */
import fs from "fs";
const [, , inPath, csvPath, origPath, outPath, reportPath] = process.argv;
if (!inPath || !csvPath || !origPath || !outPath) { console.error("usage: node tools/applyNecessityReview.mjs <backup.json> <reviewed.csv> <original-review-rows.json> <out.json> [report.json]"); process.exit(2); }
if (inPath === outPath) { console.error("the output must be a different file from the backup"); process.exit(2); }
function parseCsv(text) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; } else if (c !== "\r") f += c; }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const csv = parseCsv(fs.readFileSync(csvPath, "utf8").replace(/^﻿/, "")), H = csv[0], ix = Object.fromEntries(H.map((h, i) => [h, i]));
for (const h of ["Row ID", "YOUR answer", "Proposed: How often", "Proposed: Repeats every", "Proposed: Control"]) if (!(h in ix)) { console.error("missing column: " + h); process.exit(2); }
const orig = new Map(JSON.parse(fs.readFileSync(origPath, "utf8")).rows.map((r) => [r.id, r]));
const backup = JSON.parse(fs.readFileSync(inPath, "utf8")), d = backup.data;
const byId = new Map(d.transactions.map((t) => [t.id, t]));
const derive = (nec, how) => (how === "One-Time" ? null : !nec ? undefined : nec === "Necessary" && how === "Recurring" ? "Committed" : "Flexible");
const report = { rows: 0, changed: {}, answered: 0, necessityFromLibrary: 0, necessityFromGuess: 0, touchedHandEdited: 0, conflicts: [], notFound: [] };
const patches = new Map();
for (const r of csv.slice(1)) {
  const id = r[ix["Row ID"]]; if (!id) continue; const t = byId.get(id), o = orig.get(id);
  if (!t || !o) { report.notFound.push(id); continue; }
  report.rows++;
  const ans = r[ix["YOUR answer"]], p = o.proposed, how = r[ix["Proposed: How often"]] || null, rep = r[ix["Proposed: Repeats every"]] || null, ctl = r[ix["Proposed: Control"]] || null;
  let nec = ans === "Necessary" || ans === "Lifestyle" ? ans : p.necessity || null;
  if (ans) report.answered++; else if (p.necessity) (p.guess ? report.necessityFromGuess++ : report.necessityFromLibrary++);
  const want = derive(nec, how);
  if (want !== undefined && want !== ctl) { report.conflicts.push({ id, payee: o.payee, amount: o.amount, necessity: nec, howOften: how, control: ctl, ruleGives: want }); nec = null; }
  const touched = !!ans || how !== (p.howOften || null) || rep !== (p.repeats || null) || ctl !== (p.control || null);
  patches.set(id, { necessity: nec, frequencyClass: how, frequency: rep, control: ctl, touched });
}
let touchedN = 0;
const transactions = d.transactions.map((t) => {
  const x = patches.get(t.id); if (!x) return t;
  const n = { ...t, frequencyClass: x.frequencyClass, frequency: x.frequency, control: x.control };
  if (x.necessity) n.necessity = x.necessity; else delete n.necessity;
  if (x.touched) { n.handEdited = true; touchedN++; }
  for (const k of ["necessity", "frequencyClass", "frequency", "control", "handEdited"]) if (JSON.stringify(t[k]) !== JSON.stringify(n[k])) report.changed[k] = (report.changed[k] || 0) + 1;
  return n;
});
report.touchedHandEdited = touchedN;
// nothing outside these five fields on these rows changed, and no other row or rule changed
if (transactions.length !== d.transactions.length) throw new Error("row count changed");
transactions.forEach((t, k) => { const o = d.transactions[k]; for (const key of new Set([...Object.keys(o), ...Object.keys(t)])) { if (["necessity", "frequencyClass", "frequency", "control", "handEdited"].includes(key)) continue; if (JSON.stringify(o[key]) !== JSON.stringify(t[key])) throw new Error("unexpected change to " + key + " on " + o.id); } if (!patches.has(o.id) && JSON.stringify(o) !== JSON.stringify(t)) throw new Error("a row outside the file changed: " + o.id); });
fs.writeFileSync(outPath, JSON.stringify({ ...backup, exportedAt: new Date().toISOString(), data: { ...d, transactions } }));
if (reportPath) fs.writeFileSync(reportPath, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ...report, conflicts: report.conflicts.length }));
report.conflicts.forEach((c) => console.log("conflict:", JSON.stringify(c)));
console.log("written:", outPath);
