/**
 * The one place that writes (backlog 352, version 2 step V1).
 *
 * Every write validates and stamps provenance, so nothing reaches the store
 * without saying where it came from. Writes never mutate: each takes the current
 * store and returns a new one, the same discipline the knowledge store uses, so
 * the statefulness lives in the caller that persists the result.
 *
 * Each write returns { store, added, problems }. On a problem the store comes back
 * unchanged and nothing is half-written. Callers decide what to show; this file
 * never throws and never repairs bad input.
 *
 * Nothing here reads the clock. Where a write needs "now" it is passed in, so a
 * sequence of writes across simulated time is deterministic and testable.
 */

import {
  SCHEMA_VERSION, ACCOUNT_CLASS, fingerprint, holdingKey,
  validatePerson, validateInstitution, validateAccount, validateHolder, validateDocument,
  validateEvent, validatePosition, validateInstrument, validateHolding, validateGoal, validateAllocation,
  validateCoverage, validateLoanScheduleRow, validateLoanTerms, validateLoanAdjustment, validatePolicy, validateMerchant, validateGroup, validateRule, validateMatch, validateChange,
} from "./schema.js";

export function emptyStore() {
  return {
    schemaVersion: SCHEMA_VERSION,
    people: {}, institutions: {}, accounts: {}, holders: {}, documents: {},
    events: {}, positions: {}, instruments: {}, holdings: {}, goals: {}, allocations: {},
    coverage: {}, loanScheduleRows: {}, loanTerms: {}, loanAdjustments: {}, policies: {}, merchants: {}, groups: {}, rules: {}, matches: {},
    // V5.1: the change log (built at V5.10), what is not an entity yet (budgets, chat, profile answers ...)
    // and the records the model refused, kept whole so nothing is lost. `app` and `held` are scaffolding.
    changes: {}, app: {}, held: {},
  };
}

function put(store, collection, record) {
  return { ...store, [collection]: { ...store[collection], [record.id]: record } };
}

function result(store, added, problems) {
  return problems.length ? { store, added: [], problems } : { store, added, problems: [] };
}

/* ------------------------------------------------------------------ */
/* Ids                                                                 */
/* ------------------------------------------------------------------ */

/** An event's id, when the caller does not supply one. Built from what the event
 *  is, so the same statement imported twice lands on the same id instead of
 *  creating a duplicate. Counterparty is included because two payments of the same
 *  amount on the same day to different people are different events; a sequence
 *  number separates the ones that are genuinely identical. */
export function eventId(e, seq) {
  return fingerprint("event", e.accountId, e.date, e.amount, e.direction, e.counterparty || "", seq == null ? "" : seq);
}

/** A position's id. One reading per account per date per source document: a second
 *  reading of the same account on the same date from the same document is the same
 *  reading, not a new one. A holding's reading is keyed by the holding too, since
 *  one snapshot carries a reading for every instrument in the account. */
export function positionId(p) {
  return fingerprint("position", p.accountId, p.holdingId || "", p.asOf, p.documentId || p.sourceType);
}

/* ------------------------------------------------------------------ */
/* Writes                                                              */
/* ------------------------------------------------------------------ */

export function addPerson(store, person) {
  const problems = validatePerson(person);
  return result(problems.length ? store : put(store, "people", person), [person], problems);
}

export function addInstitution(store, institution) {
  const problems = validateInstitution(institution);
  return result(problems.length ? store : put(store, "institutions", institution), [institution], problems);
}

/** Class follows from the type and is filled in here rather than asked for, so it
 *  can never disagree with the type. */
export function addAccount(store, account) {
  const withClass = account && account.type ? { ...account, class: ACCOUNT_CLASS[account.type] || account.class } : account;
  const problems = validateAccount(withClass);
  return result(problems.length ? store : put(store, "accounts", withClass), [withClass], problems);
}

/** Holders are keyed by the pair, so the same person cannot be added to the same
 *  account twice in the same role. */
export function addHolder(store, holder) {
  const problems = validateHolder(holder);
  if (problems.length) return result(store, [], problems);
  const rec = { ...holder, id: fingerprint("holder", holder.accountId, holder.personId, holder.role) };
  return result({ ...store, holders: { ...store.holders, [rec.id]: rec } }, [rec], []);
}

export function addDocument(store, document) {
  const problems = validateDocument(document);
  return result(problems.length ? store : put(store, "documents", document), [document], problems);
}

/**
 * Add events, as a batch, because that is how a statement arrives.
 *
 * `provenance` stamps every event in the batch: { documentId, sourceType }. An
 * event that already names its own source keeps it, so a batch can mix a
 * document's own rows with an answer the person gave.
 *
 * All or nothing: if any event in the batch is invalid, none are written and every
 * problem is reported together, because a half-imported statement is worse than a
 * rejected one.
 */
export function addEvents(store, events, provenance) {
  if (!Array.isArray(events)) return result(store, [], ["events must be an array"]);
  const prov = provenance || {};
  const stamped = events.map((e, i) => {
    const withProv = { sourceType: prov.sourceType, documentId: prov.documentId, ...e };
    return { ...withProv, id: e && e.id ? e.id : eventId(withProv, i) };
  });
  const problems = [];
  stamped.forEach((e, i) => validateEvent(e).forEach((p) => problems.push(`event ${i + 1}: ${p}`)));
  if (problems.length) return result(store, [], problems);
  const next = { ...store.events };
  stamped.forEach((e) => { next[e.id] = e; });
  return result({ ...store, events: next }, stamped, []);
}

export function addPosition(store, position, provenance) {
  const prov = provenance || {};
  const withProv = { sourceType: prov.sourceType, documentId: prov.documentId, ...position };
  const rec = { ...withProv, id: position && position.id ? position.id : positionId(withProv) };
  const problems = validatePosition(rec);
  return result(problems.length ? store : put(store, "positions", rec), [rec], problems);
}

export function addInstrument(store, instrument) {
  const problems = validateInstrument(instrument);
  return result(problems.length ? store : put(store, "instruments", instrument), [instrument], problems);
}

/** Keyed by account, instrument and folio, so re-importing a statement lands on the
 *  same holding instead of inventing a second one. */
export function addHolding(store, holding) {
  const rec = holding && holding.accountId && holding.instrumentId && !holding.id
    ? { ...holding, id: holdingKey(holding.accountId, holding.instrumentId, holding.folio) }
    : holding;
  const problems = validateHolding(rec);
  return result(problems.length ? store : put(store, "holdings", rec), [rec], problems);
}

/**
 * Record that a security has appeared under another name, so a holding survives a
 * statement rewording instead of being lost and reinvented (backlog 386).
 *
 * The person confirms the match; nothing here decides that two names are the same
 * thing on its own.
 */
export function addInstrumentAlias(store, instrumentId, alias) {
  const i = store.instruments[instrumentId];
  if (!i) return result(store, [], [`no instrument with id ${instrumentId}`]);
  if (typeof alias !== "string" || alias.trim() === "") return result(store, [], ["an alias must be a name"]);
  const aliases = i.aliases || [];
  if (aliases.includes(alias)) return result(store, [i], []);
  const rec = { ...i, aliases: [...aliases, alias] };
  return result(put(store, "instruments", rec), [rec], []);
}

/** The span one source covers for one account (DATA_MODEL.md 2.5). */
export function addCoverage(store, coverage, provenance) {
  const prov = provenance || {};
  const withProv = { basis: "observed", documentId: prov.documentId, ...coverage };
  const rec = withProv.id ? withProv : { ...withProv, id: fingerprint("coverage", withProv.accountId, withProv.claimedFrom || withProv.observedFrom, withProv.documentId || "") };
  const problems = validateCoverage(rec);
  return result(problems.length ? store : put(store, "coverage", rec), [rec], problems);
}

/** One row of a loan amortisation schedule: a plan, not a money record (3.9). */
export function addLoanScheduleRow(store, row, provenance) {
  const prov = provenance || {};
  const withProv = { status: "due", documentId: prov.documentId, ...row };
  // An instalment keeps the id it always had. A row that only moves the balance gets its kind in the id, so a disbursement
  // and the instalment that starts the same day are two rows, not one. A row with no due date is known by its period (3 Dec).
  const rec = withProv.id ? withProv : { ...withProv, id: fingerprint("loanrow", withProv.accountId, withProv.dueDate || withProv.period, ...(withProv.kind && withProv.kind !== "instalment" ? [withProv.kind] : [])) };
  const problems = validateLoanScheduleRow(rec);
  return result(problems.length ? store : put(store, "loanScheduleRows", rec), [rec], problems);
}

/** The terms and timing one loan schedule document printed (V5.5). One record per document: the id is built from the account and the document. */
export function addLoanTerms(store, terms, provenance) {
  const prov = provenance || {};
  const withProv = { documentId: prov.documentId, ...terms };
  const rec = withProv.id ? withProv : { ...withProv, id: fingerprint("loanterms", withProv.accountId, withProv.documentId || "") };
  const problems = validateLoanTerms(rec);
  return result(problems.length ? store : put(store, "loanTerms", rec), [rec], problems);
}

/** An adjustment to a loan, from any source (3.9, backlog 703). The id is built from the account, the kind, the date and where it came from, so finding it again lands on the same record. */
export function addLoanAdjustment(store, adjustment, provenance) {
  const prov = provenance || {};
  const withProv = { documentId: prov.documentId, ...adjustment };
  if (withProv.documentId == null) delete withProv.documentId;
  const rec = withProv.id ? withProv : { ...withProv, id: fingerprint("loanadj", withProv.accountId, withProv.kind, withProv.effectiveDate || (withProv.effectiveFrom + ".." + withProv.effectiveTo), withProv.source, withProv.sourceRef || "") };
  const problems = validateLoanAdjustment(rec);
  return result(problems.length ? store : put(store, "loanAdjustments", rec), [rec], problems);
}

/**
 * The anchor a loan account summary gives (V5.5, backlog 699): a Position on the loan (printed, derived or confirmed; principal and interest recovered as its
 * breakdown) and a dated terms record. Both are written or neither: one that is refused leaves the store as it was. A later summary adds an anchor and never
 * overwrites an earlier one (the id carries the as-of date); the same summary read twice lands on the same two records.
 */
export function addLoanAnchor(store, anchor, provenance) {
  const prov = provenance || {};
  const a = anchor || {};
  const key = "loananchor:" + a.accountId + ":" + a.asOfDate;
  const breakdown = {};
  if (typeof a.principalRecovered === "number") breakdown.principalRecovered = a.principalRecovered;
  if (typeof a.interestRecovered === "number") breakdown.interestRecovered = a.interestRecovered;
  const position = { sourceType: "document", id: key, accountId: a.accountId, asOf: a.asOfDate, value: a.outstanding, state: a.state, documentId: prov.documentId, ...(Object.keys(breakdown).length ? { breakdown } : {}) };
  const terms = { id: key, accountId: a.accountId, documentId: prov.documentId, ...(a.terms || {}), asOfDate: a.asOfDate };
  Object.keys(position).forEach((k) => position[k] === undefined && delete position[k]);
  Object.keys(terms).forEach((k) => terms[k] === undefined && delete terms[k]);
  const problems = validatePosition(position).concat(validateLoanTerms(terms));
  if (a.state == null) problems.push("an anchor needs its state: printed, derived or confirmed");
  else if (!["printed", "derived", "confirmed"].includes(a.state)) problems.push("an anchor is printed, derived or confirmed; it is never unconfirmed");
  if (problems.length) return result(store, [], problems);
  return result(put(put(store, "positions", position), "loanTerms", terms), [position, terms], []);
}

export function addPolicy(store, policy) {
  const problems = validatePolicy(policy);
  return result(problems.length ? store : put(store, "policies", policy), [policy], problems);
}

export function addMerchant(store, merchant) {
  const problems = validateMerchant(merchant);
  return result(problems.length ? store : put(store, "merchants", merchant), [merchant], problems);
}

export function addGroup(store, group) {
  const problems = validateGroup(group);
  return result(problems.length ? store : put(store, "groups", group), [group], problems);
}

export function addRule(store, rule) {
  const problems = validateRule(rule);
  return result(problems.length ? store : put(store, "rules", rule), [rule], problems);
}

export function addMatch(store, match) {
  const problems = validateMatch(match);
  return result(problems.length ? store : put(store, "matches", match), [match], problems);
}

export function addGoal(store, goal) {
  const problems = validateGoal(goal);
  return result(problems.length ? store : put(store, "goals", goal), [goal], problems);
}

export function addAllocation(store, allocation) {
  const problems = validateAllocation(allocation);
  return result(problems.length ? store : put(store, "allocations", allocation), [allocation], problems);
}

/**
 * Link two events that are the same real movement seen in two accounts: the bank
 * debit and the loan payment, the SIP and the Added, the EPFO credit and the PF
 * withdrawal. The link is what stops one payment being counted twice.
 *
 * The link is symmetric and both events must already exist. A candidate match is
 * shown for the person to confirm; nothing here decides a match on its own.
 */
export function linkEvents(store, idA, idB) {
  const a = store.events[idA], b = store.events[idB];
  const problems = [];
  if (!a) problems.push(`no event with id ${idA}`);
  if (!b) problems.push(`no event with id ${idB}`);
  if (idA === idB) problems.push("an event cannot be linked to itself");
  if (problems.length) return result(store, [], problems);
  const next = { ...store.events, [idA]: { ...a, linkedEventId: idB }, [idB]: { ...b, linkedEventId: idA } };
  return result({ ...store, events: next }, [next[idA], next[idB]], []);
}

/**
 * Set or change an event's classification. This is the only way an event gets its
 * meaning, and it is a separate call from adding the event because the person
 * confirms it in Review. A source may pass a suggested classification when adding;
 * it is stored as a suggestion, not as the answer.
 */
export function classifyEvent(store, id, classification) {
  const e = store.events[id];
  if (!e) return result(store, [], [`no event with id ${id}`]);
  const next = { ...e, classification, classifiedAt: undefined };
  const problems = validateEvent(next);
  if (problems.length) return result(store, [], problems);
  return result({ ...store, events: { ...store.events, [id]: next } }, [next], []);
}

/* ------------------------------------------------------------------ */
/* Replace and remove (V5.1)                                           */
/* ------------------------------------------------------------------ */

const VALIDATE = {
  people: validatePerson, institutions: validateInstitution, accounts: validateAccount, holders: validateHolder,
  documents: validateDocument, events: validateEvent, positions: validatePosition, instruments: validateInstrument,
  holdings: validateHolding, goals: validateGoal, allocations: validateAllocation, coverage: validateCoverage,
  loanScheduleRows: validateLoanScheduleRow, loanTerms: validateLoanTerms, loanAdjustments: validateLoanAdjustment, policies: validatePolicy, merchants: validateMerchant,
  groups: validateGroup, rules: validateRule, matches: validateMatch, changes: validateChange,
};

/** The collections that hold records keyed by id. `app` and `held` are not among them. */
export const RECORD_COLLECTIONS = Object.keys(VALIDATE);

/**
 * Add a record, or replace the one with the same id, validated like every other
 * write. This is what lets a screen that edits a record in place (rename an account,
 * correct a transaction) write through the store without a function per edit.
 */
export function putRecord(store, collection, record) {
  const validate = VALIDATE[collection];
  if (!validate) return result(store, [], [`there is no collection called ${collection}`]);
  const rec = collection === "accounts" && record && record.type ? { ...record, class: ACCOUNT_CLASS[record.type] || record.class } : record;
  const problems = validate(rec);
  if (!problems.length && !(rec && rec.id)) problems.push("a record needs an id");
  return problems.length ? result(store, [], problems) : result(put(store, collection, rec), [rec], []);
}

/** Remove a record by id. Removing one that is not there changes nothing and is not
 *  a problem, because the aim (it is gone) is met. */
export function removeRecord(store, collection, id) {
  if (!VALIDATE[collection]) return result(store, [], [`there is no collection called ${collection}`]);
  if (!store[collection] || !(id in store[collection])) return result(store, [], []);
  const next = { ...store[collection] };
  delete next[id];
  return result({ ...store, [collection]: next }, [], []);
}

export function addChange(store, change) {
  const problems = validateChange(change);
  return result(problems.length ? store : put(store, "changes", change), [change], problems);
}
