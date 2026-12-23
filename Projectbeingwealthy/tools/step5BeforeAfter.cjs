#!/usr/bin/env node
/**
 * V5.3e step 5a (backlog 534, 556): the same real Home functions run on a backup as it is and on a copy whose labels follow src/inference/effectiveLabels.js. Read-only.
 *
 *   node tools/step5BeforeAfter.cjs <backup.json> [out.json]
 *
 * Uses golden/learners/engine.cjs (the shipped App.jsx's own functions: commitments, essential monthly, months of cover, idle money, threats). asOf is the latest transaction in the book.
 * Changes nothing.
 */
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
const [, , inPath, outPath] = process.argv;
if (!inPath) { console.error("usage: node tools/step5BeforeAfter.cjs <backup.json> [out.json]"); process.exit(2); }
(async () => {
  const { measure } = require("../golden/learners/engine.cjs");
  const imp = (rel) => import(pathToFileURL(path.join(__dirname, "..", rel)).href);
  const { effectiveLabels } = await imp("src/inference/effectiveLabels.js");
  const { MERCHANT_LIBRARY_V4 } = await imp("src/inference/merchantLibrary.v4.js");
  const { MERCHANT_LIBRARY_ADDITIONS } = await imp("src/inference/merchantLibrary.additions.js");
  const b = JSON.parse(fs.readFileSync(inPath, "utf8")); const d = b.data || b;
  const app = fs.readFileSync(path.join(__dirname, "../src/App.jsx"), "utf8");
  const i = app.indexOf("const MERCHANT_LIBRARY = ["), j = app.indexOf("...MERCHANT_LIBRARY_V4");
  const inline = [...app.slice(i, j).matchAll(/^\s*\{ patterns: \[([^\]]*)\],.*$/gm)].map((m) => { const g = (k) => { const r = m[0].match(new RegExp(k + ': "([^"]*)"')); return r && r[1]; };
    return { merchant: "(App.jsx) " + m[1].split(",")[0].replace(/"/g, "").trim(), patterns: m[1].split(",").map((x) => x.replace(/"/g, "").trim()), category: g("category"), group: g("group"), necessity: g("necessity"), frequencyClass: g("frequencyClass"), frequency: g("frequency") }; });
  const entries = [...inline, ...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS];
  const txns = d.transactions || [], asOf = txns.map((t) => (t.date || "").slice(0, 10)).filter(Boolean).sort().pop();
  const after = effectiveLabels({ transactions: txns, accounts: d.accounts || [], rules: d.rules || [], merchantAliases: d.merchantAliases || [], entries, asOf });
  const life = (rows) => ({ name: "backup", asOf, data: { ...d, transactions: rows } });
  const mB = await measure(life(txns)), mA = await measure(life(after.transactions));
  const months = mB.months, split = (rows) => { const s = { Committed: 0, Flexible: 0, none: 0, oneTime: 0, necessaryVariable: 0 };
    rows.filter((t) => t.category === "Expense").forEach((t) => { const a = Math.abs(+t.amount || 0); if (t.frequencyClass === "One-Time") s.oneTime += a; else s[t.control || "none"] += a;
      if (t.necessity === "Necessary" && t.frequencyClass === "Irregular") s.necessaryVariable += a; });
    Object.keys(s).forEach((k) => { s[k] = Math.round(s[k] / months); }); return s; };
  const sB = split(txns), sA = split(after.transactions);
  const names = (m) => new Map(m.commitments.map((c) => [c.name, c]));
  const cB = names(mB), cA = names(mA);
  const gone = [...cB.keys()].filter((k) => !cA.has(k)), added = [...cA.keys()].filter((k) => !cB.has(k));
  const moved = [...cB.keys()].filter((k) => cA.has(k) && (cA.get(k).monthly !== cB.get(k).monthly || cA.get(k).frequency !== cB.get(k).frequency));
  const proposedEssential = mA.essentialMonthly + sA.necessaryVariable;
  const cashAfter = mA.cash, coverProposed = mA.emergency + (cashAfter || 0) > 0 && proposedEssential > 0 ? Math.round(((cashAfter || 0) + mA.emergency) / proposedEssential * 10) / 10 : null;
  const out = { asOf, months, report: after.report,
    commitments: { before: mB.commitmentCount, after: mA.commitmentCount, dropped: gone.map((k) => cB.get(k)), added: added.map((k) => cA.get(k)), changed: moved.map((k) => ({ name: k, before: cB.get(k), after: cA.get(k) })) },
    essentialMonthly: { before: mB.essentialMonthly, after: mA.essentialMonthly, proposedWithNecessaryVariable: proposedEssential, necessaryVariablePerMonth: sA.necessaryVariable },
    cover: { before: mB.cover, after: mA.cover, proposed: coverProposed, cash: mB.cash, emergency: mB.emergency },
    monthlyExpenseByControl: { before: sB, after: sA },
    savingsRate: { before: mB.savingsRate, after: mA.savingsRate }, idleSeries: { before: mB.idleSeries, after: mA.idleSeries },
    threats: { before: JSON.stringify(mB.threats).length, after: JSON.stringify(mA.threats).length } };
  if (outPath) fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  const f = (n) => (n == null ? "-" : Math.round(n).toLocaleString("en-IN"));
  console.log("asOf", asOf, "| months", months, "| rows changed:", JSON.stringify(after.report.changed), "| pile sources:", JSON.stringify(after.report.byHow));
  console.log("\nCommitments counted: " + out.commitments.before + " -> " + out.commitments.after);
  console.log("Essential monthly (committed bills): Rs " + f(out.essentialMonthly.before) + " -> Rs " + f(out.essentialMonthly.after) + "; with Necessary variable spending (Rs " + f(sA.necessaryVariable) + "/month): Rs " + f(proposedEssential));
  console.log("Months of cover: " + out.cover.before + " -> " + out.cover.after + "; proposed definition: " + coverProposed + "  (cash Rs " + f(out.cover.cash) + ", emergency Rs " + f(out.cover.emergency) + ")");
  console.log("\nMonthly Expense by control, Rs/month (before -> after):"); for (const k of ["Committed", "Flexible", "none", "oneTime"]) console.log("  " + k.padEnd(10) + f(sB[k]).padStart(9) + " ->" + f(sA[k]).padStart(9));
  console.log("\nDropped from commitments:", out.commitments.dropped.map((c) => c.name + " (Rs " + c.monthly + "/m)").join(", ") || "none");
  console.log("Added to commitments:", out.commitments.added.map((c) => c.name + " " + c.frequency + " (Rs " + c.monthly + "/m)").join(", ") || "none");
  console.log("Changed:", out.commitments.changed.map((c) => c.name + " " + c.before.frequency + " " + c.before.monthly + " -> " + c.after.frequency + " " + c.after.monthly).join("; ") || "none");
})().catch((e) => { console.error(e); process.exit(2); });
