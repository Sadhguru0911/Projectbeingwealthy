#!/usr/bin/env node
/**
 * V5.3e step 3: what detector v2 would say, read-only (backlog 529, 532, 533, 539).
 *
 *   node tools/recurringReportV2.mjs <backup.json> [out.json]
 *
 * Makes the same piles as tools/recurringReport.mjs (`keyBefore`; a Transfer on a credit card account is left out, 539), then for each pile prints what the stored classification says,
 * what v1 said (dates only), and what v2 says (streams, tolerance, the two optional cards). The library prior comes from the library entry that reads the pile's name, else from the
 * pile's rule group (the most common How often of the library's entries in that group). "asOf" is the latest transaction date in the book. Changes nothing.
 */
import fs from "fs";
import { keyBefore } from "../src/model/commitmentCheck.js";
import { detectFrequency, isRecurringFrequency } from "../src/inference/recurringDetect.js";
import { analysePile, isCardSideTransfer } from "../src/inference/recurringStreams.js";
import { MERCHANT_LIBRARY_V4 } from "../src/inference/merchantLibrary.v4.js";
import { MERCHANT_LIBRARY_ADDITIONS } from "../src/inference/merchantLibrary.additions.js";
import { containsWords, wordsOf } from "../src/model/matchOf.js";

const [, , inPath, outPath] = process.argv;
if (!inPath) { console.error("usage: node tools/recurringReportV2.mjs <backup.json> [out.json]"); process.exit(2); }
const b = JSON.parse(fs.readFileSync(inPath, "utf8")); const d = b.data || b;
const cards = new Set((d.accounts || []).filter((a) => a.type === "creditCard").map((a) => a.id));
const rulesById = new Map((d.rules || []).map((r) => [r.id, r]));
const lib = [...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS].filter((e) => e.category === "Expense");
const asOf = (d.transactions || []).map((t) => (t.date || "").slice(0, 10)).filter(Boolean).sort().pop();

// group-level prior: the most common How often among the library's entries of that group
const groupPrior = new Map();
for (const e of lib) { const g = (groupPrior.get(e.group) || {}); const k = e.frequencyClass || "none"; g[k] = (g[k] || 0) + 1; groupPrior.set(e.group, g); }
const priorFor = (name, ruleGroup) => {
  const hay = wordsOf(name);
  const e = lib.find((x) => (x.patterns || []).some((p) => containsWords(hay, p)));
  if (e) return e.frequencyClass ? { frequencyClass: e.frequencyClass, frequency: e.frequency || null, source: "library entry: " + e.merchant } : { frequencyClass: null, source: "library entry: " + e.merchant + " (expects nothing)" };
  const g = ruleGroup && groupPrior.get(ruleGroup);
  if (g) { const top = Object.entries(g).sort((a, c) => c[1] - a[1])[0]; if (top[0] !== "none" && top[1] / Object.values(g).reduce((s, n) => s + n, 0) >= 0.6) return { frequencyClass: top[0], frequency: null, source: "library group: " + ruleGroup }; }
  return null;
};

const piles = new Map();
for (const t of d.transactions || []) {
  if (!t.date || isCardSideTransfer(t, cards)) continue;
  const key = keyBefore(t, d.merchantAliases || []);
  if (!piles.has(key)) piles.set(key, { key, name: t.merchant || t.description, rows: [], ruleGroup: null });
  const p = piles.get(key); p.rows.push({ date: t.date.slice(0, 10), amount: t.amount, fc: t.frequencyClass, f: t.frequency });
  const r = t.matchedRuleId && rulesById.get(t.matchedRuleId); if (r && r.group && !p.ruleGroup) p.ruleGroup = r.group;
  if (r && (r.source === "user" || r.priority >= 1000)) p.ruleDeclared = true; // typed or taught by the person (tiers 3 and 2); an automatic rule (tier 1) is not an answer
  if (t.handEdited) p.handEdited = (p.handEdited || 0) + 1;
}
const list = [...piles.values()].map((p) => {
  const dates = p.rows.map((r) => r.date);
  const rec = p.rows.filter((r) => r.fc === "Recurring"), storedRecurring = rec.length > p.rows.length / 2;
  const tally = {}; rec.forEach((r) => { if (r.f) tally[r.f] = (tally[r.f] || 0) + 1; });
  const storedFrequency = storedRecurring ? (Object.entries(tally).sort((a, c) => c[1] - a[1])[0] || [null])[0] : null;
  const v1 = detectFrequency(dates), prior = priorFor(p.name, p.ruleGroup);
  const declared = !!p.ruleDeclared || (p.handEdited || 0) > p.rows.length / 2;
  const v2 = analysePile({ rows: p.rows, prior, asOf, declared });
  const v1Rec = isRecurringFrequency(v1.frequency), v2Rec = isRecurringFrequency(v2.frequency);
  return { name: p.name, key: p.key, rows: p.rows.length, stored: storedRecurring ? "Recurring " + (storedFrequency || "?") : "not Recurring", v1: v1.frequency, v1Recurring: v1Rec,
    v2: v2.frequency, v2Recurring: v2Rec, declared, v2Confidence: v2.confidence, split: v2.split, streams: v2.streams, other: v2.other, prior: prior ? prior.source + (prior.frequencyClass ? " = " + prior.frequencyClass : "") : null,
    cardStillExpected: v2.cards.stillExpected, cardIsRecurring: p.key.endsWith(":Expense") ? v2.cards.isRecurring : null }; // 533 is asked about spending only: a Transfer (a card bill, an EMI) is a commitment through its account
});
const big = list.filter((x) => x.rows >= 3);
const count = (xs, f) => xs.filter(f).length;
const out = { asOf, piles: list.length, pilesOf3OrMore: big.length,
  storedRecurring: count(list, (x) => x.stored.startsWith("Recurring")), v1Recurring: count(list, (x) => x.v1Recurring), v2Recurring: count(list, (x) => x.v2Recurring), split: count(list, (x) => x.split),
  v2GainedOverV1: big.filter((x) => x.v2Recurring && !x.v1Recurring).map((x) => x.name), v2LostOverV1: big.filter((x) => !x.v2Recurring && x.v1Recurring).map((x) => x.name),
  stillExpectedCards: big.filter((x) => x.cardStillExpected.length).map((x) => ({ name: x.name, ...x.cardStillExpected[0] })), isRecurringCards: big.filter((x) => x.cardIsRecurring).map((x) => ({ name: x.name, frequency: x.v2, prior: x.prior })),
  list };
if (outPath) fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
const names = ["Google Play", "Cred", "Airtel", "Sbi Cards", "Guddu", "Sai Ram Condiments", "Mango Hypermarket", "Vinod Kumar G Subramany", "Nozrul Hussain", "Siddalingappa", "Reeja Sebastian", "Vivish Technologies", "CHRG ON", "CHRG GST FOR"];
console.log("asOf", asOf, "| piles", out.piles, "| of 3+", out.pilesOf3OrMore, "| stored Recurring", out.storedRecurring, "| v1 Recurring", out.v1Recurring, "| v2 Recurring", out.v2Recurring, "| split piles", out.split);
for (const n of names) for (const x of list.filter((y) => (y.name || "").toLowerCase() === n.toLowerCase() || (y.name || "").toLowerCase().startsWith(n.toLowerCase()))) {
  console.log("\n" + x.name + " (" + x.rows + " rows) stored: " + x.stored + " | v1: " + x.v1 + " | v2: " + x.v2 + (x.v2Confidence ? " (" + x.v2Confidence + ")" : "") + (x.prior ? " | prior: " + x.prior : ""));
  x.streams.filter((s) => s.frequency).forEach((s) => console.log("   stream " + s.kind + " n=" + s.count + " " + s.frequency + (s.confidence ? "/" + s.confidence : "") + (s.tolerated ? " (tolerant)" : "") + " day~" + s.dayOfMonth + " amt " + Math.round(s.amountMin) + "-" + Math.round(s.amountMax) + " last " + s.last));
  if (x.cardStillExpected.length) console.log("   CARD 532 still expected? " + JSON.stringify(x.cardStillExpected));
  if (x.cardIsRecurring) console.log("   CARD 533 is this recurring? " + JSON.stringify(x.cardIsRecurring));
}
console.log("\nv2 recurring where v1 was not (3+ rows):", out.v2GainedOverV1.join(", ") || "none");
console.log("v1 recurring where v2 is not (3+ rows):", out.v2LostOverV1.join(", ") || "none");
console.log("card 532 candidates:", out.stillExpectedCards.length, "| card 533 candidates:", out.isRecurringCards.length);
