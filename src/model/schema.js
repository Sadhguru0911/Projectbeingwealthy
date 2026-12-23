/**
 * The data model's shapes and validators (backlog 352, version 2 step V1).
 *
 * This file is pure: no storage, no React, no dates read from the clock. It says
 * what each entity is and what makes one valid, and nothing else. DATA_MODEL.md
 * sections 2 to 6 are the design; this is that design in code.
 *
 * Two ideas carry most of the weight:
 *
 *  - Everything stored is an entity. Event and Position are the two that record
 *    money that exists; every other entity is a thing those records point at.
 *
 *  - There is no "kind" attribute on an event. What an event IS comes from its
 *    classification and nothing else (DATA_MODEL.md 3.2), confirmed by the person
 *    in Review. A source may suggest a classification; it never sets one silently.
 *
 * Validators return an array of plain-English problems, empty when valid. They
 * never throw and never repair: a caller decides what to do with a problem. This
 * is the same shape the EPF passbook reader uses for its own checks.
 */

export const SCHEMA_VERSION = 3;

/* ------------------------------------------------------------------ */
/* Fixed lists                                                         */
/* ------------------------------------------------------------------ */

/** Account types, named exactly as the app already names them, so the version 1
 *  importer (step V3) maps across without a translation table. "fd" is new and
 *  unused until backlog 359. "statementAsset" is deliberately absent: it was
 *  migrated into otherInvestment and must not come back. */
export const ACCOUNT_TYPES = ["bank", "creditCard", "debt", "demat", "mutualFund", "otherInvestment", "fd", "insurance"];

/** Asset, liability, or neither. Insurance is "none": a policy holds no balance of
 *  the person's own. A ULIP's fund value reaches net worth through the investment
 *  account its statement creates, never through the policy, which is what keeps the
 *  same money from being counted twice (DATA_MODEL.md 6). */
export const ACCOUNT_CLASS = {
  bank: "asset", demat: "asset", mutualFund: "asset", otherInvestment: "asset", fd: "asset",
  creditCard: "liability", debt: "liability",
  insurance: "none",
};

/** Relative to the account the event sits in. On a bank account "in" is money
 *  arriving; on a credit card "out" is a purchase, which increases what is owed. */
export const DIRECTIONS = ["in", "out"];

/** The app's own taxonomy, unchanged (App.jsx). Expense sub-categories are open,
 *  so they are not listed and not checked against a list. */
export const CATEGORIES = ["Income", "Expense", "Investment", "Transfer"];
export const SUB_CATEGORIES = {
  Income: ["Salary", "Dividend", "Rent", "Interest", "Others"],
  Investment: ["Add", "Redemption"],
  Transfer: ["Self", "External", "Debt Payment", "Debt Add"],
  Expense: null, // open list
};

/** One record per organisation whatever role it plays, so an insurer is an
 *  institution with that type and not a separate entity (decided 23 Oct). */
export const INSTITUTION_TYPES = ["bank", "insurer", "employer", "epfo", "fundHouse", "nbfc", "broker"];

/** A person's link to an account. An account has holders, not one owner. */
export const HOLDER_ROLES = ["sole", "joint", "addOn", "nominee"];

/** How a person relates to the one using the app (GOALS_AND_PROFILES_DESIGN.md 2.4). "self" is the first
 *  person created, before anything is uploaded (data format 2). */
export const PERSON_RELATIONS = ["self", "partner", "child", "parent", "other"];
/** Where a person record came from. */
export const PERSON_SOURCES = ["asked", "imported", "inferred"];
/** A name a person appears under: only a confirmed one is used to recognise them. */
export const PERSON_NAME_STATES = ["confirmed", "candidate", "rejected"];

/** Where a record came from. Provenance, not classification: this says nothing
 *  about what an event means (DATA_MODEL.md 3.2). "schedule" is a contractual
 *  figure read off an amortisation schedule rather than a balance anyone observed. */
export const SOURCE_TYPES = ["document", "schedule", "typed", "derived", "answer"];

/** How good a position's claim is (DATA_MODEL.md 3.8). The app records one boolean
 *  today, which merges "the statement printed it" with "we derived it and the
 *  reconciliation cleared". Those are kept apart here, and absent is a real fifth
 *  state: eight of seventeen uploads in a real backup carry no flag, and absent
 *  must never be read as printed. */
export const POSITION_STATES = ["printed", "derived", "confirmed", "unconfirmed"];

/** A coverage record is either what a statement actually covered, or what a loan
 *  schedule lays out in advance. */
export const COVERAGE_BASIS = ["observed", "scheduled"];

/** Where a loan schedule row stands. A row is a plan until its instalment happens. */
export const SCHEDULE_ROW_STATUS = ["due", "paid", "missed"];
/** When a loan's EMI leaves the bank: in the month after the period it pays for (arrears) or in that month (advance). Backlog 677, 3 Dec. */
export const PAYMENT_TIMINGS = ["arrears", "advance"];
/** Where a loan's saved timing came from: read off the schedule, or the person's answer (backlog 681). */
export const TIMING_BASES = ["schedule", "you"];
/** What a schedule row is: an instalment (the default), or a row that only moves the balance (backlog 668, 3 Dec). */
export const SCHEDULE_ROW_KINDS = ["instalment", "disbursement", "prepayment"];

/** Identifiers issued to a person span all of that person's accounts; identifiers
 *  issued for one account belong to the account (DATA_MODEL.md 4). */
export const PERSON_IDENTIFIERS = ["uan", "pan", "aadhaar", "dateOfBirth"];

/** Identifiers issued for one account, as printed (V5.0, backlog 414; decided 29 Oct,
 *  backlog 441). The whole number is kept as the document printed it, so a number the
 *  statement prints already masked is kept masked, and a full number can be typed on the
 *  account. The screens show it masked, with an eye to reveal it. The last four are enough
 *  to route a statement to its account; they are worked out from the number when needed
 *  (intake/accountIdentity.js), and accountLast4 and cardLast4 remain for a number only
 *  its last four are known of. */
export const ACCOUNT_IDENTIFIERS = ["accountNumber", "accountLast4", "ifsc", "customerId", "cardNumber", "cardLast4", "dpId", "clientId", "loanAccountNumber", "policyNumber", "pran", "memberId", "establishmentId"];

/** Who the other side of an event is, as the reader sorts it. A payment to a person
 *  has no merchant (V5.0, backlog 415). */
export const COUNTERPARTY_TYPES = ["merchant", "person", "unclear"];

/** What changed a label, for the change log built at V5.10 (backlog 432). */
export const CHANGE_CAUSES = ["you", "rule", "import", "merge", "engine"];

/* ------------------------------------------------------------------ */
/* Small checks shared by the validators                               */
/* ------------------------------------------------------------------ */

/** A real calendar day as YYYY-MM-DD. Date.parse accepts 31 February and rolls it
 *  forward, so the parsed date is written back out and compared. */
export function isDay(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Money is a finite number and never negative: direction is stored separately
 *  (DATA_MODEL.md 6). Zero is allowed; a zero-value position is a real reading. */
export function isMoney(n) {
  return typeof n === "number" && Number.isFinite(n) && n >= 0;
}

/** Money comparison. Amounts are rupees with paise as decimals, so two figures that
 *  should be equal can differ in the last bits after adding many of them. Half a
 *  paisa is below anything a statement prints. This is float tolerance, not a
 *  financial threshold, and nothing about the figures themselves is assumed. */
export const MONEY_EPSILON = 0.005;
export function sameMoney(a, b) {
  return typeof a === "number" && typeof b === "number" && Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) < MONEY_EPSILON;
}

function nonEmpty(s) { return typeof s === "string" && s.trim() !== ""; }

/** A stable id built from what the record is, so importing the same statement twice
 *  produces the same id instead of a duplicate. The same approach as the knowledge
 *  store's fingerprint. */
export function fingerprint(prefix, ...parts) {
  const body = parts.map((p) => String(p == null ? "" : p).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")).join(":");
  return prefix + ":" + body;
}

/* ------------------------------------------------------------------ */
/* Validators                                                          */
/* ------------------------------------------------------------------ */

export function validatePerson(p) {
  const out = [];
  if (!p || typeof p !== "object") return ["a person must be an object"];
  if (!nonEmpty(p.id)) out.push("a person needs an id");
  if (!nonEmpty(p.name)) out.push("a person needs a name");
  if (p.dateOfBirth != null && !isDay(p.dateOfBirth)) out.push("date of birth must be a real calendar day (YYYY-MM-DD)");
  // Data format 2 (GOALS_AND_PROFILES_DESIGN.md 2.4). Every field is optional; a person made before format 2 has none.
  if (p.relation != null && !PERSON_RELATIONS.includes(p.relation)) out.push(`relation must be one of: ${PERSON_RELATIONS.join(", ")}`);
  if (p.source != null && !PERSON_SOURCES.includes(p.source)) out.push(`source must be one of: ${PERSON_SOURCES.join(", ")}`);
  ["tracked", "confirmed", "isDependant"].forEach((k) => { if (p[k] != null && typeof p[k] !== "boolean") out.push(`${k} must be true or false`); });
  if (p.printedRelation != null && typeof p.printedRelation !== "string") out.push("printedRelation must be text");
  if (p.names != null) {
    if (!Array.isArray(p.names)) out.push("names must be a list");
    else p.names.forEach((n, i) => {
      if (!n || typeof n !== "object" || !nonEmpty(n.name)) out.push(`names ${i + 1}: needs a name`);
      else if (!PERSON_NAME_STATES.includes(n.state)) out.push(`names ${i + 1}: state must be one of: ${PERSON_NAME_STATES.join(", ")}`);
    });
  }
  ["age", "retirementAge", "planningAge"].forEach((k) => {
    if (p[k] != null && !(typeof p[k] === "number" && Number.isFinite(p[k]) && p[k] >= 0 && p[k] <= 130)) out.push(`${k} must be a number from 0 to 130`);
  });
  if (p.ageAsOf != null && !isDay(p.ageAsOf)) out.push("ageAsOf must be a real calendar day (YYYY-MM-DD)");
  // Data format 3 (A5): a person's own identifiers, as printed (a statement may print them masked), kept for linking their accounts later.
  if (p.identifiers != null) {
    if (typeof p.identifiers !== "object" || Array.isArray(p.identifiers)) out.push("identifiers must be an object");
    else Object.entries(p.identifiers).forEach(([k, v]) => {
      if (!PERSON_IDENTIFIERS.includes(k) || k === "dateOfBirth") out.push(`identifier "${k}" is not one of: ${PERSON_IDENTIFIERS.filter((x) => x !== "dateOfBirth").join(", ")}`); // the date of birth is the person's own field
      else if (v != null && typeof v !== "string") out.push(`identifier "${k}" must be text as printed`);
    });
  }
  // Data format 3 (family and names answers held as people; backlog 768). Optional text: where the answer came from and when, what the age said it was as of if that was not a day, a doubt about the relation, the account a family member was read from.
  ["answerSource", "answeredAt", "ageAtText", "doubt", "fromAccountId", "namesSource", "namesAt"].forEach((k) => { if (p[k] != null && typeof p[k] !== "string") out.push(`${k} must be text`); });
  return out;
}

/** Type may be absent. A backup holds the institution's name and nothing else, and
 *  the type cannot be read off the account type without guessing: a real file has
 *  an insurer sitting behind a mutual fund account. Absent is honest; wrong is not. */
export function validateInstitution(i) {
  const out = [];
  if (!i || typeof i !== "object") return ["an institution must be an object"];
  if (!nonEmpty(i.id)) out.push("an institution needs an id");
  if (!nonEmpty(i.name)) out.push("an institution needs a name");
  if (i.type != null && !INSTITUTION_TYPES.includes(i.type)) out.push(`institution type must be one of: ${INSTITUTION_TYPES.join(", ")}`);
  return out;
}

export function validateAccount(a) {
  const out = [];
  if (!a || typeof a !== "object") return ["an account must be an object"];
  if (!nonEmpty(a.id)) out.push("an account needs an id");
  if (!ACCOUNT_TYPES.includes(a.type)) out.push(`account type must be one of: ${ACCOUNT_TYPES.join(", ")}`);
  else if (a.class != null && a.class !== ACCOUNT_CLASS[a.type]) out.push(`an account of type ${a.type} is ${ACCOUNT_CLASS[a.type]}, not ${a.class}`);
  // Data format 3 (A5; decision D14): the other holders printed on a joint account, as text, in the order printed. A joint account counts under its primary holder only; these are kept so the people can be linked when the family feature ships.
  if (a.coHolderNames != null) {
    if (!Array.isArray(a.coHolderNames)) out.push("coHolderNames must be a list");
    else a.coHolderNames.forEach((n, i) => { if (typeof n !== "string" || !n.trim()) out.push(`coHolderNames ${i + 1}: must be a name as printed`); });
  }
  if (a.identifiers != null && typeof a.identifiers !== "object") out.push("identifiers must be an object");
  else if (a.identifiers) {
    Object.entries(a.identifiers).forEach(([k, v]) => {
      if (!ACCOUNT_IDENTIFIERS.includes(k)) out.push(`identifier "${k}" is not one of: ${ACCOUNT_IDENTIFIERS.join(", ")}`);
      else if (v != null && typeof v !== "string") out.push(`identifier "${k}" must be text as printed`);
    });
  }
  return out;
}

export function validateHolder(h) {
  const out = [];
  if (!h || typeof h !== "object") return ["a holder must be an object"];
  if (!nonEmpty(h.personId)) out.push("a holder needs a personId");
  if (!nonEmpty(h.accountId)) out.push("a holder needs an accountId");
  if (!HOLDER_ROLES.includes(h.role)) out.push(`holder role must be one of: ${HOLDER_ROLES.join(", ")}`);
  // Data format 2: the one holder an account is filed under; a joint account is counted once, under this holder.
  if (h.primary != null && typeof h.primary !== "boolean") out.push("primary must be true or false");
  return out;
}

export function validateDocument(d) {
  const out = [];
  if (!d || typeof d !== "object") return ["a document must be an object"];
  if (!nonEmpty(d.id)) out.push("a document needs an id");
  if (d.importedAt != null && !isDay(d.importedAt)) out.push("importedAt must be a real calendar day (YYYY-MM-DD)");
  // The moment of import to the millisecond: the day alone cannot say which of two
  // same-day uploads came first, and the drawer shows the time (backlog 425).
  if (d.importedAtMs != null && !(typeof d.importedAtMs === "number" && Number.isFinite(d.importedAtMs))) out.push("importedAtMs must be a millisecond timestamp");
  return out;
}

/**
 * A classification is optional on an event until the person confirms it in Review,
 * so an unclassified event is valid. What is checked is that a classification that
 * IS present is a real one.
 *
 * The link to the account on the other side is WANTED but not required. Requiring
 * it was wrong, and importing a real backup is what showed it: 46 of 79 confirmed
 * transfers have no link — 22 debt payments to a loan the app does not hold, 19
 * between the person's own accounts where no match was made, and 5 marked External,
 * which by definition have no account on this side of the fence. Refusing to record
 * something the person already confirmed would be the worse error. The gap is
 * reported instead, by linkExpected below.
 */
export function validateClassification(c) {
  const out = [];
  if (c == null) return out;
  if (typeof c !== "object") return ["a classification must be an object"];
  if (!CATEGORIES.includes(c.category)) out.push(`category must be one of: ${CATEGORIES.join(", ")}`);
  else {
    const subs = SUB_CATEGORIES[c.category];
    if (subs && c.subCategory != null && !subs.includes(c.subCategory)) out.push(`${c.category} sub-category must be one of: ${subs.join(", ")}`);
    if (nonEmpty(c.necessity) && !["Necessary", "Lifestyle"].includes(c.necessity)) out.push("necessity must be Necessary or Lifestyle");
    if (nonEmpty(c.linkedAccountId) && !canCarryLink(c.category, c.subCategory)) out.push(`a ${c.category}${c.subCategory === "External" ? " / External" : ""} cannot name a linked account: only a Transfer (not External) or an Investment can`);
  }
  return out;
}

/**
 * Whether this classification ought to name an account on the other side.
 *
 * True where the money really did go to another account the app could hold: a
 * transfer between your own accounts, a debt payment, money added to or taken out
 * of an investment. False for External, where the other side is outside your
 * accounts, and for Income and Expense, which stay where they are.
 */
export function linkExpected(c) {
  if (!c || typeof c !== "object") return false;
  if (c.category === "Investment") return true;
  if (c.category === "Transfer") return c.subCategory !== "External";
  return false;
}

/**
 * Only a Transfer or an Investment can name an account on the other side. An Expense
 * or an Income stays where it is, so a classification of either carries no linked
 * account (decided 13 Nov: the model does not allow it, rather than leaving every
 * screen to remember to clear it). Backlog 483.
 */
export const LINKABLE_CATEGORIES = ["Transfer", "Investment"];
export const canCarryLink = (category, subCategory) => LINKABLE_CATEGORIES.includes(category) && !(category === "Transfer" && subCategory === "External"); // External: the other side is outside your accounts (decided 13 Nov)
/** An old-style row that names a linked account its category cannot have. A row with no category yet is not one: it may still become a Transfer. */
export const hasImpossibleLink = (t) => !!(t && t.linkedAccountId && t.category && !canCarryLink(t.category, t.subCategory));

/** A classification that ought to name the other account but does not. The event is
 *  valid; this is what a caller uses to show the gap rather than hide it. */
export function missingLink(c) {
  return linkExpected(c) && !nonEmpty(c.linkedAccountId);
}

export function validateEvent(e) {
  const out = [];
  if (!e || typeof e !== "object") return ["an event must be an object"];
  if (!nonEmpty(e.id)) out.push("an event needs an id");
  if (!nonEmpty(e.accountId)) out.push("an event needs an accountId");
  if (!isDay(e.date)) out.push("an event needs a date as a real calendar day (YYYY-MM-DD)");
  if (!isMoney(e.amount)) out.push("an event amount must be a number and never negative; direction is stored separately");
  if (!DIRECTIONS.includes(e.direction)) out.push(`direction must be one of: ${DIRECTIONS.join(", ")}`);
  if (!SOURCE_TYPES.includes(e.sourceType)) out.push(`sourceType must be one of: ${SOURCE_TYPES.join(", ")}`);
  if (e.sourceType === "document" && !nonEmpty(e.documentId)) out.push("an event read from a document needs its documentId");
  if (e.counterpartyType != null && !COUNTERPARTY_TYPES.includes(e.counterpartyType)) out.push(`counterpartyType must be one of: ${COUNTERPARTY_TYPES.join(", ")}`);
  if (e.parts != null && (typeof e.parts !== "object" || Array.isArray(e.parts))) out.push("parts must be an object: the pieces of the description as the reader split them");
  // description: the statement's own wording for the row, kept whole (backlog 436)
  ["description", "channel", "reference", "pendingAccountName"].forEach((k) => { if (e[k] != null && typeof e[k] !== "string") out.push(`${k} must be text`); });
  ["merchantLocked", "noLinkedAccount", "transferDismissed", "handEdited", "adjustmentDeclined"].forEach((k) => { if (e[k] != null && typeof e[k] !== "boolean") out.push(`${k} must be true or false`); });
  // The month an EPF contribution is for, which is not the month it was posted (decided 28 Oct).
  if (e.wageMonth != null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(e.wageMonth))) out.push("wageMonth must be a month as YYYY-MM");
  // The schedule month a loan debit pays for (backlog 679, V5.5): a month, or the empty text for "answered: not an EMI". Absent means not answered.
  if (e.emiPeriod != null && e.emiPeriod !== "" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(e.emiPeriod))) out.push("emiPeriod must be a month as YYYY-MM, or empty for not an EMI");
  // The loan adjustment a lump-sum bank debit or credit started (backlog 703, 704): the id of a `loanAdjustments` record.
  if (e.emiTieAuto != null && e.emiTieAuto !== "auto" && e.emiTieAuto !== "undone") out.push("emiTieAuto must be auto or undone");
  if (e.adjustmentId != null && !nonEmpty(e.adjustmentId)) out.push("adjustmentId must be the id of a loan adjustment");
  return out.concat(validateClassification(e.classification));
}

/**
 * A position is a claim about an account's — or one holding's — value on a date,
 * with a source saying how good the claim is (DATA_MODEL.md 2.3).
 *
 * `holdingId` makes it a reading of one instrument inside the account rather than
 * of the account as a whole. Only a holding's reading may carry units: units of an
 * account mean nothing.
 */
export function validatePosition(p) {
  const out = [];
  if (!p || typeof p !== "object") return ["a position must be an object"];
  if (!nonEmpty(p.id)) out.push("a position needs an id");
  if (!nonEmpty(p.accountId)) out.push("a position needs an accountId");
  if (!isDay(p.asOf)) out.push("a position needs an as-of date as a real calendar day (YYYY-MM-DD)");
  // A position's value is signed, and the sign is read in the account's own
  // direction: for an asset, positive is money there and negative is overdrawn;
  // for a liability, positive is the amount owed and negative is a credit balance.
  // Both happen - a bank account can go overdrawn and a card can be in credit
  // after a refund - and an unsigned magnitude cannot tell the two apart. It was
  // unsigned until 27 Oct, which turned an overdraft of 3,00,000 into 3,00,000 of
  // cash and produced a "free to park" card on money that was not there.
  if (!(typeof p.value === "number" && Number.isFinite(p.value))) out.push("a position value must be a number; it is signed, read in the account's own direction");
  if (!SOURCE_TYPES.includes(p.sourceType)) out.push(`sourceType must be one of: ${SOURCE_TYPES.join(", ")}`);
  if (p.sourceType === "document" && !nonEmpty(p.documentId)) out.push("a position read from a document needs its documentId");
  if (p.breakdown != null && typeof p.breakdown !== "object") out.push("a breakdown must be an object (EPF keeps employee, employer and pension apart)");
  // Absent is allowed and means "not recorded"; it is never read as printed.
  if (p.state != null && !POSITION_STATES.includes(p.state)) out.push(`a position state must be one of: ${POSITION_STATES.join(", ")}`);
  if (p.units != null) {
    if (!nonEmpty(p.holdingId)) out.push("only a holding's reading carries units: units of a whole account mean nothing");
    if (!(typeof p.units === "number" && Number.isFinite(p.units))) out.push("units must be a number");
  }
  if (p.investedValue != null && !isMoney(p.investedValue)) out.push("an invested value must be a number and never negative");
  return out;
}

/**
 * What the app actually has: the span one source covers for one account
 * (DATA_MODEL.md 2.5). Without it, "no transactions" and "no data" are the same
 * row in the events table and mean opposite things.
 *
 * claimedFrom and claimedTo are the authority for coverage. They may be absent,
 * because not every statement prints its span — in that case the importer works
 * them out from the statement date, or last from the rows, and says which it did.
 */
export const COVERAGE_SPAN_SOURCES = ["claimed", "statementDate", "inferredFromRows"];

export function validateCoverage(c) {
  const out = [];
  if (!c || typeof c !== "object") return ["a coverage record must be an object"];
  if (!nonEmpty(c.id)) out.push("a coverage record needs an id");
  if (!nonEmpty(c.accountId)) out.push("a coverage record needs an accountId");
  if (!COVERAGE_BASIS.includes(c.basis)) out.push(`basis must be one of: ${COVERAGE_BASIS.join(", ")}`);
  ["claimedFrom", "claimedTo", "observedFrom", "observedTo", "statementDate"].forEach((k) => {
    if (c[k] != null && !isDay(c[k])) out.push(`${k} must be a real calendar day (YYYY-MM-DD)`);
  });
  if (c.claimedFrom && c.claimedTo && c.claimedTo < c.claimedFrom) out.push("claimedTo cannot fall before claimedFrom");
  if (c.observedFrom && c.observedTo && c.observedTo < c.observedFrom) out.push("observedTo cannot fall before observedFrom");
  if (!c.claimedFrom && !c.claimedTo && !c.observedFrom && !c.observedTo) out.push("a coverage record needs a span: either what the document claims or what its rows show");
  if (c.spanSource != null && !COVERAGE_SPAN_SOURCES.includes(c.spanSource)) out.push(`spanSource must be one of: ${COVERAGE_SPAN_SOURCES.join(", ")}`);
  if (c.transactionCount != null && !(Number.isInteger(c.transactionCount) && c.transactionCount >= 0)) out.push("transactionCount must be a whole number, never negative");
  return out;
}

/**
 * One row of a loan amortisation schedule: the plan for one instalment
 * (DATA_MODEL.md 3.9). It is not a money record. Its closing balance becomes a
 * Position; its principal and interest become Events only once the instalment has
 * actually happened.
 *
 * A lender's row covers a period (periodFrom to periodTo) and may carry the rate that applied, the months it spans and an
 * amount in the Prep / Adj / Disb column. `adjustment` is signed: up for a disbursement, down for a prepayment. A row that
 * only moves the balance has kind "disbursement" or "prepayment", no instalment, principal or interest, and the same
 * balance rule as every other row: opening + adjustment - principal = closing. All of these are optional, so a row
 * written before they existed is read exactly as it was.
 */
export function validateLoanScheduleRow(r) {
  const out = [];
  if (!r || typeof r !== "object") return ["a loan schedule row must be an object"];
  if (!nonEmpty(r.id)) out.push("a loan schedule row needs an id");
  if (!nonEmpty(r.accountId)) out.push("a loan schedule row needs an accountId");
  // A lender may print no due date (backlog 670, 3 Dec): then the row is known by the month it covers. It needs one or the other.
  if (r.dueDate != null && !isDay(r.dueDate)) out.push("dueDate must be a real calendar day (YYYY-MM-DD)");
  if (r.period != null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(r.period))) out.push("period must be a calendar month (YYYY-MM)");
  if (r.dueDate == null && r.period == null) out.push("a loan schedule row needs a dueDate (a real calendar day) or the period it covers (YYYY-MM)");
  ["openingBalance", "instalment", "principal", "interest", "closingBalance"].forEach((k) => {
    if (r[k] != null && !isMoney(r[k])) out.push(`${k} must be a number and never negative`);
  });
  if (r.status != null && !SCHEDULE_ROW_STATUS.includes(r.status)) out.push(`status must be one of: ${SCHEDULE_ROW_STATUS.join(", ")}`);
  if (r.kind != null && !SCHEDULE_ROW_KINDS.includes(r.kind)) out.push(`kind must be one of: ${SCHEDULE_ROW_KINDS.join(", ")}`);
  ["periodFrom", "periodTo"].forEach((k) => { if (r[k] != null && !isDay(r[k])) out.push(`${k} must be a real calendar day (YYYY-MM-DD)`); });
  if (isDay(r.periodFrom) && isDay(r.periodTo) && r.periodTo < r.periodFrom) out.push("periodTo cannot fall before periodFrom");
  if (r.adjustment != null && !(typeof r.adjustment === "number" && Number.isFinite(r.adjustment))) out.push("adjustment must be a number (up for a disbursement, down for a prepayment)");
  if (typeof r.adjustment === "number" && r.kind === "disbursement" && r.adjustment <= 0) out.push("a disbursement adds to what is owed: its adjustment must be above nothing");
  if (typeof r.adjustment === "number" && r.kind === "prepayment" && r.adjustment >= 0) out.push("a prepayment reduces what is owed: its adjustment must be below nothing");
  if (r.rate != null && !(typeof r.rate === "number" && Number.isFinite(r.rate) && r.rate >= 0 && r.rate <= 100)) out.push("rate must be a yearly percentage between 0 and 100");
  if (r.months != null && !(Number.isInteger(r.months) && r.months >= 0)) out.push("months must be a whole number, never negative");
  if (r.instalmentReceivable != null && !isMoney(r.instalmentReceivable)) out.push("instalmentReceivable must be a number and never negative");
  // The app already checks both of these per row; the model states them once.
  if (isMoney(r.principal) && isMoney(r.interest) && isMoney(r.instalment) && !sameMoney(r.principal + r.interest, r.instalment)) {
    out.push("principal plus interest must equal the instalment");
  }
  const moved = typeof r.adjustment === "number" && Number.isFinite(r.adjustment) ? r.adjustment : 0;
  if (isMoney(r.openingBalance) && isMoney(r.principal) && isMoney(r.closingBalance) && !sameMoney(r.openingBalance + moved - r.principal, r.closingBalance)) {
    out.push(moved
      ? "opening balance plus the adjustment, less principal, must equal the closing balance"
      : "opening balance less principal must equal the closing balance: interest does not reduce what is owed");
  }
  return out;
}

/**
 * The terms one loan schedule document printed, and how its EMI is charged (DATA_MODEL.md 3.9, V5.5). One record per schedule
 * document, so a re-imported or restructured schedule keeps its own. Every field is optional and is only what was read: a number
 * that is not above nothing, or a date that is not a real day, is refused rather than guessed. `paymentTiming` and `timingBasis`
 * are what the app saved with the schedule (the person's answer is basis "you"); `emiMode` is the document's own words read as
 * arrears or advance, which is only one of the signs the timing was judged on.
 */
export function validateLoanTerms(t) {
  const out = [];
  if (!t || typeof t !== "object") return ["loan terms must be an object"];
  if (!nonEmpty(t.id)) out.push("loan terms need an id");
  if (!nonEmpty(t.accountId)) out.push("loan terms need an accountId");
  ["sanctionedAmount", "currentRate", "originalTermMonths", "currentEmi"].forEach((k) => {
    if (t[k] != null && !(typeof t[k] === "number" && Number.isFinite(t[k]) && t[k] > 0)) out.push(`${k} must be a number above nothing`);
  });
  if (t.currentRate != null && typeof t.currentRate === "number" && t.currentRate > 100) out.push("currentRate must be a yearly percentage between 0 and 100");
  if (t.rateType != null && !["fixed", "floating"].includes(t.rateType)) out.push("rateType must be fixed or floating");
  if (t.productCode != null && !nonEmpty(t.productCode)) out.push("productCode must be text");
  ["documentDate", "firstEmiDate"].forEach((k) => { if (t[k] != null && !isDay(t[k])) out.push(`${k} must be a real calendar day (YYYY-MM-DD)`); });
  if (t.emiMode != null && !PAYMENT_TIMINGS.includes(t.emiMode)) out.push(`emiMode must be one of: ${PAYMENT_TIMINGS.join(", ")}`);
  if (t.paymentTiming != null && !PAYMENT_TIMINGS.includes(t.paymentTiming)) out.push(`paymentTiming must be one of: ${PAYMENT_TIMINGS.join(", ")}`);
  if (t.timingBasis != null && !TIMING_BASES.includes(t.timingBasis)) out.push(`timingBasis must be one of: ${TIMING_BASES.join(", ")}`);
  if (t.importedAt != null && !(typeof t.importedAt === "number" && Number.isFinite(t.importedAt))) out.push("importedAt must be a millisecond timestamp");
  // What a loan account summary adds (V5.5 step 3, backlog 699). The outstanding is not here: it is the anchor's Position.
  ["asOfDate", "nextEmiDueDate", "endDate", "firstDisbursementDate"].forEach((k) => { if (t[k] != null && !isDay(t[k])) out.push(`${k} must be a real calendar day (YYYY-MM-DD)`); });
  ["rateAsOfSummary", "apr"].forEach((k) => { if (t[k] != null && !(typeof t[k] === "number" && Number.isFinite(t[k]) && t[k] >= 0 && t[k] <= 100)) out.push(`${k} must be a yearly percentage between 0 and 100`); });
  ["nextEmiAmount", "preEmiDue"].forEach((k) => { if (t[k] != null && !isMoney(t[k])) out.push(`${k} must be a number and never negative`); });
  if (t.remainingMonths != null && !(Number.isInteger(t.remainingMonths) && t.remainingMonths >= 0)) out.push("remainingMonths must be a whole number, never negative");
  ["loanType", "loanAccountNumber"].forEach((k) => { if (t[k] != null && !nonEmpty(t[k])) out.push(`${k} must be text`); });
  if (t.borrowers != null && !(Array.isArray(t.borrowers) && t.borrowers.every(nonEmpty))) out.push("borrowers must be a list of names");
  return out;
}

/**
 * Anything that changes the money side of a loan, from any source (DATA_MODEL.md 3.9, backlog 703, 704). One record keyed on the fact, not the document.
 * Balance-moving kinds (disbursement, prepayment) carry an `amount` above nothing; term-changing kinds (rate, emi, tenure) carry the new `value`. The date
 * is an exact day (`effectiveDate`) or, for a change found by comparing two anchors, a range (`effectiveFrom` to `effectiveTo`). A balance-moving record
 * may carry the EMI the lender printed after it (`emi`) or the months it was worked out over (`months`).
 *
 * The source says where it was found and is never typed by the person. The state says how far it is trusted: printed (a document says so), confirmed
 * (a summary or the person confirmed it), derived (worked out from two anchors) or pending (seen in the bank, not yet in a summary). A pending record does
 * not change the plan; `adjustmentId` on a bank debit points to it.
 */
export const LOAN_ADJUSTMENT_KINDS = ["disbursement", "prepayment", "rate", "emi", "tenure"];
export const LOAN_ADJUSTMENT_SOURCES = ["scheduleRow", "statementLine", "bankDebit", "bankCredit", "drift"];
export const LOAN_ADJUSTMENT_STATES = ["printed", "confirmed", "derived", "pending"];

export function validateLoanAdjustment(a) {
  const out = [];
  if (!a || typeof a !== "object") return ["a loan adjustment must be an object"];
  if (!nonEmpty(a.id)) out.push("a loan adjustment needs an id");
  if (!nonEmpty(a.accountId)) out.push("a loan adjustment needs an accountId");
  if (!LOAN_ADJUSTMENT_KINDS.includes(a.kind)) out.push(`kind must be one of: ${LOAN_ADJUSTMENT_KINDS.join(", ")}`);
  if (!LOAN_ADJUSTMENT_SOURCES.includes(a.source)) out.push(`source must be one of: ${LOAN_ADJUSTMENT_SOURCES.join(", ")} (it is never typed by the person)`);
  if (!LOAN_ADJUSTMENT_STATES.includes(a.state)) out.push(`state must be one of: ${LOAN_ADJUSTMENT_STATES.join(", ")}`);
  const exact = a.effectiveDate != null, ranged = a.effectiveFrom != null || a.effectiveTo != null;
  if (exact && ranged) out.push("give an exact effectiveDate or a range, not both");
  if (!exact && !ranged) out.push("a loan adjustment needs an effectiveDate or a range (effectiveFrom and effectiveTo)");
  if (exact && !isDay(a.effectiveDate)) out.push("effectiveDate must be a real calendar day (YYYY-MM-DD)");
  if (ranged) {
    if (!isDay(a.effectiveFrom) || !isDay(a.effectiveTo)) out.push("a range needs effectiveFrom and effectiveTo, both real calendar days");
    else if (a.effectiveTo < a.effectiveFrom) out.push("effectiveTo cannot fall before effectiveFrom");
  }
  const balance = a.kind === "disbursement" || a.kind === "prepayment";
  const term = a.kind === "rate" || a.kind === "emi" || a.kind === "tenure";
  if (balance && !(typeof a.amount === "number" && Number.isFinite(a.amount) && a.amount > 0)) out.push("a disbursement or prepayment needs an amount above nothing");
  if (term && !(typeof a.value === "number" && Number.isFinite(a.value) && a.value > 0)) out.push("a rate, emi or tenure change needs a new value above nothing");
  if (a.kind === "rate" && typeof a.value === "number" && a.value > 100) out.push("a rate must be a yearly percentage between 0 and 100");
  if (a.kind === "tenure" && a.value != null && !Number.isInteger(a.value)) out.push("a tenure change is a whole number of months");
  if (a.emi != null && !(typeof a.emi === "number" && Number.isFinite(a.emi) && a.emi > 0)) out.push("emi must be a number above nothing");
  if (a.months != null && !(Number.isInteger(a.months) && a.months > 0)) out.push("months must be a whole number above nothing");
  if ((a.emi != null || a.months != null) && !balance) out.push("emi and months ride on a disbursement or prepayment only");
  ["documentId", "sourceRef", "note"].forEach((k) => { if (a[k] != null && !nonEmpty(a[k])) out.push(`${k} must be text`); });
  return out;
}

/** One insurance policy. It holds the protection facts; a fund value it carries
 *  creates an investment-side holding, which is how that figure reaches net worth
 *  at all, since an insurance account's class is none (DATA_MODEL.md 6). */
export function validatePolicy(p) {
  const out = [];
  if (!p || typeof p !== "object") return ["a policy must be an object"];
  if (!nonEmpty(p.id)) out.push("a policy needs an id");
  if (!nonEmpty(p.accountId)) out.push("a policy needs the accountId it sits under");
  ["startDate", "endDate", "maturityDate"].forEach((k) => {
    if (p[k] != null && !isDay(p[k])) out.push(`${k} must be a real calendar day (YYYY-MM-DD)`);
  });
  ["sumAssured", "premium"].forEach((k) => {
    if (p[k] != null && !isMoney(p[k])) out.push(`${k} must be a number and never negative`);
  });
  // Data format 2: who owns and pays for the policy (a person's id).
  if (p.policyholderId != null && !nonEmpty(p.policyholderId)) out.push("policyholderId must be a person id");
  ["surrenderValue", "fundValue"].forEach((k) => {
    const v = p[k];
    if (v == null) return;
    if (typeof v !== "object") { out.push(`${k} must be an object with an amount and an as-of date`); return; }
    if (!isMoney(v.amount)) out.push(`${k}.amount must be a number and never negative`);
    if (v.asOf != null && !isDay(v.asOf)) out.push(`${k}.asOf must be a real calendar day (YYYY-MM-DD)`);
  });
  return out;
}

/** Who the other party is. Held in the library today, plus a name string on each
 *  transaction, which drifts. */
export function validateMerchant(m) {
  const out = [];
  if (!m || typeof m !== "object") return ["a merchant must be an object"];
  if (!nonEmpty(m.id)) out.push("a merchant needs an id");
  if (!nonEmpty(m.name)) out.push("a merchant needs a name");
  if (m.defaultCategory != null && !CATEGORIES.includes(m.defaultCategory)) out.push(`defaultCategory must be one of: ${CATEGORIES.join(", ")}`);
  return out;
}

/** Your own sub-category 2: Eating Out, Grocery. */
export function validateGroup(g) {
  const out = [];
  if (!g || typeof g !== "object") return ["a group must be an object"];
  if (!nonEmpty(g.id)) out.push("a group needs an id");
  if (!nonEmpty(g.name)) out.push("a group needs a name");
  return out;
}

/** The order between two matching rules: typed first, then learned, then the more
 *  specific pattern, then the newest (decided 23 Oct, backlog 358). */
export const RULE_SOURCES = ["typed", "learned"];
export const RULE_SCOPES = ["counterparty", "remark"];

/**
 * A Match: what a rule looks for (V5.3b.1, RULE_MATCH_MODEL.md; decided 12 to 13 Nov).
 * It has a counterparty text (the cleaned name the reader gave, or a library or typed text), an optional remark text,
 * a mode and a source. The mode applies to both texts: contains reads whole words in order, equals reads the whole text
 * (for a remark, the same words in any order, as a remark rule always did). A Match with a remark and no counterparty
 * text is a remark match. Source: library (seeded), typed (the person typed it), taught (made from the person's own tagging).
 * A Rule is one Match and one classification; `rule.matchId` points at it.
 */
export const MATCH_MODES = ["contains", "equals"];
export const MATCH_SOURCES = ["library", "typed", "taught"];
export function validateMatch(m) {
  const out = [];
  if (!m || typeof m !== "object") return ["a match must be an object"];
  if (!nonEmpty(m.id)) out.push("a match needs an id");
  ["text", "remark"].forEach((k) => { if (m[k] != null && typeof m[k] !== "string") out.push(`a match ${k} must be text`); });
  if (!nonEmpty(m.text) && !nonEmpty(m.remark)) out.push("a match needs a counterparty text, a remark text, or both");
  if (!MATCH_MODES.includes(m.mode)) out.push(`a match mode must be one of: ${MATCH_MODES.join(", ")}`);
  if (!MATCH_SOURCES.includes(m.source)) out.push(`a match source must be one of: ${MATCH_SOURCES.join(", ")}`);
  return out;
}

export function validateRule(r) {
  const out = [];
  if (!r || typeof r !== "object") return ["a rule must be an object"];
  if (!nonEmpty(r.id)) out.push("a rule needs an id");
  if (!nonEmpty(r.pattern)) out.push("a rule needs a pattern");
  if (!RULE_SOURCES.includes(r.source)) out.push(`a rule source must be one of: ${RULE_SOURCES.join(", ")}`);
  if (r.scope != null && !RULE_SCOPES.includes(r.scope)) out.push(`a rule scope must be one of: ${RULE_SCOPES.join(", ")}`);
  if (r.createdAt != null && !isDay(r.createdAt)) out.push("createdAt must be a real calendar day (YYYY-MM-DD)");
  if (r.matchId != null && !nonEmpty(r.matchId)) out.push("a rule's matchId must be the id of its match");
  return out.concat(validateClassification(r.classification));
}

/**
 * The security itself, the same object whoever holds it. No amounts, no dates and
 * no folio: a folio is your account number with a fund house, not a property of
 * the fund.
 *
 * `aliases` are other names the same security has appeared under. A provider can
 * reword a scheme between statements — in a real backup the same three NPS schemes
 * came back as "nps trust a/c icici pension fund scheme e - tier i direct" having
 * been "icici prudential pension fund scheme e - tier i" — and without an alias the
 * holding is lost and a new one invented (backlog 386). Same answer as merchants.
 */
export function validateInstrument(i) {
  const out = [];
  if (!i || typeof i !== "object") return ["an instrument must be an object"];
  if (!nonEmpty(i.id)) out.push("an instrument needs an id");
  if (!nonEmpty(i.name)) out.push("an instrument needs a name");
  if (i.aliases != null && !Array.isArray(i.aliases)) out.push("aliases must be a list of other names this security has appeared under");
  // Asset class and instrument type are read from the statement where printed, or
  // asked. Never guessed, so absent is valid (backlog 364). Asset class is kept as
  // the document prints it (Equity, Commodities, Hybrid), not mapped (decided 28 Oct).
  ["instrumentType", "assetClass"].forEach((k) => { if (i[k] != null && typeof i[k] !== "string") out.push(`${k} must be text as printed or carried from the document type`); });
  return out;
}

/**
 * Your stake: this account holds this instrument, in this folio.
 *
 * It carries no amounts. Units and values change with every statement, so they are
 * readings and belong on a Position against this holding. What stays here is only
 * what does not change.
 */
export function validateHolding(h) {
  const out = [];
  if (!h || typeof h !== "object") return ["a holding must be an object"];
  if (!nonEmpty(h.id)) out.push("a holding needs an id");
  if (!nonEmpty(h.accountId)) out.push("a holding needs an accountId");
  if (!nonEmpty(h.instrumentId)) out.push("a holding needs an instrumentId");
  if (h.status != null && !HOLDING_STATUS.includes(h.status)) out.push(`a holding status must be one of: ${HOLDING_STATUS.join(", ")}`);
  ["units", "value", "investedValue"].forEach((k) => {
    if (h[k] != null) out.push(`a holding carries no ${k}: that changes with every statement, so it belongs on a dated position against this holding`);
  });
  return out;
}

/** A holding is open until it is sold down to nothing. */
export const HOLDING_STATUS = ["open", "closed"];

/** The stable key for a holding: the account, the instrument and the folio, since
 *  the same fund held in a second folio is a second holding. */
export function holdingKey(accountId, instrumentId, folio) {
  return fingerprint("holding", accountId, instrumentId, folio || "");
}

export function validateGoal(g) {
  const out = [];
  if (!g || typeof g !== "object") return ["a goal must be an object"];
  if (!nonEmpty(g.id)) out.push("a goal needs an id");
  if (!nonEmpty(g.name)) out.push("a goal needs a name");
  if (g.targetDate != null && !isDay(g.targetDate)) out.push("a target date must be a real calendar day (YYYY-MM-DD)");
  if (g.targetAmount != null && !isMoney(g.targetAmount)) out.push("a target amount must be a number and never negative");
  // The day the goal was made, kept beside the target date: the app's own horizon is
  // years from that day, and the target date is worked out from the two (decided 28 Oct).
  if (g.createdOn != null && !isDay(g.createdOn)) out.push("createdOn must be a real calendar day (YYYY-MM-DD)");
  if (g.sipStartDate != null && g.sipStartDate !== "" && !isDay(g.sipStartDate)) out.push("sipStartDate must be a real calendar day (YYYY-MM-DD)");
  ["sipPlannedMonthly", "reserveMonthly", "reserveAlready", "manualLumpsumAllocation", "emergencyCash", "lumpsumPlanned"].forEach((k) => {
    if (g[k] != null && !isMoney(g[k])) out.push(`${k} must be a number and never negative`);
  });
  if (g.yearsToGoal != null && !(typeof g.yearsToGoal === "number" && Number.isFinite(g.yearsToGoal) && g.yearsToGoal >= 0)) out.push("yearsToGoal must be a number and never negative");
  // Data format 2: the one place the goal belongs to, a person's id or "household" (the Everyone view).
  if (g.ownerId != null && !nonEmpty(g.ownerId)) out.push("ownerId must be a person id or \"household\"");
  // A4 (backlog 761, 764, 765): the rates the person is told about and whether they chose them, the yearly increase,
  // where the goal stands, and the retirement block. All optional: a goal without them reads as the defaults named in
  // GOALS_AND_PROFILES_DESIGN.md 5.4 (today's amount, suggested rates, active, no yearly increase).
  if (g.amountBasis != null && !GOAL_AMOUNT_BASIS.includes(g.amountBasis)) out.push(`amountBasis must be one of ${GOAL_AMOUNT_BASIS.join(", ")}`);
  if (g.returnChoice != null && !GOAL_RETURN_CHOICES.includes(g.returnChoice)) out.push(`returnChoice must be one of ${GOAL_RETURN_CHOICES.join(", ")}`);
  if (g.state != null && !GOAL_STATES.includes(g.state)) out.push(`state must be one of ${GOAL_STATES.join(", ")}`);
  ["inflationIsSuggested", "returnIsSuggested"].forEach((k) => {
    if (g[k] != null && typeof g[k] !== "boolean") out.push(`${k} must be true or false`);
  });
  ["inflationRate", "returnRate", "sipStepUpPct"].forEach((k) => {
    if (g[k] != null && !(typeof g[k] === "number" && Number.isFinite(g[k]))) out.push(`${k} must be a number`);
  });
  if (g.sipStepUpPct != null && typeof g.sipStepUpPct === "number" && g.sipStepUpPct < 0) out.push("sipStepUpPct must not be negative");
  if (g.reviewedOn != null && !isDay(g.reviewedOn)) out.push("reviewedOn must be a real calendar day (YYYY-MM-DD)");
  // How a short goal is paid for (the app uses reserve, account, investments) and the choices the person made for it. Text only:
  // a value an earlier build wrote must still open, so the words are not enforced here.
  ["fundingMethod", "spendGroup", "payFromAccountId"].forEach((k) => {
    if (g[k] != null && typeof g[k] !== "string") out.push(`${k} must be text`);
  });
  if (g.costIsEstimate != null && typeof g.costIsEstimate !== "boolean") out.push("costIsEstimate must be true or false");
  if (g.emergencyMonths != null && !(typeof g.emergencyMonths === "number" && Number.isFinite(g.emergencyMonths) && g.emergencyMonths >= 0)) out.push("emergencyMonths must be a number and never negative");
  if (g.retirement != null) out.push(...validateRetirementBlock(g.retirement));
  return out;
}

/** The goal fields added at A4 (and ones that used to ride in the residue), carried between the screens' flat goal and the store's goal as they are, when present. */
export const GOAL_EXTRA_FIELDS = ["ownerId", "amountBasis", "inflationIsSuggested", "returnIsSuggested", "returnChoice", "sipStepUpPct", "state", "reviewedOn", "retirement", "fundingMethod", "spendGroup", "payFromAccountId", "emergencyCash", "lumpsumPlanned"];

/** How the amount on a goal was entered: in today's money (the app inflates it) or as the amount wanted on the date. */
export const GOAL_AMOUNT_BASIS = ["today", "onDate"];
/** The three plain return choices (Safe, Balanced, Growth: 7, 10, 12) or the person's own number. */
export const GOAL_RETURN_CHOICES = ["safe", "balanced", "growth", "custom"];
/** Where a goal stands. An achieved goal stays in the history. */
export const GOAL_STATES = ["active", "achieved", "paused", "archived"];

/** The retirement part of a retirement goal (GOALS_AND_PROFILES_DESIGN.md 5.4). The person's own ages live on the Person. */
export function validateRetirementBlock(r) {
  const out = [];
  if (!r || typeof r !== "object" || Array.isArray(r)) return ["retirement must be an object"];
  const num = (k, min) => { if (r[k] != null && !(typeof r[k] === "number" && Number.isFinite(r[k]) && (min === undefined || r[k] >= min))) out.push(`retirement.${k} must be a number${min === 0 ? " and never negative" : ""}`); };
  num("monthlySpendToday", 0); num("lifestyleChangePct"); num("withdrawalRatePct", 0); num("returnBeforePct"); num("returnAfterPct");
  // The plan as it was made, so it can be worked out again: the ages, prices, the cushion chosen, loan payments left out, and what was already set aside.
  num("endingPaymentsMonthly", 0); num("retireAge", 0); num("planAge", 0); num("ageAtStart", 0); num("inflationPct"); num("savedToday", 0);
  if (r.cushion != null && !["big", "medium", "small"].includes(r.cushion)) out.push("retirement.cushion must be big, medium or small");
  if (r.excludeEndingPayments != null && typeof r.excludeEndingPayments !== "boolean") out.push("retirement.excludeEndingPayments must be true or false");
  (Array.isArray(r.otherIncome) ? r.otherIncome : []).forEach((i, n) => {
    if (!i || typeof i !== "object" || !nonEmpty(i.label)) out.push(`retirement.otherIncome ${n + 1} needs a label`);
    else {
      ["perYearToday", "fromAge", "toAge"].forEach((k) => { if (i[k] != null && !(typeof i[k] === "number" && Number.isFinite(i[k]) && i[k] >= 0)) out.push(`retirement.otherIncome ${n + 1}: ${k} must be a number and never negative`); });
      if (i.afterTax != null && typeof i.afterTax !== "boolean") out.push(`retirement.otherIncome ${n + 1}: afterTax must be true or false`);
    }
  });
  if (r.otherIncome != null && !Array.isArray(r.otherIncome)) out.push("retirement.otherIncome must be a list");
  (Array.isArray(r.oneTimeExpenses) ? r.oneTimeExpenses : []).forEach((e, n) => {
    if (!e || typeof e !== "object" || !nonEmpty(e.label)) out.push(`retirement.oneTimeExpenses ${n + 1} needs a label`);
    else ["costToday", "atAge"].forEach((k) => { if (e[k] != null && !(typeof e[k] === "number" && Number.isFinite(e[k]) && e[k] >= 0)) out.push(`retirement.oneTimeExpenses ${n + 1}: ${k} must be a number and never negative`); });
  });
  if (r.oneTimeExpenses != null && !Array.isArray(r.oneTimeExpenses)) out.push("retirement.oneTimeExpenses must be a list");
  return out;
}

/** A goal's link to an account or a holding carries its own amount, which is why it
 *  is an entity and not an attribute of the goal (DATA_MODEL.md 3.5). */
export function validateAllocation(a) {
  const out = [];
  if (!a || typeof a !== "object") return ["an allocation must be an object"];
  if (!nonEmpty(a.id)) out.push("an allocation needs an id");
  if (!nonEmpty(a.goalId)) out.push("an allocation needs a goalId");
  if (!nonEmpty(a.accountId) && !nonEmpty(a.holdingId)) out.push("an allocation needs an accountId or a holdingId");
  if (nonEmpty(a.accountId) && nonEmpty(a.holdingId)) out.push("an allocation points at an account or a holding, not both");
  if (a.amount != null && !isMoney(a.amount)) out.push("an allocation amount must be a number and never negative");
  // The part of the holding that counts for the goal, in percent. Absent means all of it. Added 16 Dec (backlog 787): one fund can serve more than one goal.
  if (a.share != null && !(typeof a.share === "number" && Number.isFinite(a.share) && a.share > 0 && a.share <= 100)) out.push("an allocation share must be a number above 0 and up to 100 (percent)");
  return out;
}

/**
 * One change to a transaction's label, kept forever (backlog 432, built at V5.10).
 *
 * The shape is defined now so the version 2 backup does not change when the log is
 * switched on. A change records the field, what it was, what it became, when, and
 * what changed it: you in Review, a rule, an import, a merge or the engine.
 */
export function validateChange(c) {
  const out = [];
  if (!c || typeof c !== "object") return ["a change must be an object"];
  if (!nonEmpty(c.id)) out.push("a change needs an id");
  if (!nonEmpty(c.eventId)) out.push("a change needs the eventId it belongs to");
  if (!nonEmpty(c.field)) out.push("a change needs the field that changed");
  if (!nonEmpty(c.at)) out.push("a change needs the moment it happened");
  if (!CHANGE_CAUSES.includes(c.by)) out.push(`a change must say what changed it: one of ${CHANGE_CAUSES.join(", ")}`);
  return out;
}
