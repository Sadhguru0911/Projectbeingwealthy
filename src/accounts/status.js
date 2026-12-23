/** Account status (backlog #195, 12 Oct 2026). Pure.
 *  An account is open unless it has status "closed". Fields added to an account: status, closedOn (YYYY-MM-DD or null),
 *  staleSnoozeUntil (YYYY-MM-DD). Old accounts have none of them and are open. */
const DAY = 86400000;

export const SNOOZE_DAYS = 60;

export const isOpen = (a) => !a || a.status !== "closed";
/** Open on a given day: a closed account still counts for days before it closed (history), and always when no close date is known = closed throughout. */
export const isOpenOn = (a, dateStr) => isOpen(a) || (!!a.closedOn && dateStr < a.closedOn);

/** The last day we have any word on this account: a balance, a statement period, or a transaction. */
export function lastActivity(account, transactions) {
  let last = "";
  const take = (d) => { if (d && String(d) > last) last = String(d).slice(0, 10); };
  (account.balanceHistory || []).forEach((h) => take(h.asOfDate || h.date));
  (account.uploadHistory || []).forEach((h) => take(h.periodEnd));
  (transactions || []).forEach((t) => { if (t.accountId === account.id) take(t.date); });
  return last || null;
}

export function closeAccount(accounts, id, closedOn) {
  return accounts.map((a) => (a.id === id ? { ...a, status: "closed", closedOn: closedOn || null, staleSnoozeUntil: undefined } : a));
}
export function reopenAccount(accounts, id) {
  return accounts.map((a) => (a.id === id ? { ...a, status: "open", closedOn: null } : a));
}
export function snoozeAccount(accounts, id, todayStr, nDays = SNOOZE_DAYS) {
  const until = new Date(new Date(todayStr).getTime() + nDays * DAY).toISOString().slice(0, 10);
  return accounts.map((a) => (a.id === id ? { ...a, staleSnoozeUntil: until } : a));
}
/** "Open, nothing has changed": the last balance is confirmed as of today, and the prompt rests for SNOOZE_DAYS. */
export function confirmUnchanged(accounts, id, todayStr) {
  return snoozeAccount(accounts.map((a) => {
    if (a.id !== id) return a;
    const hist = [...(a.balanceHistory || [])].map((h) => (h.asOfDate ? h : { ...h, asOfDate: h.date })).sort((x, y) => x.asOfDate.localeCompare(y.asOfDate));
    const last = hist[hist.length - 1];
    if (!last) return a;
    return { ...a, balanceHistory: [...(a.balanceHistory || []), { date: todayStr, asOfDate: todayStr, balance: last.balance, confirmed: true }], lastKnownBalance: last.balance };
  }), id, todayStr);
}
/** The date the closing question starts from: the account's last word. */
export const suggestedClosedOn = (account, transactions) => lastActivity(account, transactions);
