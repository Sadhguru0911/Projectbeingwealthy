/** V5.7 step 8 (backlog 647, 659): which currency a statement is in.
 *  A printed three-letter code is taken as it is. A bare symbol ($, £, €, ¥) is NEVER turned into a code by guessing: a $ may be US, Canadian,
 *  Australian or Singapore dollars, so the person is asked (OTHER_INVESTMENT_READER.md 12, item 3). Nothing printed at all is read as rupees,
 *  as it always has been for Indian statements. Pure: no clock, no storage, no React. */

/** The currencies the app can name for the person to pick, with the symbols that may stand for them. */
export const CURRENCIES = {
  USD: "US dollar", GBP: "Pound sterling", EUR: "Euro", JPY: "Japanese yen", CAD: "Canadian dollar", AUD: "Australian dollar", SGD: "Singapore dollar",
  HKD: "Hong Kong dollar", NZD: "New Zealand dollar", CHF: "Swiss franc", CNY: "Chinese yuan", AED: "UAE dirham", SEK: "Swedish krona", ZAR: "South African rand",
};

/** What a bare symbol could mean. The first is shown first; none is chosen for the person. */
export const SYMBOL_CHOICES = {
  "$": ["USD", "CAD", "AUD", "SGD", "HKD", "NZD"], "US$": ["USD"], "£": ["GBP"], "€": ["EUR"], "¥": ["JPY", "CNY"], "JPY": ["JPY"], "CHF": ["CHF"],
};

const INR_SIGNS = new Set(["₹", "rs", "rs.", "inr", "rupees", "rupee"]);

/** @returns { code: string|null, isInr: boolean, needsAsk: boolean, symbol: string|null, choices: string[] }
 *  code is set only when a code is printed (or the symbol can mean exactly one currency, which is still shown to the person on the card). */
export function readCurrency(answer) {
  const a = answer || {};
  const codeRaw = typeof a.currencyCode === "string" ? a.currencyCode.trim().toUpperCase() : "";
  const symRaw = typeof a.currencyPrinted === "string" ? a.currencyPrinted.trim() : "";
  if (codeRaw === "INR" || INR_SIGNS.has(symRaw.toLowerCase()) && !codeRaw) return { code: "INR", isInr: true, needsAsk: false, symbol: symRaw || null, choices: [] };
  if (/^[A-Z]{3}$/.test(codeRaw)) return { code: codeRaw, isInr: false, needsAsk: false, symbol: symRaw || null, choices: [] };
  if (symRaw) {
    const choices = SYMBOL_CHOICES[symRaw] || SYMBOL_CHOICES[symRaw.toUpperCase()] || [];
    return { code: null, isInr: false, needsAsk: true, symbol: symRaw, choices: choices.length ? choices : Object.keys(CURRENCIES) };
  }
  return { code: "INR", isInr: true, needsAsk: false, symbol: null, choices: [] }; // nothing printed: rupees, as before
}

export const currencyName = (code) => CURRENCIES[code] || code;
