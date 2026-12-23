/**
 * The list of kinds of other investment (DATA_MODEL.md 3.12, backlog 642, 661).
 *
 * Reference data, like the merchant library: the same for everyone, shipped with the app,
 * never edited by the person and not in the backup. Each kind answers four questions once,
 * so no screen needs code for a new kind (a kind is a row):
 *   1. valueKnownBy: how the value is known ("typed" by the person with a date, "printed" on a document).
 *   2. events: which movements it can have (none, or some of these).
 *   3. what it counts in: netWorth (every kind counts, decided 1 Dec), liquidity ("liquid",
 *      "illiquid" or "locked"), and tax (interest by financial year).
 *   4. staleAfterDays: how old the value may be before the app asks "Is this still worth about X?".
 *
 * The id is what an account stores in `assetSubtype`. The four ids the app has always used
 * (PF, Gold, Property, Other) are kept as they are, so no saved account changes meaning.
 *
 * Pure: no clock (the date is given), no storage, no React. Nothing reads this yet; the
 * Other Investments screen and the Home card are wired to it in the next steps.
 */

/** @typedef {{id:string,label:string,valueKnownBy:"typed"|"printed",document:string|null,events:string[],netWorth:true,liquidity:"liquid"|"illiquid"|"locked",pensionApart?:boolean,staleAfterDays:number|null,taxInterest?:boolean,own?:boolean}} Kind */

/** @type {Kind[]} */
export const INVESTMENT_KINDS = [
  // The four the app has always had. PF stays "PF" (EPF today; PPF is its own row below).
  { id: "PF", label: "PF (provident fund)", valueKnownBy: "printed", document: "pf_passbook", events: ["contribution", "interest", "withdrawal"], netWorth: true, liquidity: "locked", pensionApart: true, staleAfterDays: 365 },
  { id: "Gold", label: "Gold at home", valueKnownBy: "typed", document: null, events: [], netWorth: true, liquidity: "liquid", staleAfterDays: 180 },
  { id: "Property", label: "Property or land (your own share)", valueKnownBy: "typed", document: null, events: [], netWorth: true, liquidity: "illiquid", staleAfterDays: 365 },
  { id: "Other", label: "Other (your own kind)", valueKnownBy: "typed", document: null, events: [], netWorth: true, liquidity: "liquid", staleAfterDays: 180, own: true },
  // New.
  { id: "PPF", label: "PPF", valueKnownBy: "printed", document: "pf_passbook", events: ["deposit", "interest", "withdrawal"], netWorth: true, liquidity: "locked", staleAfterDays: 365, taxInterest: true },
  // An FD or RD is aged by its maturity card (backlog 646), not by a number of days.
  { id: "FD", label: "Fixed or recurring deposit", valueKnownBy: "printed", document: "fd_receipt", events: ["deposit", "interest", "tds", "maturity", "renewal"], netWorth: true, liquidity: "liquid", staleAfterDays: null, taxInterest: true },
  { id: "GoldBond", label: "Gold bond (not in demat)", valueKnownBy: "printed", document: "sgb_certificate", events: [], netWorth: true, liquidity: "locked", staleAfterDays: 180 },
  { id: "Vehicle", label: "Vehicle", valueKnownBy: "typed", document: null, events: [], netWorth: true, liquidity: "illiquid", staleAfterDays: 365 },
  { id: "MoneyLent", label: "Money lent to someone", valueKnownBy: "typed", document: null, events: ["repayment"], netWorth: true, liquidity: "liquid", staleAfterDays: 90 },
  { id: "DepositPaid", label: "Deposit paid (for example rent)", valueKnownBy: "typed", document: null, events: ["refund"], netWorth: true, liquidity: "locked", staleAfterDays: 365 },
  { id: "UnlistedShares", label: "Unlisted shares (allotted, not in a demat)", valueKnownBy: "typed", document: null, events: [], netWorth: true, liquidity: "illiquid", staleAfterDays: 365 },
  { id: "Crypto", label: "Crypto or an account abroad", valueKnownBy: "typed", document: null, events: [], netWorth: true, liquidity: "liquid", staleAfterDays: 90 },
];

const BY_ID = Object.fromEntries(INVESTMENT_KINDS.map((k) => [k.id, k]));

/** The kind for an account's `assetSubtype`. An unknown or missing one reads as "Other", so an old or odd account still has answers. */
export function kindOf(assetSubtype) {
  return BY_ID[assetSubtype] || BY_ID.Other;
}

/** True when the id is one of the listed kinds. */
export function isKnownKind(assetSubtype) {
  return Object.prototype.hasOwnProperty.call(BY_ID, assetSubtype);
}

const DAY = 86400000;
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);
const dayNumber = (s) => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return Math.floor(Date.UTC(y, m - 1, d) / DAY); };

/**
 * Is the latest value of this kind old enough to ask about?
 *
 * @param assetSubtype  the account's kind id
 * @param latestAsOf    YYYY-MM-DD of its newest value (nothing: no value yet, never stale: there is nothing to confirm)
 * @param today         YYYY-MM-DD, given by the caller (this file reads no clock)
 * @returns { stale, ageDays, limitDays }  stale is false for a kind with no number (FD: its maturity card does the asking)
 */
export function valueAge(assetSubtype, latestAsOf, today) {
  const limitDays = kindOf(assetSubtype).staleAfterDays;
  if (!isDay(latestAsOf) || !isDay(today)) return { stale: false, ageDays: null, limitDays };
  const ageDays = dayNumber(today) - dayNumber(latestAsOf);
  return { stale: limitDays !== null && ageDays > limitDays, ageDays, limitDays };
}
