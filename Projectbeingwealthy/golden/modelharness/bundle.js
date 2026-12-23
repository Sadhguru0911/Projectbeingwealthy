(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/model/schema.js
  function isDay(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = /* @__PURE__ */ new Date(s + "T00:00:00Z");
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }
  function isMoney(n) {
    return typeof n === "number" && Number.isFinite(n) && n >= 0;
  }
  function sameMoney(a, b) {
    return typeof a === "number" && typeof b === "number" && Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < MONEY_EPSILON;
  }
  function nonEmpty(s) {
    return typeof s === "string" && s.trim() !== "";
  }
  function fingerprint(prefix, ...parts) {
    const body = parts.map((p) => String(p == null ? "" : p).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")).join(":");
    return prefix + ":" + body;
  }
  function validatePerson(p) {
    const out = [];
    if (!p || typeof p !== "object") return ["a person must be an object"];
    if (!nonEmpty(p.id)) out.push("a person needs an id");
    if (!nonEmpty(p.name)) out.push("a person needs a name");
    if (p.dateOfBirth != null && !isDay(p.dateOfBirth)) out.push("date of birth must be a real calendar day (YYYY-MM-DD)");
    return out;
  }
  function validateInstitution(i) {
    const out = [];
    if (!i || typeof i !== "object") return ["an institution must be an object"];
    if (!nonEmpty(i.id)) out.push("an institution needs an id");
    if (!nonEmpty(i.name)) out.push("an institution needs a name");
    if (i.type != null && !INSTITUTION_TYPES.includes(i.type)) out.push(`institution type must be one of: ${INSTITUTION_TYPES.join(", ")}`);
    return out;
  }
  function validateAccount(a) {
    const out = [];
    if (!a || typeof a !== "object") return ["an account must be an object"];
    if (!nonEmpty(a.id)) out.push("an account needs an id");
    if (!ACCOUNT_TYPES.includes(a.type)) out.push(`account type must be one of: ${ACCOUNT_TYPES.join(", ")}`);
    else if (a.class != null && a.class !== ACCOUNT_CLASS[a.type]) out.push(`an account of type ${a.type} is ${ACCOUNT_CLASS[a.type]}, not ${a.class}`);
    if (a.identifiers != null && typeof a.identifiers !== "object") out.push("identifiers must be an object");
    else if (a.identifiers) {
      Object.entries(a.identifiers).forEach(([k, v]) => {
        if (!ACCOUNT_IDENTIFIERS.includes(k)) out.push(`identifier "${k}" is not one of: ${ACCOUNT_IDENTIFIERS.join(", ")}`);
        else if (v != null && typeof v !== "string") out.push(`identifier "${k}" must be text as printed`);
      });
    }
    return out;
  }
  function validateHolder(h) {
    const out = [];
    if (!h || typeof h !== "object") return ["a holder must be an object"];
    if (!nonEmpty(h.personId)) out.push("a holder needs a personId");
    if (!nonEmpty(h.accountId)) out.push("a holder needs an accountId");
    if (!HOLDER_ROLES.includes(h.role)) out.push(`holder role must be one of: ${HOLDER_ROLES.join(", ")}`);
    return out;
  }
  function validateDocument(d) {
    const out = [];
    if (!d || typeof d !== "object") return ["a document must be an object"];
    if (!nonEmpty(d.id)) out.push("a document needs an id");
    if (d.importedAt != null && !isDay(d.importedAt)) out.push("importedAt must be a real calendar day (YYYY-MM-DD)");
    if (d.importedAtMs != null && !(typeof d.importedAtMs === "number" && Number.isFinite(d.importedAtMs))) out.push("importedAtMs must be a millisecond timestamp");
    return out;
  }
  function validateClassification(c) {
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
  function validateEvent(e) {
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
    ["description", "channel", "reference", "pendingAccountName"].forEach((k) => {
      if (e[k] != null && typeof e[k] !== "string") out.push(`${k} must be text`);
    });
    ["merchantLocked", "noLinkedAccount", "transferDismissed", "handEdited"].forEach((k) => {
      if (e[k] != null && typeof e[k] !== "boolean") out.push(`${k} must be true or false`);
    });
    if (e.wageMonth != null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(e.wageMonth))) out.push("wageMonth must be a month as YYYY-MM");
    if (e.emiPeriod != null && e.emiPeriod !== "" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(e.emiPeriod))) out.push("emiPeriod must be a month as YYYY-MM, or empty for not an EMI");
    return out.concat(validateClassification(e.classification));
  }
  function validatePosition(p) {
    const out = [];
    if (!p || typeof p !== "object") return ["a position must be an object"];
    if (!nonEmpty(p.id)) out.push("a position needs an id");
    if (!nonEmpty(p.accountId)) out.push("a position needs an accountId");
    if (!isDay(p.asOf)) out.push("a position needs an as-of date as a real calendar day (YYYY-MM-DD)");
    if (!(typeof p.value === "number" && Number.isFinite(p.value))) out.push("a position value must be a number; it is signed, read in the account's own direction");
    if (!SOURCE_TYPES.includes(p.sourceType)) out.push(`sourceType must be one of: ${SOURCE_TYPES.join(", ")}`);
    if (p.sourceType === "document" && !nonEmpty(p.documentId)) out.push("a position read from a document needs its documentId");
    if (p.breakdown != null && typeof p.breakdown !== "object") out.push("a breakdown must be an object (EPF keeps employee, employer and pension apart)");
    if (p.state != null && !POSITION_STATES.includes(p.state)) out.push(`a position state must be one of: ${POSITION_STATES.join(", ")}`);
    if (p.units != null) {
      if (!nonEmpty(p.holdingId)) out.push("only a holding's reading carries units: units of a whole account mean nothing");
      if (!(typeof p.units === "number" && Number.isFinite(p.units))) out.push("units must be a number");
    }
    if (p.investedValue != null && !isMoney(p.investedValue)) out.push("an invested value must be a number and never negative");
    return out;
  }
  function validateCoverage(c) {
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
  function validateLoanScheduleRow(r) {
    const out = [];
    if (!r || typeof r !== "object") return ["a loan schedule row must be an object"];
    if (!nonEmpty(r.id)) out.push("a loan schedule row needs an id");
    if (!nonEmpty(r.accountId)) out.push("a loan schedule row needs an accountId");
    if (r.dueDate != null && !isDay(r.dueDate)) out.push("dueDate must be a real calendar day (YYYY-MM-DD)");
    if (r.period != null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(r.period))) out.push("period must be a calendar month (YYYY-MM)");
    if (r.dueDate == null && r.period == null) out.push("a loan schedule row needs a dueDate (a real calendar day) or the period it covers (YYYY-MM)");
    ["openingBalance", "instalment", "principal", "interest", "closingBalance"].forEach((k) => {
      if (r[k] != null && !isMoney(r[k])) out.push(`${k} must be a number and never negative`);
    });
    if (r.status != null && !SCHEDULE_ROW_STATUS.includes(r.status)) out.push(`status must be one of: ${SCHEDULE_ROW_STATUS.join(", ")}`);
    if (r.kind != null && !SCHEDULE_ROW_KINDS.includes(r.kind)) out.push(`kind must be one of: ${SCHEDULE_ROW_KINDS.join(", ")}`);
    ["periodFrom", "periodTo"].forEach((k) => {
      if (r[k] != null && !isDay(r[k])) out.push(`${k} must be a real calendar day (YYYY-MM-DD)`);
    });
    if (isDay(r.periodFrom) && isDay(r.periodTo) && r.periodTo < r.periodFrom) out.push("periodTo cannot fall before periodFrom");
    if (r.adjustment != null && !(typeof r.adjustment === "number" && Number.isFinite(r.adjustment))) out.push("adjustment must be a number (up for a disbursement, down for a prepayment)");
    if (typeof r.adjustment === "number" && r.kind === "disbursement" && r.adjustment <= 0) out.push("a disbursement adds to what is owed: its adjustment must be above nothing");
    if (typeof r.adjustment === "number" && r.kind === "prepayment" && r.adjustment >= 0) out.push("a prepayment reduces what is owed: its adjustment must be below nothing");
    if (r.rate != null && !(typeof r.rate === "number" && Number.isFinite(r.rate) && r.rate >= 0 && r.rate <= 100)) out.push("rate must be a yearly percentage between 0 and 100");
    if (r.months != null && !(Number.isInteger(r.months) && r.months >= 0)) out.push("months must be a whole number, never negative");
    if (r.instalmentReceivable != null && !isMoney(r.instalmentReceivable)) out.push("instalmentReceivable must be a number and never negative");
    if (isMoney(r.principal) && isMoney(r.interest) && isMoney(r.instalment) && !sameMoney(r.principal + r.interest, r.instalment)) {
      out.push("principal plus interest must equal the instalment");
    }
    const moved = typeof r.adjustment === "number" && Number.isFinite(r.adjustment) ? r.adjustment : 0;
    if (isMoney(r.openingBalance) && isMoney(r.principal) && isMoney(r.closingBalance) && !sameMoney(r.openingBalance + moved - r.principal, r.closingBalance)) {
      out.push(moved ? "opening balance plus the adjustment, less principal, must equal the closing balance" : "opening balance less principal must equal the closing balance: interest does not reduce what is owed");
    }
    return out;
  }
  function validateLoanTerms(t) {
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
    ["documentDate", "firstEmiDate"].forEach((k) => {
      if (t[k] != null && !isDay(t[k])) out.push(`${k} must be a real calendar day (YYYY-MM-DD)`);
    });
    if (t.emiMode != null && !PAYMENT_TIMINGS.includes(t.emiMode)) out.push(`emiMode must be one of: ${PAYMENT_TIMINGS.join(", ")}`);
    if (t.paymentTiming != null && !PAYMENT_TIMINGS.includes(t.paymentTiming)) out.push(`paymentTiming must be one of: ${PAYMENT_TIMINGS.join(", ")}`);
    if (t.timingBasis != null && !TIMING_BASES.includes(t.timingBasis)) out.push(`timingBasis must be one of: ${TIMING_BASES.join(", ")}`);
    if (t.importedAt != null && !(typeof t.importedAt === "number" && Number.isFinite(t.importedAt))) out.push("importedAt must be a millisecond timestamp");
    return out;
  }
  function validatePolicy(p) {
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
    ["surrenderValue", "fundValue"].forEach((k) => {
      const v = p[k];
      if (v == null) return;
      if (typeof v !== "object") {
        out.push(`${k} must be an object with an amount and an as-of date`);
        return;
      }
      if (!isMoney(v.amount)) out.push(`${k}.amount must be a number and never negative`);
      if (v.asOf != null && !isDay(v.asOf)) out.push(`${k}.asOf must be a real calendar day (YYYY-MM-DD)`);
    });
    return out;
  }
  function validateMerchant(m) {
    const out = [];
    if (!m || typeof m !== "object") return ["a merchant must be an object"];
    if (!nonEmpty(m.id)) out.push("a merchant needs an id");
    if (!nonEmpty(m.name)) out.push("a merchant needs a name");
    if (m.defaultCategory != null && !CATEGORIES.includes(m.defaultCategory)) out.push(`defaultCategory must be one of: ${CATEGORIES.join(", ")}`);
    return out;
  }
  function validateGroup(g) {
    const out = [];
    if (!g || typeof g !== "object") return ["a group must be an object"];
    if (!nonEmpty(g.id)) out.push("a group needs an id");
    if (!nonEmpty(g.name)) out.push("a group needs a name");
    return out;
  }
  function validateMatch(m) {
    const out = [];
    if (!m || typeof m !== "object") return ["a match must be an object"];
    if (!nonEmpty(m.id)) out.push("a match needs an id");
    ["text", "remark"].forEach((k) => {
      if (m[k] != null && typeof m[k] !== "string") out.push(`a match ${k} must be text`);
    });
    if (!nonEmpty(m.text) && !nonEmpty(m.remark)) out.push("a match needs a counterparty text, a remark text, or both");
    if (!MATCH_MODES.includes(m.mode)) out.push(`a match mode must be one of: ${MATCH_MODES.join(", ")}`);
    if (!MATCH_SOURCES.includes(m.source)) out.push(`a match source must be one of: ${MATCH_SOURCES.join(", ")}`);
    return out;
  }
  function validateRule(r) {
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
  function validateInstrument(i) {
    const out = [];
    if (!i || typeof i !== "object") return ["an instrument must be an object"];
    if (!nonEmpty(i.id)) out.push("an instrument needs an id");
    if (!nonEmpty(i.name)) out.push("an instrument needs a name");
    if (i.aliases != null && !Array.isArray(i.aliases)) out.push("aliases must be a list of other names this security has appeared under");
    ["instrumentType", "assetClass"].forEach((k) => {
      if (i[k] != null && typeof i[k] !== "string") out.push(`${k} must be text as printed or carried from the document type`);
    });
    return out;
  }
  function validateHolding(h) {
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
  function holdingKey(accountId, instrumentId, folio) {
    return fingerprint("holding", accountId, instrumentId, folio || "");
  }
  function validateGoal(g) {
    const out = [];
    if (!g || typeof g !== "object") return ["a goal must be an object"];
    if (!nonEmpty(g.id)) out.push("a goal needs an id");
    if (!nonEmpty(g.name)) out.push("a goal needs a name");
    if (g.targetDate != null && !isDay(g.targetDate)) out.push("a target date must be a real calendar day (YYYY-MM-DD)");
    if (g.targetAmount != null && !isMoney(g.targetAmount)) out.push("a target amount must be a number and never negative");
    if (g.createdOn != null && !isDay(g.createdOn)) out.push("createdOn must be a real calendar day (YYYY-MM-DD)");
    if (g.sipStartDate != null && g.sipStartDate !== "" && !isDay(g.sipStartDate)) out.push("sipStartDate must be a real calendar day (YYYY-MM-DD)");
    ["sipPlannedMonthly", "reserveMonthly", "reserveAlready", "manualLumpsumAllocation", "emergencyCash"].forEach((k) => {
      if (g[k] != null && !isMoney(g[k])) out.push(`${k} must be a number and never negative`);
    });
    if (g.yearsToGoal != null && !(typeof g.yearsToGoal === "number" && Number.isFinite(g.yearsToGoal) && g.yearsToGoal >= 0)) out.push("yearsToGoal must be a number and never negative");
    return out;
  }
  function validateAllocation(a) {
    const out = [];
    if (!a || typeof a !== "object") return ["an allocation must be an object"];
    if (!nonEmpty(a.id)) out.push("an allocation needs an id");
    if (!nonEmpty(a.goalId)) out.push("an allocation needs a goalId");
    if (!nonEmpty(a.accountId) && !nonEmpty(a.holdingId)) out.push("an allocation needs an accountId or a holdingId");
    if (nonEmpty(a.accountId) && nonEmpty(a.holdingId)) out.push("an allocation points at an account or a holding, not both");
    if (a.amount != null && !isMoney(a.amount)) out.push("an allocation amount must be a number and never negative");
    return out;
  }
  function validateChange(c) {
    const out = [];
    if (!c || typeof c !== "object") return ["a change must be an object"];
    if (!nonEmpty(c.id)) out.push("a change needs an id");
    if (!nonEmpty(c.eventId)) out.push("a change needs the eventId it belongs to");
    if (!nonEmpty(c.field)) out.push("a change needs the field that changed");
    if (!nonEmpty(c.at)) out.push("a change needs the moment it happened");
    if (!CHANGE_CAUSES.includes(c.by)) out.push(`a change must say what changed it: one of ${CHANGE_CAUSES.join(", ")}`);
    return out;
  }
  var SCHEMA_VERSION, ACCOUNT_TYPES, ACCOUNT_CLASS, DIRECTIONS, CATEGORIES, SUB_CATEGORIES, INSTITUTION_TYPES, HOLDER_ROLES, SOURCE_TYPES, POSITION_STATES, COVERAGE_BASIS, SCHEDULE_ROW_STATUS, PAYMENT_TIMINGS, TIMING_BASES, SCHEDULE_ROW_KINDS, ACCOUNT_IDENTIFIERS, COUNTERPARTY_TYPES, CHANGE_CAUSES, MONEY_EPSILON, LINKABLE_CATEGORIES, canCarryLink, COVERAGE_SPAN_SOURCES, RULE_SOURCES, RULE_SCOPES, MATCH_MODES, MATCH_SOURCES, HOLDING_STATUS;
  var init_schema = __esm({
    "src/model/schema.js"() {
      SCHEMA_VERSION = 1;
      ACCOUNT_TYPES = ["bank", "creditCard", "debt", "demat", "mutualFund", "otherInvestment", "fd", "insurance"];
      ACCOUNT_CLASS = {
        bank: "asset",
        demat: "asset",
        mutualFund: "asset",
        otherInvestment: "asset",
        fd: "asset",
        creditCard: "liability",
        debt: "liability",
        insurance: "none"
      };
      DIRECTIONS = ["in", "out"];
      CATEGORIES = ["Income", "Expense", "Investment", "Transfer"];
      SUB_CATEGORIES = {
        Income: ["Salary", "Dividend", "Rent", "Interest", "Others"],
        Investment: ["Add", "Redemption"],
        Transfer: ["Self", "External", "Debt Payment", "Debt Add"],
        Expense: null
        // open list
      };
      INSTITUTION_TYPES = ["bank", "insurer", "employer", "epfo", "fundHouse", "nbfc", "broker"];
      HOLDER_ROLES = ["sole", "joint", "addOn", "nominee"];
      SOURCE_TYPES = ["document", "schedule", "typed", "derived", "answer"];
      POSITION_STATES = ["printed", "derived", "confirmed", "unconfirmed"];
      COVERAGE_BASIS = ["observed", "scheduled"];
      SCHEDULE_ROW_STATUS = ["due", "paid", "missed"];
      PAYMENT_TIMINGS = ["arrears", "advance"];
      TIMING_BASES = ["schedule", "you"];
      SCHEDULE_ROW_KINDS = ["instalment", "disbursement", "prepayment"];
      ACCOUNT_IDENTIFIERS = ["accountNumber", "accountLast4", "ifsc", "customerId", "cardNumber", "cardLast4", "dpId", "clientId", "loanAccountNumber", "policyNumber", "pran", "memberId", "establishmentId"];
      COUNTERPARTY_TYPES = ["merchant", "person", "unclear"];
      CHANGE_CAUSES = ["you", "rule", "import", "merge", "engine"];
      MONEY_EPSILON = 5e-3;
      LINKABLE_CATEGORIES = ["Transfer", "Investment"];
      canCarryLink = (category, subCategory) => LINKABLE_CATEGORIES.includes(category) && !(category === "Transfer" && subCategory === "External");
      COVERAGE_SPAN_SOURCES = ["claimed", "statementDate", "inferredFromRows"];
      RULE_SOURCES = ["typed", "learned"];
      RULE_SCOPES = ["counterparty", "remark"];
      MATCH_MODES = ["contains", "equals"];
      MATCH_SOURCES = ["library", "typed", "taught"];
      HOLDING_STATUS = ["open", "closed"];
    }
  });

  // src/model/store.js
  var store_exports = {};
  __export(store_exports, {
    RECORD_COLLECTIONS: () => RECORD_COLLECTIONS,
    addAccount: () => addAccount,
    addAllocation: () => addAllocation,
    addChange: () => addChange,
    addCoverage: () => addCoverage,
    addDocument: () => addDocument,
    addEvents: () => addEvents,
    addGoal: () => addGoal,
    addGroup: () => addGroup,
    addHolder: () => addHolder,
    addHolding: () => addHolding,
    addInstitution: () => addInstitution,
    addInstrument: () => addInstrument,
    addInstrumentAlias: () => addInstrumentAlias,
    addLoanScheduleRow: () => addLoanScheduleRow,
    addLoanTerms: () => addLoanTerms,
    addMatch: () => addMatch,
    addMerchant: () => addMerchant,
    addPerson: () => addPerson,
    addPolicy: () => addPolicy,
    addPosition: () => addPosition,
    addRule: () => addRule,
    classifyEvent: () => classifyEvent,
    emptyStore: () => emptyStore,
    eventId: () => eventId,
    linkEvents: () => linkEvents,
    positionId: () => positionId,
    putRecord: () => putRecord,
    removeRecord: () => removeRecord
  });
  function emptyStore() {
    return {
      schemaVersion: SCHEMA_VERSION,
      people: {},
      institutions: {},
      accounts: {},
      holders: {},
      documents: {},
      events: {},
      positions: {},
      instruments: {},
      holdings: {},
      goals: {},
      allocations: {},
      coverage: {},
      loanScheduleRows: {},
      loanTerms: {},
      policies: {},
      merchants: {},
      groups: {},
      rules: {},
      matches: {},
      // V5.1: the change log (built at V5.10), what is not an entity yet (budgets, chat, profile answers ...)
      // and the records the model refused, kept whole so nothing is lost. `app` and `held` are scaffolding.
      changes: {},
      app: {},
      held: {}
    };
  }
  function put(store, collection, record) {
    return { ...store, [collection]: { ...store[collection], [record.id]: record } };
  }
  function result(store, added, problems) {
    return problems.length ? { store, added: [], problems } : { store, added, problems: [] };
  }
  function eventId(e, seq) {
    return fingerprint("event", e.accountId, e.date, e.amount, e.direction, e.counterparty || "", seq == null ? "" : seq);
  }
  function positionId(p) {
    return fingerprint("position", p.accountId, p.holdingId || "", p.asOf, p.documentId || p.sourceType);
  }
  function addPerson(store, person) {
    const problems = validatePerson(person);
    return result(problems.length ? store : put(store, "people", person), [person], problems);
  }
  function addInstitution(store, institution) {
    const problems = validateInstitution(institution);
    return result(problems.length ? store : put(store, "institutions", institution), [institution], problems);
  }
  function addAccount(store, account) {
    const withClass = account && account.type ? { ...account, class: ACCOUNT_CLASS[account.type] || account.class } : account;
    const problems = validateAccount(withClass);
    return result(problems.length ? store : put(store, "accounts", withClass), [withClass], problems);
  }
  function addHolder(store, holder) {
    const problems = validateHolder(holder);
    if (problems.length) return result(store, [], problems);
    const rec = { ...holder, id: fingerprint("holder", holder.accountId, holder.personId, holder.role) };
    return result({ ...store, holders: { ...store.holders, [rec.id]: rec } }, [rec], []);
  }
  function addDocument(store, document) {
    const problems = validateDocument(document);
    return result(problems.length ? store : put(store, "documents", document), [document], problems);
  }
  function addEvents(store, events, provenance) {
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
    stamped.forEach((e) => {
      next[e.id] = e;
    });
    return result({ ...store, events: next }, stamped, []);
  }
  function addPosition(store, position, provenance) {
    const prov = provenance || {};
    const withProv = { sourceType: prov.sourceType, documentId: prov.documentId, ...position };
    const rec = { ...withProv, id: position && position.id ? position.id : positionId(withProv) };
    const problems = validatePosition(rec);
    return result(problems.length ? store : put(store, "positions", rec), [rec], problems);
  }
  function addInstrument(store, instrument) {
    const problems = validateInstrument(instrument);
    return result(problems.length ? store : put(store, "instruments", instrument), [instrument], problems);
  }
  function addHolding(store, holding) {
    const rec = holding && holding.accountId && holding.instrumentId && !holding.id ? { ...holding, id: holdingKey(holding.accountId, holding.instrumentId, holding.folio) } : holding;
    const problems = validateHolding(rec);
    return result(problems.length ? store : put(store, "holdings", rec), [rec], problems);
  }
  function addInstrumentAlias(store, instrumentId, alias) {
    const i = store.instruments[instrumentId];
    if (!i) return result(store, [], [`no instrument with id ${instrumentId}`]);
    if (typeof alias !== "string" || alias.trim() === "") return result(store, [], ["an alias must be a name"]);
    const aliases = i.aliases || [];
    if (aliases.includes(alias)) return result(store, [i], []);
    const rec = { ...i, aliases: [...aliases, alias] };
    return result(put(store, "instruments", rec), [rec], []);
  }
  function addCoverage(store, coverage, provenance) {
    const prov = provenance || {};
    const withProv = { basis: "observed", documentId: prov.documentId, ...coverage };
    const rec = withProv.id ? withProv : { ...withProv, id: fingerprint("coverage", withProv.accountId, withProv.claimedFrom || withProv.observedFrom, withProv.documentId || "") };
    const problems = validateCoverage(rec);
    return result(problems.length ? store : put(store, "coverage", rec), [rec], problems);
  }
  function addLoanScheduleRow(store, row, provenance) {
    const prov = provenance || {};
    const withProv = { status: "due", documentId: prov.documentId, ...row };
    const rec = withProv.id ? withProv : { ...withProv, id: fingerprint("loanrow", withProv.accountId, withProv.dueDate || withProv.period, ...withProv.kind && withProv.kind !== "instalment" ? [withProv.kind] : []) };
    const problems = validateLoanScheduleRow(rec);
    return result(problems.length ? store : put(store, "loanScheduleRows", rec), [rec], problems);
  }
  function addLoanTerms(store, terms, provenance) {
    const prov = provenance || {};
    const withProv = { documentId: prov.documentId, ...terms };
    const rec = withProv.id ? withProv : { ...withProv, id: fingerprint("loanterms", withProv.accountId, withProv.documentId || "") };
    const problems = validateLoanTerms(rec);
    return result(problems.length ? store : put(store, "loanTerms", rec), [rec], problems);
  }
  function addPolicy(store, policy) {
    const problems = validatePolicy(policy);
    return result(problems.length ? store : put(store, "policies", policy), [policy], problems);
  }
  function addMerchant(store, merchant) {
    const problems = validateMerchant(merchant);
    return result(problems.length ? store : put(store, "merchants", merchant), [merchant], problems);
  }
  function addGroup(store, group) {
    const problems = validateGroup(group);
    return result(problems.length ? store : put(store, "groups", group), [group], problems);
  }
  function addRule(store, rule) {
    const problems = validateRule(rule);
    return result(problems.length ? store : put(store, "rules", rule), [rule], problems);
  }
  function addMatch(store, match) {
    const problems = validateMatch(match);
    return result(problems.length ? store : put(store, "matches", match), [match], problems);
  }
  function addGoal(store, goal) {
    const problems = validateGoal(goal);
    return result(problems.length ? store : put(store, "goals", goal), [goal], problems);
  }
  function addAllocation(store, allocation) {
    const problems = validateAllocation(allocation);
    return result(problems.length ? store : put(store, "allocations", allocation), [allocation], problems);
  }
  function linkEvents(store, idA, idB) {
    const a = store.events[idA], b = store.events[idB];
    const problems = [];
    if (!a) problems.push(`no event with id ${idA}`);
    if (!b) problems.push(`no event with id ${idB}`);
    if (idA === idB) problems.push("an event cannot be linked to itself");
    if (problems.length) return result(store, [], problems);
    const next = { ...store.events, [idA]: { ...a, linkedEventId: idB }, [idB]: { ...b, linkedEventId: idA } };
    return result({ ...store, events: next }, [next[idA], next[idB]], []);
  }
  function classifyEvent(store, id, classification) {
    const e = store.events[id];
    if (!e) return result(store, [], [`no event with id ${id}`]);
    const next = { ...e, classification, classifiedAt: void 0 };
    const problems = validateEvent(next);
    if (problems.length) return result(store, [], problems);
    return result({ ...store, events: { ...store.events, [id]: next } }, [next], []);
  }
  function putRecord(store, collection, record) {
    const validate = VALIDATE[collection];
    if (!validate) return result(store, [], [`there is no collection called ${collection}`]);
    const rec = collection === "accounts" && record && record.type ? { ...record, class: ACCOUNT_CLASS[record.type] || record.class } : record;
    const problems = validate(rec);
    if (!problems.length && !(rec && rec.id)) problems.push("a record needs an id");
    return problems.length ? result(store, [], problems) : result(put(store, collection, rec), [rec], []);
  }
  function removeRecord(store, collection, id) {
    if (!VALIDATE[collection]) return result(store, [], [`there is no collection called ${collection}`]);
    if (!store[collection] || !(id in store[collection])) return result(store, [], []);
    const next = { ...store[collection] };
    delete next[id];
    return result({ ...store, [collection]: next }, [], []);
  }
  function addChange(store, change) {
    const problems = validateChange(change);
    return result(problems.length ? store : put(store, "changes", change), [change], problems);
  }
  var VALIDATE, RECORD_COLLECTIONS;
  var init_store = __esm({
    "src/model/store.js"() {
      init_schema();
      VALIDATE = {
        people: validatePerson,
        institutions: validateInstitution,
        accounts: validateAccount,
        holders: validateHolder,
        documents: validateDocument,
        events: validateEvent,
        positions: validatePosition,
        instruments: validateInstrument,
        holdings: validateHolding,
        goals: validateGoal,
        allocations: validateAllocation,
        coverage: validateCoverage,
        loanScheduleRows: validateLoanScheduleRow,
        loanTerms: validateLoanTerms,
        policies: validatePolicy,
        merchants: validateMerchant,
        groups: validateGroup,
        rules: validateRule,
        matches: validateMatch,
        changes: validateChange
      };
      RECORD_COLLECTIONS = Object.keys(VALIDATE);
    }
  });

  // src/model/movement.js
  function isMarket(type) {
    return MARKET_TYPES.includes(type);
  }
  function isCat(e, category, subCategory) {
    const c = e && e.classification;
    return !!c && c.category === category && (subCategory == null || c.subCategory === subCategory);
  }
  function effectOf(accountType, event) {
    if (!event || typeof event.amount !== "number") return null;
    const amt = event.amount;
    const inward = event.direction === "in";
    switch (accountType) {
      // Assets whose value is only what moved in and out. Direction alone settles it,
      // so these need no classification to reconcile.
      case "bank":
      case "fd":
      case "otherInvestment":
        return inward ? amt : -amt;
      // A liability's value is the amount owed: spending grows it, paying reduces it.
      case "creditCard":
        return inward ? -amt : amt;
      // A loan is the exception: only principal moves the balance. Interest is a cost
      // and does not reduce what is owed, so an event here must say which it is.
      case "debt":
        if (isCat(event, "Transfer", "Debt Payment")) return -amt;
        if (isCat(event, "Transfer", "Debt Add")) return amt;
        if (isCat(event, "Expense")) return 0;
        return null;
      // Market accounts: what was added and redeemed is known, growth is not, so an
      // individual event's effect is known but a balance rolled from them is not
      // complete. balanceOn is what refuses to roll these forward.
      case "demat":
      case "mutualFund":
        if (isCat(event, "Investment", "Add")) return amt;
        if (isCat(event, "Investment", "Redemption")) return -amt;
        return null;
      // A policy holds no balance of the person's own.
      case "insurance":
        return null;
      default:
        return null;
    }
  }
  function applyEvents(accountType, opening, events) {
    let value = opening, applied = 0, unknown = 0;
    for (const e of events) {
      const eff = effectOf(accountType, e);
      if (eff == null) {
        unknown++;
        continue;
      }
      value += eff;
      applied++;
    }
    return { value, applied, unknown };
  }
  var MARKET_TYPES;
  var init_movement = __esm({
    "src/model/movement.js"() {
      MARKET_TYPES = ["demat", "mutualFund"];
    }
  });

  // src/model/selectors.js
  var selectors_exports = {};
  __export(selectors_exports, {
    balanceOn: () => balanceOn,
    byFinancialYear: () => byFinancialYear,
    byMonth: () => byMonth,
    coverageGaps: () => coverageGaps,
    coverageKnownFor: () => coverageKnownFor,
    coverageOfMonth: () => coverageOfMonth,
    coveredSpansOf: () => coveredSpansOf,
    currentBalance: () => currentBalance,
    daysBetween: () => daysBetween,
    eventsOf: () => eventsOf,
    fyOf: () => fyOf,
    fyRange: () => fyRange,
    holdingPositionsOf: () => holdingPositionsOf,
    interestCredited: () => interestCredited,
    latestPositionOn: () => latestPositionOn,
    loanInstalments: () => loanInstalments,
    loanInstalmentsAll: () => loanInstalmentsAll,
    loanSummary: () => loanSummary,
    loanSummaryAll: () => loanSummaryAll,
    loanTermsOf: () => loanTermsOf,
    lotsOf: () => lotsOf,
    monthOf: () => monthOf,
    monthRange: () => monthRange,
    monthsBetween: () => monthsBetween,
    netWorthOn: () => netWorthOn,
    positionsOf: () => positionsOf,
    spanOf: () => spanOf
  });
  function inRange(day, range) {
    if (!range) return true;
    if (range.from && day < range.from) return false;
    if (range.to && day > range.to) return false;
    return true;
  }
  function daysBetween(from, to) {
    if (!isDay(from) || !isDay(to)) return null;
    return Math.round((utc(to) - utc(from)) / DAY);
  }
  function nextDay(day) {
    return new Date(utc(day) + DAY).toISOString().slice(0, 10);
  }
  function prevDay(day) {
    return new Date(utc(day) - DAY).toISOString().slice(0, 10);
  }
  function spanOf(coverage) {
    if (!coverage) return null;
    if (coverage.claimedFrom && coverage.claimedTo) return { from: coverage.claimedFrom, to: coverage.claimedTo };
    if (coverage.observedFrom && coverage.observedTo) return { from: coverage.observedFrom, to: coverage.observedTo };
    return null;
  }
  function coveredSpansOf(store, accountId) {
    const spans = Object.values(store.coverage || {}).filter((c) => c.accountId === accountId).map(spanOf).filter(Boolean).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0);
    const merged = [];
    for (const s of spans) {
      const last = merged[merged.length - 1];
      if (last && s.from <= nextDay(last.to)) {
        if (s.to > last.to) last.to = s.to;
      } else {
        merged.push({ from: s.from, to: s.to });
      }
    }
    return merged;
  }
  function coverageKnownFor(store, accountId) {
    return coveredSpansOf(store, accountId).length > 0;
  }
  function coverageGaps(store, accountId, from, to) {
    if (!isDay(from) || !isDay(to) || to < from) return [];
    const spans = coveredSpansOf(store, accountId);
    if (!spans.length) return null;
    const gaps = [];
    let cursor = from;
    for (const s of spans) {
      if (s.to < cursor) continue;
      if (s.from > cursor) gaps.push({ from: cursor, to: s.from <= to ? new Date(utc(s.from) - DAY).toISOString().slice(0, 10) : to });
      cursor = nextDay(s.to);
      if (cursor > to) break;
    }
    if (cursor <= to) gaps.push({ from: cursor, to });
    return gaps.filter((g) => g.from <= g.to && g.from <= to);
  }
  function eventsOf(store, accountId, range) {
    return Object.values(store.events).filter((e) => e.accountId === accountId && inRange(e.date, range)).sort(byDate);
  }
  function positionsOf(store, accountId, range) {
    return Object.values(store.positions).filter((p) => p.accountId === accountId && !p.holdingId && (!range || inRange(p.asOf, range))).sort(byAsOf);
  }
  function holdingPositionsOf(store, holdingId, range) {
    return Object.values(store.positions).filter((p) => p.holdingId === holdingId && (!range || inRange(p.asOf, range))).sort(byAsOf);
  }
  function latestPositionOn(store, accountId, date) {
    const all = positionsOf(store, accountId).filter((p) => p.asOf <= date);
    return all.length ? all[all.length - 1] : null;
  }
  function balanceOn(store, accountId, date) {
    const account = store.accounts[accountId];
    const none = (note) => ({ accountId, value: null, asOf: null, asked: date, ageDays: null, basis: "none", eventsApplied: 0, unknownEvents: 0, complete: false, coverageKnown: coverageKnownFor(store, accountId), note });
    if (!account) return none("no such account");
    if (!isDay(date)) return none("the date must be a real calendar day (YYYY-MM-DD)");
    const position = latestPositionOn(store, accountId, date);
    if (!position) return none("no balance reading on or before this date");
    const after = eventsOf(store, accountId, { from: position.asOf, to: date }).filter((e) => e.date > position.asOf);
    if (isMarket(account.type)) {
      return {
        accountId,
        value: position.value,
        asOf: position.asOf,
        asked: date,
        ageDays: daysBetween(position.asOf, date),
        basis: "position",
        eventsApplied: 0,
        unknownEvents: 0,
        complete: after.length === 0,
        coverageKnown: coverageKnownFor(store, accountId),
        note: after.length ? `${after.length} movement(s) after this reading are not applied: growth between readings is not known` : null
      };
    }
    const gaps = coverageGaps(store, accountId, nextDay(position.asOf), date);
    if (gaps && gaps.length) {
      const lastCovered = prevDay(gaps[0].from);
      const usable = lastCovered >= position.asOf ? after.filter((e) => e.date <= lastCovered) : [];
      const rolled = usable.length ? applyEvents(account.type, position.value, usable) : { value: position.value, applied: 0, unknown: 0 };
      const asOf = usable.length ? lastCovered : position.asOf;
      const g = gaps.map((x) => x.from === x.to ? x.from : `${x.from} to ${x.to}`).join(", ");
      return {
        accountId,
        value: rolled.unknown ? null : rolled.value,
        asOf,
        asked: date,
        ageDays: daysBetween(asOf, date),
        basis: usable.length ? "position+events" : "position",
        eventsApplied: rolled.applied,
        unknownEvents: rolled.unknown,
        complete: false,
        coverageKnown: true,
        uncovered: gaps,
        note: `as at ${asOf}: no statement covers ${g}, so the balance on ${date} is not established`
      };
    }
    if (!after.length) {
      return {
        accountId,
        value: position.value,
        asOf: position.asOf,
        asked: date,
        ageDays: daysBetween(position.asOf, date),
        basis: "position",
        eventsApplied: 0,
        unknownEvents: 0,
        complete: true,
        coverageKnown: gaps !== null,
        note: null
      };
    }
    const { value, applied, unknown } = applyEvents(account.type, position.value, after);
    return {
      accountId,
      value: unknown ? null : value,
      asOf: date,
      asked: date,
      ageDays: 0,
      basis: "position+events",
      eventsApplied: applied,
      unknownEvents: unknown,
      complete: unknown === 0,
      coverageKnown: gaps !== null,
      note: unknown ? `${unknown} movement(s) have no classification saying what they do to this account, so the balance was not computed` : null
    };
  }
  function currentBalance(store, accountId, asOfDay) {
    return balanceOn(store, accountId, asOfDay);
  }
  function interestCredited(store, accountId, range) {
    const rows = eventsOf(store, accountId, range).filter((e) => {
      const c = e.classification;
      return !!c && c.category === "Income" && c.subCategory === "Interest";
    });
    return { accountId, amount: rows.reduce((s, e) => s + e.amount, 0), count: rows.length, events: rows };
  }
  function netWorthOn(store, date) {
    const included = [], missing = [], skipped = [];
    let assets = 0, liabilities = 0;
    for (const account of Object.values(store.accounts)) {
      if (account.class === "none") {
        skipped.push({ accountId: account.id, reason: "holds no balance of its own" });
        continue;
      }
      if (account.status === "closed") {
        skipped.push({ accountId: account.id, reason: "closed" });
        continue;
      }
      const b = balanceOn(store, account.id, date);
      if (b.value == null) {
        missing.push({ accountId: account.id, reason: b.note });
        continue;
      }
      if (account.class === "liability") liabilities += b.value;
      else assets += b.value;
      included.push({ accountId: account.id, class: account.class, value: b.value, asOf: b.asOf, ageDays: b.ageDays, complete: b.complete });
    }
    const dated = included.filter((i) => i.asOf);
    const oldest = dated.length ? dated.reduce((a, b) => a.asOf <= b.asOf ? a : b) : null;
    return {
      date,
      assets,
      liabilities,
      value: assets - liabilities,
      included,
      missing,
      skipped,
      oldestAsOf: oldest ? oldest.asOf : null,
      oldestAgeDays: oldest ? oldest.ageDays : null,
      notCurrent: included.filter((i) => i.ageDays > 0).map((i) => ({ accountId: i.accountId, asOf: i.asOf, ageDays: i.ageDays })),
      complete: missing.length === 0 && included.every((i) => i.complete)
    };
  }
  function monthOf(day) {
    return isDay(day) ? day.slice(0, 7) : null;
  }
  function monthRange(month) {
    if (typeof month !== "string" || !/^\d{4}-\d{2}$/.test(month)) return null;
    const y = +month.slice(0, 4), m = +month.slice(5, 7);
    if (m < 1 || m > 12) return null;
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return { from: `${month}-01`, to: last };
  }
  function monthsBetween(fromMonth, toMonth) {
    const a = monthRange(fromMonth), b = monthRange(toMonth);
    if (!a || !b || b.to < a.from) return [];
    const out = [];
    let y = +fromMonth.slice(0, 4), m = +fromMonth.slice(5, 7);
    for (; ; ) {
      const key = `${y}-${String(m).padStart(2, "0")}`;
      out.push(key);
      if (key === toMonth) break;
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
      if (out.length > 1200) break;
    }
    return out;
  }
  function coverageOfMonth(store, accountId, month) {
    const r = monthRange(month);
    if (!r) return "unknown";
    const gaps = coverageGaps(store, accountId, r.from, r.to);
    if (gaps === null) return "unknown";
    if (!gaps.length) return "covered";
    const days = daysBetween(r.from, r.to) + 1;
    const uncovered = gaps.reduce((s, g) => s + daysBetween(g.from, g.to) + 1, 0);
    return uncovered >= days ? "none" : "partial";
  }
  function byMonth(store, accountId, range) {
    const events = eventsOf(store, accountId, range);
    const months = range && range.from && range.to ? monthsBetween(monthOf(range.from), monthOf(range.to)) : events.length ? monthsBetween(monthOf(events[0].date), monthOf(events[events.length - 1].date)) : [];
    return months.map((month) => {
      const r = monthRange(month);
      const rows = events.filter((e) => e.date >= r.from && e.date <= r.to);
      const inward = rows.filter((e) => e.direction === "in").reduce((s, e) => s + e.amount, 0);
      const outward = rows.filter((e) => e.direction === "out").reduce((s, e) => s + e.amount, 0);
      const interest = rows.filter((e) => e.classification && e.classification.category === "Income" && e.classification.subCategory === "Interest").reduce((s, e) => s + e.amount, 0);
      const close = balanceOn(store, accountId, r.to);
      return {
        month,
        from: r.from,
        to: r.to,
        inward,
        outward,
        interest,
        count: rows.length,
        closing: close.value,
        closingAsOf: close.asOf,
        closingAgeDays: close.ageDays,
        closingNote: close.note,
        coverage: coverageOfMonth(store, accountId, month)
      };
    });
  }
  function fyOf(day) {
    if (!isDay(day)) return null;
    const year = Number(day.slice(0, 4)), month = Number(day.slice(5, 7));
    const start = month >= 4 ? year : year - 1;
    return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
  }
  function fyRange(fy) {
    if (typeof fy !== "string" || !/^\d{4}-\d{2}$/.test(fy)) return null;
    const start = Number(fy.slice(0, 4));
    return { from: `${start}-04-01`, to: `${start + 1}-03-31` };
  }
  function byFinancialYear(store, accountId) {
    const out = {};
    for (const e of eventsOf(store, accountId)) {
      const fy = fyOf(e.date);
      if (!fy) continue;
      if (!out[fy]) out[fy] = { fy, events: [], inward: 0, outward: 0, interest: 0 };
      const row = out[fy];
      row.events.push(e);
      if (e.direction === "in") row.inward += e.amount;
      else row.outward += e.amount;
      const c = e.classification;
      if (c && c.category === "Income" && c.subCategory === "Interest") row.interest += e.amount;
    }
    return out;
  }
  function lotsOf(store, holdingId) {
    const holding = store.holdings[holdingId];
    if (!holding) return { lots: [], unmatchedRedemptions: [], unitsHeld: 0 };
    const rows = Object.values(store.events).filter((e) => e.holdingId === holdingId && e.classification && e.classification.category === "Investment").sort(byDate);
    const lots = [];
    const unmatchedRedemptions = [];
    for (const e of rows) {
      const units = typeof e.units === "number" && Number.isFinite(e.units) ? e.units : null;
      if (units == null || units <= 0) continue;
      if (e.classification.subCategory === "Add") {
        lots.push({
          eventId: e.id,
          date: e.date,
          units,
          unitsRemaining: units,
          amount: typeof e.amount === "number" ? e.amount : null,
          costPerUnit: typeof e.amount === "number" && units > 0 ? e.amount / units : null
        });
        continue;
      }
      if (e.classification.subCategory === "Redemption") {
        let left = units;
        for (const lot of lots) {
          if (left <= 0) break;
          if (lot.unitsRemaining <= 0) continue;
          const take = Math.min(lot.unitsRemaining, left);
          lot.unitsRemaining -= take;
          left -= take;
        }
        if (left > 0) unmatchedRedemptions.push({ eventId: e.id, date: e.date, units: left });
      }
    }
    return { lots, unmatchedRedemptions, unitsHeld: lots.reduce((s, l) => s + l.unitsRemaining, 0) };
  }
  function loanInstalments(store, accountId) {
    return mergeInstalments(store, (r) => r.accountId === accountId);
  }
  function loanInstalmentsAll(store) {
    return mergeInstalments(store, () => true);
  }
  function mergeInstalments(store, keep) {
    const rows = Object.values(store.loanScheduleRows || {}).filter((r) => keep(r) && (r.kind == null || r.kind === "instalment") && monthOfRow(r)).sort((a, b) => (a.importedAt || 0) - (b.importedAt || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const merged = {};
    rows.forEach((r) => {
      merged[monthOfRow(r)] = r;
    });
    return merged;
  }
  function loanSummary(store, accountId, todayStr, opts) {
    return summaryOf(loanInstalments(store, accountId), todayStr, opts);
  }
  function loanSummaryAll(store, todayStr, opts) {
    return summaryOf(loanInstalmentsAll(store), todayStr, opts);
  }
  function summaryOf(merged, todayStr, opts) {
    const periods = Object.keys(merged).sort();
    if (opts && typeof opts.expectedPeriods === "number" && opts.expectedPeriods !== periods.length) return null;
    if (periods.length === 0) return { hasData: false };
    const todayPeriod = String(todayStr).slice(0, 7);
    const pastOrCurrent = periods.filter((p) => p <= todayPeriod);
    const currentPeriod = pastOrCurrent.length > 0 ? pastOrCurrent[pastOrCurrent.length - 1] : periods[0];
    let cumPrincipal = 0, cumInterest = 0;
    periods.filter((p) => p <= currentPeriod).forEach((p) => {
      cumPrincipal += merged[p].principal || 0;
      cumInterest += merged[p].interest || 0;
    });
    const futurePeriods = periods.filter((p) => p > currentPeriod);
    const next = futurePeriods.length > 0 ? merged[futurePeriods[0]] : null;
    return {
      hasData: true,
      currentOutstanding: Math.round(merged[currentPeriod].closingBalance * 100) / 100,
      asOfPeriod: currentPeriod,
      cumulativePrincipalPaid: Math.round(cumPrincipal * 100) / 100,
      cumulativeInterestPaid: Math.round(cumInterest * 100) / 100,
      nextEmiPeriod: next ? futurePeriods[0] : null,
      nextEmiAmount: next ? next.instalment || null : null,
      totalPeriods: periods.length,
      loanComplete: futurePeriods.length === 0
    };
  }
  function loanTermsOf(store, accountId) {
    const recs = Object.values(store.loanTerms || {}).filter((t) => t.accountId === accountId).sort((a, b) => (a.importedAt || 0) - (b.importedAt || 0));
    if (!recs.length) return null;
    const out = {};
    recs.forEach((r) => Object.keys(r).forEach((k) => {
      if (k !== "id") out[k] = r[k];
    }));
    return out;
  }
  var byDate, byAsOf, DAY, utc, monthOfRow;
  var init_selectors = __esm({
    "src/model/selectors.js"() {
      init_schema();
      init_movement();
      byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
      byAsOf = (a, b) => a.asOf < b.asOf ? -1 : a.asOf > b.asOf ? 1 : 0;
      DAY = 864e5;
      utc = (day) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
      monthOfRow = (r) => r.period || (r.dueDate ? String(r.dueDate).slice(0, 7) : null);
    }
  });

  // src/model/reconcile.js
  var reconcile_exports = {};
  __export(reconcile_exports, {
    IDENTITIES: () => IDENTITIES,
    reconcile: () => reconcile,
    reconcileAll: () => reconcileAll,
    reconcileHoldings: () => reconcileHoldings
  });
  function reconcile(store, accountId, range, printed) {
    const account = store.accounts[accountId];
    if (!account) return cannot(accountId, "no such account");
    const identity = IDENTITIES[account.type];
    if (identity == null) return cannot(accountId, "this account type holds no balance of its own, so there is nothing to reconcile");
    const from = range && range.from, to = range && range.to;
    if (!from || !to) return cannot(accountId, "a period with a from and a to date is needed");
    const given = printed || {};
    const openingPos = given.opening != null ? null : latestPositionOn(store, accountId, from);
    const opening = given.opening != null ? given.opening : openingPos ? openingPos.value : null;
    if (opening == null) return cannot(accountId, "no opening balance: neither printed on the statement nor read on or before the start of the period");
    const closingPos = given.closing != null ? null : latestPositionOn(store, accountId, to);
    const closing = given.closing != null ? given.closing : closingPos && closingPos.asOf === to ? closingPos.value : null;
    if (closing == null) return cannot(accountId, "no closing balance: neither printed on the statement nor read on the last day of the period");
    const openingDay = openingPos ? openingPos.asOf : from;
    const events = eventsOf(store, accountId, { from: openingDay, to }).filter((e) => openingPos ? e.date > openingDay : e.date >= from);
    const { value, applied, unknown } = applyEvents(account.type, opening, events);
    if (isMarket(account.type)) {
      return {
        accountId,
        ran: true,
        ok: true,
        identity,
        opening,
        closing,
        expected: value,
        difference: null,
        growth: closing - value,
        eventsApplied: applied,
        unknownEvents: unknown,
        reason: unknown ? `${unknown} movement(s) are not classified as Add or Redemption, so the growth figure includes them` : null
      };
    }
    if (unknown) {
      return {
        accountId,
        ran: false,
        ok: null,
        identity,
        opening,
        closing,
        expected: null,
        difference: null,
        growth: null,
        eventsApplied: applied,
        unknownEvents: unknown,
        reason: `${unknown} movement(s) have no classification saying what they do to this account, so the check was not run`
      };
    }
    const difference = closing - value;
    return {
      accountId,
      ran: true,
      ok: sameMoney(value, closing),
      identity,
      opening,
      closing,
      expected: value,
      difference,
      growth: null,
      eventsApplied: applied,
      unknownEvents: 0,
      reason: sameMoney(value, closing) ? null : `movements give ${value}, the statement says ${closing}`
    };
  }
  function reconcileAll(store, range) {
    return Object.values(store.accounts).map((a) => reconcile(store, a.id, range));
  }
  function reconcileHoldings(store, accountId, date) {
    const account = store.accounts[accountId];
    if (!account) return cannot(accountId, "no such account");
    const lines = Object.values(store.positions).filter((p) => p.accountId === accountId && p.holdingId && p.asOf === date);
    const total = Object.values(store.positions).find((p) => p.accountId === accountId && !p.holdingId && p.asOf === date);
    if (!lines.length) return cannot(accountId, `no instrument readings for ${date}`);
    if (!total) return cannot(accountId, `no account total printed for ${date}, so the lines have nothing to be checked against`);
    const sum = lines.reduce((s, p) => s + p.value, 0);
    const ok = sameMoney(sum, total.value);
    return {
      accountId,
      ran: true,
      ok,
      identity: "the instrument readings on a date add up to the account total printed for that date",
      date,
      lines: lines.length,
      sum,
      printed: total.value,
      difference: total.value - sum,
      reason: ok ? null : `${lines.length} instrument reading(s) add up to ${sum}, the statement prints ${total.value}`
    };
  }
  var IDENTITIES, cannot;
  var init_reconcile = __esm({
    "src/model/reconcile.js"() {
      init_schema();
      init_movement();
      init_selectors();
      IDENTITIES = {
        bank: "opening + money in - money out",
        fd: "opening + money in - money out",
        otherInvestment: "opening + contributions + transfer-ins - withdrawals + interest",
        creditCard: "opening + purchases, interest and fees - payments",
        debt: "opening - principal paid. Interest is a cost and does not reduce the balance",
        demat: "opening + added - redeemed + growth. Growth is the remainder, which is why it is derived",
        mutualFund: "opening + added - redeemed + growth. Growth is the remainder, which is why it is derived",
        insurance: null
        // a policy holds no balance of the person's own
      };
      cannot = (accountId, reason) => ({
        accountId,
        ran: false,
        ok: null,
        reason,
        opening: null,
        closing: null,
        expected: null,
        difference: null,
        growth: null,
        eventsApplied: 0,
        unknownEvents: 0
      });
    }
  });

  // src/model/storageInterface.js
  var storageInterface_exports = {};
  __export(storageInterface_exports, {
    COLLECTION_NAMES: () => COLLECTION_NAMES,
    createFailingAdapter: () => createFailingAdapter,
    createMemoryAdapter: () => createMemoryAdapter,
    loadStore: () => loadStore,
    saveChanged: () => saveChanged,
    saveStore: () => saveStore
  });
  function createMemoryAdapter(seed) {
    const data = new Map(Object.entries(seed || {}));
    return {
      name: "memory",
      async getCollection(name) {
        return data.has(name) ? data.get(name) : null;
      },
      async putCollection(name, value) {
        data.set(name, value);
        return true;
      },
      async listCollections() {
        return [...data.keys()];
      },
      async deleteCollection(name) {
        return data.delete(name);
      }
    };
  }
  function createFailingAdapter() {
    return {
      name: "failing",
      async getCollection() {
        return null;
      },
      async putCollection() {
        return false;
      },
      async listCollections() {
        return [];
      },
      async deleteCollection() {
        return false;
      }
    };
  }
  async function loadStore(adapter) {
    const store = emptyStore();
    for (const name of COLLECTION_NAMES) {
      const got = await adapter.getCollection(name);
      if (got && typeof got === "object") store[name] = got;
    }
    const version = await adapter.getCollection("schemaVersion");
    if (typeof version === "number") store.schemaVersion = version;
    return store;
  }
  async function saveStore(adapter, store) {
    const written = [], failed = [];
    for (const name of COLLECTION_NAMES) {
      const done = await adapter.putCollection(name, store[name] || {});
      (done ? written : failed).push(name);
    }
    const versionDone = await adapter.putCollection("schemaVersion", store.schemaVersion);
    if (!versionDone) failed.push("schemaVersion");
    return { ok: failed.length === 0, written, failed };
  }
  async function saveChanged(adapter, before, after) {
    const written = [], failed = [], skipped = [];
    for (const name of COLLECTION_NAMES) {
      if (before && before[name] === after[name]) {
        skipped.push(name);
        continue;
      }
      const done = await adapter.putCollection(name, after[name] || {});
      (done ? written : failed).push(name);
    }
    return { ok: failed.length === 0, written, failed, skipped };
  }
  var COLLECTION_NAMES;
  var init_storageInterface = __esm({
    "src/model/storageInterface.js"() {
      init_store();
      COLLECTION_NAMES = [
        "people",
        "institutions",
        "accounts",
        "holders",
        "documents",
        "events",
        "positions",
        "instruments",
        "holdings",
        "goals",
        "allocations",
        "coverage",
        "loanScheduleRows",
        "loanTerms",
        "policies",
        "merchants",
        "groups",
        "rules",
        "matches",
        "changes",
        "app",
        "held"
      ];
    }
  });

  // src/model/indexedDbAdapter.js
  var indexedDbAdapter_exports = {};
  __export(indexedDbAdapter_exports, {
    DB_NAME: () => DB_NAME,
    DB_VERSION: () => DB_VERSION,
    STORE_NAME: () => STORE_NAME,
    createIndexedDbAdapter: () => createIndexedDbAdapter,
    openDb: () => openDb
  });
  function globalIndexedDB() {
    return typeof window !== "undefined" && window.indexedDB ? window.indexedDB : null;
  }
  function wrap(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB request failed"));
      if (request.onblocked === null) request.onblocked = () => reject(new Error("IndexedDB is blocked by another open tab"));
    });
  }
  async function openDb(idb, dbName) {
    const factory = idb || globalIndexedDB();
    if (!factory) return null;
    try {
      const request = factory.open(dbName || DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      return await wrap(request);
    } catch {
      return null;
    }
  }
  function createIndexedDbAdapter(options) {
    const opts = options || {};
    const dbName = opts.dbName || DB_NAME;
    let dbPromise = null;
    function db() {
      if (!dbPromise) dbPromise = openDb(opts.indexedDB, dbName);
      return dbPromise;
    }
    async function run(mode, work) {
      const database = await db();
      if (!database) return { ok: false, value: null };
      try {
        const tx = database.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        const value = await work(store);
        if (mode === "readwrite") {
          await new Promise((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed"));
            tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction was aborted"));
          });
        }
        return { ok: true, value };
      } catch {
        return { ok: false, value: null };
      }
    }
    return {
      name: "indexeddb",
      dbName,
      async getCollection(name) {
        const r = await run("readonly", (store) => wrap(store.get(name)));
        return r.ok && r.value !== void 0 ? r.value : null;
      },
      /** False when the write did not happen, so the caller can say so. */
      async putCollection(name, value) {
        const r = await run("readwrite", (store) => wrap(store.put(value, name)));
        return r.ok;
      },
      async listCollections() {
        const r = await run("readonly", (store) => wrap(store.getAllKeys()));
        return r.ok && Array.isArray(r.value) ? r.value : [];
      },
      async deleteCollection(name) {
        const r = await run("readwrite", (store) => wrap(store.delete(name)));
        return r.ok;
      },
      /** Whether the database could be opened at all. The chooser uses this to decide
       *  whether to fall back, rather than guessing from the browser's name. */
      async usable() {
        return await db() != null;
      }
    };
  }
  var DB_NAME, STORE_NAME, DB_VERSION;
  var init_indexedDbAdapter = __esm({
    "src/model/indexedDbAdapter.js"() {
      DB_NAME = "being-wealthy-model";
      STORE_NAME = "collections";
      DB_VERSION = 1;
    }
  });

  // src/model/browserStorage.js
  var browserStorage_exports = {};
  __export(browserStorage_exports, {
    PREFIX: () => PREFIX,
    createLocalStorageAdapter: () => createLocalStorageAdapter,
    openBrowserStorage: () => openBrowserStorage,
    requestPersistentStorage: () => requestPersistentStorage
  });
  function globalLocalStorage() {
    try {
      return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
    } catch {
      return null;
    }
  }
  function createLocalStorageAdapter(options) {
    const opts = options || {};
    const store = opts.storage !== void 0 ? opts.storage : globalLocalStorage();
    const prefix = opts.prefix || PREFIX;
    return {
      name: "localstorage",
      async getCollection(name) {
        if (!store) return null;
        try {
          const raw = store.getItem(prefix + name);
          return raw == null ? null : JSON.parse(raw);
        } catch {
          return null;
        }
      },
      async putCollection(name, value) {
        if (!store) return false;
        try {
          store.setItem(prefix + name, JSON.stringify(value));
          return true;
        } catch {
          return false;
        }
      },
      async listCollections() {
        if (!store) return [];
        try {
          return Object.keys(store).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
        } catch {
          return [];
        }
      },
      async deleteCollection(name) {
        if (!store) return false;
        try {
          store.removeItem(prefix + name);
          return true;
        } catch {
          return false;
        }
      },
      async usable() {
        if (!store) return false;
        try {
          const probe = prefix + "__probe";
          store.setItem(probe, "1");
          store.removeItem(probe);
          return true;
        } catch {
          return false;
        }
      }
    };
  }
  async function requestPersistentStorage(nav) {
    const n = nav !== void 0 ? nav : typeof navigator !== "undefined" ? navigator : null;
    if (!n || !n.storage || typeof n.storage.persist !== "function") {
      return { asked: false, granted: false, reason: "this browser has no persistent storage request" };
    }
    try {
      if (typeof n.storage.persisted === "function" && await n.storage.persisted()) {
        return { asked: false, granted: true, reason: "already persistent" };
      }
      const granted = await n.storage.persist();
      return { asked: true, granted: !!granted, reason: granted ? null : "the browser did not grant it" };
    } catch (e) {
      return { asked: true, granted: false, reason: e && e.message ? e.message : "the request failed" };
    }
  }
  async function openBrowserStorage(options) {
    const opts = options || {};
    const idb = opts.indexedDbAdapter || createIndexedDbAdapter({ indexedDB: opts.indexedDB, dbName: opts.dbName });
    if (await idb.usable()) return { adapter: idb, name: idb.name, durable: true, fallbackReason: null };
    const ls = opts.localStorageAdapter || createLocalStorageAdapter({ storage: opts.localStorage, prefix: opts.prefix });
    if (await ls.usable()) {
      return {
        adapter: ls,
        name: ls.name,
        durable: true,
        fallbackReason: "this browser would not open its larger store, so the smaller one is in use: about 5 million characters in total"
      };
    }
    return {
      adapter: createMemoryAdapter(),
      name: "memory",
      durable: false,
      fallbackReason: "this browser is not letting the app save anything, so your work will be lost when this page closes. Download a backup before you finish."
    };
  }
  var PREFIX;
  var init_browserStorage = __esm({
    "src/model/browserStorage.js"() {
      init_indexedDbAdapter();
      init_storageInterface();
      PREFIX = "being-wealthy:model:";
    }
  });

  // golden/modelharness/entry.js
  var require_entry = __commonJS({
    "golden/modelharness/entry.js"() {
      init_store();
      init_selectors();
      init_reconcile();
      init_storageInterface();
      init_indexedDbAdapter();
      init_browserStorage();
      window.BW = { store: store_exports, selectors: selectors_exports, reconcile: reconcile_exports, storageInterface: storageInterface_exports, indexedDbAdapter: indexedDbAdapter_exports, browserStorage: browserStorage_exports };
    }
  });
  require_entry();
})();
