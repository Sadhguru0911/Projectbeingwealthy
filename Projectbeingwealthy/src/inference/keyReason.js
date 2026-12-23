/**
 * Why a row has no AI-read key (backlog 624, step 3; RULE_MATCH_MODEL.md 27.5).
 * A row whose Match key is "bank text" (the AI gave no name, so the key is the app's own reading of the line) gets a short reason, worked out from the row's own fields.
 * No new AI call; nothing here changes a key or a match. The reason is for Review: seeing which rows are weak and why, and setting aside the ones that are expected (bank charges).
 *   "no name printed"          the bank printed no counterparty at all (a charge, interest, a plain narration)
 *   "handle only"              the only counterparty is a UPI handle or a number (the Airtel row: 8447049060@PTYES)
 *   "name printed, AI gave none"  the bank printed a name but the AI returned none (the rows step 5 may name from the printed counterparty)
 *   "name cut short"           the reader marked the printed name as cut off
 *   "AI name failed the check" the AI gave a name that is not in the line at all (step 4, 27.6); it is never used as the key
 * A row whose AI name is exact or close gets "" (its key is ai read; there is nothing to explain), and so does a row whose key is the printed counterparty (`printedKey`, step 5).
 */
import { aiNameUsable } from "./aiMerchant.js";
import { printedKeyOfRow } from "../model/matchOf.js";
export const KEY_REASONS = ["no name printed", "handle only", "name printed, AI gave none", "name cut short", "AI name failed the check"];

const HANDLE = /[A-Za-z0-9._-]+@[A-Za-z0-9]+/;
const NUMBERISH = /^[\d\s+()-]{6,}$/;

export function keyReasonOf(t) {
  if (!t || aiNameUsable(t)) return "";
  if (t.printedKey && printedKeyOfRow(t)) return ""; // the key is the printed counterparty (step 5): nothing to explain
  if (t.aiMerchant) return "AI name failed the check"; // the AI gave a name but it is not in the line (27.6): never used as the key
  const p = t.parts || {};
  const printed = String(p.counterpartyName || "").trim();
  const handle = HANDLE.test(printed) || NUMBERISH.test(printed) || (!printed && (!!String(p.upiId || "").trim() || HANDLE.test(String(t.description || ""))));
  if (handle) return "handle only";
  if (printed) return p.cutShort ? "name cut short" : "name printed, AI gave none";
  return p.cutShort ? "name cut short" : "no name printed";
}

/** The row with its reason written (or taken off when it has none); the same row object when nothing changes. */
export function withKeyReason(t) {
  const want = keyReasonOf(t), have = t.keyReason || "";
  if (want === have) return t;
  if (want) return { ...t, keyReason: want };
  const { keyReason, ...rest } = t;
  return rest;
}
