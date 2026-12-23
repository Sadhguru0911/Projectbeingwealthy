/**
 * Read a version 1 backup into the model (backlog 352, version 2 step V3).
 *
 * This is the one-time translation the clean break rests on. It runs on an explicit
 * upload, against a file that stays untouched on disk, so getting it wrong costs
 * nothing but a re-import — which is exactly why version 2 is built this way rather
 * than by migrating live data in place (DATA_MODEL.md 9.4).
 *
 * Pure: no clock, no storage, no React. Give it a parsed backup payload and it
 * returns a store, a report of what was translated, and the problems it hit.
 *
 * The report matters as much as the store. A translation that silently drops
 * something is worse than one that refuses, so everything the backup holds is
 * either imported, or listed in `notImported` with the reason. Nothing falls
 * through unmentioned.
 */

import { emptyStore } from "./store.js";
import * as W from "./store.js";
import { fingerprint, isDay, missingLink, hasImpossibleLink, validateEvent, COUNTERPARTY_TYPES, POSITION_STATES, ACCOUNT_IDENTIFIERS, GOAL_EXTRA_FIELDS } from "./schema.js";
import { attachResidue, docIdOfUpload, docIdOfSnapshot, instrumentIdOfHolding } from "./project.js";

const DAY = 86400000;
const utc = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const nextDay = (d) => new Date(utc(d) + DAY).toISOString().slice(0, 10);
const prevDay = (d) => new Date(utc(d) - DAY).toISOString().slice(0, 10);

/** The app writes directions as debit and credit; the model writes them relative
 *  to the account, as out and in. */
const DIRECTION = { debit: "out", credit: "in" };

/** The app's own word for a rule the person typed is "user". */
const RULE_SOURCE = { user: "typed", learned: "learned" };

const day = (v) => (isDay(v) ? v : null);

/** The account's identifiers the model defines, as text; undefined when there are none. */
function identifiersOf(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const out = {};
  for (const k of ACCOUNT_IDENTIFIERS) if (typeof v[k] === "string" && v[k].trim()) out[k] = v[k];
  return Object.keys(out).length ? out : undefined;
}

/** A backup's importedAt is a millisecond timestamp, or occasionally already a day. */
function dayOfStamp(v) {
  if (isDay(v)) return v;
  if (typeof v === "number" && Number.isFinite(v)) return new Date(v).toISOString().slice(0, 10);
  return null;
}

/**
 * Work out the span one upload covers, in the order settled on 26 October:
 * what the statement claims, then its statement date with the previous span's end
 * plus a day, and only then the rows it happened to contain.
 *
 * Rows are the last resort because they invent gaps. Two statements in a real
 * backup end their rows on the 27th while the statement itself runs to the 28th
 * and the 31st, so judging by rows alone would have withheld two month-end
 * balances that are in fact exact.
 */

function goalExtras(g) {
  const out = {};
  for (const k of GOAL_EXTRA_FIELDS) if (g[k] !== undefined) out[k] = g[k];
  return out;
}

export function resolveSpan(upload, previousTo) {
  const claimedFrom = day(upload.extractedPeriodStart), claimedTo = day(upload.extractedPeriodEnd);
  if (claimedFrom && claimedTo) {
    return { claimedFrom, claimedTo, spanSource: "claimed" };
  }
  const stated = day(upload.statementDate);
  if (stated) {
    const from = previousTo && previousTo < stated ? nextDay(previousTo) : day(upload.periodStart);
    if (from && from <= stated) return { claimedFrom: from, claimedTo: stated, spanSource: "statementDate" };
  }
  const from = day(upload.periodStart), to = day(upload.periodEnd);
  if (from && to) return { claimedFrom: null, claimedTo: null, observedFrom: from, observedTo: to, spanSource: "inferredFromRows" };
  return null;
}

/** A statement upload carries a period; a holdings snapshot carries a snapshotId
 *  and a single date; a policy upload carries only a file name. They become
 *  different things, so they are told apart first. */
function uploadKind(u) {
  if (u.snapshotId || u.holdingCount != null) return "snapshot";
  if (u.periodStart || u.periodEnd || u.extractedPeriodStart || u.statementDate) return "statement";
  if (u.fileName || u.kind) return "document";
  return "unknown";
}

export function importV1Backup(payload, options) {
  const opts = options || {};
  const report = {
    imported: {}, coverage: [], notImported: [], gaps: [], problems: [],
  };
  const fail = (m) => { report.problems.push(m); return { store: emptyStore(), report }; };

  if (!payload || typeof payload !== "object") return fail("that is not a backup file");
  if (payload.beingWealthyBackup !== true) return fail("that file does not say it is a Being Wealthy backup");
  const dIn = payload.data;
  if (!dIn || typeof dIn !== "object") return fail("the backup has no data section");
  // The door the rule is kept at (backlog 483): only a Transfer or an Investment can name a linked
  // account, so one found on a row of any other category is taken off here, before the row is
  // written or its residue worked out, and listed in the report. The screens only ever showed the
  // link on a Transfer or Investment, so an Expense carrying one was invisible. A row with no
  // category yet is left alone: it may still become a Transfer.
  const staleLink = hasImpossibleLink;
  const linkRepairs = (Array.isArray(dIn.transactions) ? dIn.transactions : []).filter(staleLink);
  const d = linkRepairs.length
    ? { ...dIn, transactions: dIn.transactions.map((t) => { if (!staleLink(t)) return t; const { linkedAccountId, ...rest } = t; return rest; }) }
    : dIn;
  if (linkRepairs.length) report.repaired = [{ what: "a linked account on a row that cannot have one", count: linkRepairs.length, detail: "only Transfer and Investment rows can name a linked account; it was taken off these rows and nothing else on them changed", rows: linkRepairs.map((t) => ({ id: t.id, category: t.category, was: t.linkedAccountId })) }];

  let store = emptyStore();
  const count = {};
  const bump = (k, n) => { count[k] = (count[k] || 0) + (n == null ? 1 : n); };
  const write = (res, what) => {
    if (res.problems.length) res.problems.forEach((p) => report.problems.push(`${what}: ${p}`));
    else store = res.store;
    return res.problems.length === 0;
  };

  /* ---------------- institutions and accounts ---------------- */

  const institutionIdOf = {};
  for (const name of [...new Set((d.accounts || []).map((a) => a.institution).filter(Boolean))]) {
    const id = fingerprint("institution", name);
    institutionIdOf[name] = id;
    // No type: a backup states the institution's name only, and the account type
    // does not give it away — a real file has an insurer behind a mutual fund
    // account. Absent is honest.
    if (write(W.addInstitution(store, { id, name }), `institution ${name}`)) bump("institutions");
  }

  const accountById = {};
  for (const a of d.accounts || []) {
    accountById[a.id] = a;
    const rec = {
      id: a.id, type: a.type, nickname: a.nickname,
      institutionId: a.institution ? institutionIdOf[a.institution] : undefined,
      // `active` is the free-plan slot flag, NOT open or closed: five of eleven
      // accounts in a real backup are active:false, including the main bank account
      // and the largest holding. Only `status` closes an account.
      status: a.status === "closed" ? "closed" : "open",
      closedOn: a.closedOn,
      // The account's printed numbers (V5.2). Only the kinds the model defines, and only as text;
      // anything else stays with the old record's residue.
      identifiers: identifiersOf(a.identifiers),
    };
    if (Array.isArray(a.coHolderNames) && a.coHolderNames.length) rec.coHolderNames = a.coHolderNames; // D14: only when there are any
    if (write(W.addAccount(store, rec), `account ${a.nickname || a.id}`)) bump("accounts");
  }

  // Accounts the caller already holds, so a few records can be read on their own (a
  // changed transaction, in V5.1e) without the whole account list beside them.
  for (const id of opts.knownAccounts || []) if (!accountById[id]) accountById[id] = { id };

  /* ---------------- documents and coverage ---------------- */

  for (const a of d.accounts || []) {
    const uploads = [...(a.uploadHistory || [])];
    const statements = uploads
      .filter((u) => uploadKind(u) === "statement")
      .sort((x, y) => String(x.periodStart || "").localeCompare(String(y.periodStart || "")));

    for (const u of uploads) {
      const docId = docIdOfUpload(a.id, u);
      const kind = uploadKind(u);
      if (write(W.addDocument(store, {
        id: docId, fileName: u.fileName, kind: u.kind || kind,
        importedAt: dayOfStamp(u.importedAt), accountId: a.id,
        importedAtMs: typeof u.importedAt === "number" && Number.isFinite(u.importedAt) ? u.importedAt : undefined,
      }), `document ${docId}`)) bump("documents");
    }

    let previousTo = null;
    for (const u of statements) {
      const span = resolveSpan(u, previousTo);
      if (!span) { report.notImported.push({ what: "coverage", accountId: a.id, why: "the upload states no span and no rows" }); continue; }
      previousTo = span.claimedTo || span.observedTo || previousTo;
      const rec = {
        accountId: a.id, basis: "observed",
        claimedFrom: span.claimedFrom || undefined, claimedTo: span.claimedTo || undefined,
        observedFrom: day(u.periodStart) || undefined, observedTo: day(u.periodEnd) || undefined,
        statementDate: day(u.statementDate) || undefined,
        spanSource: span.spanSource,
        transactionCount: Number.isInteger(u.transactionCount) ? u.transactionCount : undefined,
      };
      if (write(W.addCoverage(store, rec, { documentId: u.batchId }), `coverage for ${a.nickname || a.id}`)) {
        bump("coverage");
        report.coverage.push({ accountId: a.id, from: span.claimedFrom || span.observedFrom, to: span.claimedTo || span.observedTo, spanSource: span.spanSource });
      }
    }

    /* ---------------- balance readings ---------------- */

    // A reading only reaches balanceHistory once it was trusted on import or
    // confirmed afterwards, so each of these is a real claim. Which of the two it
    // was is not recorded in the backup, so the state is left absent rather than
    // asserted: absent means "not recorded" and is never read as printed.
    for (const h of a.balanceHistory || []) {
      const asOf = day(h.asOfDate) || day(h.date);
      if (!asOf) { report.notImported.push({ what: "balance reading", accountId: a.id, why: "no usable date" }); continue; }
      if (typeof h.balance !== "number") { report.notImported.push({ what: "balance reading", accountId: a.id, why: "no usable balance" }); continue; }
      // The balance is carried across with its sign. Every card in the real data
      // stores what is owed as a positive number, so this changes nothing there;
      // what it fixes is a bank account that is overdrawn, whose negative balance
      // was being read as that much cash in hand.
      // A new import records how the figure was got (printed on the statement, or worked out);
      // an older reading says nothing, and absent is never read as printed.
      const rec = { accountId: a.id, asOf, value: h.balance, documentId: h.importBatchId, state: POSITION_STATES.includes(h.state) ? h.state : undefined };
      if (write(W.addPosition(store, rec, { sourceType: h.importBatchId ? "document" : "typed" }), `balance for ${a.nickname || a.id}`)) bump("positions");
    }

    /* ---------------- policy ---------------- */

    if (a.policy && typeof a.policy === "object") {
      const p = a.policy;
      const rec = {
        id: fingerprint("policy", a.id, p.policyNumber || p.number || ""),
        accountId: a.id, insurer: a.institution,
        number: p.policyNumber || p.number, raw: p,
      };
      if (write(W.addPolicy(store, rec), `policy on ${a.nickname || a.id}`)) bump("policies");
    }
  }

  /* ---------------- events ---------------- */

  const unknownAccount = new Set();
  const noLink = [];
  const events = [];
  for (const t of d.transactions || []) {
    if (!accountById[t.accountId]) { unknownAccount.add(t.accountId); continue; }
    const direction = DIRECTION[t.direction];
    if (!direction) { report.notImported.push({ what: "transaction", id: t.id, why: `direction "${t.direction}" is neither debit nor credit` }); continue; }
    const classification = t.category ? {
      category: t.category, subCategory: t.subCategory || undefined, group: t.group || undefined,
      control: t.control || undefined, necessity: t.necessity || undefined, frequency: t.frequency || undefined,
      frequencyClass: t.frequencyClass || undefined, purpose: t.purpose || undefined,
      linkedAccountId: t.linkedAccountId || undefined,
    } : undefined;
    if (classification && missingLink(classification)) noLink.push({ id: t.id, category: t.category, subCategory: t.subCategory });
    // A record with no id of its own cannot be matched back to the list it came from.
    if (opts.residue && (t.id == null || t.id === "")) continue;
    const parts = t.parts && typeof t.parts === "object" && !Array.isArray(t.parts) ? t.parts : undefined;
    const ev = {
      id: t.id, accountId: t.accountId, date: t.date, amount: t.amount, direction,
      counterparty: t.merchant || t.description, merchantId: t.aiKey || undefined,
      ruleId: t.matchedRuleId || undefined, documentId: t.importBatchId,
      handEdited: t.handEdited === true ? true : undefined, classification,
      sourceType: t.importBatchId ? "document" : "typed",
      // What the description was cut into, and what the person decided about the row
      // (V5.1; GAP_ANALYSIS_READER.md decisions 2 and 5). Each is carried only when it
      // is well formed; anything else stays with the old record's residue.
      description: typeof t.description === "string" ? t.description : undefined,
      parts, channel: parts && typeof parts.mode === "string" ? parts.mode : undefined,
      reference: parts && typeof parts.reference === "string" ? parts.reference : undefined,
      counterpartyType: COUNTERPARTY_TYPES.includes(t.counterpartyType) ? t.counterpartyType : undefined,
      merchantLocked: t.merchantLocked === true ? true : undefined,
      noLinkedAccount: t.noLinkedAccount === true ? true : undefined,
      transferDismissed: t.transferDismissed === true ? true : undefined,
      pendingAccountName: typeof t.pendingAccountName === "string" ? t.pendingAccountName : undefined,
      // The schedule month a loan debit pays for, or "" for answered "not an EMI" (backlog 679, 681)
      emiPeriod: typeof t.emiPeriod === "string" && (t.emiPeriod === "" || /^\d{4}-(0[1-9]|1[0-2])$/.test(t.emiPeriod)) ? t.emiPeriod : undefined,
      // The loan adjustment a lump-sum debit or credit started (backlog 703, 704)
      adjustmentId: typeof t.adjustmentId === "string" && t.adjustmentId.trim() ? t.adjustmentId : undefined,
      emiTieAuto: t.emiTieAuto === "auto" || t.emiTieAuto === "undone" ? t.emiTieAuto : undefined, // 731 step 8: a tie made without a yes ("auto"), or one the person undid ("undone")
      adjustmentDeclined: t.adjustmentDeclined === true ? true : undefined, // answered: not a part-payment (or a disbursement), so not asked again
    };
    // Kept as-is for a version 1 backup: a bad row refuses the whole batch. When the
    // app is reading its own lists (opts.residue) a bad row is set aside whole instead,
    // so one fault never takes the rest of the list with it.
    if (opts.residue) {
      const probs = validateEvent({ ...ev, id: ev.id });
      if (probs.length) { report.problems.push(`transaction ${t.id}: ${probs.join("; ")}`); continue; }
    }
    events.push(ev);
  }
  if (events.length) {
    const res = W.addEvents(store, events, {});
    if (res.problems.length) res.problems.slice(0, 20).forEach((p) => report.problems.push(`transactions: ${p}`));
    else { store = res.store; bump("events", res.added.length); }
  }
  if (unknownAccount.size) report.notImported.push({ what: "transactions", count: unknownAccount.size, why: "they point at an account the backup does not contain" });
  if (noLink.length) {
    // Not a fault in the data. These point at accounts the app does not hold yet,
    // because their statements have not been uploaded: a loan, another bank, a
    // card. The app already detects implied accounts (src/inference/missingObjects)
    // and links the waiting rows when one is added, so these are that feature's
    // input, not a problem to report.
    const by = {};
    noLink.forEach((x) => { const k = `${x.category} / ${x.subCategory || "-"}`; by[k] = (by[k] || 0) + 1; });
    report.impliedAccounts = Object.entries(by).map(([k, n]) => ({ classification: k, count: n }));
    report.gaps.push({
      what: "movements pointing at accounts not yet added",
      count: noLink.length,
      detail: "their statements have not been uploaded, so there is nothing to link to yet. The missing-object detector offers to add the account, and the waiting rows attach when it arrives.",
      byClassification: report.impliedAccounts,
    });
  }

  /* ---------------- holdings ---------------- */

  for (const snap of d.holdingSnapshots || []) {
    const asOf = day(snap.asOfDate);
    if (!asOf || !accountById[snap.accountId]) {
      report.notImported.push({ what: "holdings snapshot", id: snap.id, why: !asOf ? "no usable as-of date" : "unknown account" });
      continue;
    }
    // A snapshot IS a document even when the app recorded no batch id for it, so
    // one is derived from what identifies it. Without this a position read from
    // it is refused for having no document, and the holdings quietly vanish.
    const docId = docIdOfSnapshot(snap, asOf);
    for (const h of snap.holdings || []) {
      const instrumentId = instrumentIdOfHolding(h);
      if (write(W.addInstrument(store, {
        id: instrumentId, name: h.name, isin: h.isin || undefined,
        fundHouse: h.amc || undefined, sectorOrCategory: h.sectorOrCategory || undefined,
        // The kind of statement the row came from (mutual fund, stock, NPS ...), as the
        // reader recorded it. The asset class is not set here: it is read where a
        // document prints it, never worked out (decision 3, V5.4).
        instrumentType: typeof snap.instrumentType === "string" ? snap.instrumentType : undefined,
      }), `instrument ${h.name}`)) bump("instruments");

      const added = W.addHolding(store, { accountId: snap.accountId, instrumentId, folio: h.folioNumber || undefined, status: h.status === "Closed" ? "closed" : "open" });
      if (write(added, `holding ${h.name}`)) bump("holdings");
      const holdingId = added.added[0] && added.added[0].id;

      if (holdingId && typeof h.currentValue === "number") {
        const rec = {
          accountId: snap.accountId, holdingId, asOf, value: h.currentValue,
          units: typeof h.units === "number" ? h.units : undefined,
          investedValue: typeof h.investedValue === "number" ? h.investedValue : undefined,
          documentId: docId, state: "printed",
        };
        if (write(W.addPosition(store, rec, { sourceType: "document" }), `holding reading ${h.name}`)) bump("positions");
      }
    }
    if (typeof snap.totalCurrentValue === "number") {
      // The statement's own invested total travels with its current total, because the
      // portfolio screens read both from the snapshot and the holdings alone cannot
      // stand in for it (a closed position still counts in what was put in).
      const rec = { accountId: snap.accountId, asOf, value: snap.totalCurrentValue, documentId: docId, state: "printed",
        investedValue: typeof snap.totalInvestedValue === "number" ? snap.totalInvestedValue : undefined };
      if (write(W.addPosition(store, rec, { sourceType: "document" }), "snapshot total")) bump("positions");
    }
  }

  /* ---------------- other investments ---------------- */

  // A value the person typed or confirmed, with its date (DATA_MODEL.md 3.12, backlog 663): a Position in the confirmed state on its account.
  // The value of a fixed deposit worked out from its printed terms for one day (a `virtual` entry, model/fdTerms.js) is derived.
  for (const e of d.otherInvestments || []) {
    const asOf = day(e && e.asOfDate);
    if (!e || !accountById[e.accountId] || !asOf || typeof e.currentValue !== "number" || !Number.isFinite(e.currentValue)) {
      report.notImported.push({ what: "other investment entry", id: e && e.id, why: !e || !accountById[e.accountId] ? "unknown account" : !asOf ? "no usable as-of date" : "no usable value" });
      continue;
    }
    const rec = { accountId: e.accountId, asOf, value: e.currentValue, state: e.virtual ? "derived" : "confirmed", investedValue: typeof e.investedValue === "number" && e.investedValue >= 0 ? e.investedValue : undefined };
    if (write(W.addPosition(store, rec, { sourceType: "typed" }), `value for ${e.accountId}`)) bump("positions");
  }

  /* ---------------- groups, merchants, rules ---------------- */

  // A rule that names a group is linked to it by the group's id (backlog 365); the name stays beside it.
  const groupIdByName = new Map();
  for (const g of d.merchantAliases || []) {
    if (opts.residue && (g.id == null || g.id === "")) continue;
    const rec = { id: g.id || fingerprint("group", g.canonical || ""), name: g.canonical, kind: g.type || undefined, members: g.variants || [] };
    if (write(W.addGroup(store, rec), `group ${g.canonical}`)) { bump("groups"); if (rec.name && !groupIdByName.has(String(rec.name).toLowerCase())) groupIdByName.set(String(rec.name).toLowerCase(), rec.id); }
  }

  for (const r of d.rules || []) {
    const rec = {
      id: r.id, pattern: r.pattern, scope: r.scope === "remark" ? "remark" : "counterparty",
      source: RULE_SOURCE[r.source] || "learned", priority: r.priority, matchId: r.matchId || undefined,
      createdAt: dayOfStamp(r.createdAt) || undefined,
      classification: r.category ? {
        category: r.category, subCategory: r.subCategory || undefined, group: r.group || undefined,
        groupId: (r.group && groupIdByName.get(String(r.group).toLowerCase())) || undefined,
        control: r.control || undefined, necessity: r.necessity || undefined, frequency: r.frequency || undefined,
        frequencyClass: r.frequencyClass || undefined, purpose: r.purpose || undefined,
        linkedAccountId: r.linkedAccountId || undefined,
      } : undefined,
    };
    if (write(W.addRule(store, rec), `rule ${r.pattern}`)) bump("rules");
  }

  /* ---------------- goals and allocations ---------------- */

  for (const g of d.goals || []) {
    const rec = {
      id: g.id, name: g.name, goalType: g.type,
      targetAmount: typeof g.costToday === "number" ? g.costToday : undefined,
      targetDate: day(g.targetDate) || undefined,
      // Carried across as they are. These are assumed rates and sit uneasily with
      // the rule against them, which is backlog 362, not something to fix here by
      // dropping the person's own numbers.
      inflationRate: g.inflationRate, returnRate: g.returnRate,
      emergencyMonths: g.emergencyMonths, costIsEstimate: g.costIsEstimate,
      // The day the goal was made and its own plan (V5.1; decision 7). The target date is
      // carried only when the goal already has one; working one out is V5.8a.
      createdOn: dayOfStamp(g.createdAt) || undefined,
      yearsToGoal: typeof g.yearsToGoal === "number" ? g.yearsToGoal : undefined,
      sipPlannedMonthly: typeof g.sipPlannedMonthly === "number" ? g.sipPlannedMonthly : undefined,
      sipStartDate: day(g.sipStartDate) || (g.sipStartDate === "" ? "" : undefined),
      reserveMonthly: typeof g.reserveMonthly === "number" ? g.reserveMonthly : undefined,
      reserveAlready: typeof g.reserveAlready === "number" ? g.reserveAlready : undefined,
      manualLumpsumAllocation: typeof g.manualLumpsumAllocation === "number" ? g.manualLumpsumAllocation : undefined,
      // A4: the fields the goal now holds as defined fields (they used to ride in the residue or did not exist). Only what is there is carried.
      ...goalExtras(g),
    };
    if (write(W.addGoal(store, rec), `goal ${g.name}`)) bump("goals");

    const keys = g.assignedInstrumentKeys || [];
    for (const k of keys) {
      const rec2 = { id: fingerprint("allocation", g.id, k), goalId: g.id, accountId: k };
      const sh = g.assignedShares && g.assignedShares[k];
      if (typeof sh === "number" && sh > 0 && sh < 100) rec2.share = sh; // a whole holding is the default and is stored as no share

      if (write(W.addAllocation(store, rec2), `allocation for ${g.name}`)) bump("allocations");
    }
    if (typeof g.manualLumpsumAllocation === "number" && g.manualLumpsumAllocation > 0 && !keys.length) {
      report.gaps.push({ what: `goal "${g.name}" sets aside a lump sum but names no account`, count: 1, detail: "the amount is on the goal; there is nothing to allocate it against" });
    }
  }

  /* ---------------- loan schedules ---------------- */

  // Oldest import first, so that where two schedules cover the same month the later one is the row that stays (as the app has always merged them).
  for (const sch of [...(d.debtSchedules || [])].sort((x, y) => (x.importedAt || 0) - (y.importedAt || 0))) {
    const docId = sch.batchId || sch.id;
    // The terms and the timing this schedule document printed or was given (V5.5): one record for the document, only what was read.
    const tr = sch.terms && typeof sch.terms === "object" ? sch.terms : {};
    const termsRec = {
      accountId: sch.accountId, importedAt: typeof sch.importedAt === "number" ? sch.importedAt : undefined,
      sanctionedAmount: tr.sanctionedAmount, currentRate: tr.currentRate, originalTermMonths: tr.originalTermMonths, currentEmi: tr.currentEmi,
      rateType: tr.rateType, productCode: tr.productCode, documentDate: tr.documentDate, emiMode: tr.emiMode, firstEmiDate: tr.firstEmiDate,
      paymentTiming: sch.paymentTiming, timingBasis: sch.timingBasis,
    };
    Object.keys(termsRec).forEach((k) => { if (termsRec[k] === undefined || termsRec[k] === null || termsRec[k] === "") delete termsRec[k]; });
    if (sch.accountId && write(W.addLoanTerms(store, termsRec, { documentId: docId }), `loan terms ${docId}`)) bump("loanTerms");
    // A row's closing balance is a Position at the end of the period it closes: the schedule's own claim, not a reading anyone observed
    // (sourceType schedule, DATA_MODEL.md 3.9). One per row, written for every row including those dated ahead.
    const closingOf = (row, rec) => {
      const m = rec.period || (rec.dueDate || "").slice(0, 7);
      if (!row || typeof rec.closingBalance !== "number" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return;
      const y = +m.slice(0, 4), mo = +m.slice(5, 7);
      const last = rec.periodTo || `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`;
      if (write(W.addPosition(store, { id: "loanpos:" + row.id, accountId: rec.accountId, asOf: last, value: rec.closingBalance, documentId: docId, state: "derived" }, { sourceType: "schedule" }), `loan balance ${m}`)) bump("positions");
    };
    // The app saves a schedule's instalments as `entries`, one per month (`period` YYYY-MM); an older backup has `periods` with a day.
    const instalments = Array.isArray(sch.entries) ? sch.entries : (sch.periods || []);
    const monthOf = (v) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(v || "")) ? String(v) : undefined);
    for (const p of instalments) {
      const dueDate = day(p.dueDate) || day(p.date) || undefined;
      const period = monthOf(p.period) || (dueDate ? undefined : monthOf((day(p.fromDate) || "").slice(0, 7)));
      const rec = {
        accountId: sch.accountId, dueDate, period,
        openingBalance: p.openingBalance, instalment: p.emi, principal: p.principal,
        interest: p.interest, closingBalance: p.closingBalance,
        // optional, from a lender's row (backlog 668): the period, the rate that applied, months, the amount in Prep / Adj / Disb
        periodFrom: day(p.fromDate) || undefined, periodTo: day(p.toDate) || undefined,
        adjustment: typeof p.adjustment === "number" ? p.adjustment : undefined, rate: typeof p.rate === "number" ? p.rate : undefined,
        months: Number.isInteger(p.months) ? p.months : undefined, instalmentReceivable: typeof p.emiReceivable === "number" ? p.emiReceivable : undefined,
        // which import it came from, so that where two schedules cover one month the later one is read (as the app has always merged them)
        importedAt: typeof sch.importedAt === "number" ? sch.importedAt : undefined,
      };
      const added = W.addLoanScheduleRow(store, rec, { documentId: docId });
      if (write(added, `loan schedule row ${rec.dueDate || rec.period}`)) { bump("loanScheduleRows"); closingOf(added.added[0], rec); }
    }
    // Disbursements and prepayments are rows too: no instalment, the balance moves by the adjustment. Known by the month they start in.
    for (const a of sch.adjustments || []) {
      const rec = {
        accountId: sch.accountId, period: monthOf(a.period) || monthOf((day(a.fromDate) || "").slice(0, 7)), kind: a.kind, periodFrom: day(a.fromDate) || undefined, periodTo: day(a.toDate) || undefined,
        openingBalance: a.openingBalance, instalment: 0, principal: 0, interest: 0, adjustment: a.amount, closingBalance: a.closingBalance,
        importedAt: typeof sch.importedAt === "number" ? sch.importedAt : undefined,
      };
      const addedAdj = W.addLoanScheduleRow(store, rec, { documentId: docId });
      if (write(addedAdj, `loan ${a.kind} ${rec.period}`)) { bump("loanScheduleRows"); closingOf(addedAdj.added[0], rec); }
    }
  }

  /* ---------------- what this does not carry ---------------- */

  const SETTINGS = {
    cashBuffer: "a setting, not an entity",
    budgets: "a setting, not an entity",
    chatThreads: "conversation history, outside the model",
    savedPrompts: "conversation history, outside the model",
    knowledgeStore: "what the app knows and needs from you; it has its own store",
    cardAnswers: "answers given on review cards; they feed labelling, not the model",
    freeCashSnoozeUntil: "a setting, not an entity",
    homeLayout: "a setting, not an entity",
    actHistory: "a setting, not an entity",
    profile: "joins the model at step V5, with its consolidation (backlog 178)",
  };
  for (const [k, why] of Object.entries(SETTINGS)) {
    const v = d[k];
    const n = Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : v ? 1 : 0;
    if (n) report.notImported.push({ what: k, count: n, why });
  }

  report.imported = count;
  // The app reading its own lists: lay the residue on, so the lists can be given back
  // exactly (project.js). Left off for a version 1 file restored by hand and for the
  // screens' own model, which only read.
  if (opts.residue) store = attachResidue(store, d);
  return { store, report };
}
