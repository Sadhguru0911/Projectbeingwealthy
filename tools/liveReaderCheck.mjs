#!/usr/bin/env node
/**
 * V5.3d (backlog 505): the live check of the reader fields `incomeKind` and `displayName`. Run it once, on your own machine, with your own Gemini key.
 *
 *   GEMINI_API_KEY=... node tools/liveReaderCheck.mjs            (optional: GEMINI_MODEL=gemini-3.6-flash)
 *   FAKE=1 node tools/liveReaderCheck.mjs                         (no network: a self-test of the checks with canned replies)
 *
 * It sends a handful of statement lines as TEXT (not a whole statement) twice: once with the app's current prompt and schema (with incomeKind and displayName), and once the way
 * the reader asked before (without them). It never reads or writes the app's data. It checks:
 *   1. a dividend credit comes back incomeKind "dividend", an interest credit "interest", and a debit has none;
 *   2. a short code (NTRP, AIXL, PRAJ) comes back with a displayName, and a clear name (Swiggy) does not need one;
 *   3. aiMerchant is the same with and without the new fields (the longer prompt did not move it);
 *   4. a reply that leaves the new fields out entirely (the old way) still gives every row, and the app's readers treat the missing fields as nothing.
 * Prints each line it sent and what came back, so you can judge the displayName suggestions yourself. Exit code 1 if a check fails.
 */
import { AI_MERCHANT_PROMPT, incomeKindOf, displayNameOf } from "../src/inference/aiMerchant.js";

const KEY = process.env.GEMINI_API_KEY, MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash", FAKE = !!process.env.FAKE;
if (!KEY && !FAKE) { console.error("Set GEMINI_API_KEY (or FAKE=1 for the self-test)."); process.exit(2); }

const LINES = [
  { description: "6687496 NACH CR IW: 20260211MA00430000070 ITC LIMITED HDFC04813000023611 560036003", direction: "credit", amount: 5000, want: { incomeKind: "dividend" } },
  { description: "200801 NACH CR IW: 20260209MA00030001110 PRAJ FNL 2025 2026 UTIB01864000028604 560036003", direction: "credit", amount: 2700, want: { incomeKind: "dividend", code: true } },
  { description: "CREDIT INTEREST CAPITALISED 01-07-2026 TO 30-09-2026", direction: "credit", amount: 812, want: { incomeKind: "interest" } },
  { description: "UPI/6123456789/SWIGGY/swiggy@icici/ICIC0000001/Order", direction: "debit", amount: 340, want: { incomeKind: null } },
  { description: "UPI/6123456790/NTRP/ntrp@okhdfcbank/HDFC0000001/payment", direction: "debit", amount: 1250, want: { incomeKind: null, code: true } },
  { description: "UPI/6123456791/AIXL/aixl@icici/ICIC0000001/ticket", direction: "debit", amount: 5400, want: { incomeKind: null, code: true } },
];
const rowProps = (withNew) => ({
  date: { type: "STRING" }, description: { type: "STRING" }, amount: { type: "NUMBER" }, direction: { type: "STRING", enum: ["debit", "credit"] },
  aiMerchant: { type: "STRING", nullable: true }, counterpartyType: { type: "STRING", nullable: true, enum: ["merchant", "person", "unclear"] },
  ...(withNew ? { incomeKind: { type: "STRING", nullable: true, enum: ["dividend", "interest", "other"] }, displayName: { type: "STRING", nullable: true } } : {}),
});
const schemaOf = (withNew) => ({ type: "OBJECT", properties: { rows: { type: "ARRAY", items: { type: "OBJECT", properties: rowProps(withNew), required: ["date", "description", "amount", "direction"] } } }, required: ["rows"] });
const firstNew = AI_MERCHANT_PROMPT.findIndex((l) => /^Also give incomeKind/.test(l));
const promptOf = (withNew) => [
  "Below are lines of a bank statement. Return every line, in order, as a row: date (use 2026-01-01), description exactly as given, amount, direction, and the fields in the schema.",
  ...(withNew ? AI_MERCHANT_PROMPT : AI_MERCHANT_PROMPT.slice(0, firstNew)),
  "", "Lines:", ...LINES.map((l, i) => `${i + 1}. [${l.direction} ${l.amount}] ${l.description}`),
].join("\n");

async function ask(withNew) {
  if (FAKE) return { rows: LINES.map((l) => ({ date: "2026-01-01", description: l.description, amount: l.amount, direction: l.direction,
    aiMerchant: /SWIGGY/.test(l.description) ? "Swiggy" : /NTRP/.test(l.description) ? "Ntrp" : /AIXL/.test(l.description) ? "Aixl" : /PRAJ/.test(l.description) ? "Praj" : /ITC/.test(l.description) ? "Itc Limited" : null, counterpartyType: "merchant",
    ...(withNew ? { incomeKind: l.direction === "credit" ? l.want.incomeKind : null, displayName: l.want.code ? "Full Name Ltd" : null } : {}) })) };
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: promptOf(withNew) }] }], generationConfig: { maxOutputTokens: 4000, responseMimeType: "application/json", responseSchema: schemaOf(withNew) } }),
  });
  const data = await r.json(); if (!r.ok) throw new Error(data.error?.message || "HTTP " + r.status);
  const part = (data.candidates?.[0]?.content?.parts || []).find((p) => typeof p.text === "string" && !p.thought);
  if (!part) throw new Error("No usable response.");
  return JSON.parse(part.text.replace(/```json|```/g, "").trim());
}

let fail = 0; const ok = (label, cond, extra) => { if (!cond) { fail++; console.log("FAIL:", label, extra === undefined ? "" : JSON.stringify(extra)); } else console.log("ok  :", label); };
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const withNew = await ask(true), without = await ask(false);
console.log("\nWhat came back with the new fields:");
withNew.rows.forEach((r, i) => console.log(`  ${i + 1}. aiMerchant=${JSON.stringify(r.aiMerchant)} incomeKind=${JSON.stringify(r.incomeKind)} displayName=${JSON.stringify(r.displayName)}   <- ${LINES[i].description.slice(0, 60)}`));
console.log("");
ok("every line comes back (with the new fields and without)", withNew.rows.length === LINES.length && without.rows.length === LINES.length, [withNew.rows.length, without.rows.length]);
LINES.forEach((l, i) => {
  const r = withNew.rows[i] || {}, kind = incomeKindOf(r.incomeKind);
  ok(`line ${i + 1}: incomeKind ${l.want.incomeKind === null ? "none for a debit" : `"${l.want.incomeKind}"`}`, kind === l.want.incomeKind, { got: r.incomeKind });
  if (l.want.code) ok(`line ${i + 1}: a short code comes with a displayName suggestion (judge it yourself above)`, !!displayNameOf(r.displayName, norm(r.aiMerchant)), { got: r.displayName });
});
ok("a clear name (Swiggy) needs no displayName", !displayNameOf((withNew.rows[3] || {}).displayName, norm((withNew.rows[3] || {}).aiMerchant)) || norm((withNew.rows[3] || {}).displayName) !== norm((withNew.rows[3] || {}).aiMerchant));
const moved = LINES.map((_, i) => [i + 1, (withNew.rows[i] || {}).aiMerchant, (without.rows[i] || {}).aiMerchant]).filter(([, a, b]) => norm(a) !== norm(b));
ok("aiMerchant is the same with and without the new fields", moved.length === 0, moved);
ok("a reply without the new fields reads as nothing", without.rows.every((r) => incomeKindOf(r.incomeKind) === null && displayNameOf(r.displayName) === null));
console.log(fail ? `\n${fail} check(s) FAILED` : "\nall checks passed"); process.exit(fail ? 1 : 0);
