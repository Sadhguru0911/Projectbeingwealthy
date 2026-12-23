/**
 * Asha's statement as a bank would actually send it: RAW ROWS ONLY (backlog #77). Every row is
 * { id, accountId, date, description, amount, direction } - nothing else. No category, no frequency,
 * no control, no clean merchant name, no links. The engine has to work all of that out (rules + library +
 * the single-sighting rule); the answer key lives in ashaAnswerKey.cjs, test-only.
 *
 * THE OWNER STORY (backlog 808/832, the boards 20-27). Asha owns her flat, so there is no rent. Her
 * month, by the day it lands: salary 1st, school bus 1st, society maintenance 3rd, home loan EMI 5th,
 * card bill 5th, Netflix 5th, SIP 7th, domestic help 8th, Cult Fit 10th, electricity 12th, broadband
 * 15th, mobile 18th. Everyday spending is a Necessary basket from the bank (groceries, milk, pharmacy,
 * petrol, rides: about Rs 20,500 a month) and a Lifestyle basket on the credit card (about Rs 6,500).
 * The school fee (Rs 60,000) is paid every May and November.
 *
 * DATES (decision D2): the history is the 12 months that end with the latest statement day, 3 days before
 * today (src/demo/demoDates.js), so the demo always looks recently saved. Rows after that day are not in the statement.
 *
 * Realistic on purpose: real brands (so the starter rules and the library are exercised honestly), UPI to
 * people and small shops, ATM cash, a tail of small merchants that rotates month to month.
 *
 * Deterministic: a fixed seed, no randomness, no clock except demoToday() (which a test can pin).
 */
import { DEMO_HISTORY_END, DEMO_MONTHS } from "./demoDates.js";

export const ASHA_HISTORY_END = DEMO_HISTORY_END;
const MONTHS = DEMO_MONTHS;

function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const pad = (n) => String(n).padStart(2, "0");
const ref = (r, len = 10) => String(Math.floor(r() * Math.pow(10, len))).padStart(len, "0");

// The month-to-month wobble of everyday spending, as rupees above or below the usual month (the median is 0, so the usual month is exact).
const WOBBLE = [1083, -1617, -417, 1283, -1017, 3383, 0, -1917, 483, 0, -1317, 1083];
export const NECESSARY_EVERYDAY = 20500; // the usual month of Necessary everyday spending paid from the bank
export const LIFESTYLE_ON_CARD = 6500;    // the usual month of Lifestyle spending on the credit card

// Her fixed monthly rhythm: [day, description, amount(i), direction]
const FIXED = [
  (i, r) => ({ day: 1, d: "NEFT CR-ACMEWORKS TECHNOLOGIES PVT LTD-SALARY", amt: 110000, dir: "credit" }),
  (i, r) => ({ day: 1, d: "UPI-SUNITA SHARMA-SCHOOLBUS-sunita.sharma@okicici", amt: 2400 }),
  (i, r) => ({ day: 3, d: "UPI-GREENFIELD APARTMENTS RWA-MAINTENANCE-greenfieldrwa@okhdfcbank", amt: 4500 }),
  (i, r) => ({ day: 5, d: "ACH D-HDFC BANK HOME LOAN EMI-" + "50200123", amt: 25000 }),
  (i, r) => ({ day: 5, d: "BILLDESK*HDFC CREDIT CARD PAYMENT-" + ref(r, 8), amt: cardBill(i) }),
  (i, r) => ({ day: 5, d: "NETFLIX.COM MUMBAI IN-" + ref(r, 4), amt: 649 }),
  (i, r) => ({ day: 7, d: "ACH D-ZERODHA BROKING SIP-" + ref(r, 6), amt: 30000 }),
  (i, r) => ({ day: 8, d: "UPI-R SHARMA-ASHA HELP-rsharma@oksbi-" + ref(r, 6), amt: 4000 }),
  (i, r) => ({ day: 10, d: "UPI-CULT.FIT-cultfit@axisbank-" + ref(r, 6), amt: 1500 }),
  (i, r) => ({ day: 12, d: "BESCOM BILL PAYMENT-BBPS-" + ref(r, 8), amt: 3000 + (i % 4) * 400 }),
  (i, r) => ({ day: 15, d: "ACT FIBERNET-BBPS-" + ref(r, 8), amt: 999 }),
  (i, r) => ({ day: 18, d: "AIRTEL POSTPAID-BBPS-" + ref(r, 8), amt: 799 }),
];

// The card purchases (Lifestyle): [description stem, day, base amount]. A month's amount is the base times 0.85-1.15.
const CARD = [
  ["MYNTRA DESIGNS BANGALORE-", 8, 2400],
  ["SWIGGY BANGALORE-", 13, 2100],
  ["BOOKMYSHOW MUMBAI-", 18, 900],
  ["ZOMATO LIMITED GURGAON-", 23, 1100],
];
const cardFactor = (i, ci) => 0.85 + ((i + ci) % 4) / 10;
const cardMonthTotal = (i) => CARD.reduce((s, [, , base], ci) => s + Math.round(base * cardFactor(i, ci)), 0);
/** The bank pays last month's card purchases on the 5th (the first month of the window pays a usual month's). */
function cardBill(i) { return i === 0 ? LIFESTYLE_ON_CARD : cardMonthTotal(i - 1); }

// Everyday Necessary spending paid from the bank: [description stem, how many a month, a typical amount]. Every merchant here is one the app's
// library already knows as Necessary (groceries, milk, pharmacy, petrol, rides), so it is filed without anyone being asked.
const FLOW = [
  ["UPI-ZEPTO-zepto@axisbank-", 9, 330],
  ["UPI-BLINKIT-blinkit@hdfcbank-", 5, 260],
  ["UPI-BIGBASKET-bigbasket@icici-", 2, 750],
  ["UPI-DMART READY-dmart@okaxis-", 1, 2400],
  ["UPI-COUNTRY DELIGHT-countrydelight@icici-", 2, 650],
  ["UPI-MEDPLUS PHARMACY-medplus@icici-", 2, 650],
  ["UPI-UBER INDIA-uber@axisbank-", 3, 210],
  ["UPI-RAPIDO-rapido@ybl-", 5, 70],
  ["UPI-HP PETROL PUMP-hppump@sbi-", 2, 1200],
];

// A tail of small Necessary merchants that rotates month to month, so the merchant count keeps growing with history.
const TAIL = [
  "UPI-RELIANCE FRESH", "UPI-MORE SUPERMARKET", "UPI-APOLLO PHARMACY", "UPI-INDIAN OIL FUEL", "UPI-NAMMA METRO BMRCL", "UPI-OLA CABS",
  "UPI-SPENCERS RETAIL",
];

export function rawBankRows() {
  const rows = [];
  let n = 0;
  const day = (m, x) => m + "-" + pad(Math.min(x, 28));
  const push = (date, description, amount, direction = "debit") =>
    rows.push({ id: "txn_bank_" + (++n), accountId: "acc_bank", date, description, amount, direction });
  MONTHS.forEach((m, i) => {
    const r = rng(1000 + i * 7);
    FIXED.forEach((f) => { const o = f(i, r); push(day(m, o.day), o.d, o.amt, o.dir || "debit"); });
    // everyday Necessary spending: built up from small purchases, then scaled so the month adds up to the usual month plus its wobble
    const month = [];
    FLOW.forEach(([stem, count, base]) => {
      const c = Math.max(1, Math.round(count * (0.7 + r() * 0.6)));
      for (let k = 0; k < count && k < c; k++) month.push([day(m, 1 + Math.floor(r() * 27)), stem + ref(r, 6), base * (0.5 + r())]);
    });
    for (let k = 0; k < 5; k++) month.push([day(m, 1 + Math.floor(r() * 27)), TAIL[(i * 4 + k * 3) % TAIL.length] + "-" + ref(r, 6), 150 + r() * 650]);
    const target = NECESSARY_EVERYDAY + WOBBLE[i];
    const raw = month.reduce((s, x) => s + x[2], 0), scale = target / raw;
    const amts = month.map((x) => Math.max(10, Math.round((x[2] * scale) / 10) * 10));
    amts[amts.length - 1] += target - amts.reduce((s, a) => s + a, 0); // the rounding goes to the last purchase so the month is exact
    month.forEach((x, k) => push(x[0], x[1], amts[k]));
  });
  // the twice-yearly school fee (every May and November)
  let fee = 0;
  MONTHS.forEach((m) => { if (m.endsWith("-05") || m.endsWith("-11")) push(m + "-09", "UPI-DPS SCHOOL FEES-77881" + (++fee + 1), 60000); });
  return rows.filter((x) => x.date <= ASHA_HISTORY_END).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function rawCardRows() {
  const rows = [];
  let n = 0;
  MONTHS.forEach((m, i) => {
    const r = rng(5000 + i * 11);
    CARD.forEach(([stem, d, base], ci) => {
      rows.push({ id: "txn_card_" + (++n), accountId: "acc_card", date: m + "-" + pad(d), description: stem + ref(r, 6), amount: Math.round(base * cardFactor(i, ci)), direction: "debit" });
    });
  });
  return rows.filter((x) => x.date <= ASHA_HISTORY_END);
}

export function rawAshaStatement() {
  return [...rawBankRows(), ...rawCardRows()];
}
