/**
 * Checks on the measures of a test life (LEARNER_LAYER.md section 10).
 *   generic(life, measure, m)  - need no knowledge of the life: re-run, shuffle, scale, truncate, reconcile.
 *   accuracy(life, m)          - compare with the truth the life file worked out for itself.
 * Each check: { id, label, ok, detail }. ids are stable: the baseline is keyed on them.
 */
const { rng, shuffled } = require("../personas/rng.cjs");
const { load } = require("./engine.cjs");

const clone = (x) => JSON.parse(JSON.stringify(x));
const near = (a, b, tol) => a !== null && b !== null && a !== undefined && b !== undefined && Math.abs(a - b) <= tol;
const finite = (x) => { const bad = []; (function walk(v, p) { if (typeof v === "number" && !Number.isFinite(v)) bad.push(p); else if (v && typeof v === "object") Object.keys(v).forEach((k) => walk(v[k], p + "." + k)); })(x, "m"); return bad; };
const strip = (m) => { const c = clone(m); delete c.netWorth.raw; return c; };
const same = (a, b) => JSON.stringify(strip(a)) === JSON.stringify(strip(b));
const diffKeys = (a, b) => { const A = strip(a), B = strip(b); return Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k])); };

function scaled(life, k) {
  const l = clone(life), d = l.data;
  d.transactions.forEach((t) => { t.amount *= k; });
  d.accounts.forEach((a) => { if (a.lastKnownBalance) a.lastKnownBalance *= k; (a.balanceHistory || []).forEach((h) => { h.balance *= k; }); });
  d.holdingSnapshots.forEach((s) => { s.totalCurrentValue *= k; s.totalInvestedValue *= k; s.holdings.forEach((h) => { h.currentValue *= k; h.investedValue *= k; }); });
  d.debtSchedules.forEach((s) => s.entries.forEach((e) => { ["principal", "interest", "emi", "closingBalance"].forEach((f) => { e[f] *= k; }); }));
  d.goals.forEach((g) => { if (g.costToday) g.costToday *= k; });
  d.cashBuffer = (d.cashBuffer || 0) * k; d.goals.forEach((g) => { if (g.emergencyCash) g.emergencyCash *= k; });
  return l;
}
function truncated(life, months) {
  const l = clone(life), d = l.data, all = [...new Set(d.transactions.map((t) => t.date.slice(0, 7)))].sort(), keep = new Set(all.slice(-months)), first = all[all.length - months] + "-01";
  const dayBefore = new Date(new Date(first + "T00:00:00Z").getTime() - 86400000).toISOString().slice(0, 10);
  d.accounts.forEach((a) => {
    if (!(a.balanceHistory || []).length) return;
    const base = a.balanceHistory[0].balance, removed = d.transactions.filter((t) => t.accountId === a.id && !keep.has(t.date.slice(0, 7))).reduce((s, t) => s + (t.direction === "credit" ? t.amount : -t.amount), 0);
    a.balanceHistory = [{ asOfDate: dayBefore, balance: Math.round((base + removed) * 100) / 100 }]; a.uploadHistory = [{ periodStart: first, periodEnd: l.asOf }];
  });
  d.transactions = d.transactions.filter((t) => keep.has(t.date.slice(0, 7)));
  return l;
}

async function generic(life, measure, m) {
  const out = [], add = (id, label, ok, detail) => out.push({ id, label, ok: !!ok, detail: ok ? "" : detail });
  const { spend } = await load();
  const again = await measure(clone(life));
  add("G1.rerun", "running it again gives the same result", same(m, again), diffKeys(m, again));
  const shuf = clone(life); shuf.data.transactions = shuffled(shuf.data.transactions, rng(7));
  const ms = await measure(shuf);
  add("G2.shuffle", "shuffling the rows changes nothing", same(m, ms), diffKeys(m, ms));
  const m2 = await measure(scaled(life, 2));
  const money = [["cash", m.cash, m2.cash], ["typical income", m.typical.incomeAverage, m2.typical.incomeAverage], ["typical spending", m.typical.spendingAverage, m2.typical.spendingAverage], ["essential monthly", m.essentialMonthly, m2.essentialMonthly], ["investments", m.netWorth.marketTrackedValue, m2.netWorth.marketTrackedValue]];
  const badMoney = money.filter(([, a, b]) => !near(b, a * 2, 2)).map(([n, a, b]) => n + ": " + a + " -> " + b);
  add("G3.scale.money", "doubling every amount doubles the money measures", badMoney.length === 0, badMoney);
  const ratios = [["savings rate", m.savingsRate && m.savingsRate.current, m2.savingsRate && m2.savingsRate.current], ["months of cover", m.cover, m2.cover]];
  const badRatio = ratios.filter(([, a, b]) => !near(a, b, 0.11)).map(([n, a, b]) => n + ": " + a + " -> " + b);
  add("G3.scale.ratios", "doubling every amount leaves the ratios the same", badRatio.length === 0, badRatio);
  const t3 = truncated(life, 3), m3 = await measure(t3);
  add("G4.truncate.finite", "with only 3 months of history every figure is a number (no NaN, no infinity)", finite(m3).length === 0, finite(m3));
  add("G4.truncate.cash", "with only 3 months the cash today is unchanged", near(m3.cash, m.cash, 1), [m3.cash, m.cash]);
  add("G4.truncate.honest", "with only 3 months it does not find more commitments than the full history shows", m3.commitmentCount <= m.commitmentCount, [m3.commitmentCount, m.commitmentCount]);
  // reconciliation: every rupee that left an account is in exactly one bucket; spending by month agrees with a plain re-sum
  const debits = life.data.transactions.filter((t) => t.direction === "debit"), bucketTotal = {};
  debits.forEach((t) => { const b = spend.bucketOf(t); bucketTotal[b] = (bucketTotal[b] || 0) + t.amount; });
  const sumBuckets = Object.values(bucketTotal).reduce((s, x) => s + x, 0), sumDebits = debits.reduce((s, t) => s + t.amount, 0);
  add("G5.buckets", "every debit falls in exactly one bucket (the buckets add up to all debits)", near(sumBuckets, sumDebits, 0.5), [sumBuckets, sumDebits]);
  const opening = life.data.accounts.filter((a) => a.type === "bank").reduce((s, a) => s + (a.balanceHistory[0] ? a.balanceHistory[0].balance : 0), 0);
  const net = life.data.transactions.filter((t) => life.data.accounts.find((a) => a.id === t.accountId && a.type === "bank")).reduce((s, t) => s + (t.direction === "credit" ? t.amount : -t.amount), 0);
  add("G5.cash", "cash today equals the opening balance plus every credit less every debit", near(m.cash, opening + net, 1), [m.cash, opening + net]);
  const shares = m.commitments.reduce((s, c) => s + c.monthly, 0);
  add("G5.shares", "the commitments' monthly shares add up to the essential monthly figure", near(shares, m.essentialMonthly, m.commitments.length), [shares, m.essentialMonthly]);
  const step = { Monthly: 1, Quarterly: 3, "Semi-Annual": 6, Annual: 12 }, offShare = m.commitments.filter((c) => !near(c.monthly, c.amount / step[c.frequency], 1));
  add("G5.yearly", "a quarterly, half-yearly or yearly bill is counted as its amount divided by its months", offShare.length === 0, offShare);
  // L27 (no Emergency fund goal): adding the goal makes the finding go; removing it brings it back.
  const hasGoal = (life.data.goals || []).some((g) => g.type === "emergency");
  const flipped = clone(life);
  flipped.data.goals = hasGoal ? flipped.data.goals.filter((g) => g.type !== "emergency") : [...flipped.data.goals, { id: "g_em", type: "emergency", name: "Emergency fund", assignedInstrumentKeys: [] }];
  const mf = await measure(flipped);
  add("L27.toggle", "adding an Emergency fund goal removes the 'no Emergency fund goal' finding; removing the goal brings it back", (!!m.noEmergencyGoal) === !hasGoal && (!!mf.noEmergencyGoal) === hasGoal, [!!m.noEmergencyGoal, !!mf.noEmergencyGoal]);
  // Group E: what threatens it. Each finding is checked on the life as it is and on changed copies (the rise removed, the trip month removed, cash drained, ...).
  const has = (mm, id) => (mm.threats || []).find((f) => f.id === id);
  const monthsAll = [...new Set(life.data.transactions.map((t) => t.date.slice(0, 7)))].sort();
  const monthsDone = [...new Set(life.data.transactions.map((t) => t.date.slice(0, 7)))].sort().filter((k) => k < life.asOf.slice(0, 7));
  const isVar = (t) => t.category === "Expense" && t.frequencyClass !== "Recurring" && t.direction === "debit" && t.description.indexOf("FAMILY TRIP") < 0;
  {
    const flat = clone(life); // everyday spending after the raise brought back to its earlier typical month
    const base = monthsDone.slice(0, 9).map((k) => flat.data.transactions.filter((t) => t.date.slice(0, 7) === k && isVar(t)).reduce((x, t) => x + t.amount, 0)).sort((x, y) => x - y)[4];
    monthsDone.slice(9).forEach((k) => { const rows = flat.data.transactions.filter((t) => t.date.slice(0, 7) === k && isVar(t)), tot = rows.reduce((x, t) => x + t.amount, 0); rows.forEach((t) => { t.amount = Math.round((t.amount * base) / tot * 100) / 100; }); });
    const mf = await measure(flat);
    const notrip = clone(life); notrip.data.transactions = notrip.data.transactions.filter((t) => t.description.indexOf("FAMILY TRIP") < 0); const mt = await measure(notrip);
    const f40 = has(m, "L40");
    add("E.L40.found", "everyday spending above its usual range for the latest 3 months is found (the post-raise rise), not one month", !!f40 && f40.numbers.variableLate > f40.numbers.limit, [f40 && f40.numbers]);
    add("E.L40.numbers", "its typical everyday spending (earlier months and latest 3) matches the truth within 2%", !!f40 && near(f40.numbers.variableEarly, life.truth.variableEarly, life.truth.variableEarly * 0.02) && near(f40.numbers.variableLate, life.truth.variableLate, life.truth.variableLate * 0.02), [f40 && f40.numbers.variableEarly, life.truth.variableEarly, f40 && f40.numbers.variableLate, life.truth.variableLate]);
    add("E.L40.flat", "remove the post-raise rise and the finding disappears", !has(mf, "L40"), [has(mf, "L40") && has(mf, "L40").numbers]);
    add("E.L40.trip", "remove only the trip month and the finding stays (the trip is a one-off, not the trend)", !!has(mt, "L40"), [!!has(mt, "L40")]);
    const spike = clone(flat); { const lastK = monthsDone[monthsDone.length - 1]; spike.data.transactions.forEach((t) => { if (t.date.slice(0, 7) === lastK && isVar(t)) t.amount = t.amount * 4; }); }
    const ms = await measure(spike);
    add("E.L40.oneoff", "one very high month at the end, after normal months, is not reported (a one-off is not a trend)", !has(ms, "L40"), [has(ms, "L40") && has(ms, "L40").numbers]);
    const sized = (mult) => { const c = clone(flat); monthsDone.slice(-3).forEach((k) => c.data.transactions.forEach((t) => { if (t.date.slice(0, 7) === k && isVar(t)) t.amount = t.amount * mult; })); return c; };
    const m5 = await measure(sized(1.05)), m15 = await measure(sized(1.15));
    add("E.L40.size", "three months only 5% above a very steady usual month are not reported (less than 10% above the baseline), 15% above are", !has(m5, "L40") && !!has(m15, "L40"), [!!has(m5, "L40"), !!has(m15, "L40")]);
    const t40 = f40 ? f40.title + " " + f40.body + " " + f40.evidence.join(" ") : "";
    add("E.L40.mustnot", "it does not advise, and does not describe the trip month as the start of the rise", !!f40 && !/should|must|cut |reduce|stop /i.test(t40) && !/trip|travel/i.test(f40.body), [t40.slice(0, 240)]);
  }
  add("E.L41.steady", "months of cover that are steady are not called falling", !has(m, "L41"), [m.idleSeries.map((x) => x.coverMonths)]);
  {
    const drain = clone(life), ends = m.idleSeries.map((x) => x.date);
    ends.forEach((D, i) => drain.data.transactions.push({ id: "drain" + i, accountId: "acc_b2", date: D.slice(0, 8) + "20", description: "NEFT-TRANSFER TO OTHER BANK", merchant: "External", amount: 60000 * (i + 1), direction: "debit", category: "Transfer", subCategory: "External", frequencyClass: "Irregular", importBatchId: "b_acc_b2", purpose: "Personal" }));
    const md = await measure(drain), f41 = has(md, "L41");
    add("E.L41.drain", "drain the cash a little more each month and a falling months-of-cover finding appears, with the cover at the start and now", !!f41 && f41.numbers.to < f41.numbers.from, [f41 && f41.numbers, md.idleSeries.map((x) => x.coverMonths)]);
  }
  {
    const f42 = has(m, "L42");
    add("E.L42.found", "a largest holding growing as a share is found, with its share at the start and now matching the truth within a point", !!f42 && near(f42.numbers.from, life.truth.topShareFirst, 1) && near(f42.numbers.to, life.truth.topShareLast, 1), [f42 && f42.numbers, life.truth.topShareFirst, life.truth.topShareLast]);
    const steady = clone(life); steady.data.holdingSnapshots.forEach((sn) => { const eq = sn.holdings[0].currentValue; sn.holdings[1].currentValue = Math.round((eq / 3) * 100) / 100; sn.totalCurrentValue = eq + sn.holdings[1].currentValue; });
    add("E.L42.steady", "make the shares steady and the finding disappears", !has(await measure(steady), "L42"), []);
  }
  {
    const base44 = (m.threats || []).filter((f) => f.id === "L44" || f.id === "L45");
    add("E.L44.none", "a life with no new, ended or stepped-up commitment shows none of those findings", base44.length === 0, base44.map((f) => f.body));
    const nw = clone(life), last3 = monthsAll.slice(-3);
    last3.forEach((k, i) => nw.data.transactions.push({ id: "newapp" + i, accountId: "acc_b1", date: k + "-11", description: "UPI-NEWSTREAM PLUS-4410", merchant: "NewStream Plus", amount: 899, direction: "debit", category: "Expense", subCategory: "Fixed", frequencyClass: "Recurring", frequency: "Monthly", control: "Flexible", importBatchId: "b_acc_b1", purpose: "Personal" }));
    const mn = await measure(nw), f44n = has(mn, "L44");
    add("E.L44.new", "a subscription that started 3 months ago is found as new", !!f44n && /New payment: .*899/.test(f44n.body), [f44n && f44n.body]);
    const en = clone(life); en.data.transactions = en.data.transactions.filter((t) => !(t.merchant === "Spotify" && monthsAll.slice(-4).includes(t.date.slice(0, 7))));
    const me = await measure(en), f44e = has(me, "L44");
    add("E.L44.ended", "a subscription that has not appeared for 4 months is found as no longer appearing", !!f44e && /Payment not seen since/.test(f44e.body) && /119/.test(f44e.body), [f44e && f44e.body]);
    const up = clone(life); up.data.transactions.forEach((t) => { if (t.merchant === "Internet" && monthsAll.slice(-3).includes(t.date.slice(0, 7))) t.amount = 1200; });
    const mu = await measure(up), f45 = has(mu, "L45");
    add("E.L45.step", "the broadband bill going from 1,000 to 1,200 for 3 months is found as a step up, with the yearly effect", !!f45 && f45.ups.length === 1 && f45.ups[0].from === 1000 && f45.ups[0].to === 1200 && f45.ups[0].yearly === 2400, [f45 && f45.ups]);
    const blip = clone(life); blip.data.transactions.forEach((t) => { if (t.merchant === "Internet" && t.date.slice(0, 7) === monthsAll[monthsAll.length - 1]) t.amount = 1200; });
    add("E.L45.blip", "one higher payment is not a step up", !has(await measure(blip), "L45"), []);
  }
  // L16: a bigger cushion leaves nothing idle; with no interest rows the bank rate, and so the figure, is not shown; doubling every amount doubles the idle amount and keeps the rates.
  if (m.idleFinding && m.emergencyCash > 0) {
    const noCash = clone(life); noCash.data.goals.forEach((g) => { g.emergencyCash = 0; }); const mn = await measure(noCash);
    add("L16.setaside", "cash set aside in the Emergency fund goal is not counted as idle (taking it off the goal raises the idle amount by exactly that cash)", !!mn.idleFinding && near(mn.idleFinding.amount - m.idleFinding.amount, m.emergencyCash, 1), [mn.idleFinding && mn.idleFinding.amount, m.idleFinding.amount, m.emergencyCash]);
  }
  if (m.idleFinding) {
    const big = clone(life); big.data.cashBuffer = (big.data.cashBuffer || 0) + 5000000; const mb = await measure(big);
    add("L16.cushion", "raise the cushion above the cash and nothing is idle", !mb.idleFinding, [mb.idleFinding && mb.idleFinding.amount]);
    const late = clone(life); late.data.accounts.push({ id: "acc_late", institution: "Late Bank", nickname: "Late Savings", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: "2026-08-31", balance: 0 }], lastKnownBalance: 0 }); const ml = await measure(late);
    add("L16.latebank", "a bank account whose statements start late makes earlier cash unknown: those month-ends are left out, not counted as nothing free (the card still shows, from the months that are known, never lower than before)", !!ml.idleFinding && ml.idleFinding.amount >= m.idleFinding.amount - 1 && ml.idleSeries.length < m.idleSeries.length, [ml.idleFinding && ml.idleFinding.amount, m.idleFinding.amount, ml.idleSeries && ml.idleSeries.length, m.idleSeries.length]);
    add("L16.scale", "doubling every amount doubles the idle amount (within 1%)", !!m2.idleFinding && near(m2.idleFinding.amount, m.idleFinding.amount * 2, m.idleFinding.amount * 0.02), [m.idleFinding.amount, m2.idleFinding && m2.idleFinding.amount]);
  }
  return out;
}

function accuracy(life, m) {
  const t = life.truth, out = [], add = (id, label, ok, detail) => out.push({ id, label, ok: !!ok, detail: ok ? "" : detail });
  add("S1.income", "typical monthly income (average and median) matches the truth", near(m.typical.incomeAverage, t.typical.incomeAverage, 1) && near(m.typical.incomeMedian, t.typical.incomeMedian, 1), [m.typical, t.typical]);
  add("S2.spending", "typical monthly spending (average and median) matches the truth", near(m.typical.spendingAverage, t.typical.spendingAverage, 1) && near(m.typical.spendingMedian, t.typical.spendingMedian, 1), [m.typical, t.typical]);
  const last = t.savingsRateByMonth[t.savingsRateByMonth.length - 1] * 100;
  add("S3.savings", "the latest month's savings rate matches the truth (income less spending less loan interest)", m.savingsRate && near(m.savingsRate.current, last, 0.1), [m.savingsRate && m.savingsRate.current, last]);
  // commitments: compare (amount, how often) with the truth's list. The engine's names come from linked accounts and merchants, so names are not compared.
  const key = (c) => c.amount + "/" + c.frequency, want = t.commitments.map(key).sort(), got = m.commitments.map(key).sort();
  const missing = want.filter((k) => !got.includes(k)), extra = got.filter((k) => !want.includes(k));
  add("S4.commitments.found", "every real recurring commitment is found, at the right amount and cadence", missing.length === 0, missing);
  add("S4.commitments.extra", "nothing that is not a commitment is counted as one (for example a move between his own accounts)", extra.length === 0, extra.map((k) => k + " " + (m.commitments.find((c) => key(c) === k) || {}).name));
  add("S5.essential", "essential monthly spend matches the truth (every recurring commitment, spread over its months)", near(m.essentialMonthly, t.essentialMonthly, 2), [m.essentialMonthly, t.essentialMonthly]);
  add("S6.cover", "months of cover matches the truth", near(m.cover, t.coverMonths, 0.1), [m.cover, t.coverMonths]);
  add("S7.cash", "cash today matches the truth", near(m.cash, t.cash, 1), [m.cash, t.cash]);
  add("S8.networth", "net worth parts (bank cash, investments, debt) match the truth", near(m.netWorth.bankTotal, t.bankTotal, 1) && near(m.netWorth.marketTrackedValue, t.investmentValue, 1) && near(m.netWorth.debtTotal, t.debtOutstanding, 1), [m.netWorth.bankTotal, m.netWorth.marketTrackedValue, m.netWorth.debtTotal, t.bankTotal, t.investmentValue, t.debtOutstanding]);
  add("S9.emergency", "emergency money is exactly the holdings assigned to the Emergency fund goal", near(m.emergency, t.emergency, 1), [m.emergency, t.emergency]);
  const avg6 = (() => { const k = Object.keys(m.expenseByMonth).sort().slice(-6); return k.reduce((s, x) => s + m.expenseByMonth[x], 0) / k.length; })();
  add("S10.avgexpense", "the average monthly expense the Emergency fund goal uses is the plain average of the last 6 months' spending", near(m.avgMonthlyExpense, avg6, 1), [m.avgMonthlyExpense, avg6]);
  // L27: shown exactly when the life has no Emergency fund goal; shows the months of cover; never says he has no emergency money or advises.
  const f = m.noEmergencyGoal, text = f ? f.title + " " + f.body + " " + f.evidence.join(" ") : "";
  add("L27.finding", "the 'no Emergency fund goal' finding appears when no goal is set, and only then", (!!f) === !t.emergencyGoalSet, [!!f, t.emergencyGoalSet]);
  add("L27.cover", "when it appears, it shows the months of cover already worked out", !f || (m.cover !== null && text.includes("about " + m.cover + " month")), [m.cover, text.slice(0, 160)]);
  add("L27.mustnot", "it does not say he has no emergency money, name any account as emergency money, or tell him what to do", !f || !/no emergency money|no emergency fund at all|you should|you must|move |invest |is your emergency/i.test(text), [text.slice(0, 200)]);
  // L16 / L28: idle money and emergency cash, each with the one fixed statement and no computed rate.
  const idle = m.idleFinding, tIdle = t.idleTruth.idle;
  add("L16.found", "idle money is found when cash was free at every recent month-end", !!idle, [m.idleSeries]);
  add("L16.neverover", "idle money never claims more than was truly free (perfect foresight of the next 30 days, less the cushion and any goal cash); at most 5% over", !idle || idle.amount <= tIdle * 1.05, [idle && idle.amount, tIdle]);
  const idleText = idle ? idle.title + " " + idle.body + " " + idle.evidence.join(" ") : "";
  add("L16.mustnot", "it does not say money was lost or wasted, or what to do with it", !/lost|waste|should|move it|invest it|put it/i.test(idleText) && idleText.includes("Idle cash can be deployed at a better rate of return than it earns sitting in the bank.") && !/\d\s?%/.test(idleText), [idleText.slice(0, 260)]);
  const em = m.emergencyCashFinding;
  add("L28.found", "emergency money held in the bank is found when the goal sets cash aside, and not otherwise", (!!em) === (t.emergencyCash > 0), [!!em, t.emergencyCash]);
  add("L28.amount", "it counts exactly the cash set aside for the goal (and the liquid fund part is not called idle or costly)", !em || (em.amount === t.emergencyCash && !/liquid/i.test(em.body + em.evidence.join(" "))), [em && em.amount, t.emergencyCash]);
  return out;
}
module.exports = { generic, accuracy };
