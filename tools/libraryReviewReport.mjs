#!/usr/bin/env node
/**
 * V5.3e step 5b (backlog 542): which payees in a backup would get a review card (library confidence Medium or Low). Read-only.
 *   node tools/libraryReviewReport.mjs <backup.json> [out.json]
 */
import fs from "fs"; import path from "path"; import { fileURLToPath, pathToFileURL } from "url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [, , inPath, outPath] = process.argv;
if (!inPath) { console.error("usage: node tools/libraryReviewReport.mjs <backup.json> [out.json]"); process.exit(2); }
const imp = (rel) => import(pathToFileURL(path.join(root, rel)).href);
const { buildLibraryReviewCards } = await imp("src/inference/libraryReviewCards.js");
const { MERCHANT_LIBRARY_V4 } = await imp("src/inference/merchantLibrary.v4.js");
const { MERCHANT_LIBRARY_ADDITIONS } = await imp("src/inference/merchantLibrary.additions.js");
const d = JSON.parse(fs.readFileSync(inPath, "utf8")); const data = d.data || d;
const app = fs.readFileSync(path.join(root, "src/App.jsx"), "utf8");
const i = app.indexOf("const MERCHANT_LIBRARY = ["), j = app.indexOf("...MERCHANT_LIBRARY_V4");
const inline = [...app.slice(i, j).matchAll(/^\s*\{ patterns: \[([^\]]*)\],.*$/gm)].map((m) => { const g = (k) => { const r = m[0].match(new RegExp(k + ': "([^"]*)"')); return r && r[1]; };
  return { merchant: "(App.jsx) " + m[1].split(",")[0].replace(/"/g, "").trim(), patterns: m[1].split(",").map((x) => x.replace(/"/g, "").trim()), category: g("category"), group: g("group"), necessity: g("necessity"), classificationConfidence: g("classificationConfidence"), frequencyClass: g("frequencyClass"), frequency: g("frequency") }; });
const entries = [...inline, ...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS];
const r = buildLibraryReviewCards({ transactions: data.transactions || [], accounts: data.accounts || [], rules: data.rules || [], entries });
const f = (n) => Math.round(n).toLocaleString("en-IN");
console.log("Cards:", r.cards.length, "| Medium", JSON.stringify(r.counts.Medium), "| Low", JSON.stringify(r.counts.Low));
console.log("Cards where the library differs from what the rows hold:", r.cards.filter((c) => c.differs.length).length);
console.log("\nTop 30 by rupees (library value vs now; * = differs):");
for (const c of r.cards.slice(0, 30)) console.log(" " + c.confidence.padEnd(7) + c.payee.slice(0, 30).padEnd(31) + String(c.rows).padStart(4) + " rows Rs " + f(c.rupees).padStart(10) + "  " + c.fields.filter((x) => x.field !== "Personal or business" && x.field !== "Repeats every").map((x) => (x.differs ? "*" : "") + x.field.split(" ")[0] + ": " + (x.library ?? "-") + (x.differs ? " (now " + x.now + ")" : "")).join("; "));
if (outPath) fs.writeFileSync(outPath, JSON.stringify(r, null, 2));
