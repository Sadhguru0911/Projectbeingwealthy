/**
 * The due day of a loan, and where it came from (backlog 731 steps 2 to 4, decided 8 Dec).
 *
 * The person's rule: every schedule row has ONE date, the printed due date, and when none is printed the day the person's own bank debits show. There is no
 * arrears or advance setting. A due day is one of three things, and the screen says which:
 *   printed   the loan summary (or a saved schedule) prints the next EMI due date; the rows are that day each month, a 29 to 31 clamped to the month end;
 *   debits    nothing is printed; the day is the day the person's EMI debits usually leave, taken from at least two of them;
 *   unknown   neither; the rows show the month only. Nothing is ever filled in with a default.
 *
 * Printed against debits (the person's rules, 8 Dec):
 *   - within 3 days (a weekend or holiday): they agree;
 *   - the debits differ from the printed day and did so BEFORE the loan summary's as-of date too (a standing habit, such as a bank that pulls the EMI some days
 *     before it is due): it is recorded and said on screen, no question;
 *   - the last two debits after the summary's as-of date both differ from the printed day and nothing before it did: the due date has probably changed, so a
 *     newer loan summary is asked for (the printed rows are kept, debits are paired by the pattern provisionally, no overdue alert is raised).
 * Once the newer summary arrives the earlier debits are before its as-of date, so the same pattern is a standing habit and the question stops by itself.
 *
 * Pure: no network, no storage, no React.
 */
import { addMonths } from "../intake/loanSchedule.js";

export const DAY_ALLOWANCE = 3; // a debit within this many days of its expected day (weekend, holiday) is normal
const TOL = 5; // the EMI amount tolerance (the same as the matcher's)
const pad = (n) => String(n).padStart(2, "0");
export const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

const utc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
/** Whole days from a to b (YYYY-MM-DD each); b later gives a positive number. */
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
export function addDays(iso, n) { const t = new Date(utc(iso) + n * 86400000); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; }
/** A day of a month, clamped to the month's last day (a due day of 31 in February is the 28th or 29th). */
export function clampDate(ym, day) { const [y, m] = String(ym).split("-").map(Number); const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return `${ym}-${pad(Math.min(Math.max(1, day), last))}`; }
/** Signed difference of two days of a month, taken round the month end: the smallest move from b to a, in days (about -15 to 15). */
export const dayGap = (a, b) => ((((a - b) % 30) + 45) % 30) - 15;
export function ordinal(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
const dayOf = (iso) => Number(iso.slice(8, 10));

/** The due dates of consecutive rows from a first printed due date: the same day each month, clamped. */
export function dueDatesFrom(firstDue, count) {
  if (!isDay(firstDue)) return [];
  const day = dayOf(firstDue), ym = firstDue.slice(0, 7);
  return Array.from({ length: count }, (_, i) => clampDate(addMonths(ym, i), day));
}

/** The due date of the plan's first row, and whether the printed date had to be moved (backlog 734, rule changed 9 Dec on the person's call).
 *  ONE rule, no day-count threshold: the first row is the first date on the printed due DAY that falls after the summary's as-of date. The balance is as of the as-of date, so every
 *  EMI after it belongs in the plan; a printed next-due date that is later than that first date (a summary printed after its as-of date) must not skip the EMIs in between.
 *  The full printed date is used only for its day (a fact about the loan, checked against the bank debits). `aligned` is true when the first row is not the printed date itself. */
export function firstDueAfter(asOf, printedDue) {
  if (!isDay(asOf) || !isDay(printedDue)) return null;
  const day = dayOf(printedDue); let c = clampDate(asOf.slice(0, 7), day);
  if (c <= asOf) c = clampDate(addMonths(asOf.slice(0, 7), 1), day);
  return { date: c, aligned: c !== printedDue };
}

/** The person's own EMI-sized debits on a loan, oldest first: Debt Payment transfers linked to it, not credits, not a one-time payment, with the amount of an EMI on the loan. */
export function emiDebitsOf(transactions, accountId, emis) {
  const want = (emis || []).filter((x) => typeof x === "number" && x > 0);
  return (transactions || [])
    .filter((t) => t && t.linkedAccountId === accountId && t.category === "Transfer" && t.subCategory === "Debt Payment" && t.direction !== "credit" && t.date && t.frequencyClass !== "One-Time"
      && (!want.length || want.some((x) => Math.abs(x - t.amount) <= TOL)))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
}

/** An EMI that looks changed (731, step 5): the person's own EMI-tied debits after the summary's date whose amount is not the summary's EMI (an EMI plus a part-payment, which has an
 *  adjustment, is not one). { amount, planEmi, months } where months is 2 when the last two tied debits are the same new amount (two months in a row), else 1; null when the last
 *  tied debit is the summary's EMI or there is no EMI to compare with. Derived on read, nothing stored: the plan keeps the summary's EMI, so the difference is cash only. */
/** An anchor as the selectors return it ({ asOfDate, outstanding, terms: { nextEmiDueDate, currentEmi, ... } }) or already flat ({ asOfDate, nextEmiDueDate, currentEmi }): the flat reading of either. */
export function flatAnchor(anchor) { return anchor ? { ...(anchor.terms || {}), ...anchor } : null; }

export function emiChangeOf({ transactions, accountId, anchor: rawAnchor } = {}) {
  const anchor = flatAnchor(rawAnchor);
  const planEmi = anchor && typeof anchor.currentEmi === "number" ? anchor.currentEmi : null;
  const asOf = anchor && isDay(anchor.asOfDate) ? anchor.asOfDate : null;
  if (!planEmi || !asOf) return null;
  const tied = (transactions || []).filter((t) => t && t.linkedAccountId === accountId && t.category === "Transfer" && t.subCategory === "Debt Payment" && t.direction !== "credit" && t.date > asOf
    && typeof t.emiPeriod === "string" && t.emiPeriod !== "").sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
  const differs = (t) => !t.adjustmentId && Math.abs(t.amount - planEmi) > TOL;
  const last = tied[tied.length - 1];
  if (!last || !differs(last)) return null;
  const prev = tied[tied.length - 2];
  const twice = !!prev && differs(prev) && Math.abs(prev.amount - last.amount) <= TOL;
  return { amount: last.amount, planEmi, months: twice ? 2 : 1 };
}

/** The day of month the last `n` debits agree on, when there are n of them within the allowance of one another: { day, n } or null. */
function lastDays(debits, n) {
  const days = debits.slice(-n).map((t) => dayOf(t.date));
  if (days.length < n) return null;
  const s = [...days].sort((a, b) => a - b), mid = s[Math.floor(s.length / 2)];
  return days.every((d) => Math.abs(dayGap(d, mid)) <= DAY_ALLOWANCE) ? { day: mid, n } : null;
}

/** The day debits mostly leave on over all of them (at least two, six in ten within the allowance of one day): { day, n, total } or null. For a loan with no printed day. */
function modeDay(debits) {
  const days = debits.slice(-12).map((t) => dayOf(t.date));
  if (days.length < 2) return null;
  let best = null;
  days.forEach((c) => { const near = days.filter((d) => Math.abs(dayGap(d, c)) <= DAY_ALLOWANCE); if (!best || near.length > best.near.length) best = { c, near }; });
  if (best.near.length < 2 || best.near.length / days.length < 0.6) return null;
  const s = [...best.near].sort((a, b) => a - b);
  return { day: s[Math.floor(s.length / 2)], n: best.near.length, total: days.length };
}

/**
 * @param rows         the loan's merged rows as { period: row } (row.dueDate when printed) or an array of rows
 * @param transactions every transaction
 * @param accountId    the loan account
 * @param anchor       { asOfDate, nextEmiDueDate } of the latest loan summary, or null
 * @returns { day, source: "printed" | "debits" | null, printedDay, debitDay, leadDays, state, askNewerSummary, n }
 *   leadDays: how many days BEFORE the due date the debits leave (negative: after); null when it is not known
 *   state: "agree" | "standing" | "changed" | "printed-only" | "debits-only" | "none"
 */
export function dueInfo({ rows, transactions, accountId, anchor: rawAnchor } = {}) {
  const anchor = flatAnchor(rawAnchor);
  const list = Array.isArray(rows) ? rows : Object.values(rows || {});
  const printed = list.filter((r) => r && isDay(r.dueDate));
  let printedDay = null;
  if (printed.length) { const c = {}; printed.forEach((r) => { const d = dayOf(r.dueDate); c[d] = (c[d] || 0) + 1; }); printedDay = Number(Object.keys(c).sort((a, b) => c[b] - c[a] || b - a)[0]); }
  else if (anchor && isDay(anchor.nextEmiDueDate)) printedDay = dayOf(anchor.nextEmiDueDate);
  const debits = emiDebitsOf(transactions, accountId, list.map((r) => r && r.emi));
  const asOf = anchor && isDay(anchor.asOfDate) ? anchor.asOfDate : null;
  const pre = asOf ? debits.filter((t) => t.date <= asOf) : [], post = asOf ? debits.filter((t) => t.date > asOf) : debits;
  const fd = asOf && anchor && isDay(anchor.nextEmiDueDate) ? firstDueAfter(asOf, anchor.nextEmiDueDate) : null;
  const emiChange = emiChangeOf({ transactions, accountId, anchor });
  const base = { emiChange, day: null, source: null, printedDay, debitDay: null, leadDays: null, state: "none", askNewerSummary: false, n: debits.length, aligned: fd && fd.aligned ? { printed: anchor.nextEmiDueDate, asOf, firstDue: fd.date } : null };

  if (printedDay === null) {
    const m = modeDay(debits);
    return m ? { ...base, day: m.day, source: "debits", debitDay: m.day, state: "debits-only", n: m.n } : base;
  }
  const out = { ...base, day: printedDay, source: "printed", state: "printed-only" };
  const near = (d) => Math.abs(dayGap(printedDay, d)) <= DAY_ALLOWANCE;
  const postPat = lastDays(post, 2), prePat = lastDays(pre, 2);
  // How many days before the due date the debits leave: read off the FIRST debit after the summary's as-of date against the plan's first row, which is the first unpaid
  // EMI by construction (the sequence, not the nearest date, decides which row a debit pays). With no such row, the nearest reading round the month end is used.
  const first = list.filter((r) => r && isDay(r.dueDate) && isDay(r.notBefore)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const leadFor = (dayNow) => (first && post.length ? daysBetween(post[0].date, first.dueDate) : dayGap(printedDay, dayNow));
  if (postPat) {
    out.debitDay = postPat.day; out.leadDays = leadFor(postPat.day);
    if (near(postPat.day)) out.state = "agree";
    else if (prePat && Math.abs(dayGap(prePat.day, postPat.day)) <= DAY_ALLOWANCE) out.state = "standing";
    else { out.state = "changed"; out.askNewerSummary = true; }
  } else if (prePat) {
    out.debitDay = prePat.day; out.leadDays = dayGap(printedDay, prePat.day); // before the summary there is no row to pair with: the nearest reading
    out.state = near(prePat.day) ? "agree" : "standing";
  }
  return out;
}

/** The date a row's debit is expected: its due date moved by the lead the debits show. null when the row has no printed due date. */
export function expectedDebitDate(row, info) {
  if (!row || !isDay(row.dueDate)) return null;
  return addDays(row.dueDate, -((info && typeof info.leadDays === "number") ? info.leadDays : 0));
}

/** The months between the month a tied debit left in and the month of the row it pays, when two or more ties agree on one number (for a loan with no printed due dates); else null. */
export function monthShiftOf(transactions, accountId) {
  const ties = (transactions || []).filter((t) => t && t.linkedAccountId === accountId && typeof t.emiPeriod === "string" && t.emiPeriod && t.date && t.direction !== "credit");
  if (ties.length < 2) return null;
  const mo = (ym) => { const [y, m] = ym.split("-").map(Number); return y * 12 + m; };
  const shifts = ties.map((t) => mo(t.date.slice(0, 7)) - mo(t.emiPeriod));
  return shifts.every((s) => s === shifts[0]) ? shifts[0] : null;
}

/**
 * The lines the Debt screen says about how a loan's dates are read, so nothing the app decided is hidden (the person's standing rule, 8 Dec).
 * @returns [{ id, text }]  ids: "due-day", "pattern", "newer-summary", "alerts-held"
 */
export function dueReading(info) {
  const i = info || { source: null, state: "none" }, out = [];
  if (i.source === "printed") out.push({ id: "due-day", text: `Your EMI is due on the ${ordinal(i.day)} of each month (printed on your loan summary).` });
  else if (i.source === "debits") out.push({ id: "due-day", text: `No due date is printed. Your EMI leaves your bank on the ${ordinal(i.day)} (from your bank debits), so that is the day shown for each month.` });
  else out.push({ id: "due-day", text: "The day your EMI is due is not known yet, so each month is shown without a day. Until it is known, a debit is matched to the oldest unpaid month close to its date, so a payment made at the start of a month can be shown against the month before it. Your bank debits will show the day, or share a loan summary that prints it, and the months are matched again." });
  if (i.aligned) out.push({ id: "due-aligned", text: `The summary of ${i.aligned.asOf} prints the next EMI due as ${i.aligned.printed}, which is not the first EMI after its own date. Only the day of the month is used: the first row is due on ${i.aligned.firstDue}, and each later row on the same day.` });
  if (i.source === "printed" && typeof i.leadDays === "number" && typeof i.debitDay === "number") {
    if (i.state === "agree") out.push({ id: "pattern", text: `Your bank debits match the due date (the ${ordinal(i.debitDay)}).` });
    else {
      const n = Math.abs(i.leadDays);
      out.push({ id: "pattern", text: `Your EMI leaves on the ${ordinal(i.debitDay)}, ${n} day${n === 1 ? "" : "s"} ${i.leadDays > 0 ? "before" : "after"} the due date.${i.state === "standing" ? " It has done so as long as your bank statements show, so this is how it works for you." : ""}` });
    }
  }
  if (i.askNewerSummary) out.push({ id: "newer-summary", text: `Your last two EMIs left on the ${ordinal(i.debitDay)}, but the summary says due on the ${ordinal(i.printedDay)}. The due date may have changed: please share a newer loan summary. Until then the printed dates stay, debits are matched by the pattern you now show, and no missed-payment alert is raised.` });
  if (i.emiChange) {
    const c = i.emiChange, inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
    out.push({ id: "emi-changed", text: c.months === 2
      ? `Your last two EMI debits were ${inr(c.amount)}, not the ${inr(c.planEmi)} your loan summary shows. Your EMI looks changed: please share a newer loan summary. Until then the plan keeps ${inr(c.planEmi)} and the difference is shown as cash only, with no split into interest and principal.`
      : `Your last EMI debit was ${inr(c.amount)}, not the ${inr(c.planEmi)} your loan summary shows. If your EMI changed, please share a newer loan summary. Until then the plan keeps ${inr(c.planEmi)} and the difference is shown as cash only.` });
  }
  if (i.source === "debits") out.push({ id: "alerts-held", text: "Because the day is not printed, a month is flagged as having no debit only after the whole month has passed. A document that prints the due date would let that be checked sooner." });
  return out;
}
