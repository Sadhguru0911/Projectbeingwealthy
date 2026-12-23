/**
 * The version 2 backup (backlog 352, version 2 step V5.1c).
 *
 * A version 1 backup is the app's lists. A version 2 backup is the model's store as it
 * is saved: every collection, including `app` (budgets, cash buffer, chat, saved prompts,
 * the knowledge store, profile answers, card answers, loan schedules and other
 * investments, which are not entities yet), `changes` (the change log, filled at V5.10)
 * and `held` (records the model refused, kept whole).
 *
 * V5_SCOPE.md 7 sketched `{ store, app }`. `app` is a collection of the store, so it
 * travels inside `store`, and one thing is saved and restored, not two.
 *
 * Reading is strict about version 2 and kind about version 1:
 *  - a version 2 file is checked record by record and refused, with the reasons, if
 *    anything in it is wrong. It was written by the app, so a fault means a damaged or
 *    hand-edited file, and restoring half of it would hide that;
 *  - a version 1 file goes through the importer, as it always has, with the residue
 *    laid on so the lists come back exactly (project.js).
 * Either way the file on disk is untouched, so a refusal costs nothing.
 *
 * Pure: no clock, no storage, no React.
 */

import { SCHEMA_VERSION } from "./schema.js";
import { emptyStore, RECORD_COLLECTIONS } from "./store.js";
import { COLLECTION_NAMES } from "./storageInterface.js";
import { importV1Backup } from "./importV1.js";
import * as S from "./schema.js";
import { impossibleLinkIds, removeImpossibleLinks } from "./linkRule.js";
import { openSavedStore } from "./migrate.js";

const VALIDATORS = {
  people: S.validatePerson, institutions: S.validateInstitution, accounts: S.validateAccount, holders: S.validateHolder,
  documents: S.validateDocument, events: S.validateEvent, positions: S.validatePosition, instruments: S.validateInstrument,
  holdings: S.validateHolding, goals: S.validateGoal, allocations: S.validateAllocation, coverage: S.validateCoverage,
  loanScheduleRows: S.validateLoanScheduleRow, loanTerms: S.validateLoanTerms, loanAdjustments: S.validateLoanAdjustment, policies: S.validatePolicy, merchants: S.validateMerchant,
  groups: S.validateGroup, rules: S.validateRule, matches: S.validateMatch, changes: S.validateChange,
};

export const BACKUP_VERSION_2 = 2;

/** The file the app offers to save. `exportedAt` is passed in: this reads no clock. */
export function buildBackupV2(store, exportedAt) {
  return { beingWealthyBackup: true, exportedAt, version: BACKUP_VERSION_2, store };
}

/** Every problem in a store, as readable lines. An empty list means it can be used. */
export function checkStore(store) {
  const problems = [];
  if (!store || typeof store !== "object" || Array.isArray(store)) return ["the file has no store"];
  if (store.schemaVersion !== SCHEMA_VERSION) {
    problems.push(`the file is for model version ${store.schemaVersion}, and this app reads version ${SCHEMA_VERSION}`);
    return problems;
  }
  for (const k of Object.keys(store)) {
    if (k !== "schemaVersion" && !COLLECTION_NAMES.includes(k)) problems.push(`the file has a collection called "${k}", which this app does not know`);
  }
  for (const name of COLLECTION_NAMES) {
    const c = store[name];
    if (c === undefined) continue;
    if (!c || typeof c !== "object" || Array.isArray(c)) { problems.push(`${name} is not a collection`); continue; }
    if (!RECORD_COLLECTIONS.includes(name)) continue;
    for (const [id, rec] of Object.entries(c)) {
      if (!rec || typeof rec !== "object") { problems.push(`${name} ${id}: not a record`); continue; }
      if (rec.id !== id) problems.push(`${name} ${id}: the record's own id is ${JSON.stringify(rec.id)}`);
      for (const p of VALIDATORS[name](rec)) problems.push(`${name} ${id}: ${p}`);
    }
  }
  return problems;
}

/**
 * Read a backup of either version into a store.
 * @returns { store, report, version } where report.problems is empty when it worked;
 *          on any problem the store is empty and must not be used.
 */
export function readBackup(payload) {
  const refuse = (version, ...msgs) => ({ store: emptyStore(), version, report: { imported: {}, notImported: [], gaps: [], coverage: [], problems: msgs } });
  if (!payload || typeof payload !== "object") return refuse(null, "that is not a backup file");
  if (payload.beingWealthyBackup !== true) return refuse(null, "that file does not say it is a Being Wealthy backup");
  const v = payload.version;
  if (v === 1 || v === undefined) {
    const { store, report } = importV1Backup(payload, { residue: true });
    return { store, report, version: 1 };
  }
  if (v === BACKUP_VERSION_2) {
    // A file written in an older data format is brought up to date, one step at a time (migrate.js); one written by a newer
    // version of the app, or one that cannot be brought up, is refused with the reason, and nothing is restored.
    const opened = openSavedStore(payload.store);
    if (opened.status === "newer" || opened.status === "unreadable") return refuse(2, opened.reason);
    // A store written before a linked account was limited to Transfer and Investment (backlog 483) has it taken off, not refused.
    const taken = impossibleLinkIds(opened.store);
    const tidy = taken.events.length || taken.rules.length ? removeImpossibleLinks(opened.store) : opened.store;
    const problems = checkStore(tidy);
    if (problems.length) {
      const shown = problems.slice(0, 20);
      if (problems.length > 20) shown.push(`and ${problems.length - 20} more`);
      return refuse(2, ...shown);
    }
    const store = { ...emptyStore(), ...tidy };
    const counts = {};
    for (const name of RECORD_COLLECTIONS) { const n = Object.keys(store[name] || {}).length; if (n) counts[name] = n; }
    const repaired = taken.events.length || taken.rules.length ? [{ what: "a linked account on a record that cannot have one", count: taken.events.length + taken.rules.length, detail: "only Transfer and Investment can name a linked account; it was taken off and nothing else changed", ids: [...taken.events, ...taken.rules] }] : undefined;
    return { store, version: 2, report: { imported: counts, notImported: [], gaps: [], coverage: [], problems: [], ...(repaired ? { repaired } : {}) } };
  }
  return refuse(v, `this backup is version ${v}; this app reads versions 1 and 2`);
}
