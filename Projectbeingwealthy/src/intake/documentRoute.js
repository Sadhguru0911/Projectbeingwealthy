/**
 * Where a classified document goes (OTHER_INVESTMENT_READER.md sections 3 to 5, backlog 649, 650, 658).
 *
 * The classifier names the document; this module decides the route from the name and how sure the
 * classifier was. Pure: no clock, no network, no storage, no React. The family of a document
 * ("market" or "other") is worked out here from its name, not asked of the model, so the same name
 * is always the same family.
 *
 * Routes:
 *   statement   a bank or card statement (as today)
 *   holdings    a market investment: equity, mutual fund, NPS, ULIP (as today)
 *   loan        a loan schedule (as today)
 *   loanStatement a lender's loan account statement (the receipts it recorded over a period): optional evidence, backlog 697
 *   loanSummary a lender's loan account summary: the anchor of a loan (backlog 701); read and confirmed on the Debt screen's review step
 *   policy      an insurance policy (as today)
 *   other       an other investment: read by the reader for its name, else the fallback reader
 *   ask         the app is not sure: one question, "a market investment, another investment, or neither"
 *   unknown     not a document the app reads: the person picks the type, as today
 *   skip        the person said "neither": nothing is read or saved
 */

export const MARKET_CATEGORIES = ["equity_holding", "mutual_fund_holding", "nps_holding", "ulip_holding"];

/** The other-investment names. `other_investment_statement` is the fallback for one with no reader of its own. */
export const OTHER_CATEGORIES = ["fd_receipt", "sgb_certificate", "pf_passbook", "other_investment_statement"];

/** What the second look may answer: the other-investment kinds only. */
export const SECOND_LOOK_CATEGORIES = OTHER_CATEGORIES;

/** Names that mean "an investment document, but not sure which family" (for example a depository statement that mixes both). */
export const UNCLEAR_CATEGORY = "investment_unclear";

/** @returns {"market"|"other"|null} null for a document that is not an investment document, or one that is unclear. */
export function familyOf(category) {
  if (MARKET_CATEGORIES.includes(category)) return "market";
  if (OTHER_CATEGORIES.includes(category)) return "other";
  return null;
}

/**
 * @param {{documentCategory?:string, confidence?:string}} classification
 * @returns {{route:string, category?:string, documentType?:string|null}}
 */
export function decideRoute(classification) {
  const category = classification && classification.documentCategory;
  const low = !classification || classification.confidence === "low";
  if (category === "bank_statement" || category === "credit_card_statement") return { route: "statement", category };
  if (category === "insurance_policy") return { route: "policy", category };
  if (category === "debt_schedule") return { route: "loan", category };
  // A summary is read, then confirmed or rejected by the person on the review step, so even a doubtful classification is not asked about twice.
  if (category === "loan_account_summary") return { route: "loanSummary", category };
  // A lender's statement of one loan account (the payments it received over a period): optional evidence, read and confirmed on the Debt screen's review step (backlog 697).
  if (category === "loan_account_statement") return { route: "loanStatement", category };
  if (category === UNCLEAR_CATEGORY) return { route: "ask", category };
  const family = familyOf(category);
  if (family === "market") return low ? { route: "ask", category } : { route: "holdings", category, documentType: category };
  if (family === "other") return low ? { route: "ask", category } : { route: "other", category };
  return { route: "unknown", category };
}

/**
 * The person's answer to the three-way question. It applies to this file only; nothing is learned from it.
 * @param {"market"|"other"|"neither"} answer
 * @param {string} [category] what the classifier said, so a market answer can keep a specific holdings type it already knew
 */
export function routeForAnswer(answer, category) {
  if (answer === "market") return { route: "holdings", category, documentType: MARKET_CATEGORIES.includes(category) ? category : null };
  if (answer === "other") return { route: "other", category: OTHER_CATEGORIES.includes(category) ? category : null, needsSecondLook: !OTHER_CATEGORIES.includes(category) || category === "other_investment_statement" };
  return { route: "skip" };
}

/**
 * Which reader reads an other-investment document. A reader of its own is added to `readers` when it is built
 * (FD and RD receipt, gold bond certificate, PF or PPF passbook); until then, and for the fallback category, the fallback reader reads it.
 * @param {string} category
 * @param {Record<string, string>} [readers] category -> reader id
 * @returns {string} a reader id, or "fallback"
 */
export function readerFor(category, readers = {}) {
  return Object.prototype.hasOwnProperty.call(readers, category) ? readers[category] : "fallback";
}

/** A message for an other-investment document dropped where no reader exists (the onboarding intake, which reads statements only). */
export const INTAKE_OTHER_MESSAGE = "That looks like an investment document (for example a deposit receipt, PF passbook or gold bond). Add your statements first; you can add this one from Upload afterwards.";
