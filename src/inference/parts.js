/**
 * Parts of a bank description (backlog #239). Pure: no network, no state.
 * Gemini splits each description into the same fixed fields, whatever order the bank printed them in.
 *  - Only the description text is sent (no amounts, dates, accounts).
 *  - Every value must be text printed in that description; a value that is not found in it is dropped and noted.
 *  - Nothing here changes a category, rule, merchant name or group. The parts are only stored and shown.
 */
export const PART_FIELDS = [
  ["counterpartyName", "Counterparty"], ["counterpartyBank", "Bank"], ["mode", "Mode"], ["reference", "Reference"],
  ["ifsc", "IFSC / bank code"], ["account", "Account"], ["upiId", "UPI id"], ["senderName", "Sender"], ["senderPhone", "Sender phone"], ["remark", "Remark"],
];
const KEYS = PART_FIELDS.map((f) => f[0]);

export const PARTS_RULES = [
  "Split each description into these parts. Copy every value EXACTLY as printed in that description. Never complete, translate, correct or add words.",
  "counterpartyName: the person or business on the other side of this transaction. counterpartyBank: the bank printed with that party's name, if any.",
  "mode: the payment channel as printed (e.g. IMPS P2A, NEFT, UPI, NACH, POS). reference: the transaction reference or UTR number. ifsc: an IFSC or bank code as printed (e.g. KKBK, HDFC0000523).",
  "account: an account number or masked account as printed (e.g. X8824). upiId: a UPI handle as printed. senderName and senderPhone: the person who sent or paid, ONLY when the line prints them separately from the counterparty (for example at the end of the line).",
  "remark: only free text a person typed as a note. A name or number that is part of the layout is not a remark.",
  "The order of parts differs between banks and between lines of the same bank; label each part by what it is, not by where it sits.",
  "Use null for any part not printed in the line. Do not use your own knowledge to fill a part (for example a bank name from a bank code).",
  "cutShort: list the part names whose printed text is clearly cut off (for example 'SAMEER GUP', 'Samee'). Do not complete them.",
];

export const PARTS_SCHEMA = {
  type: "ARRAY",
  items: { type: "OBJECT", properties: { i: { type: "INTEGER" }, ...Object.fromEntries(KEYS.map((k) => [k, { type: "STRING", nullable: true }])), cutShort: { type: "ARRAY", items: { type: "STRING" } } }, required: ["i"] },
};

export function partsPrompt(descriptions) {
  return [
    "You are reading bank and card transaction descriptions. For each numbered description return its parts.",
    ...PARTS_RULES,
    "Return a JSON array with one object per description: {\"i\": <the number>, " + KEYS.map((k) => `"${k}": <text or null>`).join(", ") + ", \"cutShort\": [<part names>]}.",
    "Descriptions:",
    ...descriptions.map((d, i) => `${i + 1}. ${String(d).replace(/\s+/g, " ").trim()}`),
  ].join("\n");
}

const squash = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** One Gemini object -> { parts, cutShort, dropped }. A value not found in the description is dropped. */
export function cleanParts(description, raw) {
  const text = squash(description), parts = {}, dropped = [];
  for (const k of KEYS) {
    const v = raw && raw[k] != null ? String(raw[k]).trim() : "";
    if (!v) continue;
    if (text.includes(squash(v))) parts[k] = v; else dropped.push(k);
  }
  const cutShort = (Array.isArray(raw && raw.cutShort) ? raw.cutShort : []).filter((k) => k in parts);
  return { parts, cutShort, dropped };
}

/** Gemini's array -> { description: cleaned }, ignoring numbers that do not exist. */
export function readPartsAnswer(descriptions, answer) {
  const out = {};
  for (const r of Array.isArray(answer) ? answer : []) {
    const d = descriptions[Number(r && r.i) - 1];
    if (d !== undefined) out[d] = cleanParts(d, r);
  }
  return out;
}

/** Rows to read: one entry per distinct description that has no parts stored yet. */
export function descriptionsForParts(transactions) {
  const by = new Map();
  for (const t of transactions || []) {
    const d = String(t.description || "").trim();
    if (!d || t.partsRead) continue;
    if (!by.has(d)) by.set(d, []);
    by.get(d).push(t.id);
  }
  return [...by.entries()].map(([description, ids]) => ({ description, ids }));
}

/** Store the answers on the rows: t.parts (only the parts found), t.partsCut, t.partsDropped, t.partsRead. */
export function applyParts(transactions, answers) {
  return transactions.map((t) => {
    const a = answers[String(t.description || "").trim()];
    if (!a) return t;
    return { ...t, parts: a.parts, partsCut: a.cutShort, partsDropped: a.dropped, partsRead: true };
  });
}

/** The line that rules and the library match against: the description without the sender's own details (last printed name, phone), so a
 *  name that only identifies the person paying - not the other party - can never make a match. Without parts the description is unchanged. */
export function matchText(description, parts) {
  let s = String(description || "");
  if (!parts) return s;
  for (const k of ["senderName", "senderPhone"]) {
    const v = parts[k] && String(parts[k]).trim();
    if (!v) continue;
    const at = s.toUpperCase().lastIndexOf(v.toUpperCase());
    if (at >= 0) s = s.slice(0, at) + " " + s.slice(at + v.length);
  }
  return s;
}
