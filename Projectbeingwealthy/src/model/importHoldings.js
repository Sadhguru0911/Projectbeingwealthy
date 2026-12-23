/**
 * Importing one holdings statement into the store (backlog 352, version 2 step V5.4).
 *
 * Until now a holdings import was up to three separate writes: a new account (when there
 * was none), then the snapshot, then the account's upload entry and the numbers the
 * statement printed. A fault between them left a snapshot with no upload entry, or an
 * account with no snapshot. This makes it one step, as importStatement.js did for bank
 * and card statements: the whole snapshot is checked first, and either every record is
 * written or none is and the reasons come back.
 *
 * The records themselves are made by the same translator the V5.1 importer uses
 * (importV1.js), reached through the write-through (writeThrough.js): a document, an
 * instrument and a holding for each line, a dated position for each line, and the
 * account's total (with its invested value) as a dated position without a holding.
 * The reader's output is still old-shaped, so the input is too. The old-shape lists come
 * back from the store by the V5.1 projection, so every screen shows what it showed.
 *
 * The seventh identity (reconcile.js, reconcileHoldings: the instrument readings on a date
 * add up to the account total printed for that date) is checked here, on the store as it
 * will be, before the person's data is touched. The model compares to half a paisa. The
 * review step the person has already been through allows Rs 1 either way (it keeps the
 * statement's printed total when it is that close, and the sum of the lines otherwise), so
 * a difference up to Rs 1 is accepted and reported; a bigger one refuses the import.
 *
 * Pure: no clock, no storage, no React. Ids, times and the snapshot are given.
 * Nothing here saves anything; it returns a store, and the caller keeps it only once the
 * person has confirmed. Scaffolding, with project.js: the old-shape work goes at V5.9.
 */

import { importV1Backup } from "./importV1.js";
import { projectAccounts, projectSnapshots } from "./project.js";
import { writeAccountSide } from "./writeThrough.js";
import { reconcileHoldings } from "./reconcile.js";

/** The most the printed total may differ from the sum of the lines and still be kept: the
 *  tolerance the holdings review step has always used (App.jsx reconcileHoldingsTotals). */
export const HOLDINGS_TOTAL_TOLERANCE = 1;

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.slice(0, 10));

/**
 * The account as it stands after the snapshot: its upload entry, and the numbers the
 * statement printed where the account holds none of that kind (never replacing one it
 * has). This is the code that used to run in the app after the snapshot was saved,
 * moved here unchanged.
 */
export function accountAfterHoldings(account, snapshot, identifiers) {
  let ids = account.identifiers;
  for (const [k, v] of Object.entries(identifiers || {})) {
    if (typeof v === "string" && v.trim() && !(ids && ids[k])) ids = { ...ids, [k]: v };
  }
  return {
    ...account,
    ...(ids ? { identifiers: ids } : {}),
    uploadHistory: [...(account.uploadHistory || []), {
      batchId: snapshot.batchId, snapshotId: snapshot.id, asOfDate: snapshot.asOfDate,
      importedAt: snapshot.importedAt, holdingCount: (snapshot.holdings || []).length,
    }],
  };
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
 * Import one holdings snapshot.
 *
 * @param store  the current store
 * @param input  {
 *   account:     { id, institution, nickname, type, assetSubtype? }   an existing account's id, or a new one's; assetSubtype ("NPS" or "ULIP", from the statement's kind) is kept when the account has none
 *   snapshot:    the snapshot, old-shaped: { id, accountId, asOfDate, importedAt, batchId, instrumentType,
 *                totalInvestedValue, totalCurrentValue, reconciled, holdings: [ ... ] }
 *   identifiers: optional { kind: number as printed }  the numbers the statement printed
 * }
 * @returns { ok: true, store, accountId, count, identity }  or  { ok: false, store (the one given, untouched), problems }
 *          identity is the seventh identity's verdict: { ran, ok, sum, printed, difference, withinTolerance }
 */
export function importHoldings(store, input) {
  const fail = (problems) => ({ ok: false, store, problems });
  if (!input || typeof input !== "object") return fail(["nothing to import"]);
  const { account, snapshot } = input;
  if (!account || !account.id) return fail(["the holdings statement has no account"]);
  if (!snapshot || typeof snapshot !== "object") return fail(["the holdings statement has no snapshot"]);
  if (snapshot.accountId !== account.id) return fail(["the snapshot belongs to a different account"]);
  if (!isDay(snapshot.asOfDate)) return fail(["the holdings statement has no usable date"]);
  if (!snapshot.id) return fail(["the snapshot has no id"]);
  if (!Array.isArray(snapshot.holdings) || snapshot.holdings.length === 0) return fail(["the holdings statement has no holdings"]);
  if (typeof snapshot.totalCurrentValue !== "number" || !Number.isFinite(snapshot.totalCurrentValue)) return fail(["the snapshot has no total current value"]);
  const before = projectSnapshots(store);
  if (before.some((s) => s.id === snapshot.id)) return fail([`a snapshot with the id ${snapshot.id} is already in the store`]);
  // Two snapshots of one account on one date would put two sets of lines under one date, and the
  // lines of both would be added against a single total: the seventh identity could not hold.
  // Found on 24 Nov (backlog 606): the old path took such a file in and counted nothing wrong.
  if (before.some((s) => s.accountId === account.id && String(s.asOfDate).slice(0, 10) === snapshot.asOfDate.slice(0, 10))) {
    return fail([`This statement is already imported (this account already has holdings as of ${snapshot.asOfDate.slice(0, 10)}), so nothing was changed. To import it again, delete that snapshot in Accounts first.`]);
  }

  const prevAccounts = projectAccounts(store);
  const found = prevAccounts.find((a) => a.id === account.id);
  const base0 = found
    ? (found.type !== account.type ? { ...found, type: account.type } : found)
    : { id: account.id, institution: account.institution, nickname: account.nickname, type: account.type, uploadHistory: [] };
  // Backlog 639: the kind the statement itself said ("NPS" or "ULIP") is kept on the account, so the charges question does not depend on fund names. Only when the account has none; never overwrites.
  const base = account.assetSubtype && !base0.assetSubtype ? { ...base0, assetSubtype: account.assetSubtype } : base0;
  const nextAccount = accountAfterHoldings(base, snapshot, input.identifiers);
  const nextAccounts = found ? prevAccounts.map((a) => (a === found ? nextAccount : a)) : [...prevAccounts, nextAccount];

  // Check the whole snapshot before writing any of it: the same translator, on this
  // snapshot alone. A record the model refuses, or a line it cannot place, is reported
  // here, and nothing is written.
  const probe = importV1Backup(
    { beingWealthyBackup: true, data: { accounts: [nextAccount], holdingSnapshots: [snapshot] } },
    { residue: true, knownAccounts: Object.keys(store.accounts || {}) },
  );
  const problems = [...probe.report.problems];
  for (const n of probe.report.notImported || []) if (n.what === "holdings snapshot") problems.push(`the snapshot was not imported: ${n.why}`);
  if (problems.length) return fail(problems);

  let s = writeAccountSide(store, "accounts", nextAccounts);
  s = writeAccountSide(s, "holdingSnapshots", [...projectSnapshots(s), snapshot]);

  // Belt and braces: the check above should make this impossible. If the writes still
  // set a record aside, give the store back untouched rather than keep a half-written one.
  const held = newlyHeld(store, s);
  if (held.length) return fail(held.map((h) => `a ${h.list} record was refused: ${h.record && h.record.id}`));
  const back = projectSnapshots(s).find((x) => x.id === snapshot.id);
  if (!back || (back.holdings || []).length !== snapshot.holdings.length) return fail(["the snapshot did not reach the store whole"]);

  // The seventh identity, on the store as it will be.
  const date = snapshot.asOfDate.slice(0, 10);
  const r = reconcileHoldings(s, account.id, date);
  if (!r.ran) return fail([`the seventh identity could not be checked: ${r.reason}`]);
  const withinTolerance = Math.abs(r.difference) <= HOLDINGS_TOTAL_TOLERANCE;
  if (!r.ok && !withinTolerance) {
    return fail([`the holdings add up to ${r.sum} but the account total is ${r.printed} (a difference of ${Math.round(Math.abs(r.difference) * 100) / 100})`]);
  }

  return {
    ok: true, store: s, accountId: account.id, count: snapshot.holdings.length,
    identity: { ran: true, ok: r.ok, sum: r.sum, printed: r.printed, difference: r.difference, withinTolerance },
  };
}
