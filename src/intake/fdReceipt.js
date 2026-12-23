/**
 * The fixed or recurring deposit receipt reader (OTHER_INVESTMENT_READER.md 6.1, backlog 651).
 *
 * The prompt and the schema are here, and `fdReceiptFields` turns what the model returned into the fields the Other Investments
 * form takes. The model reads only what is printed; nothing is computed here except the one thing the person asked for in
 * DATA_MODEL.md 3.12 decision 3: whether the interest so far can be worked out later from the printed terms (`terms.accrues`).
 *
 * Not read yet, and said so in the backlog: the deposit number and the holders. Nothing uses them until a renewal is matched
 * to the deposit it replaces, so they are not asked for and not stored.
 *
 * Pure: no network, no storage, no React.
 */

export const FD_INTEREST_MODES = ["cumulative", "payout"];
export const FD_COMPOUNDING = ["monthly", "quarterly", "half-yearly", "yearly", "simple"];

const NULLABLE_STRING = { type: "STRING", nullable: true };
const NULLABLE_NUMBER = { type: "NUMBER", nullable: true };

export const FD_RECEIPT_SCHEMA = {
  type: "OBJECT",
  properties: {
    bank: { ...NULLABLE_STRING, description: "The bank or institution that holds the deposit, as printed." },
    depositType: { type: "STRING", nullable: true, enum: ["fixed", "recurring", "tax_saver"], description: "'fixed' is a fixed deposit, 'recurring' a recurring deposit, 'tax_saver' a tax saving fixed deposit. Null if not printed." },
    principal: { ...NULLABLE_NUMBER, description: "The amount deposited, for a fixed deposit. Null for a recurring deposit or if not printed." },
    instalment: { ...NULLABLE_NUMBER, description: "For a recurring deposit, the monthly instalment. Null otherwise." },
    instalments: { ...NULLABLE_NUMBER, description: "For a recurring deposit, the number of instalments. Null otherwise." },
    ratePercent: { ...NULLABLE_NUMBER, description: "The interest rate per year, as printed (7.1 for 7.1 per cent). Null if not printed; never worked out." },
    interestMode: { type: "STRING", nullable: true, enum: FD_INTEREST_MODES, description: "'cumulative' if interest is added to the deposit and paid at maturity; 'payout' if it is paid out as it is earned (monthly, quarterly, yearly). Null if not printed." },
    interestFrequency: { ...NULLABLE_STRING, description: "How often interest is paid out, as printed (for example monthly, quarterly). Null for a cumulative deposit or if not printed." },
    compounding: { type: "STRING", nullable: true, enum: FD_COMPOUNDING, description: "How often interest is compounded, as printed. 'simple' only if the receipt says simple interest. Null if not printed; never assumed." },
    depositDate: { ...NULLABLE_STRING, description: "The date the deposit was made or opened, YYYY-MM-DD, as printed. Null if not printed; never worked out from the tenure." },
    tenure: { ...NULLABLE_STRING, description: "The tenure as printed, in the receipt's own words (for example '1 year 3 months', '444 days')." },
    maturityDate: { ...NULLABLE_STRING, description: "The maturity date, YYYY-MM-DD, as printed. Null if not printed." },
    maturityAmount: { ...NULLABLE_NUMBER, description: "The amount payable at maturity, as printed. Null if not printed; never worked out." },
    interestPaidToDate: { ...NULLABLE_NUMBER, description: "Interest paid or credited so far, if printed." },
    tdsToDate: { ...NULLABLE_NUMBER, description: "Tax deducted at source so far, if printed." },
    maturityInstruction: { ...NULLABLE_STRING, description: "What the receipt says will happen at maturity (credit to an account, renew the principal, renew principal and interest), in its words. Null if not printed." },
    currentBalance: { ...NULLABLE_NUMBER, description: "A balance printed as of a date on a statement (not on a receipt). Null on a receipt." },
    balanceAsOf: { ...NULLABLE_STRING, description: "The date that balance is as of, YYYY-MM-DD. Null if there is no printed balance." },
    currency: { ...NULLABLE_STRING, description: "The currency exactly as printed (INR, USD, a symbol). Do not convert. Null if not printed." },
    evidence: { type: "STRING", description: "One short sentence naming the words on the page that tell you what this is." },
  },
  required: ["evidence"],
};

export const FD_RECEIPT_PROMPT = [
  "You are looking at a fixed deposit or recurring deposit receipt, advice or statement.",
  "Find: the bank; the deposit type (fixed, recurring, tax saver); the amount deposited (for a recurring deposit, the instalment and the number of instalments);",
  "the interest rate per year; whether interest is paid out (monthly, quarterly, yearly) or added to the deposit (cumulative), how often it is paid, and the compounding if printed;",
  "the deposit date; the tenure as printed; the maturity date; the maturity amount if printed; the interest paid so far and the tax deducted if printed;",
  "the instruction for maturity (credit to an account, renew the principal, or renew principal and interest); and a balance with its date if a statement prints one.",
  "Rules: read only what is printed. Never compute, estimate or fill in a figure, even when two figures would let you work out a third. If the deposit date or the maturity amount is not printed, return null for it; never work either out from the tenure or the rate.",
  "Dates as YYYY-MM-DD as printed, never today's date. Amounts as plain numbers with no currency symbol or separators. Give the currency exactly as printed and do not convert it.",
  "Do not return the account holder's name, address or the deposit number. Say in one short sentence which words on the page decided what this is.",
].join("\n");

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const isRupee = (c) => !c || /^(inr|rs\.?|rupees?|₹)$/i.test(String(c).trim());

/**
 * @param raw  what the model returned (FD_RECEIPT_SCHEMA)
 * @returns the fields the Other Investments form takes, plus `terms` for the value through time (model/fdTerms.js) and `note` for anything the person must know.
 */
export function fdReceiptFields(raw) {
  const r = raw || {};
  const recurring = r.depositType === "recurring";
  const foreign = !isRupee(r.currency);
  const principal = recurring || foreign ? null : num(r.principal);
  const rate = num(r.ratePercent);
  const depositDate = isDay(r.depositDate) ? r.depositDate : null;
  const maturityDate = isDay(r.maturityDate) ? r.maturityDate : null;
  const balance = foreign ? null : num(r.currentBalance);
  const balanceAsOf = balance !== null && isDay(r.balanceAsOf) ? r.balanceAsOf : null;
  const mode = FD_INTEREST_MODES.includes(r.interestMode) ? r.interestMode : null;
  const compounding = FD_COMPOUNDING.includes(r.compounding) ? r.compounding : null;
  // The value through time is worked out only for a fixed deposit with everything it needs and no printed balance to take instead.
  const accrues = !recurring && !foreign && principal !== null && principal > 0 && rate !== null && depositDate !== null && mode !== null && balanceAsOf === null;
  const notes = [];
  if (foreign) notes.push("This deposit is in " + String(r.currency).trim() + ". Enter its value in rupees yourself; the amounts printed were not entered.");
  if (recurring && balance === null) notes.push("This is a recurring deposit. Enter its balance as of a date; the app does not work one out from the instalments.");
  if (!recurring && !foreign && principal !== null && !accrues && balance === null) notes.push("Some terms were not printed (" + [rate === null ? "the rate" : null, depositDate === null ? "the deposit date" : null, mode === null ? "whether interest is paid out or added" : null].filter(Boolean).join(", ") + "), so its interest is not worked out. Fill them in below if you know them.");
  return {
    institution: r.bank || null, assetSubtype: "FD",
    asOfDate: balanceAsOf || depositDate || null,
    units: null, unitOfMeasure: null, costPerUnit: null, currentPerUnit: null,
    investedValue: principal,
    currentValue: balanceAsOf !== null ? balance : null, // left blank when the interest can be worked out: the form then works the value out from the terms
    terms: { depositDate, maturityDate, ratePercent: rate, interestMode: mode, compounding, maturityAmount: foreign ? null : num(r.maturityAmount), principal, accrues },
    maturityInstruction: r.maturityInstruction || null,
    note: notes.length ? notes.join(" ") : null,
  };
}
