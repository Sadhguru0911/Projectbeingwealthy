# Learner cards: definitions and results (draft 3, 18 Oct 2026, for the user to edit)

Status: wording. Since 0.9.13.12 each of the eight learners also gives an explicit result in code (section 6); the card layout and wording on screen are not built. Backlog 310 (Act layout), 318 (progress line and monthly record), 320 (learner cards).
Covers the eight learners that exist today. Learners still to be written are listed at the end.

## 1. How a learner appears in Act
In an opened lane each learner is one row: its name and its status. Flagged first, then needs more data, then in place. A one-sentence comparison with last month is shown (replaces the arrow, 21 Oct). Tapping a row opens its card (with a cross to close it). Several cards can be open at once.

```
Everyday spending against your usual               Flagged  ▼ better
+----------------------------------------------------------------+
| Everyday spending against your usual                        x  |
| What this checks: ...definition...                             |
| Result: ...one or two plain sentences with the numbers...      |
| Since last month: ...                                          |
| Explain v     (the math, step by step, with your own numbers)  |
+----------------------------------------------------------------+
```

## 2. Wording rules (every definition and result follows them)
1. Plain words. A word like median or standard deviation appears only inside Explain, and is explained there in one line.
2. Facts and numbers only. No advice, no praise, no "lost", "wasted" or "should".
3. Every number in a result says what it is ("a usual month of Rs 89,000"), not just the figure.
4. The same three statuses everywhere: **In place**, **Flagged**, **Needs more data** (decided 18 Oct). "Needs more data" covers a missing goal or setting as well as missing months, and the card says exactly what is missing.
5. Nothing is judged against an outside benchmark. "Usual" always means the person's own earlier months or the person's own choice.
6. Explain is shown also when a learner is in place, so the person can see why it passed.

## 3. The month-on-month comparison (arrow replaced by words, 21 Oct)
**Decided 21 Oct (the user): words, not an arrow or a dot.** The status (Flagged, In place, Needs more data, Doesn't apply) already says where a learner stands, so how it compares with last month is one plain sentence under the status. Size learners (L40, L41, L42, L16): "Better than last month: 25%, now 15%", "Worse than last month: 2%, now 8%", "About the same as last month" (the change is inside that measure's own usual month-to-month swing), or "No comparison with last month yet" (no reading last month, Needs more data, and the quiet months after an L40 restart). A flagged learner can be better and an In place one worse; In place rows keep the sentence so a reading moving towards a flag is visible. Event and yes/no learners (L27, L28, L44, L45): a sentence only when the status changes, for example "Was Flagged last month, now In place". Wherever "arrow" appears elsewhere in this document it now means this comparison sentence. Not built.

Earlier text, overtaken by the note above:
- Each learner names one **measure** and which direction is better.
- The measure is worked out as of last month-end and as of the latest month-end, from the data known up to each date (backlog 318 replays past months).
- The arrow shows only when the change is larger than that measure's own usual month-to-month swing; otherwise the card says "about the same". With too few months to know the swing, the plain change is shown and marked early.
- Colour shows better or worse.
- Learners with a size that moves (L40, L41, L42, L16) use the arrow as above. Learners about an event or a yes/no fact (L27, L28, L44, L45) show an arrow only when their status changes since last month: flagged to in place is better, in place to flagged is worse. (Confirmed 18 Oct.)

## 4. The learners

### L40. Everyday spending against your usual (lane: Threatening)
**What this checks.** Whether what you spend on everyday things is higher than it normally is for you. Everyday spending is everything except recurring commitments such as rent, EMIs, fees and premiums, because those do not creep up month to month.

| Status | Sentence |
|---|---|
| Flagged (above range) | In each of the last 3 months you spent more than your usual range: about Rs {late} a month, against a usual Rs {usual} (up {pct}%). {Where: The largest rise is in {group}: typically Rs {before} a month before, Rs {now} in the latest 3.} |
| Flagged (steady climb) | Your everyday spending has been climbing steadily, by about Rs {perMonth} a month over the last 6 months. |
| In place | Your everyday spending is within its usual range: about Rs {late} a month in the latest 3 months, against a usual Rs {usual}. |
| Needs more data | Needs {n} more complete months. It compares your latest 3 months with at least 6 earlier months, and you have {m}. |

**Measure and direction.** Latest 3 months' typical spending as a percentage above your usual month. Lower is better.
**Explain.**
1. Everyday spending for each complete month (listed).
2. Months set aside as one-offs when working out your usual month (listed), because one very large month would distort it.
3. Your usual month = the middle value of the earlier months (up to 12 of them): Rs {usual}.
4. Your usual range = the usual month plus 2 times the typical month-to-month swing (worked out so that a single odd month does not stretch it): Rs {limit}.
5. Each of the latest 3 months is compared with that limit.
6. The rise must also be at least 10% over the usual month, so a tiny rise is not reported.
7. From 12 months of data, a second test looks for a steady climb (a rank test, one-sided, at the 5% level) and measures the climb over the last 6 months.

**Needs.** 9 complete months for the first test (6 earlier plus 3 latest), 12 for the climb test, and at least 5 earlier months left after one-offs are set aside.
**Settings (confirmed 17 Oct).** 2 swings, 10% minimum rise, 3.5 for a one-off, 5% level, 12 months for the climb test, 6-month window.

### L41. Months of cover over time (lane: Threatening)
**What this checks.** Whether the number of months your cash and emergency money would cover your recurring commitments has been falling steadily.

| Status | Sentence |
|---|---|
| Flagged | Your cash and emergency money covered about {from} months of your recurring commitments at {month} and about {to} now. It has fallen steadily. |
| In place | Your cash and emergency money cover about {to} months of your recurring commitments. It has not been falling steadily ({from} months at {month}). |
| Needs more data | Needs {n} more month-ends with your cash known. It looks at the last 6 month-ends and you have {m}. |

**Measure and direction.** Months of cover. Higher is better.
**Explain.** Months of cover at each month-end (listed): cash that counts, divided by the monthly share of every recurring commitment (a quarterly bill counts a third each month). Then the steady-fall test (a rank test, one-sided, 5% level) on the last 6 month-ends.
**Needs.** 6 month-ends with cover known.

### L42. Largest holding's share (lane: Threatening)
**What this checks.** Whether one holding is becoming a bigger and bigger share of your investments.

| Status | Sentence |
|---|---|
| Flagged | {name} is now about {to}% of your portfolio, up from about {from}% at {month}. It has risen steadily. |
| In place | {name} is about {to}% of your portfolio. Its share has not been rising steadily ({from}% at {month}). |
| Needs more data | Needs holdings recorded at {n} more month-ends. It looks at the last 6 and you have {m}. |

**Measure and direction.** The largest holding's share of the portfolio. Lower or steady is better.
**Explain.** The largest holding and its share at each month-end (listed), taken from your latest holding statement on or before each date. Then the steady-rise test (rank test, one-sided, 5% level).
**Needs.** 6 month-ends with holdings recorded.

### L44. New or ended recurring payments and income (lane: Threatening; the income part moves to Building once split)
**What this checks.** Whether a regular payment or a regular income has newly started, or has stopped appearing.

| Status | Sentence |
|---|---|
| Flagged | Lines such as: New payment: {name}, Rs {amount} {frequency}, first seen {month}. / Payment not seen since {month}: {name}, ... / New income: ... / Income not seen since {month}: ... |
| In place | No recurring payment or income has started or stopped in the last 3 months. |
| Needs more data | Needs {n} more months of history before new can be told from old. It needs at least 6 months and you have {m}. (Decided 18 Oct: 6 months.) |

**Measure and direction.** None; it reports events. A comparison sentence is shown only when its status changes since last month.
**Explain.** A payment counts as new when it has been seen at least twice, was first seen in the last 3 months and was not there at the start of your history (one cycle of it would have shown by then). It counts as ended when two of its own cycles have passed without it. Each is listed with its dates and amounts.
**Needs.** 6 months of history (decided 18 Oct). Today the code has no minimum, so this will make the card wait for short histories.

### L45. Fixed payments that went up (lane: Threatening)
**What this checks.** Whether a payment that used to be exactly the same each time has stepped up to a higher amount.

| Status | Sentence |
|---|---|
| Flagged | {name} went from Rs {from} to Rs {to} ({pct}% more, about Rs {yearly} more a year). |
| In place | None of your fixed payments has gone up. |
| Needs more data | Needs a payment seen at least 3 times (one before the rise and 2 at the new amount). None has that yet. |

**Measure and direction.** Extra amount a year from payments that went up. A comparison sentence is shown only when its status changes since last month.
**Explain.** For each fixed payment: every amount paid, the amount before and after, and the extra yearly cost (a quarterly payment counts four times a year). A step up is called only when the new amount has been paid at least twice.
**Needs.** 3 payments of one commitment.

### L16. Idle cash (lane: Threatening)
**What this checks.** Whether part of your bank cash has been free to use at every recent month-end: above your cushion and above the money set aside for planned spends, and still above that for the next 30 days.

| Status | Sentence |
|---|---|
| Flagged | At least Rs {amount} of your bank cash was free to use at every one of the last {n} month-ends. Idle cash can be deployed at a better rate of return than it earns sitting in the bank. (+ a line when the next 30 days differ.) |
| In place | No cash stayed free at every month-end. The least free at a month-end was Rs {least}. |
| Needs more data | Needs {n} more month-ends with your bank balances known. It looks at the last 6 and you have {m}. |

**Measure and direction.** The amount free at every month-end (the smallest of the last 6). Lower is better. The app works out no interest rate or return; the sentence is a fixed statement.
**Explain.** For each month-end: cash that day; the lowest balance in the next 30 days (and the date); less your cushion; = free. A month-end where a balance is unknown is left out.
**Needs.** 6 month-ends with cash known, and your cushion set.

### L27. Emergency fund goal (lane: Protecting)
**What this checks.** Whether you have an Emergency fund goal. Only holdings assigned to that goal count as emergency money.

| Status | Sentence |
|---|---|
| Flagged | No Emergency fund goal is set, so no emergency money is counted yet. Your bank cash alone covers about {months} months of your recurring commitments. |
| In place | An Emergency fund goal is set ({name}, target Rs {target}). |
| Needs more data | Needs at least 1 month of your data. |

**Measure and direction.** Whether the goal exists. A comparison sentence is shown only when its status changes (goal set: better); the card says since when.
**Explain.** Your goals (listed) and how many are of type Emergency fund; the months of cover with its cash and recurring commitments.
**Needs.** 1 month of data.

### L28. Emergency money held in the bank (lane: Protecting)
**What this checks.** Whether any of your Emergency fund goal is held as cash in the bank rather than in an investment.

| Status | Sentence |
|---|---|
| Flagged | Rs {amount} of your Emergency fund goal is held in bank cash. Idle cash can be deployed at a better rate of return than it earns sitting in the bank. |
| In place | None of your Emergency fund goal is held as bank cash. |
| Needs more data | Needs an Emergency fund goal first (see "Emergency fund goal"). |

**Measure and direction.** Bank cash set aside for the goal. A comparison sentence is shown only when the status changes, for example to in place when none is held as bank cash (decided 18 Oct).
**Explain.** The goal, the bank cash you set aside for it (capped at the cash you hold), and the holdings assigned to it.
**Needs.** An Emergency fund goal.

## 5. Choices
Decided 18 Oct: status words In place / Flagged / Needs more data in every lane; L44 needs 6 months of history; L28 shows a comparison sentence when it moves to in place.
Confirmed 18 Oct: event and yes/no learners (L27, L28, L44, L45) show a comparison sentence only when their status changes.
Decided 18 Oct: L16 (idle cash) waits for 6 month-ends with cash known (the code still gives a result from the first; to change when built).
Decided 18 Oct: a fourth status, **Doesn't apply**, for a check that has nothing to look at for this person (for example no holdings at all). Where a check depends on something the person can still supply or that time will supply (a goal, more months, a repeating payment seen 3 times), it stays **Needs more data**. Proposed split, awaiting the user's confirmation: L42 with no holdings = Doesn't apply, with some but under 6 month-ends = Needs more data; L45 with no repeating payments at all = Doesn't apply, with some seen under 3 times = Needs more data; L28 with no Emergency fund goal = Needs more data (it depends on L27's goal). Doesn't apply is left out of the overall verdict, but is counted nowhere as in place.

## 6. What each learner now returns (built 0.9.13.12)
Every learner has an assess function that returns one result: status (flagged, in place or needs more data), the finding Home shows today (only when flagged), the measure with its better direction (none for L27, L44), the working lines (given in all three statuses) and, when it needs data, one sentence saying exactly what is missing. The find function is unchanged for callers and returns the finding from that result.
Measures: L40 percent above the usual month (lower is better); L41 months of cover now (higher); L42 largest holding's share now (lower); L45 extra yearly cost (lower); L16 smallest free amount (lower); L28 bank cash set aside (lower). L27 and L44 have none; L45 and L28 also follow the status-change comparison sentence rule.
One behaviour change: L44 now waits for 6 months of history (decided 18 Oct). Nothing else on Home changed.

## 7. Learners still to be written
Building lane: savings rate over months (L12), share of income invested (L13), net worth growth from saving against markets (L04), investing every month, a goal's contribution on target, months of cover above the cushion you chose.
Group B: income streams and stability (L10, L11), debt cost (L15), small recurring payments (L17), spending after a raise (L18).
Group C: cover for uneven income (L22), debt payments against income (L25), life and health cover against dependants (L23). L26 stays a gap until card statements are read.
Per-group version of L40 (one row per spending group).
Decided 21 Oct (L40 restart): quiet months after a restart show Needs more data with a "new usual month set" sentence; no comparison sentence in those months ("No comparison with last month yet"); workings list all data used, including old and new usual month. Restart only follows a 6-month sustained rise, not a calendar. Detail in LEARNER_LAYER.md section 16. Not built.
