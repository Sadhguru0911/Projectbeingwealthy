/**
 * The words for a drift report (backlog 696, V5.5 step 7): what a revised loan summary says that the plan from the last one did not. Pure; nothing is typed.
 * A month that was solved from the two summaries is said to be estimated; the interval totals are said to be exact.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthWords = (ym) => MONTHS[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4);
const dayWords = (d) => +d.slice(8, 10) + " " + MONTHS[+d.slice(5, 7) - 1] + " " + d.slice(0, 4);
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");

function whenWords(w) {
  if (!w) return "";
  if (w.date) return "on " + dayWords(w.date);
  if (w.solved) return "in " + monthWords(w.month) + " (estimated from your two summaries)";
  return w.from === w.to ? "in " + monthWords(w.from) : "somewhere between " + monthWords(w.from) + " and " + monthWords(w.to) + " (your two summaries cannot say which month)";
}

/** @returns { title, ok, lines: [{ key, text, tone }], totals, check } */
export function driftWords(report) {
  if (!report || !report.hasPrev) return null;
  const lines = [];
  report.items.forEach((x, i) => {
    const key = x.kind + (i ? "-" + i : "");
    if (x.source === "pending") {
      lines.push(x.status === "confirmed"
        ? { key, tone: "ok", text: `The ${x.kind === "prepayment" ? "payment" : "money from the lender"} of ${inr(x.amount)} you noted ${whenWords(x.when)} is confirmed by this page.` }
        : { key, tone: "warn", text: `You noted ${inr(x.amount)} ${x.kind === "prepayment" ? "paid" : "received from the lender"} ${whenWords(x.when)}; this page implies ${report.pendingStatus.find((p) => p.adjustmentId === x.adjustmentId).impliedAmount ? "about " + inr(report.pendingStatus.find((p) => p.adjustmentId === x.adjustmentId).impliedAmount) : "a different amount"}. The page's outstanding is the one used.` });
    } else if (x.kind === "prepayment") lines.push({ key, tone: "change", text: `A part-payment of about ${inr(x.amount)} was made ${whenWords(x.when)}.` });
    else if (x.kind === "disbursement") lines.push({ key, tone: "change", text: `Another ${inr(x.amount)} was disbursed ${whenWords(x.when)}.` });
    else if (x.kind === "rate") lines.push({ key, tone: "change", text: `The rate changed from ${x.from}% to ${x.to}% ${whenWords(x.when)}.` });
    else if (x.kind === "emi") lines.push({ key, tone: "change", text: `The EMI changed from ${inr(x.from)} to ${inr(x.to)} ${whenWords(x.when)}.` });
    else lines.push({ key, tone: "warn", text: `This page shows about ${inr(x.amount)} ${/more owed than the plan/.test(x.note || "") ? "more owed" : "less owed"} than the plan expected, and nothing in the figures explains why. Nothing is recorded for it; the page's outstanding is the one used.` });
  });
  const totals = report.totals && report.totals.exact ? `Since ${dayWords(report.prev.asOfDate)} the two pages show ${inr(report.totals.principal)} of principal and ${inr(report.totals.interest)} of interest recovered (exact, from the pages). The month-by-month split is an estimate.` : null;
  const c = report.recoveredCheck;
  const check = c ? (c.ok ? "Principal plus interest recovered matches the instalments and payments." : `Principal plus interest recovered differs from the instalments and payments by ${inr(Math.abs(c.gap))}.`) : null;
  const agree = report.items.length === 0 ? `This page agrees with the plan from your ${dayWords(report.prev.asOfDate)} summary (about ${inr(report.predicted.outstanding)} expected, the page says ${inr(report.incoming.outstanding)}).` : null;
  return { title: "Since your last summary (" + dayWords(report.prev.asOfDate) + ")", ok: report.ok, agree, lines, totals, check, monthsIncluded: report.monthsIncluded };
}

/** One recorded change inside an interval, in words: what it is, when, and how sure (a bank-noted and confirmed one is exact; one solved from two summaries is estimated). */
export function recordedWords(a) {
  const what = a.kind === "prepayment" ? "Part-payment of " + inr(a.amount) : a.kind === "disbursement" ? "Further disbursement of " + inr(a.amount) : a.kind === "rate" ? "Rate changed to " + a.value + "%" : a.kind === "emi" ? "EMI changed to " + inr(a.value) : "Change";
  const when = a.effectiveDate ? (a.source === "drift" ? "in " + monthWords(a.effectiveDate.slice(0, 7)) + " (estimated)" : "on " + dayWords(a.effectiveDate)) : "between " + monthWords(a.effectiveFrom.slice(0, 7)) + " and " + monthWords(a.effectiveTo.slice(0, 7)) + " (month not known)";
  const how = a.state === "confirmed" ? "confirmed by a loan summary" : a.state === "pending" ? "noted from the bank, not yet in a summary" : a.state === "derived" ? "worked out from the two summaries" : "printed";
  return what + " " + when + ": " + how + ".";
}
