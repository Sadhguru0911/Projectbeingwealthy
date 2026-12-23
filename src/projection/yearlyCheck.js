// Backlog #216: the yearly check for occasional spend. Once a stream that happens only some months has a full year behind it,
// the person is asked once: was that a normal year? Pure functions - no React, no storage.

const DAY = 86400000;
const plusDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * DAY).toISOString().slice(0, 10);

/** Streams that need the question now, biggest year first. No size cut-off: the Home queue shows one at a time.
 *  Asked when: the stream has a full year (stream.yearly), spending (not income), and either no answer yet, or an old answer a
 *  full year old. Not asked while paused ("later" until a date) or after "never". */
export function yearlyQuestions(streams, answers, inflationPct, today) {
  const out = [];
  Object.entries(streams || {}).forEach(([key, s]) => {
    if (!s || !s.yearly || s.category !== "Expense" || !(s.yearly.total > 0)) return;
    const a = (answers || {})[key];
    if (a) {
      if (a.kind === "never") return;
      if (a.kind === "later" && a.until && today && a.until > today) return;
      if (a.kind !== "later" && !(a.answeredAt && today && plusDays(a.answeredAt, 365) <= today)) return;
    }
    const top = [...s.yearly.months].filter((m) => m.amount > 0).sort((x, y) => y.amount - x.amount);
    out.push({ key, name: s.subCategory2 || key, total: s.yearly.total, months: s.yearly.months, spendMonths: top, inflationPct });
  });
  return out.sort((x, y) => y.total - x.total);
}

/** The stored answer for a card choice. */
export function buildYearlyAnswer(choice, opts, today, total) {
  const base = { answeredAt: today, answeredTotal: total };
  if (choice === "normal") return { kind: "normal", inflationPct: Number(opts.inflationPct) || 0, ...base };
  if (choice === "own") return { kind: "own", yearly: Math.max(0, Number(opts.yearly) || 0), ...base };
  if (choice === "exclude") return { kind: "exclude", excludeMonths: opts.excludeMonths || [], inflationPct: Number(opts.inflationPct) || 0, ...base };
  if (choice === "later") return { kind: "later", until: plusDays(today, 30) };
  return { kind: "never" };
}
