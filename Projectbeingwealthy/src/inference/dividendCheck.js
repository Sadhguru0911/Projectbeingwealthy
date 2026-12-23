/**
 * V5.3b.4a: the dividend confirm card and the dividend remark on rows (backlog 493, decided 13 Nov).
 *
 * Two readers look at a credit: the plain parser (`dividendRead.js`: is the line a dividend payout, and what tag does it print) and the
 * statement reader (`aiIncomeKind` on the row: dividend, interest or other, and a suggested company name in `aiDisplayName`).
 *   - they agree it is a dividend       -> nothing is asked; the credit is filed Income / Dividend as before;
 *   - the parser reads a dividend payout but the reader says interest or other -> the person is asked;
 *   - the reader says dividend but the line is not a payout the parser reads    -> the person is asked.
 * A row the reader gave no kind for is not asked about (older rows have none, and "not sure" would ask every dividend ever imported): backlog 510.
 * Nothing is saved without the answer. The answer files the rows Income / Dividend, Interest or Others, marks them as decided by the person, and
 * keeps the company name the person confirmed on the row (`confirmedName`). The key the app matches and groups by is never changed.
 *
 * Pure. Dates and money are formatted by the caller.
 */
import { dividendRead } from "./dividendRead.js";

export const DIVIDEND_CHOICES = ["Dividend", "Interest", "Something else"];
const SUB = { "Dividend": "Dividend", "Interest": "Interest", "Something else": "Others" };
const KIND = { "Dividend": "dividend", "Interest": "interest", "Something else": "other" };
const KINDS = ["dividend", "interest", "other"];

/** What the two readers say about one row: null when it is not a credit the check is about, else { ask, why, read, ai }. */
export function dividendVerdict(t) {
  if (!t || t.direction !== "credit" || !t.description || t.incomeKindConfirmed) return null;
  const ai = KINDS.includes(t.aiIncomeKind) ? t.aiIncomeKind : null;
  if (!ai) return null;
  const read = dividendRead(t.description);
  if (read && ai === "dividend") return { ask: false, read, ai };
  if (read) return { ask: true, why: "The line reads as a dividend payout, but the statement reader thinks it is " + (ai === "interest" ? "interest" : "something else") + ".", read, ai };
  if (ai === "dividend") return { ask: true, why: "The statement reader thinks this is a dividend, but the line is not in the usual dividend format.", read: null, ai };
  return null;
}

/** The remark the parser reads from a dividend credit's printed tag, as a patch for `parts`, or null when there is none or the row already has a remark. */
export function dividendRemarkPatch(t) {
  if (!t || !t.description) return null;
  const r = dividendRead(t.description);
  if (!r || !r.remark) return null;
  const had = t.parts && t.parts.remark;
  if (had && (had === r.remark || squash(had) !== squash(r.tag))) return null; // a remark already there is kept, unless it is only the printed tag itself (the parts reader copies it as written)
  return { ...(t.parts || {}), remark: r.remark };
}

/** Every row whose line prints a dividend tag gets the readable remark ("Final dividend 2025-26") in `parts.remark`. It is shown and never used to match
 *  beyond what the matcher already read from the line. A row that already has a remark keeps it, except where that remark is only the tag as printed (the parts reader copies it as written): that becomes the readable form. */
export function withDividendRemarks(transactions) {
  let changed = 0;
  const next = (transactions || []).map((t) => { const p = dividendRemarkPatch(t); if (!p) return t; changed++; return { ...t, parts: p }; });
  return { transactions: changed ? next : transactions, changed };
}

const squash = (x) => String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const mostCommon = (list) => { const m = new Map(); list.filter(Boolean).forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || ""; };

/** One card per payer with at least one row to ask about. deps: { fmtDate(iso), fmtMoney(n) }. Cards carry `dividend: true`, the choices, the suggested name and the reason. */
export function buildDividendCards(transactions, deps) {
  const byKey = new Map();
  const keyOf = (t, read) => String(t.aiKey || (read && read.payer) || t.merchant || t.description).toUpperCase();
  // A payer the person has already answered is not asked about again when a new credit arrives (backlog 611).
  const answered = new Set();
  (transactions || []).forEach((t) => { if (t && t.incomeKindConfirmed) answered.add(keyOf(t, dividendRead(t.description))); });
  (transactions || []).forEach((t) => {
    const v = dividendVerdict(t);
    if (!v || !v.ask) return;
    const key = keyOf(t, v.read);
    if (answered.has(key)) return;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({ t, v });
  });
  const cards = [];
  byKey.forEach((list, key) => {
    const rows = list.map((x) => x.t).sort((a, b) => (a.date < b.date ? 1 : -1));
    const total = rows.reduce((s, t) => s + t.amount, 0);
    const remark = mostCommon(rows.map((t) => (dividendRead(t.description) || {}).remark));
    cards.push({
      key: "dividend:" + key, dividend: true, name: rows.find((t) => t.merchant)?.merchant || key,
      meta: rows.length + (rows.length === 1 ? " credit" : " credits") + " · +" + deps.fmtMoney(total) + " · last " + deps.fmtDate(rows[0].date),
      samples: rows.slice(0, 3).map((t) => ({ id: t.id, date: deps.fmtDate(t.date), text: String(t.description).replace(/\s+/g, " ").slice(0, 90), amount: t.amount, signed: "+" + deps.fmtMoney(t.amount) })),
      more: Math.max(0, rows.length - 3), txnIds: rows.map((t) => t.id), total,
      ask: "Is this a dividend?", why: list[0].v.why, readerSays: list[0].v.ai, remark: remark || null,
      nameSuggest: mostCommon(rows.map((t) => t.confirmedName || t.aiDisplayName)) || "", choices: DIVIDEND_CHOICES,
    });
  });
  return cards.sort((a, b) => b.total - a.total);
}

/** How an answer files a credit (the same fields a dividend row carries today), or null for a choice that is not offered. */
export const dividendFiling = (choice) => (SUB[choice] ? { category: "Income", subCategory: SUB[choice], frequencyClass: "Irregular", frequency: null, control: null } : null);

/** The rows an answer applies to, filed as the person said. `name` is the company name the person confirmed or typed (blank keeps none). */
export function applyDividendAnswer(transactions, ids, choice, name) {
  const filing = dividendFiling(choice);
  if (!filing) return transactions;
  const set = new Set(ids), nm = String(name || "").replace(/\s+/g, " ").trim();
  return transactions.map((t) => (set.has(t.id) ? { ...t, ...filing, handEdited: true, incomeKindConfirmed: KIND[choice], ...(nm ? { confirmedName: nm } : {}) } : t));
}
