/**
 * Importing one bank or card statement into the store (backlog 352, version 2 step V5.2.1).
 *
 * Until now an import was three separate writes: the transactions, then the account's
 * balance history and upload entry, and (inside the labeller, before either was saved)
 * the merchant groups and rules it learned. A fault between them left a statement half
 * in. This makes it one step: the whole statement is checked first, and either every
 * record is written or none is and the reasons come back.
 *
 * The records themselves are made by the same translator the V5.1 importer uses
 * (importV1.js), reached through the write-through (writeThrough.js), so there is one
 * definition of how a statement becomes documents, coverage, events and balance readings.
 * The reader's output is still old-shaped, so the input is too. The old-shape lists come
 * back from the store by the V5.1 projection, so every screen shows what it showed.
 *
 * Pure: no clock, no storage, no React. Ids, times and the labelled rows are given.
 *
 * What stays with the caller, for now: matching rules and labelling the rows (V5.3),
 * the plan-limit check, and the preview-and-confirm step. Nothing here saves anything;
 * it returns a store, and the caller saves it only once the person has confirmed.
 *
 * Scaffolding, with project.js: the old-shape work is deleted at V5.9.
 */

import { importV1Backup } from "./importV1.js";
import { projectAccounts, projectTransactions } from "./project.js";
import { PROJECT, writeAccountSide, writeList } from "./writeThrough.js";

const isNumber = (v) => typeof v === "number" && !Number.isNaN(v);

/** The day before a date: an opening balance is dated the day before the statement's
 *  first transaction, so consecutive statements meet on the same date. */
export function dayBefore(day) {
  const d = new Date(day);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * The account as it stands after the statement: its balance history, upload entry and
 * last known balance. This is the code that used to run inside the app's import,
 * moved here unchanged except that a balance reading may now carry its state.
 *
 * @param account  the account in the old shape (as the screens read it)
 * @param imp      { batchId, importedAt, fileName?, periodStart, periodEnd, transactionCount,
 *                   extractedPeriodStart, extractedPeriodEnd, statementDate,
 *                   parsedBalances: { opening, closing },
 *                   opening: number|undefined, closing: number|undefined,   (the trusted figures)
 *                   openingState?, closingState?,                           ("printed" | "derived")
 *                   identifiers? }                                          (the numbers the statement printed, as printed)
 */
export function accountAfterImport(account, imp) {
  const hasClosing = isNumber(imp.closing);
  const hasOpening = isNumber(imp.opening);
  const dayBeforeEarliest = dayBefore(imp.periodStart);
  let balanceHistory = (account.balanceHistory || []).map((h) => (h.asOfDate ? h : { ...h, asOfDate: h.date }));
  if (hasOpening) {
    balanceHistory = balanceHistory.filter((h) => h.asOfDate !== dayBeforeEarliest);
    balanceHistory.push({ asOfDate: dayBeforeEarliest, balance: imp.opening, importBatchId: imp.batchId, ...(imp.openingState ? { state: imp.openingState } : {}) });
  }
  if (hasClosing) {
    balanceHistory = balanceHistory.filter((h) => h.asOfDate !== imp.periodEnd);
    balanceHistory.push({ asOfDate: imp.periodEnd, balance: imp.closing, importBatchId: imp.batchId, ...(imp.closingState ? { state: imp.closingState } : {}) });
  }
  balanceHistory.sort((x, y) => x.asOfDate.localeCompare(y.asOfDate));
  const pb = imp.parsedBalances || {};
  const uploadHistory = [...(account.uploadHistory || []), {
    batchId: imp.batchId, importedAt: imp.importedAt, periodStart: imp.periodStart, periodEnd: imp.periodEnd, transactionCount: imp.transactionCount,
    extractedPeriodStart: imp.extractedPeriodStart ?? null, extractedPeriodEnd: imp.extractedPeriodEnd ?? null, statementDate: imp.statementDate ?? null,
    // Always recorded, regardless of trust: a figure that was read or worked out still
    // shows here for reference even when it was not trusted enough to feed the dashboard.
    parsedOpeningBalance: pb.opening ?? null,
    parsedClosingBalance: pb.closing ?? null,
    parsedOpeningTrusted: hasOpening,
    parsedClosingTrusted: hasClosing,
    ...(imp.fileName ? { fileName: imp.fileName } : {}),
  }];
  // A number the statement printed is kept on the account when the account has none of
  // that kind yet. One the account already has is never replaced here: a different number
  // is a question for the person (V5.2a), not something an import decides.
  let identifiers = account.identifiers;
  for (const [k, v] of Object.entries(imp.identifiers || {})) {
    if (typeof v === "string" && v.trim() && !(identifiers && identifiers[k])) identifiers = { ...identifiers, [k]: v };
  }
  return {
    ...account,
    ...(identifiers ? { identifiers } : {}),
    lastKnownBalance: hasClosing ? imp.closing : account.lastKnownBalance,
    balanceHistory, uploadHistory,
  };
}

/**
 * Every period-like signal a statement has, as comparable keys: the range of its rows,
 * the range it prints, and the single date it prints. This is the key function the app
 * used (periodKeysFor), unchanged.
 */
export function periodKeys(entry) {
  const keys = [];
  if (entry.periodStart && entry.periodEnd) keys.push(`range:${entry.periodStart}|${entry.periodEnd}`);
  if (entry.extractedPeriodStart && entry.extractedPeriodEnd) keys.push(`range:${entry.extractedPeriodStart}|${entry.extractedPeriodEnd}`);
  if (entry.statementDate) keys.push(`date:${entry.statementDate}`);
  return keys;
}

/** The keys of a statement already in the store, read from its coverage. What was
 *  claimed counts only where the statement itself printed it (spanSource "claimed"):
 *  a span worked out from a statement date is not a second thing the statement said. */
function keysOfCoverage(c) {
  return periodKeys({
    periodStart: c.observedFrom, periodEnd: c.observedTo,
    extractedPeriodStart: c.spanSource === "claimed" ? c.claimedFrom : undefined,
    extractedPeriodEnd: c.spanSource === "claimed" ? c.claimedTo : undefined,
    statementDate: c.statementDate,
  });
}

/**
 * The duplicate-import gate, on the store. Does this account already hold a statement
 * that shares ANY period signal with the candidate? Deliberately not based on matching
 * the transactions' text: text read by the AI is not guaranteed identical between two
 * reads of the same file, so that would fail exactly where it matters.
 *
 * @param candidate { periodStart, periodEnd, extractedPeriodStart, extractedPeriodEnd, statementDate }
 * @returns the statement it matches, as { batchId, periodStart, periodEnd, transactionCount, importedAt }, or null
 */
export function findDuplicateStatement(store, accountId, candidate) {
  const want = periodKeys(candidate || {});
  if (!want.length) return null;
  for (const c of Object.values(store.coverage || {})) {
    if (c.accountId !== accountId) continue;
    if (!keysOfCoverage(c).some((k) => want.includes(k))) continue;
    const doc = (store.documents || {})[c.documentId] || {};
    return {
      batchId: c.documentId, periodStart: c.observedFrom, periodEnd: c.observedTo, transactionCount: c.transactionCount,
      importedAt: doc.importedAtMs != null ? doc.importedAtMs : doc.importedAt,
    };
  }
  return null;
}

/** Records the store holds set aside that were not set aside before. */
function newlyHeld(before, after) {
  const out = [];
  for (const list of Object.keys(after.held || {})) {
    const was = new Set((before.held || {})[list] || []);
    for (const r of after.held[list]) if (!was.has(r)) out.push({ list, record: r });
  }
  return out;
}

/**
 * Import one statement.
 *
 * @param store  the current store
 * @param input  {
 *   account: { id, institution, nickname, type },   an existing account's id, or a new one's
 *   rows:    the new transactions, old-shaped, labelled, each with a unique id and importBatchId,
 *   statement: what accountAfterImport takes (batchId, importedAt, periods, balances ...),
 *   learned: optional [{ list: "merchantAliases" | "rules", update: (prevList) => nextList }]
 *            the groups and rules the labeller learned, written in the same step
 * }
 * @returns { ok: true, store, accountId, count }  or  { ok: false, store (the one given, untouched), problems }
 */
export function importStatement(store, input) {
  const fail = (problems) => ({ ok: false, store, problems });
  if (!input || typeof input !== "object") return fail(["nothing to import"]);
  const { account, rows, statement } = input;
  if (!account || !account.id) return fail(["the statement has no account"]);
  if (!Array.isArray(rows) || rows.length === 0) return fail(["the statement has no transactions"]);
  if (!statement || !statement.batchId || !statement.periodStart || !statement.periodEnd) return fail(["the statement has no batch id or period"]);

  const problems = [];
  const seen = new Set(Object.keys(store.events || {}));
  for (const [i, r] of rows.entries()) {
    if (!r || r.id == null || r.id === "") problems.push(`transaction ${i + 1} has no id`);
    else if (seen.has(r.id)) problems.push(`transaction ${i + 1} has an id that is already used (${r.id})`);
    else seen.add(r.id);
    if (r && r.accountId !== account.id) problems.push(`transaction ${i + 1} belongs to a different account`);
    if (r && r.importBatchId !== statement.batchId) problems.push(`transaction ${i + 1} is not marked as part of this statement`);
  }
  if (problems.length) return fail(problems);

  const prevAccounts = projectAccounts(store);
  const found = prevAccounts.find((a) => a.id === account.id);
  const base = found
    ? (found.type !== account.type ? { ...found, type: account.type } : found)
    : { id: account.id, institution: account.institution, nickname: account.nickname, type: account.type, uploadHistory: [] };
  const nextAccount = accountAfterImport(base, statement);
  const nextAccounts = found ? prevAccounts.map((a) => (a === found ? nextAccount : a)) : [...prevAccounts, nextAccount];

  // Check the whole statement before writing any of it: the same translator, on this
  // statement alone. A record the model refuses is reported here, and nothing is written.
  const probe = importV1Backup(
    { beingWealthyBackup: true, data: { accounts: [nextAccount], transactions: rows } },
    { residue: true, knownAccounts: Object.keys(store.accounts || {}) },
  );
  if (probe.report.problems.length) return fail(probe.report.problems);

  let s = writeAccountSide(store, "accounts", nextAccounts);
  const prevTx = projectTransactions(s);
  s = writeList(s, "transactions", prevTx, [...prevTx, ...rows]);
  for (const u of input.learned || []) {
    if (!PROJECT[u.list]) return fail([`cannot write learned ${u.list}`]);
    const prev = PROJECT[u.list](s);
    s = writeList(s, u.list, prev, u.update(prev));
  }

  // Belt and braces: the check above should make this impossible. If the writes still
  // set a record aside, give the store back untouched rather than keep a half-written one.
  const held = newlyHeld(store, s);
  if (held.length) return fail(held.map((h) => `a ${h.list} record was refused: ${h.record && h.record.id}`));
  for (const r of rows) if (!(r.id in (s.events || {}))) return fail([`transaction ${r.id} did not reach the store`]);

  return { ok: true, store: s, accountId: account.id, count: rows.length };
}
