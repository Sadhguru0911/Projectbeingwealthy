/**
 * The gold bond certificate reader (OTHER_INVESTMENT_READER.md 6.2, backlog 651).
 *
 * A sovereign gold bond held outside a demat account has one record: the certificate or the RBI holding statement. It prints the
 * series, the holder, the grams and (sometimes) the issue price, issue date and maturity date; it never prints what the bond is
 * worth today. So the reader returns only what is printed, and the Other Investments form asks the person for a gold rate (or a
 * value) with its date. The app fetches no gold rate. A bond that is a line in a demat report is not read here: it is a holding
 * (instrument type SGB) read by the holdings reader.
 *
 * Not read, and said so in the backlog: the holders. Nothing uses them until holders are matched to people (backlog 454, 455).
 * The 2.5 per cent a year the bond pays is paid in cash to a bank account: it is income in the bank statement, not part of the
 * bond's value, so nothing here works it out.
 *
 * Pure: no network, no storage, no React.
 */

const NULLABLE_STRING = { type: "STRING", nullable: true };
const NULLABLE_NUMBER = { type: "NUMBER", nullable: true };

export const SGB_CERTIFICATE_SCHEMA = {
  type: "OBJECT",
  properties: {
    series: { ...NULLABLE_STRING, description: "The series or tranche name as printed (for example 'SGB 2023-24 Series II'). Null if not printed." },
    isin: { ...NULLABLE_STRING, description: "The ISIN if printed, exactly as printed. Null if not printed." },
    units: { ...NULLABLE_NUMBER, description: "The number of units (grams) held, as printed. Null if not printed." },
    unit: { ...NULLABLE_STRING, description: "The unit of measure as printed (grams). Null if not printed." },
    issuePricePerUnit: { ...NULLABLE_NUMBER, description: "The issue price per unit (per gram), as printed. Null if not printed; never filled from what you know of the series." },
    issueDate: { ...NULLABLE_STRING, description: "The issue or allotment date, YYYY-MM-DD, as printed. Null if not printed." },
    maturityDate: { ...NULLABLE_STRING, description: "The maturity date, YYYY-MM-DD, as printed. Null if not printed; never worked out from the issue date." },
    ratePercent: { ...NULLABLE_NUMBER, description: "The interest rate per year, as printed (2.5 for 2.5 per cent). Null if not printed." },
    valuePerUnit: { ...NULLABLE_NUMBER, description: "A value per unit (per gram) if the document prints one, with its date in valueAsOf. Null if none is printed." },
    valueAsOf: { ...NULLABLE_STRING, description: "The date that value per unit is as of, YYYY-MM-DD. Null if no value is printed." },
    issuer: { ...NULLABLE_STRING, description: "The issuer or depository named (for example the Reserve Bank of India, a bank, SHCIL, a post office). Null if not printed." },
    currency: { ...NULLABLE_STRING, description: "The currency exactly as printed (INR, a symbol). Null if not printed. Do not convert." },
    evidence: { type: "STRING", description: "One short sentence naming the words on the page that tell you what this is." },
  },
  required: ["evidence"],
};

export const SGB_CERTIFICATE_PROMPT = [
  "You are looking at a sovereign gold bond certificate or holding statement that is not part of a demat account.",
  "Find: the series or tranche name; the ISIN if printed; the number of units and the unit of measure (grams); the issue price per unit;",
  "the issue date; the maturity date; the interest rate; any value per unit and the date of that value if one is printed; and the issuer or depository.",
  "A certificate may print only the holder, the quantity and the series; return null for anything not printed (issue price, issue date, maturity date).",
  "Rules: read only what is printed. Never compute, estimate or fill in a figure, and never fill one from what you know of the series, even when two figures would let you work out a third.",
  "Dates as YYYY-MM-DD as printed, never today's date. Amounts as plain numbers with no currency symbol or separators. Give the currency exactly as printed and do not convert it.",
  "Do not return the holder's name, address or any account number. Say in one short sentence which words on the page decided what this is.",
].join("\n");

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const isRupee = (c) => !c || /^(inr|rs\.?|rupees?|₹)$/i.test(String(c).trim());
const isGram = (u) => !u || /^(g|gm|gms|gram|grams)$/i.test(String(u).trim());

/**
 * @param raw  what the model returned (SGB_CERTIFICATE_SCHEMA)
 * @returns the fields the Other Investments form takes, plus `bond` (what the certificate says about the bond itself) and `note`
 *          for anything the person must know. The invested value is not given: the form works it out from units and issue price and labels it derived.
 */
export function sgbCertificateFields(raw) {
  const r = raw || {};
  const foreign = !isRupee(r.currency);
  const units = num(r.units);
  const issuePrice = foreign ? null : num(r.issuePricePerUnit);
  const valueAsOf = isDay(r.valueAsOf) ? r.valueAsOf : null;
  // A printed value per gram counts only with the date it is printed for; without one the form would date it today.
  const valuePerUnit = !foreign && valueAsOf !== null ? num(r.valuePerUnit) : null;
  const series = r.series && String(r.series).trim() ? String(r.series).trim() : null;
  const issuer = r.issuer && String(r.issuer).trim() ? String(r.issuer).trim() : null;
  const bond = {
    series, isin: r.isin && String(r.isin).trim() ? String(r.isin).trim() : null,
    issueDate: isDay(r.issueDate) ? r.issueDate : null, maturityDate: isDay(r.maturityDate) ? r.maturityDate : null,
    ratePercent: num(r.ratePercent),
  };
  const notes = [];
  if (foreign) notes.push("This certificate is in " + String(r.currency).trim() + ". Enter its value in rupees yourself; the amounts printed were not entered.");
  if (units === null) notes.push("The number of grams was not printed. Enter it below.");
  if (!foreign && issuePrice === null) notes.push("The issue price was not printed, so the amount you put in is not shown. Enter it below if you know it.");
  if (valuePerUnit === null) notes.push("A certificate does not say what the bond is worth today. Enter today's gold rate per gram, or the value, with its date; the app does not look one up.");
  if (r.valuePerUnit != null && valueAsOf === null && !foreign) notes.push("A value per gram was printed without a date, so it was not entered.");
  return {
    institution: series || issuer || null, assetSubtype: "GoldBond",
    asOfDate: valuePerUnit !== null ? valueAsOf : null,
    units, unitOfMeasure: units !== null ? (isGram(r.unit) ? "grams" : String(r.unit).trim()) : null,
    costPerUnit: issuePrice, currentPerUnit: valuePerUnit,
    investedValue: null, currentValue: null,
    bond,
    note: notes.length ? notes.join(" ") : null,
  };
}
