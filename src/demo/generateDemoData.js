/**
 * The full demo dataset (backlog #39, feeding Inference Engine Phase D, backlog
 * #46). "Asha" - the same persona used throughout every onboarding/Home prototype
 * this project has built - 34, Bengaluru, supports a partner and daughter, saving
 * to buy a home. 12 months of history (Oct 2025 - Sep 2026), across every account
 * type the real app models: bank, credit card, home loan, investments, and a goal.
 *
 * SCOPE, stated precisely so it isn't oversold: this delivers the DATA #39 needs.
 * It does NOT deliver #39's UI wiring (the sandboxed storage swap, the Demo pill,
 * "Asha's story" stepper, or actually plugging this into the real app's screens) -
 * that remains separate work. What this unblocks directly is Phase D's accuracy
 * measurement, which only ever needed labelled data, not the demo UI itself (see
 * the note already recorded against #46's Phase D entry).
 *
 * Every shape here is copied EXACTLY from the real functions that will consume it
 * (computeNetWorthSummary, computeDebtSummary, computeGoalsTracking, and the
 * transaction shape produced by the real CSV-import path) - verified by actually
 * running this data through those real functions before this shipped, not assumed
 * from reading their signatures. See verifyAgainstRealEngine.cjs alongside this
 * file for that verification.
 *
 * GROUND TRUTH, same principle as src/inference/generateTestData.js: never "what
 * will genuinely happen in the future" (unknowable, and this engine's entire
 * premise is refusing to pretend otherwise), always "given this many occurrences
 * with this interval pattern, what SHOULD the engine honestly conclude." Every
 * transaction records its intended category/frequency/control as the ANSWER KEY,
 * separate from the raw text the engine actually has to work from.
 */

import { rawAshaStatement, NECESSARY_EVERYDAY, LIFESTYLE_ON_CARD } from "./ashaStatement.js";
import { DEMO_TODAY, DEMO_HISTORY_END, DEMO_MONTHS, dateInMonth, nextYearly, addDaysIso } from "./demoDates.js";
import { retirementBlock } from "../goals/retirement.js";

// The dates are today-relative (backlog 808/832, decision D2): the latest statement ends 3 days before today and the history is the 12 months that end with it.
export const HISTORY_END = DEMO_HISTORY_END;
const MONTHS = DEMO_MONTHS;
const START = MONTHS[0] + "-01";
/** The money in her bank on the day of her latest statement (the owner story's board figure). */
export const DEMO_CASH = 205000;

function d(monthIdx, day) { return MONTHS[monthIdx] + "-" + String(day).padStart(2, "0"); }
function round(n) { return Math.round(n * 100) / 100; }

// ---------------------------------------------------------------------------
// Accounts (the owner story: she owns her flat, so there is no rent and no car)
// ---------------------------------------------------------------------------
// balanceHistory is what the REAL "verified cash" calculation actually reads (computeAggregateCashBalance ->
// resolveBalanceAsOfDate): lastKnownBalance feeds computeNetWorthSummary, but is a COMPLETELY SEPARATE field the
// forecast never looks at. One exact-dated entry at HISTORY_END means the forecast is anchored on the real number.
const POLICY_FIELDS = (insurer, product, group, type, sumInsured, premium, nextDue, endsOn, start, policyNumber) => ({
  insurer: { value: insurer }, product: { value: product }, group: { value: group }, type: { value: type }, sumInsured: { value: sumInsured },
  totalPremium: { value: premium }, frequency: { value: "Yearly" }, nextDue: { value: nextDue }, endOrRenewal: { value: endsOn }, start: { value: start },
  policyNumber: { value: policyNumber, last4: policyNumber.slice(-4) },
});
function policyAccount(id, insurer, product, group, type, sumInsured, premium, nextDue, endsOn, start, policyNumber) {
  return { id, institution: insurer, nickname: product, type: "insurance", uploadHistory: [{ importedAt: Date.parse(DEMO_TODAY), fileName: product + ".pdf", kind: "policy" }],
    policy: { fields: POLICY_FIELDS(insurer, product, group, type, sumInsured, premium, nextDue, endsOn, start, policyNumber), lists: {}, checks: [], docs: [{ name: product + ".pdf", at: DEMO_TODAY }], savedAt: DEMO_TODAY } };
}
// Her three policies, each renewing on the next time its date comes round after today.
const HEALTH_DUE = nextYearly(DEMO_TODAY, 3, 30), LIFE_DUE = nextYearly(DEMO_TODAY, 6, 12), HOME_DUE = nextYearly(DEMO_TODAY, 8, 20);
const dayBefore = (iso) => addDaysIso(iso, -1);
const yearBefore = (iso) => String(Number(iso.slice(0, 4)) - 1) + iso.slice(4);
export const ACCOUNTS = [
  { id: "acc_bank", institution: "Sample Bank", nickname: "Sample Bank Savings", type: "bank", lastKnownBalance: DEMO_CASH, uploadHistory: [],
    balanceHistory: [{ asOfDate: HISTORY_END, balance: DEMO_CASH }] },
  { id: "acc_card", institution: "Sample Card", nickname: "Sample Card", type: "creditCard", lastKnownBalance: LIFESTYLE_ON_CARD, uploadHistory: [],
    balanceHistory: [{ asOfDate: HISTORY_END, balance: LIFESTYLE_ON_CARD }] },
  { id: "acc_loan", institution: "Sample Bank", nickname: "Home Loan", type: "debt", loanType: "Home Loan" },
  { id: "acc_demat", institution: "Sample Broker", nickname: "Sample Broker Demat", type: "demat", uploadHistory: [] },
  // Other investments: the flat arrives with her loan (she bought it with the loan); PF and the deposit arrive with her investments.
  { id: "acc_flat", institution: "Own", nickname: "Flat", type: "otherInvestment", assetSubtype: "Property", location: "Bengaluru", uploadHistory: [] },
  { id: "acc_pf", institution: "EPFO", nickname: "Provident fund", type: "otherInvestment", assetSubtype: "PF", uploadHistory: [] },
  { id: "acc_fd", institution: "Sample Bank", nickname: "Fixed deposit", type: "otherInvestment", assetSubtype: "FD", maturityDate: dateInMonth(DEMO_TODAY, 2, 28), uploadHistory: [] },
  // Three policies, there from the start (Protection reads them).
  policyAccount("acc_pol_health", "Sample Health Insurance", "Family health cover", "health", "family_floater", 1000000, 24500, HEALTH_DUE, HEALTH_DUE, yearBefore(HEALTH_DUE), "HLT00481729"),
  policyAccount("acc_pol_life", "Sample Life Insurance", "Term life cover", "life", "term", 10000000, 14200, LIFE_DUE, dayBefore(LIFE_DUE), yearBefore(LIFE_DUE), "LIF00293817"),
  policyAccount("acc_pol_home", "Sample General Insurance", "Home cover", "general", "home", 4000000, 3800, HOME_DUE, dayBefore(HOME_DUE), yearBefore(HOME_DUE), "HOM00718264"),
];

// ---------------------------------------------------------------------------
// Bank account transactions (pre-labelled copy of the same monthly rhythm - the journey itself labels the RAW rows
// in ashaStatement.js with the real engine; this copy is the answer key for the accuracy measurement and the plain
// seed). Everything after the latest statement day is left out.
// ---------------------------------------------------------------------------
const WOBBLE = [1083, -1617, -417, 1283, -1017, 3383, 0, -1917, 483, 0, -1317, 1083];
const CARD = [["Shopping", "UPI-MYNTRA", 8, 2400], ["Eating out", "UPI-SWIGGY", 13, 2100], ["Entertainment", "UPI-BOOKMYSHOW", 18, 900], ["Eating out", "UPI-ZOMATO", 23, 1100]];
const cardFactor = (i, ci) => 0.85 + ((i + ci) % 4) / 10;
const cardBillFor = (i) => (i === 0 ? LIFESTYLE_ON_CARD : CARD.reduce((s, [, , , base], ci) => s + Math.round(base * cardFactor(i - 1, ci)), 0));

function bankTransactions() {
  const txns = [];
  let n = 0;
  const push = (fields) => { txns.push({ id: "txn_bank_" + (++n), accountId: "acc_bank", importBatchId: "demo_batch", ...fields }); };
  const fixed = (i, day, description, merchant, amount, extra) => push({ date: d(i, day), description, merchant, amount, direction: "debit",
    category: "Expense", subCategory: "Fixed", frequencyClass: "Recurring", control: "Committed", purpose: "Household", groundTruth: { frequency: "Recurring", control: extra && extra.control === "Flexible" ? "Flexible" : "Committed" }, ...extra });

  MONTHS.forEach((_, i) => {
    push({ date: d(i, 1), description: "SALARY CREDIT SAMPLE EMPLOYER", merchant: "Salary", amount: 110000, direction: "credit",
      category: "Income", subCategory: null, frequencyClass: "Recurring", control: null, purpose: "Personal",
      groundTruth: { frequency: "Recurring", control: null } });
    fixed(i, 1, "UPI-SAMPLE SCHOOL BUS FEE-4471", "School Bus", 2400);
    fixed(i, 3, "UPI-GREENFIELD APARTMENTS RWA-MAINTENANCE", "Society maintenance", 4500);
    push({ date: d(i, 5), description: "UPI-HOME LOAN EMI-SAMPLE BANK", merchant: "Home Loan EMI", amount: 25000, direction: "debit",
      category: "Transfer", subCategory: "Debt Payment", frequencyClass: "Recurring", control: "Committed", purpose: "Personal",
      linkedAccountId: "acc_loan", groundTruth: { frequency: "Recurring", control: "Committed" } });
    push({ date: d(i, 5), description: "UPI-SAMPLE CARD BILL PAYMENT-BBPS", merchant: "Sample Card Bill", amount: cardBillFor(i), direction: "debit",
      category: "Transfer", subCategory: "Debt Payment", frequencyClass: "Recurring", control: "Committed", purpose: "Personal",
      linkedAccountId: "acc_card", groundTruth: { frequency: "Recurring", control: "Committed" } });
    fixed(i, 5, "NETFLIX.COM 4009", "Netflix", 649, { control: "Flexible", purpose: "Personal" });
    push({ date: d(i, 7), description: "UPI-SAMPLE BROKER SIP-ZERODHA STYLE", merchant: "SIP", amount: 30000, direction: "debit",
      category: "Investment", subCategory: "Add", frequencyClass: "Recurring", control: null, purpose: "Personal",
      linkedAccountId: "acc_demat", groundTruth: { frequency: "Recurring", control: null } });
    fixed(i, 8, "UPI-R SHARMA-ASHA HELP", "Domestic help", 4000);
    fixed(i, 10, "UPI-GOLDS GYM-2231", "Gym", 1500, { control: "Flexible", purpose: "Personal" });
    fixed(i, 12, "UPI-BESCOM BILL PAYMENT-BBPS", "Electricity", 3000 + (i % 4) * 400);
    fixed(i, 15, "UPI-SAMPLE INTERNET BROADBAND-9988", "Internet", 999);
    fixed(i, 18, "UPI-AIRTEL POSTPAID-BBPS", "Mobile", 799);
    push({ date: d(i, 6), description: "UPI-ZEPTO-9182736450", merchant: "Zepto", amount: NECESSARY_EVERYDAY + WOBBLE[i], direction: "debit",
      category: "Expense", subCategory: "Variable", frequencyClass: "Recurring", control: "Flexible", purpose: "Household",
      groundTruth: { frequency: "Recurring", control: "Flexible" } });
  });

  // The twice-yearly school fee. `frequency: "Semi-Annual"` is REQUIRED: the forecasting engine steps a dated commitment forward by its OWN cadence.
  let fee = 0;
  MONTHS.forEach((m, i) => { if (m.endsWith("-05") || m.endsWith("-11")) push({ date: d(i, 9), description: "UPI-DPS SCHOOL FEES-77881" + (++fee + 1), merchant: "School Fee", amount: 60000, direction: "debit",
    category: "Expense", subCategory: "Fixed", frequencyClass: "Recurring", frequency: "Semi-Annual", control: "Committed", purpose: "Household",
    groundTruth: { frequency: "Recurring", control: "Committed", note: "6-month cadence - one sighting in a short window is honestly Insufficient until she says so or a second one appears." } }); });

  return txns.filter((t) => t.date <= HISTORY_END).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// Credit card transactions - what the bank-side "Sample Card Bill Payment" is actually settling. Only Expense (purchases),
// never a second copy of the payment itself - matching the app's own guardrail against double-counting card spend.
// ---------------------------------------------------------------------------
function cardTransactions() {
  const txns = [];
  let n = 0;
  const push = (fields) => { txns.push({ id: "txn_card_" + (++n), accountId: "acc_card", importBatchId: "demo_batch_card", ...fields }); };
  MONTHS.forEach((_, i) => {
    CARD.forEach(([label, desc, day, base], ci) => {
      push({ date: d(i, day), description: desc + "-" + (1000 + i * 13 + ci), merchant: label, amount: Math.round(base * cardFactor(i, ci)), direction: "debit",
        category: "Expense", subCategory: "Variable", frequencyClass: "Recurring", control: "Flexible", purpose: "Personal",
        groundTruth: { frequency: "Recurring", control: "Flexible" } });
    });
  });
  return txns.filter((t) => t.date <= HISTORY_END).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// Home loan schedule - matches computeDebtSummary's real expected shape exactly (schedules -> entries keyed by period,
// each with principal/interest/emi/closingBalance). Worked BACK from what she owes after the month's EMI (Rs 17,47,000),
// so the figure is exact and the interest/principal split of the latest EMI is Rs 12,370 / Rs 12,630 (about 8.44% a year).
// ---------------------------------------------------------------------------
function loanSchedule() {
  const monthlyRate = 0.00703, emi = 25000;
  let closing = 1747000;
  const entries = [];
  for (let k = MONTHS.length - 1; k >= 0; k--) {
    const opening = (closing + emi) / (1 + monthlyRate);
    const interest = round(opening * monthlyRate);
    entries.unshift({ period: MONTHS[k], principal: round(emi - interest), interest, emi, closingBalance: round(closing) });
    closing = opening;
  }
  return [{ accountId: "acc_loan", importedAt: Date.parse(START), entries }];
}

// ---------------------------------------------------------------------------
// Investment holdings - monthly SIP additions into the demat account, growing at a modest, believable rate (not a straight line).
// ---------------------------------------------------------------------------
// Each snapshot carries the holdings list a real statement always has (backlog 804 G1/G2). The three funds split the same totals
// 45 / 30 / 25, the last taking the rounding, so the lines add up to the account total exactly. Twelve SIPs of Rs 30,000 are put in
// (Rs 3,60,000) and are worth Rs 3,91,092 now.
const DEMO_FUNDS = [
  { name: "Nifty 50 Index ETF", share: 0.45, nav: 245 },
  { name: "Large Cap ETF", share: 0.30, nav: 118 },
  { name: "Midcap 150 ETF", share: 0.25, nav: 172 },
];
function holdingLines(invested, value) {
  let usedInvested = 0, usedValue = 0;
  return DEMO_FUNDS.map((f, k) => {
    const last = k === DEMO_FUNDS.length - 1;
    const inv = last ? round(invested - usedInvested) : round(invested * f.share);
    const val = last ? round(value - usedValue) : round(value * f.share);
    usedInvested += inv; usedValue += val;
    const units = Math.round((val / f.nav) * 1000) / 1000;
    return { name: f.name, instrumentName: f.name, amc: "", units, currentValue: val, investedValue: inv,
      avgCost: units ? Math.round((inv / units) * 100) / 100 : null, currentPrice: f.nav, isin: "", folioNumber: "",
      sectorOrCategory: "", status: "", instrumentKey: "name:" + f.name.toLowerCase() + "|", keyReliable: false };
  });
}
function holdingSnapshots() {
  const snaps = [];
  let invested = 0, value = 0;
  const monthlyReturnFactor = [1.02, 0.99, 1.03, 1.01, 0.97, 1.04, 1.02, 1.00, 1.03, 0.98, 1.02, 1.03];
  MONTHS.forEach((m, i) => {
    invested += 30000;
    value = round((value + 30000) * monthlyReturnFactor[i]);
    const asOfDate = i === MONTHS.length - 1 ? HISTORY_END : m + "-28"; // the latest reading is as of her latest statement day, never in the future
    snaps.push({ id: "snap_" + i, accountId: "acc_demat", asOfDate, importedAt: Date.parse(asOfDate),
      instrumentType: "equity", reconciled: true,
      totalCurrentValue: value, totalInvestedValue: invested, holdings: holdingLines(invested, value) });
  });
  return snaps;
}

// ---------------------------------------------------------------------------
// Other investments: the flat (Rs 40,00,000), the provident fund (Rs 4,20,000) and a fixed deposit (Rs 1,20,000).
// ---------------------------------------------------------------------------
function otherInvestmentEntries() {
  const e = (id, accountId, currentValue, extra) => ({ id, accountId, asOfDate: HISTORY_END, importedAt: Date.parse(HISTORY_END), units: null, unitOfMeasure: null, costPerUnit: null, currentPerUnit: null,
    investedValue: null, currentValue, location: null, derived: null, ...extra });
  return {
    flat: [e("oi_flat", "acc_flat", 4000000)],
    investments: [e("oi_pf", "acc_pf", 420000), e("oi_fd", "acc_fd", 120000, { investedValue: 120000 })],
  };
}

// ---------------------------------------------------------------------------
// Goals (the owner story): Daughter's education, Retirement and an Emergency fund, plus a planned Goa trip. Each long goal counts the
// holdings tagged to it; the Goa trip's money is already set aside.
// ---------------------------------------------------------------------------
function goals() {
  const created = Date.parse(DEMO_TODAY);
  const common = { createdAt: created, state: "active", reviewedOn: DEMO_TODAY };
  const retire = retirementBlock({ age: 34, retireAge: 64, planAge: 90, monthlySpendToday: 40000, inflationPct: 6, returnBeforePct: 10, returnAfterPct: 8, savedToday: 581326, cushion: "medium",
    otherIncome: [{ label: "Rent and pension", perYearToday: 297200, fromAge: 64, toAge: 200, afterTax: true }] });
  return [
    { ...common, id: "goal_edu", name: "Daughter's education", type: "education", costToday: 3000000, amountBasis: "onDate", yearsToGoal: 11.5, targetDate: dateInMonth(DEMO_TODAY, 138, 30),
      inflationRate: 6, returnRate: 10, returnChoice: "balanced", sipPlannedMonthly: 15000, sipStartDate: d(0, 7), manualLumpsumAllocation: 0,
      assignedInstrumentKeys: ["name:nifty 50 index etf|", "name:midcap 150 etf|"], assignedShares: { "name:midcap 150 etf|": 25 } },
    { ...common, id: "goal_ret", name: "Retirement", type: "retirement", costToday: retire.plan.chosen.pot, amountBasis: "onDate", yearsToGoal: 30, targetDate: dateInMonth(DEMO_TODAY, 360, 31),
      inflationRate: 6, returnRate: 10, returnChoice: "balanced", sipPlannedMonthly: 15000, sipStartDate: d(0, 7), manualLumpsumAllocation: 0,
      retirement: { ...retire.block, planMadeOn: DEMO_TODAY },
      assignedInstrumentKeys: ["acct:acc_pf", "name:large cap etf|", "name:midcap 150 etf|"], assignedShares: { "name:midcap 150 etf|": 45 } },
    { ...common, id: "goal_emerg", name: "Emergency fund", type: "emergency", emergencyMonths: 3, yearsToGoal: 0.5, targetDate: dateInMonth(DEMO_TODAY, 6, 30),
      assignedInstrumentKeys: ["acct:acc_fd"] },
    { ...common, id: "goal_goa", name: "Goa trip", type: "shortterm", costToday: 60000, yearsToGoal: 1 / 12, targetDate: dateInMonth(DEMO_TODAY, 1, 20),
      fundingMethod: "reserve", reserveMonthly: 0, reserveAlready: 60000, inflationRate: 0, returnRate: 0, assignedInstrumentKeys: [] },
  ];
}

export function generateDemoData() {
  const oi = otherInvestmentEntries();
  return {
    accounts: ACCOUNTS,
    transactions: [...bankTransactions(), ...cardTransactions()],
    debtSchedules: loanSchedule(),
    holdingSnapshots: holdingSnapshots(),
    otherInvestments: [...oi.flat, ...oi.investments],
    goals: goals(),
    historyEnd: HISTORY_END,
    rawRows: rawAshaStatement(), // the same story as raw bank rows (backlog #77); labelled by the engine when a labeller is used
  };
}
