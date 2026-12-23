/** V5.7 step 8 (backlog 647, 659): turning the holdings of a statement in another currency into rupees at a confirmed rate.
 *  Each figure is converted from what was printed and rounded to the paisa; the printed figures, the rate, the day it is for, how it was got and where it came from are kept on
 *  every holding as `fx`. The units are not touched. The rupee value is FIXED at that rate and date (OTHER_INVESTMENT_READER.md 12, item 2): it moves only when the person asks. Pure. */

const r2 = (x) => Math.round(x * 100) / 100;
export const toRupees = (amount, rate) => (typeof amount === "number" && Number.isFinite(amount) ? r2(amount * rate) : amount);

/** @param holdings  rows as read (in the statement's currency)
 *  @param fx        { code, rate, rateDate, kind, source, by, sources? }
 *  @returns rows in rupees, each with `fx` = { currency, rate, rateDate, kind, source, by, printed: { avgCost, currentPrice, investedValue, currentValue } } */
export function convertHoldings(holdings, fx) {
  return (holdings || []).map((h) => ({
    ...h,
    avgCost: toRupees(h.avgCost, fx.rate), currentPrice: toRupees(h.currentPrice, fx.rate),
    investedValue: toRupees(h.investedValue, fx.rate), currentValue: toRupees(h.currentValue, fx.rate),
    fx: {
      currency: fx.code, rate: fx.rate, rateDate: fx.rateDate, kind: fx.kind || null, source: fx.source || null, by: fx.by || null,
      printed: { avgCost: h.avgCost ?? null, currentPrice: h.currentPrice ?? null, investedValue: h.investedValue ?? null, currentValue: h.currentValue ?? null },
    },
  }));
}

/** The statement's own printed totals, converted at the same rate (they are compared with the sum of the converted lines by the review step). */
export const convertTotal = (printed, rate) => (printed == null ? null : toRupees(printed, rate));

/** The sum of the lines in the statement's currency, to show beside the rupee total. */
export const sumPrinted = (holdings, field = "currentValue") => r2((holdings || []).reduce((s, h) => s + (typeof h[field] === "number" ? h[field] : 0), 0));
