/** The person's own rates (LEARNER_LAYER.md L16, L28). Pure. Nothing here assumes a market rate: a figure that cannot be worked out from the person's data is null.
 *  MIN_RATE_MONTHS is the fewest months of history a yearly rate is quoted from (a decision for the user; named here so it can be changed in one place). */
export const MIN_RATE_MONTHS = 6;
export const RATE_WINDOW_MONTHS = 12;

const mk = (iso) => iso.slice(0, 7);
const addMonth = (key, n) => { const [y, m] = key.split("-").map(Number), t = y * 12 + (m - 1) + n; return Math.floor(t / 12) + "-" + String((t % 12) + 1).padStart(2, "0"); };

/** What the person's investments have returned a year, from the monthly holding snapshots (no purchase dates are held, so this is the monthly Modified Dietz return, linked and annualised).
 *  Each month: gain = change in value less money added (change in invested amount); return = gain / (opening value + half the money added).
 *  snapshots: [{ accountId, asOfDate, totalCurrentValue, totalInvestedValue }]. Returns { annualPct, months, from, to } or null (fewer than MIN_RATE_MONTHS monthly steps). */
export function investmentReturn(snapshots) {
  const byAcct = {};
  (snapshots || []).forEach((s) => { (byAcct[s.accountId] = byAcct[s.accountId] || []).push(s); });
  Object.values(byAcct).forEach((l) => l.sort((a, b) => a.asOfDate.localeCompare(b.asOfDate)));
  const keys = [...new Set((snapshots || []).map((s) => mk(s.asOfDate)))].sort();
  if (keys.length < 2) return null;
  const all = []; for (let k = keys[0]; k <= keys[keys.length - 1]; k = addMonth(k, 1)) all.push(k);
  // portfolio value and invested amount at the end of each month: each account's latest snapshot in or before that month (an account with none yet adds nothing)
  const series = all.map((k) => { let v = 0, inv = 0, any = false; Object.values(byAcct).forEach((l) => { const last = [...l].reverse().find((s) => mk(s.asOfDate) <= k); if (last) { v += last.totalCurrentValue || 0; inv += last.totalInvestedValue || 0; any = true; } }); return { k, v, inv, any }; });
  const steps = [];
  for (let i = 1; i < series.length; i++) {
    const a = series[i - 1], b = series[i]; if (!a.any || !b.any) continue;
    const add = b.inv - a.inv, base = a.v + add / 2; if (!(base > 0)) continue;
    steps.push({ k: b.k, r: (b.v - a.v - add) / base });
  }
  const used = steps.slice(-RATE_WINDOW_MONTHS);
  if (used.length < MIN_RATE_MONTHS) return null;
  const growth = used.reduce((p, s) => p * (1 + s.r), 1), annual = Math.pow(growth, 12 / used.length) - 1;
  return { annualPct: Math.round(annual * 1000) / 10, months: used.length, from: addMonth(used[0].k, -1), to: used[used.length - 1].k };
}

/** What the bank credits a year, from interest credited in the statements: interest / average balance of the accounts that credit interest, over the 12 months up to the latest credit (or fewer, if that is all the history).
 *  transactions: all rows. bankAccounts: bank accounts. balanceAt(accountId, isoDate): that account's balance on that day. today: ISO date.
 *  Returns { annualPct, months, accounts, interest } or null (no interest rows, or fewer than MIN_RATE_MONTHS months). */
export function bankRate(transactions, bankAccounts, balanceAt, today) {
  const ids = new Set((bankAccounts || []).map((a) => a.id));
  const rows = (transactions || []).filter((t) => ids.has(t.accountId) && t.category === "Income" && t.subCategory === "Interest" && t.direction === "credit");
  if (!rows.length) return null;
  const all = (transactions || []).filter((t) => ids.has(t.accountId)).map((t) => mk(t.date)).sort();
  let last = addMonth(mk(today), -1) > all[all.length - 1] ? all[all.length - 1] : addMonth(mk(today), -1); // the last complete month, or the last month of data
  const latestCredit = rows.map((t) => mk(t.date)).sort().pop();
  if (latestCredit < last) last = latestCredit; // the window ends at the latest credit, so the balances are those the interest was earned on (banks credit quarterly)
  const first = all[0], span = (() => { let n = 0; for (let k = first; k <= last; k = addMonth(k, 1)) n++; return n; })();
  const months = Math.min(RATE_WINDOW_MONTHS, span); if (months < MIN_RATE_MONTHS) return null;
  const from = addMonth(last, -(months - 1));
  const inWin = rows.filter((t) => mk(t.date) >= from && mk(t.date) <= last);
  if (!inWin.length) return null;
  const accts = [...new Set(inWin.map((t) => t.accountId))];
  const interest = inWin.reduce((s, t) => s + t.amount, 0);
  let sum = 0, n = 0;
  for (let k = from; k <= last; k = addMonth(k, 1)) { const end = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).toISOString().slice(0, 10); sum += accts.reduce((s, id) => s + (balanceAt(id, end) || 0), 0); n++; }
  const avg = sum / n; if (!(avg > 0)) return null;
  return { annualPct: Math.round(((interest * (12 / months)) / avg) * 1000) / 10, months, accounts: accts.length, interest: Math.round(interest) };
}

/** What an amount would earn more at the person's own investment return than at the bank's rate, a year. Shown as an "if", never as a loss.
 *  Returns null when either rate is unknown; { yearly: 0 } when investing has not beaten the bank. */
export function opportunityCost(amount, bankPct, investPct) {
  if (!(amount > 0) || bankPct === null || bankPct === undefined || investPct === null || investPct === undefined) return null;
  const diff = Math.max(0, investPct - bankPct);
  return { yearly: Math.round((amount * diff) / 100), diffPct: Math.round(diff * 10) / 10 };
}
