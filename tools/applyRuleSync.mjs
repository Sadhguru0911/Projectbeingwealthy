#!/usr/bin/env node
/**
 * V5.3e (backlog 575): make the rules agree with rows the person reviewed. Writes a NEW backup; the one given is never touched.
 *
 *   node tools/applyRuleSync.mjs <backup.json> <out.json> [report.json] [--since <earlier-backup.json>]
 *
 * For every Expense rule with matched Expense rows: where ALL its matched rows hold one value for How often, Repeats every, Control or Necessary / Lifestyle, and the rule holds another, the rule takes the rows' value
 * (so a new import of the same payee follows what the person reviewed). A rule whose rows differ among themselves is left alone and listed. Priority, pattern, category, group, purpose and every row are never changed;
 * only those four fields, updatedAt and `editedByYou` on rules. Every rule it changes is marked `editedByYou` (you approved the change), and so is every rule whose content differs from the same rule in the earlier backup
 * given with --since (rules you edited between the two backups): an edited rule counts as your answer (backlog 570). The tool checks all of that before it writes.
 */
import fs from "fs";
const argv = process.argv.slice(2), si = argv.indexOf("--since"), sincePath = si >= 0 ? argv[si + 1] : null; if (si >= 0) argv.splice(si, 2);
const [inPath, outPath, reportPath] = argv;
if (!inPath || !outPath) { console.error("usage: node tools/applyRuleSync.mjs <backup.json> <out.json> [report.json]"); process.exit(2); }
if (inPath === outPath) { console.error("the output must be a different file from the backup"); process.exit(2); }
const since = sincePath ? new Map(JSON.parse(fs.readFileSync(sincePath, "utf8")).data.rules.map((r) => [r.id, r])) : new Map();
const EDIT_KEYS = ["pattern", "scope", "matchMode", "matchRemark", "category", "subCategory", "group", "necessity", "frequencyClass", "frequency", "control", "purpose", "linkedAccountId", "direction"], norm = (v) => (v == null || v === "" ? null : v);
const backup = JSON.parse(fs.readFileSync(inPath, "utf8")), d = backup.data, FIELDS = ["frequencyClass", "frequency", "control", "necessity"], now = new Date().toISOString();
const rowsOf = new Map();
for (const t of d.transactions) if (t.category === "Expense" && t.matchedRuleId) (rowsOf.get(t.matchedRuleId) || rowsOf.set(t.matchedRuleId, []).get(t.matchedRuleId)).push(t);
const report = { rulesChanged: 0, byField: {}, typedRulesChanged: 0, leftMixed: [], changes: [], markedEditedSince: [] };
const rules = d.rules.map((r) => {
  const earlier = since.get(r.id), editedSince = !!earlier && EDIT_KEYS.some((k) => norm(earlier[k]) !== norm(r[k]));
  const rs = rowsOf.get(r.id);
  if (!rs || !rs.length || r.category !== "Expense") { if (editedSince && !r.editedByYou) { report.markedEditedSince.push(r.pattern); return { ...r, editedByYou: true }; } return r; }
  const next = { ...r }, ch = {};
  for (const f of FIELDS) {
    const vals = new Set(rs.map((t) => (t[f] === undefined ? null : t[f])));
    if (vals.size > 1) { if (f !== "necessity") report.leftMixed.push({ pattern: r.pattern, field: f, values: [...vals] }); continue; }
    const v = [...vals][0];
    if (f === "necessity" && v === null) continue;
    if (JSON.stringify(v) !== JSON.stringify(r[f] === undefined ? null : r[f])) { next[f] = v; ch[f] = [r[f] === undefined ? null : r[f], v]; report.byField[f] = (report.byField[f] || 0) + 1; }
  }
  if (!Object.keys(ch).length) { if (editedSince && !r.editedByYou) { report.markedEditedSince.push(r.pattern); return { ...r, editedByYou: true }; } return r; }
  next.updatedAt = now; next.editedByYou = true; report.rulesChanged++; if (r.source === "user" || r.priority >= 1000) report.typedRulesChanged++;
  report.changes.push({ pattern: r.pattern, priority: r.priority, rows: rs.length, changes: ch });
  return next;
});
if (rules.length !== d.rules.length) throw new Error("rule count changed");
rules.forEach((n, k) => { const o = d.rules[k]; for (const key of new Set([...Object.keys(o), ...Object.keys(n)])) if (![...FIELDS, "updatedAt", "editedByYou"].includes(key) && JSON.stringify(o[key]) !== JSON.stringify(n[key])) throw new Error("unexpected change to " + key + " on rule " + o.id); });
fs.writeFileSync(outPath, JSON.stringify({ ...backup, exportedAt: now, data: { ...d, rules } }));
if (reportPath) fs.writeFileSync(reportPath, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ...report, changes: report.changes.length, leftMixed: report.leftMixed.length, markedEditedSince: report.markedEditedSince }));
report.leftMixed.forEach((m) => console.log("left (rows differ):", JSON.stringify(m)));
console.log("written:", outPath);
