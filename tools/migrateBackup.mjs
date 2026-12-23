#!/usr/bin/env node
/**
 * V5.3b.3 slice 3: write a backup whose rules are on the Match model (RULE_MATCH_MODEL.md), from a backup the person took.
 *
 *   node tools/migrateBackup.mjs <backup.json> <out.json> [options.json]
 *
 * options.json holds the decisions that belong to one person's data (rule ids), never code:
 *   { "promoteTyped": [ids], "remarkRules": [ids], "ruleEdits": { "<ruleId>": { field: value } }, "keepRules": [ids] }
 * The person restores <out.json> in the app (Settings, Restore). The original backup is never touched. Rows keep every label; only the rule
 * they follow (and a re-derived key) changes. Group variants stay the merchant names the rows carry. The report is printed and written beside the output.
 */
import fs from "fs";
import { migrateRules, applyMigration } from "../src/model/matchMigration.js";

const [, , inPath, outPath, optPath] = process.argv;
if (!inPath || !outPath) { console.error("usage: node tools/migrateBackup.mjs <backup.json> <out.json> [options.json]"); process.exit(2); }
if (inPath === outPath) { console.error("the output must be a different file from the backup"); process.exit(2); }
const backup = JSON.parse(fs.readFileSync(inPath, "utf8"));
if (!backup || !backup.beingWealthyBackup || !backup.data) { console.error("not a Being Wealthy backup (version 1 shape: { beingWealthyBackup, data })"); process.exit(2); }
const opts = optPath ? JSON.parse(fs.readFileSync(optPath, "utf8")) : {};
const m = migrateRules(backup.data, opts);
const bad = m.report.checks.filter((c) => !c.ok);
if (bad.length) { console.error("the migration's own checks failed, nothing written:\n" + bad.map((c) => " - " + c.name).join("\n")); process.exit(1); }
const out = { ...backup, exportedAt: new Date().toISOString(), data: applyMigration(backup.data, m, { live: true }) };
fs.writeFileSync(outPath, JSON.stringify(out));
const { checks, ...rep } = m.report;
fs.writeFileSync(outPath.replace(/\.json$/, "") + ".report.json", JSON.stringify({ report: rep, checks, dropped: m.dropped, cleared: m.cleared.length }, null, 2));
console.log(JSON.stringify({ ...rep, droppedKept: rep.droppedKept.length, conflicts: rep.conflicts.length, disagree: rep.disagree.length, rematchDiffs: rep.rematchDiffs.length, checks: checks.every((c) => c.ok) ? "all pass" : "FAILED" }, null, 1));
console.log("written:", outPath);
