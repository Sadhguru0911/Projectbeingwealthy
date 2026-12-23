/** V5.7 step 8 (backlog 647, 659): asking for the rupee rate of a currency on the statement's date, and checking the answer.
 *  Rule decided 1 Dec 2026: the FBIL reference rate that RBI publishes for the statement date, else the nearest earlier working day, and the card says so.
 *  Only the currency code and the date are sent: no holding, name or account number. The answer is never saved until the person confirms or types a rate. Pure. */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const daysBetween = (from, to) => Math.round((ms(to) - ms(from)) / 86400000);
const FBIL = new Set(["USD", "GBP", "EUR", "JPY"]);

/** The search call: plain text, Google Search on, no schema. The answer is asked for in labelled lines so code can read it. */
export function rateSearchPrompt(code, date) {
  return [
    `Find the Indian rupee (INR) exchange rate for 1 ${code} on ${date}.`,
    FBIL.has(code)
      ? `Use the FBIL reference rate that the Reserve Bank of India publishes for ${code}/INR for ${date}. If none was published that day (a weekend or a bank holiday), use the one for the nearest EARLIER working day and give that day's date.`
      : `Use the rate that the Reserve Bank of India or FBIL publishes for ${code}/INR if there is one; if not, use the closing interbank rate for ${date} from a well known source, and say which. If none exists for that day, use the nearest EARLIER working day and give that day's date.`,
    `Give the rate for ONE unit of ${code} in rupees (never per 100 units). Do not use today's rate. Do not give a rate for a later date than ${date}.`,
    "Answer in exactly these lines and nothing else:",
    "RATE: <number>",
    "RATE_DATE: <YYYY-MM-DD, the day the rate is for>",
    "KIND: <for example FBIL reference rate, RBI reference rate, interbank closing rate>",
    "SOURCE: <the name of the page or publisher>",
  ].join("\n");
}

/** Read the labelled lines. Returns null when no rate can be found in them. */
export function parseRateText(text) {
  if (typeof text !== "string") return null;
  const line = (k) => { const m = text.match(new RegExp("^\\s*\\**" + k + "\\**\\s*:\\s*(.+)$", "im")); return m ? m[1].replace(/\*+/g, "").trim() : null; };
  const rateRaw = line("RATE");
  const rate = rateRaw ? Number(rateRaw.replace(/[,\s₹]|INR|Rs\.?/gi, "")) : NaN;
  if (!Number.isFinite(rate)) return null;
  const dm = (line("RATE_DATE") || "").match(/\d{4}-\d{2}-\d{2}/);
  return { rate, rateDate: dm ? dm[0] : null, kind: line("KIND"), source: line("SOURCE") };
}

/** Is this a rate the app may offer the person? @returns { ok, problems } */
export function checkRate(r, statementDate) {
  const problems = [];
  if (!r || !Number.isFinite(r.rate) || r.rate <= 0) problems.push("no usable rate was found");
  else if (r.rate > 100000) problems.push("the rate is not a believable rupee rate for one unit");
  if (!r || !DAY.test(r.rateDate || "")) problems.push("the date the rate is for was not given");
  else if (DAY.test(statementDate || "")) {
    const gap = daysBetween(r.rateDate, statementDate);
    if (gap < 0) problems.push(`the rate is for ${r.rateDate}, which is after the statement date ${statementDate}`);
    else if (gap > 7) problems.push(`the rate is for ${r.rateDate}, more than a week before the statement date ${statementDate}`);
  }
  return { ok: problems.length === 0, problems };
}

/** The schema for the second call, used only when the labelled lines could not be read. */
export const RATE_EXTRACT_SCHEMA = {
  type: "OBJECT",
  properties: {
    rate: { type: "NUMBER", nullable: true, description: "Rupees for one unit of the currency, exactly as stated in the text. Null if the text gives none." },
    rateDate: { type: "STRING", nullable: true, description: "YYYY-MM-DD, the day the rate is for, as stated. Null if not stated." },
    kind: { type: "STRING", nullable: true }, source: { type: "STRING", nullable: true },
  },
  required: ["rate", "rateDate"],
};

export const typedRate = (value, date) => ({ rate: Number(String(value).replace(/,/g, "")), rateDate: date, kind: "typed by you", source: "you", by: "typed" });
