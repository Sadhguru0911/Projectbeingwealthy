#!/usr/bin/env node
/**
 * V5.3c.1: what the recurring detector would change, read-only (backlog 479).
 *
 *   node tools/recurringReport.mjs <backup.json> [out.json]
 *
 * Takes a backup the person took, makes the piles the app makes today (`keyBefore`: linked account, a same-commitment group, the rule, the merchant; category appended),
 * and for each pile compares what the stored classification says (Recurring and which frequency) with what the dates of the pile say. Changes nothing.
 */
import fs from "fs";
import { keyBefore } from "../src/model/commitmentCheck.js";
import { compareWithStored } from "../src/inference/recurringDetect.js";

const [, , inPath, outPath] = process.argv;
if (!inPath) { console.error("usage: node tools/recurringReport.mjs <backup.json> [out.json]"); process.exit(2); }
const b = JSON.parse(fs.readFileSync(inPath, "utf8")); const d = b.data || b;
const cards = new Set((d.accounts || []).filter((a) => a.type === "creditCard").map((a) => a.id));
const piles = new Map();
for (const t of d.transactions || []) {
  if (!t.date || (t.category === "Transfer" && cards.has(t.accountId))) continue; // a card-side payment is not a second payment
  const key = keyBefore(t, d.merchantAliases || []);
  if (!piles.has(key)) piles.set(key, { key, name: t.merchant || t.description, rows: [] });
  piles.get(key).rows.push({ date: t.date, frequencyClass: t.frequencyClass, frequency: t.frequency });
}
const r = compareWithStored([...piles.values()]);
const big = r.list.filter((x) => x.rows >= 3);
const show = (kind) => big.filter((x) => x.kind === kind).sort((a, b) => b.rows - a.rows).map((x) => ({ name: x.name, rows: x.rows, stored: x.storedRecurring ? "Recurring " + (x.storedFrequency || "?") : "not Recurring", detected: x.detected, medianGapDays: x.medianGap }));
const out = { piles: r.piles, pilesOf3OrMore: big.length, agree: r.agree, newlyRecurring: r.newlyRecurring, noLongerRecurring: r.noLongerRecurring, changedFrequency: r.changedFrequency,
  of3OrMore: { agree: big.filter((x) => x.kind === "agree").length, newlyRecurring: show("newlyRecurring").length, noLongerRecurring: show("noLongerRecurring").length, changedFrequency: show("changedFrequency").length },
  newlyRecurring: show("newlyRecurring"), noLongerRecurring: show("noLongerRecurring"), changedFrequency: show("changedFrequency") };
if (outPath) fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
