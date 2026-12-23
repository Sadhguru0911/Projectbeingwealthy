# Every learner and how much data it needs (18 Oct 2026)

Purpose: so the minimum data of each learner can be decided together and made consistent.
Source: the catalogue in LEARNER_LAYER.md (status) and the code as it stands in 0.9.13.11 plus the unreleased step 2 (what each limit actually is).
"Set" says who set the limit: **user** (the user decided it), **proposal** (I proposed it and it has not been confirmed), **none** (the code has no minimum).

## 1. The four kinds of need
| Kind | What it needs | Why |
|---|---|---|
| Usual month | 6 complete months (a middle value needs enough months to mean something) | L13, L22, L25; L10, L11 and L40 need 9 |
| Trend | 6 points (month-ends) | The steady-trend test (Mann-Kendall) cannot run on fewer. 6 is my proposal (MIN_TREND_POINTS), not confirmed. L41, L42 |
| Event | A few occurrences of the thing itself | A repeat payment needs to be seen 2 or 3 times. L17, L18, L45 |
| State | One fact | A goal exists, a policy exists, a loan exists. L27, L28, L23, L15 |

## 2. Built learners (these give a result in Act)
| ID | Learner | Lane | Needs | Set |
|---|---|---|---|---|
| L40 | Everyday spending above your usual | Threatening | 9 complete months (latest 3 plus 6 earlier). At least 5 earlier months left after one-offs. The steady-climb test starts at 12 months. | user (6, 3, 12 confirmed); 5 left after one-offs is a proposal |
| L41 | Months of cover falling | Threatening | 6 month-ends with cash known | proposal |
| L42 | Largest holding's share rising | Threatening | 6 month-ends with holdings recorded | proposal (the user questions it) |
| L44 | New or ended recurring payments and income | Threatening (income part to Building later) | 6 months of history | user (18 Oct). Before this the code had no minimum. |
| L45 | Fixed payments that went up | Threatening | One payment seen 3 times (one before the rise, 2 at the new amount) | proposal |
| L16 | Idle cash | Threatening | Decided 6 month-ends with cash known. The code still gives a result from the first one (IDLE_MIN_MONTH_ENDS = 1). | user (18 Oct); code change not made |
| L27 | Emergency fund goal | Protecting | 1 month of data | none beyond "the person has data" |
| L28 | Emergency money held in the bank | Protecting | An Emergency fund goal | n/a (depends on L27) |

## 3. Built, not yet a learner result (shown elsewhere in the app)
| ID | Learner | Needs, as the code stands |
|---|---|---|
| L01 | Net worth and what it is made of | No month minimum. Shows what is held (accounts, holdings, other investments, loans). |
| L03 | Largest holding | One holdings statement. By asset class: not possible yet (the class of each fund is not held). |
| L12 | Savings are holding up | One month with income or spending. A comparison with the month before needs two. The learner (savings stable or increasing, with a zero floor) needs 9 complete months, 6 earlier plus the latest 3 (decided 21 Oct). |
| L20 | Essential monthly spend | No month minimum. Uses the recurring commitments the app has found. |
| L21 | Months of cover | Bank cash known and recurring commitments found. No month minimum. |
| L24 | Premiums paid with no policy saved | No minimum set. Looks for premium payments with no policy held. |
| L30, L32 | Goal funding gap, contribution against need | A goal with holdings assigned, and statements at 2 different dates for those holdings. With fewer the app shows "Insufficient data". |
| L31 | Long-term outlook | Age, spending, assets above zero, and a planning age later than today. No month minimum. |

## 4. Written, waiting to be wired (in standing.js; limits are set in code)
| ID | Learner | Needs | Set |
|---|---|---|---|
| L10, L11 | Where income comes from, and how steady it is | 9 complete months (6 earlier plus the latest 3); a recurring monthly stream is needed, else Doesn't apply | decided 21 Oct by the user (limits set by us); see LEARNER_LAYER.md 15.3 |
| L13 | Share of income invested | 6 complete months with income; invested in a typical month above zero | proposal |
| L15 | What loans cost | One loan schedule with a period up to today | none |
| L17 | Small recurring payments that add up | 3 recurring expenses, of which 2 are small and marked flexible | proposal |
| L18 | Spending after a raise | A monthly income that stepped up (all earlier payments the same, the new amount paid at least twice), 3 complete months before it and 3 since | proposal (MIN_AROUND) |
| L22 | Leanest month against essential spending | 6 complete months; income in the leanest month below essential spend | proposal |
| L23 | Cover the policies state | One policy with a sum insured. Dependants are optional. | none |
| L25 | Loan payments against income | 6 complete months with income; loan payments in a typical month above zero | proposal |

## 5. Not built
| ID | Learner | Status | What it will need (not set) |
|---|---|---|---|
| L02 | Liquid against locked share | Held | Lock kinds exist; the share is not worked out. |
| L04 | Net worth growth: saving against markets | Derivable | Net worth history and contributions, over months. |
| L05 | Assets outside the app | Gap | Asked; hints from a home-loan EMI, rent received, gold purchases. |
| L14 | Investment returns | Withdrawn 16 Oct | The app computes no return. |
| L26 | Card balance carried | Gap | Minimum due, interest charged and limit from the card statement. |
| L33 | Money set aside per goal | Held | The person's answers. |
| L34 | Whether the retirement age is realistic | Derivable | L31 plus confirmed ages. |
| L43 | Yearly bills not provided for | Covered by the cash-low alert | No separate learner. |
| New | Investing every month, goal contribution on target, cover above the chosen cushion, per-group L40 | To write | Not set. |

## 6. Findings from reading the code (not data needs, but they affect the learners)
- **A fixed 90% in goal funding (L30/L32):** a goal is "On Track" when its actual monthly funding is at least 90% of the required amount. That is an arbitrary threshold of the kind we agreed to name and confirm.
- **Assumed rates in the long-term outlook (L31):** it runs on assumed growth, inflation and income growth. That sits against the rule that the app computes no return. Not touched; for you to decide.
- **No "doesn't apply" yet:** a person with no holdings would see L42 as "Needs more data" for ever. Decided 18 Oct to add a fourth status; the split is awaiting confirmation (LEARNER_CARDS.md section 5).

## 7. Questions to decide together
1. Is 6 points the right minimum for the trend learners (L41, L42)? Lower is possible but a trend from fewer points is weaker.
2. Should L42 need 6 holdings statements, or show the share from the first and flag only once a trend is possible?
3. One rule for the "usual month" learners: 6 complete months everywhere (L11, L13, L22, L25 already), and L40 at 9 because it needs the latest 3 plus 6 earlier. Confirm?
4. Event learners: 2 or 3 occurrences (L45 needs 3, L18 needs 2 at the new level). Make the same?
5. Should any learner with no limit set (L15, L23, L24, L01, L20, L21) get one, or are single facts enough?
