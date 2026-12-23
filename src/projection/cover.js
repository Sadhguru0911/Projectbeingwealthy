/** Months of cover (profile question P33, backlog #281). Pure.
 *  Essential monthly spend = every recurring commitment's monthly share (a quarterly one counts a third each month, a half-yearly one a sixth, a yearly one a twelfth).
 *  Commitments are counted the way the cash forecast counts them (computeCashProjection): open accounts only; a commitment the forecast treats as a spending stream is not a commitment;
 *  an expense charged to a credit card is replaced by the card bill payment (at its refined amount), so nothing is counted twice. Income is never counted. Investments (a SIP) and moves between your own accounts are not counted either: cover is cover on expenses.
 *  Months of cover = cash that counts / essential monthly spend. Cash that counts = bank cash + the holdings assigned to the Emergency fund goal. */
const STEP_MONTHS = { Monthly: 1, Quarterly: 3, "Semi-Annual": 6, Annual: 12 }; // the same as FREQUENCY_STEP_MONTHS in App.jsx

export function monthlyShare(amount, frequency) { return amount / (STEP_MONTHS[frequency] || 1); }

const monthIndex = (d) => +String(d).slice(0, 4) * 12 + (+String(d).slice(5, 7) - 1);

/** commitments: computeRecurringCommitments() output. amountBehaviors: by commitment key. excludedKeys / reroutedKeys: Sets of keys the forecast does not count as direct commitments.
 *  refinedAmounts: key -> refined card bill amount. closedAccountIds: Set. Returns { monthly, count, items:[{key,name,amount,frequency,monthly}] }.
 *
 *  V5.3e step 5d (backlog 560, decided 20 Nov): when `transactions` (the rows with the effective labels) and `cardAccountIds` are given, essential spend is
 *  Necessary recurring bills + the average monthly Necessary variable spending, so Lifestyle is not counted:
 *   - an Expense commitment whose latest row is Lifestyle is left out (a row with no necessity stays counted: unknown is not assumed to be a want);
 *   - a card bill payment is left out when that card's own spending is in the book, because that spending is counted directly (its Necessary recurring bills at their own
 *     amount, its Necessary variable spending in the average). A card with no spending in the book keeps its bill;
 *   - variable spending = every Necessary Expense row that is not One-Time and is not in a counted commitment, averaged over the months the book spans.
 *  Without `transactions` it is the old rule. Returned `variable` = { monthly, months, rows }. */
export function essentialMonthly({ commitments, amountBehaviors, excludedKeys, reroutedKeys, refinedAmounts, closedAccountIds, transactions, cardAccountIds }) {
  const ab = amountBehaviors || {}, items = [], necMode = !!transactions;
  const rowById = necMode ? new Map(transactions.map((t) => [t.id, t])) : null;
  const cards = cardAccountIds || new Set(), cardsWithSpend = necMode ? new Set(transactions.filter((t) => t.category === "Expense" && cards.has(t.accountId)).map((t) => t.accountId)) : null;
  const counted = new Set();
  (commitments || []).forEach((c) => {
    if (!c.pattern || !c.pattern.recurs || c.category === "Income") return;
    if (necMode && c.category === "Transfer" && c.subCategory === "Debt Payment" && c.linkedAccountId && cardsWithSpend.has(c.linkedAccountId)) return;
    if (necMode && c.category === "Expense") { const last = rowById.get((c.transactionIds || [])[(c.transactionIds || []).length - 1]); if (last && last.necessity === "Lifestyle") return; }
    if (c.category === "Investment") return; // a SIP is saving, not an expense (decided 16 Oct)
    if (c.category === "Transfer" && c.subCategory === "Self") return; // a move between your own accounts is never a commitment
    if (closedAccountIds && closedAccountIds.has(c.accountId)) return;
    if (!necMode && excludedKeys && excludedKeys.has(c.key)) return;
    if (reroutedKeys && reroutedKeys.has(c.key)) return;
    const refined = refinedAmounts && refinedAmounts[c.key], b = ab[c.key];
    const amount = refined != null ? refined : b && b.forecastAmount != null ? b.forecastAmount : c.lastAmount;
    if (!(amount > 0)) return;
    items.push({ key: c.key, name: c.name, amount, frequency: c.frequency || "Monthly", monthly: monthlyShare(amount, c.frequency) });
    (c.transactionIds || []).forEach((id) => counted.add(id));
  });
  const count = items.length;
  let variable = null;
  if (necMode) {
    const dates = transactions.map((t) => t.date).filter(Boolean).sort(), months = dates.length ? Math.max(1, monthIndex(dates[dates.length - 1]) - monthIndex(dates[0]) + 1) : 1;
    let total = 0, rows = 0;
    transactions.forEach((t) => {
      if (t.category !== "Expense" || t.necessity !== "Necessary" || t.frequencyClass === "One-Time" || counted.has(t.id)) return;
      if (closedAccountIds && closedAccountIds.has(t.accountId)) return;
      const a = Math.abs(+t.amount || 0); total += t.direction === "credit" ? -a : a; rows++;
    });
    const monthly = Math.max(0, total / months);
    variable = { monthly: Math.round(monthly), months, rows };
    if (monthly > 0) items.push({ key: "necessary-variable", name: "Necessary variable spending", amount: monthly, frequency: "Monthly", monthly, variable: true });
  }
  return { monthly: Math.round(items.reduce((s, i) => s + i.monthly, 0)), count, items, ...(variable ? { variable } : {}) };
}

/** cash: bank cash today (null when there are no bank accounts). emergency: the value of the holdings assigned to the Emergency fund goal. */
export function monthsOfCover({ cash, emergency, monthly }) {
  if (!(monthly > 0)) return null;
  const total = (cash || 0) + (emergency || 0);
  if (cash === null && !emergency) return null;
  return { months: Math.max(0, Math.round((total / monthly) * 10) / 10), cash: cash || 0, emergency: emergency || 0, total };
}

/** The months the cash cushion question offers, as rupees (to the nearest thousand). */
export function cushionChoices(monthly) {
  if (!(monthly > 0)) return [];
  return [3, 6, 12].map((m) => ({ months: m, amount: Math.round((monthly * m) / 1000) * 1000 })).filter((x) => x.amount > 0);
}

/** Emergency money = the current value of the holdings assigned to an Emergency fund goal (goal.type "emergency", goal.assignedInstrumentKeys).
 *  holdingsIndex = one entry per holding in each investment account's latest snapshot: { instrumentKey, accountId, currentValue }.
 *  Returns { total, byAccount } (byAccount: account id to the value assigned there). A holding no longer in the latest snapshot adds nothing. */
export function emergencyFromGoals(goals, holdingsIndex) {
  const byKey = {}; (holdingsIndex || []).forEach((h) => { byKey[h.instrumentKey] = h; });
  const seen = new Set(), byAccount = {}; let total = 0;
  (goals || []).filter((g) => g && g.type === "emergency").forEach((g) => (g.assignedInstrumentKeys || []).forEach((k) => {
    const h = byKey[k]; if (!h || seen.has(k)) return; seen.add(k);
    const v = h.currentValue || 0; total += v; byAccount[h.accountId] = (byAccount[h.accountId] || 0) + v;
  }));
  return { total, byAccount };
}
