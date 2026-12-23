# Learner layer: what the app should learn, and why (draft 5, 19 Oct 2026)

Status: design, with what is built marked. Nothing here is built unless the table says Built. Companion to PROFILE_MODEL.md (where confirmed facts about the person are kept) and to the Intelligence Engine documents (Discussion and Architecture, V1 Concrete Proposal, CFO Insights and Prompts).

**Draft 5 (19 Oct 2026) adds:** a Lane column and a Data needed column to every catalogue table in section 5 (so the months of data each learner needs, and who set that limit, can be read in one place); sections 13 to 17 (the Act design conclusions, the data needs decided, proposed and open, the definitions and math of each learner, the L40 baseline restart, and a change history). Sections 1 to 12 keep their numbers so existing references hold. Where an older paragraph has been overtaken, it carries a dated note and is not deleted.

## 1. Objective
The app guides the person to their goals and to building sustainable wealth. A learner earns its place only if what it finds points at that. A metric that is merely interesting is left out.

## 2. Principles (from the project documents and decisions)
1. Findings first. A learner finds what the data says about the person's money. A finding can answer a profile question, become an insight, or raise a question. The profile questions are one consumer, not the purpose.
2. Observe, compare, detect, understand, remember, ask, learn. Derive on demand from the history already held; store only conclusions and what the person confirmed. Do not snapshot the money.
3. The financial engine is the source of truth for numbers; insights explain and never invent. A changed number is not an insight by itself.
4. One sighting is never a pattern (backlog #46). Every finding shows its evidence, which is the working behind it (the math). The person reads it and closes the card; a finding is not something the person confirms. If the person disagrees with a finding, that needs a feedback loop of its own, separate from the card (backlog 329, not designed). *Dismissing a finding is parked (19 Oct, the user): the learners now run monthly and are re-judged each month, so there is no case yet for letting the person dismiss one. A dismissal is therefore not stored and nothing is "not raised again". To revisit if findings prove repetitive.*
5. Nothing unconfirmed is used for risk, insurance or tax (PROFILE_QUESTIONS v4, and the rule for imported people).
6. No arbitrary thresholds, and no hidden ones. (Reworded 19 Oct.)
   - **Is it unusual?** Judged against the person's own history and the spread of their own amounts (the engine measures it as median absolute deviation), never against an outside benchmark.
   - **Some fixed numbers cannot be avoided.** Examples: how many months a learner needs, how large a rise is worth reporting (10%), how sure a trend must be (the 5% level), how far above the usual range counts as unusual (2 standard deviations). We set these in the code. The person using the app does not choose them and cannot change them.
   - **So each one is kept honest:** it is a named constant in one place, marked as decided by the user (the project owner) or as a proposal (section 14), and the learner's working states the number it used. How well each setting performs is to be reviewed on evidence over time (backlog 327).
   - **Assumed rates are not used** (principle 10). Two older cases predate this rule and are open: the forecast's yearly price rise, which today asks the person (backlog 326, parked), and the long-term outlook's assumed growth and inflation (section 14).
   - *Replaces the earlier wording, which said an unavoidable assumption is "a named setting shown to the person, as the yearly check does". That was true only of the yearly price rise and implied the person could change the learner settings, which they cannot.*
7. Wording is simple, factual and not suggestive.
8. Learners derive; deciding what to show first (priority, "hard gates") belongs to the surfacing layer (homeTrafficControl), designed separately.
9. (Added 19 Oct.) Every learner gives an explicit result: flagged, in place, needs more data, or (decided 18 Oct, not yet in code) doesn't apply. "Found nothing" and "not enough data" are never the same thing, and the working (the math) is available in every case, not only when a learner fires.
10. (Added 19 Oct.) The app computes no interest rate and no investment return, and assumes none (decided 16 Oct; L14 withdrawn). Cards about idle or emergency cash carry one fixed statement instead.
11. (Added 19 Oct.) Every limit on months of data is a named constant, marked as decided by the user or proposed (section 14), so it changes in one place.

## 3. Admission test for a learner
1. Which part of the journey in section 4 does it serve, and what decision does it change?
2. Who consumes it (Home, Ask, profile, Protection, goals)? A learner with no consumer is not built.
3. Can it be derived from what the app holds? If not it is a gap: a question, or a document type to read.
4. Can it show its evidence, meaning the working behind the result? The person reads it and closes the card; nothing is confirmed. (Dismissal is parked and disagreement is a separate feedback loop; see principle 4.)
5. Does another entry already produce it? Shared metrics are built once.

## 4. The spine: the journey the metrics point to
A. Where you stand. B. What builds wealth. C. What protects it. D. Whether you will get there. E. What threatens it. F. Circumstances (who depends on you, how your income comes in): proposals the person confirms.

Status key: **Built** (computed in the app today), **Held** (the data is held, no finding yet), **Derivable** (a new learner on data held), **Gap** (needs a document or a question).

Lane key (Act screen, section 13): **A** Building wealth, **B** Threatening it, **C** Protecting it. Lanes are separate from the spine groups above. "A (proposed)" is the lane suggested for a learner to be written; "not decided" means no lane has been chosen; "-" means the item is not an Act learner (a number shown elsewhere, or not a finding).
Data key: the **Data needed** column says what the learner needs before it can give a result, and in brackets who set the limit: **user** (decided by the user), **proposal** (proposed, not confirmed) or **none** (the code sets no minimum). Section 14 has the detail and the open questions.

## 5. The catalogue

### A. Where you stand
| ID | Learns | Why | Status | Lane | Data needed (set by) | Notes |
|---|---|---|---|---|---|---|
| L01 | Net worth and what it is made of | Baseline for every goal | Built | - | No month minimum; shows what is held (none) | `computeNetWorthSummary` |
| L02 | Liquid against locked share | What can be used now, what cannot | Held | - | Not computed yet | lock kinds (P20, P21) exist; the share is not computed |
| L03 | Concentration (largest holding, by asset class) | Risk to the corpus | Built / Derivable | - | One holdings statement; by asset class not possible yet | largest holding built (P34); by asset class needs the class per fund |
| L04 | Net worth growth: from saving against from markets | Shows whether wealth is being built by behaviour | Derivable | A (proposed) | Net worth history and contributions over months; no minimum set (none) | net worth history and contributions are held |
| L05 | Assets outside the app (property, gold, PF) | Complete net worth and goal maths | Gap | - | A document or an answer | asked (P24); hints from a home-loan EMI, rent received, gold purchases; PF needs the EPF passbook |

### B. What builds wealth (Lane A, Building wealth)
Updated 21 Oct: each row's Notes end with the latest definition, math, decisions and open questions. Full math for the built learners is in section 15.1; written ones in 15.2; income and savings in 15.3.
| ID | Learns | Why | Status | Lane | Data needed (set by) | Notes |
|---|---|---|---|---|---|---|
| L10 | Income streams and type | Trust in the forecast; income-based planning | Held | A (decided 21 Oct) | Needs at least one recurring monthly income stream, else Doesn't apply (non-recurring income is not flagged). Judged with L11 on 9 complete months (decided 21 Oct) | streams exist; type proposal for P05 not built **Update 21 Oct.** Definition: the recurring monthly income streams the person has; several streams are added together. Math: see L11 and section 15.3. Decided: non-recurring income is never flagged (irregular income that still builds wealth is fine); with no recurring monthly stream the status is Doesn't apply. Open: what makes a stream count as recurring monthly (how many sightings); whether streams on other cycles (quarterly, yearly) count; the income type for P05 is a proposal and not built. |
| L11 | Income stability | How much cushion and caution the person needs | Derivable | A (decided 21 Oct) | 9 complete months: 6 earlier plus the latest 3 (decided 21 Oct; replaces the earlier proposal of 6 months and one month below typical). Recurring monthly stream needed, else Doesn't apply | spread of the person's own monthly income, not a fixed percentage **Update 21 Oct (replaces the earlier rule in 15.2).** Definition: whether income from recurring monthly streams is holding at its usual level. Math: typical = the middle value of monthly income from those streams over the 6 earlier complete months; test = the middle value of the latest 3 months (9 complete months in all). In place: the latest 3 are not 10% or more below typical (a rise counts as in place). Flagged: 10% or more below. Needs more data: under 9 months. Doesn't apply: no recurring monthly stream. Comparison sentence follows the latest-3-month income (higher is better). Runs every month on a rolling window; the flag clears by itself after about 4 months of a lasting 20% fall because the 6-month window moves on. Open: the 10% limit is a proposal for income; the written code in standing.js still uses the lowest month against typical and 6 months, so it must be changed to this rule when wired. |
| L12 | Savings are holding up (was: Savings rate) | The main driver of wealth | Dashboard and Ask show the savings rate (built); the learner is not built | A (decided 21 Oct) | 9 complete months: 6 earlier plus the latest 3 (decided 21 Oct, same as income). The savings rate itself needs 1 month; no limit is set for that | Savings rate = (income less spending) / income. In place when the latest 3 months' middle value is not 10% or more below the earlier 6 months' typical, and is above zero. Flagged when 10% or more below, or below zero. Details in 15.3 **Update 21 Oct.** Definition: savings are stable or increasing against the person's own earlier months (not the rate itself). Math: savings rate = (income less spending) / income per month, spending as in 15.2 (Expense category plus loan interest; investing and loan principal are not spending); typical = middle of the 6 earlier months; test = middle of the latest 3. Floor: below zero in the latest 3 months is Flagged whatever typical is, with a plain below-zero message (15.3). Open: confirm that 10% below means 10% of the rate itself (20% falls to 18%). |
| L13 | Share of income invested | Whether saving becomes wealth | Derivable | A (proposed) | 6 complete months with income; typical invested above zero (proposal) | SIP and investment commitments against income **Update 21 Oct.** Definition and math (15.2): the middle value of net invested per month (investment debits less credits) divided by the middle value of monthly income over complete months with income; stated only when both are above zero. Open: no In place or Flagged rule and no measure for the comparison sentence are defined yet (savings-rate style test is a candidate, not decided); whether the months rule is 6 or 9 like income and savings (LEARNER_DATA_NEEDS question 3); what counts as invested (SIPs and investment debits). |
| L14 | Investment returns | Whether the money is working | **Withdrawn 16 Oct (0.9.13.8)** | - | Withdrawn | decided by the user: the app computes no investment return and no bank rate. The first version (0.9.13.4) gave 216.9% on the user's data (an account's first snapshot counted its whole lifetime gain in one month) and 24.6% for the bank (Edelweiss and gold bond payments counted as bank interest). `rates.js` was removed. |
| L15 | Debt drag: interest paid, weighted rate | What debt costs against what investing earns | Derivable | not decided | One loan schedule with a period up to today (none) | loan schedules held; card interest is a Gap **Update 21 Oct.** Math (15.2): per loan schedule, the interest paid over the last 12 periods, and the rate = the latest period's interest times 12 divided by the opening balance (closing balance plus principal). The investment return the code can print beside it must be dropped when wired (the app computes no return). Open: lane; what would make it Flagged (nothing defined, today it is a fact); card interest is a Gap; no limit set. |
| L16 | Cash sitting idle | Cash earning less than needed | **Built 16 Oct (0.9.13.4); rates removed and working added 0.9.13.8** | B | 6 month-ends with cash known (user, 18 Oct). The code still gives a result from the first month-end until this is changed | Home card. Deployable cash (#206) held at every month-end; the card lists the working for each month-end (cash, lowest balance in the next 30 days, cushion) and carries one plain statement that idle cash can be deployed at a better rate of return than it earns in the bank. No rate is worked out. When today's next 30 days differ (below the cushion), the card says so, and names any payment counted but not yet confirmed. Month-ends where cash is unknown (an account with no balance yet) are left out (0.9.13.7). Explicit result since 0.9.13.12 (flagged, in place, needs more data). Measure: the smallest amount free at a month-end; lower is better. See section 15. **Update 21 Oct.** Definition: part of the bank cash was free to use at every one of the last 6 month-ends. Math: free at a month-end = cash, less the lowest balance in the next 30 days, less the cushion; idle = the smallest free amount over the month-ends (month-ends with cash unknown are left out). Flagged when that is above zero, In place when it is zero. Measure: that amount, lower is better. Decided 18 Oct: 6 month-ends needed; code still gives a result from the first (IDLE_MIN_MONTH_ENDS = 1), build pending. Open: how many of the 6 month-ends must have cash known when some are left out; whether no bank cash at all is Doesn't apply. |
| L17 | Small recurring payments that add up | Money leaving unnoticed | Derivable | not decided | 3 recurring expenses, of which 2 are small and marked flexible (proposal) | recurring commitments small against the person's own spend; the merchant library marks subscriptions **Update 21 Oct.** Math (15.2): recurring expenses whose monthly share is below the middle of all recurring expenses and that are marked flexible; stated when at least 2; shown with the monthly and yearly total. Open: lane; the limit (3 recurring expenses, 2 small) is a proposal; no In place or Flagged rule yet; event-learner sightings (LEARNER_DATA_NEEDS question 4). |
| L18 | Spending that follows a raise | Whether a raise became savings or spending | Derivable | not decided | A monthly income that stepped up (paid at least twice at the new amount), with 3 complete months before and 3 since (proposal) | needs a step change in income, then discretionary spend before and after; needs enough history **Update 21 Oct.** Math (15.2): an income stream whose earlier payments were all the same and whose new amount was paid at least twice; the middle value of everyday (non-recurring) spending in the complete months before the raise and since; both changes as percents. Open: lane; the 3 months either side and 2 payments are proposals (L45 needs 3 sightings, question 4); no In place or Flagged rule yet; its income side belongs with L10 and L11 streams. |

### C. What protects it (Lane C, Protecting)
Updated 21 Oct: as table B.
| ID | Learns | Why | Status | Lane | Data needed (set by) | Notes |
|---|---|---|---|---|---|---|
| L20 | Essential monthly spend | Base for cover and goals | Built | - | No month minimum; uses the recurring commitments found (none) | `cover.js`: every recurring commitment, spread over its months **Update 21 Oct.** Math (15.2): essential monthly spend = every recurring commitment's monthly share (quarterly a third, half-yearly a sixth, yearly a twelfth), open accounts only, investments (a SIP) and moves between own accounts left out, a card bill counted once. Not a learner with a status; it feeds L21, L22 and L41. Open: none. |
| L21 | Months of cover | Resilience to a shock | Built | not decided | Bank cash known and recurring commitments found; no month minimum (none) | P33 **Update 21 Oct.** Math (15.2): months of cover = cash that counts divided by essential monthly spend, where cash that counts = bank cash plus holdings assigned to the Emergency fund goal. The falling trend is the learner L41 (lane B). Open: lane for the level itself; no limit set. |
| L22 | Cover the person's income needs | More months if income is uneven | Derivable | not decided | 6 complete months; leanest month below essential spend (proposal) | from L11 and the person's own cushion choice (P15) **Update 21 Oct.** Math (15.2): gap = essential monthly spend less the leanest month's income, when the leanest month is below it; cash and emergency money divided by the gap = months they would last. Open: L11 no longer defines a lowest month (21 Oct rule uses the latest 3 against typical), so where the leanest month comes from needs deciding; 6 months is a proposal; lane. |
| L23 | Life and health cover against dependants and income | Whether the family is protected | Held | not decided | One policy with a sum insured; dependants optional (none) | policies held; needs confirmed dependants (P04) and income; no outside benchmark **Update 21 Oct.** Math (15.2): each policy's sum insured; life or term cover divided by yearly income, shown as about N times, with no outside figure for what is enough. Open: needs confirmed dependants (P04); no benchmark by design; lane. |
| L24 | Premiums paid with no policy saved | An unprotected or unknown cover | Built | not decided | No minimum set (none) | missing-object detector (insurance) **Update 21 Oct.** Definition: premiums are paid but no policy is saved (missing-object detector for insurance). Open: lane; no limit set. |
| L25 | Debt payments against income | Room left to save | Derivable | not decided | 6 complete months with income; typical loan payments above zero (proposal) | EMIs and card payments against income **Update 21 Oct.** Math (15.2): the middle value of monthly loan payments (EMIs) divided by the middle value of monthly income. Open: 6 months is a proposal and may need to follow the income rule (9 months); no In place or Flagged rule yet; lane. |
| L26 | Card balance carried, minimum-only payment | Costly debt | Gap | not decided | A card statement document | needs minimum due, interest charged and limit from the card statement (#177) **Update 21 Oct.** Unchanged: a Gap until card statements are read (minimum due, interest charged, limit). |
| L27 | No Emergency fund goal defined | Whether emergency money has a named place | **Built 16 Oct (0.9.13.3)** | C | 1 month of data (none beyond having data) | looks at Goals: no goal of type emergency. Shown with the months of cover already worked out. Replaces the retired per-account emergency question Explicit result since 0.9.13.12. A yes/no learner: no measure; its comparison sentence follows a change of status. See section 15. **Update 21 Oct.** Definition and math (15.1): flagged when no goal of type Emergency fund exists; In place when one does; Needs more data under 1 month of data. Decided 18 Oct: a comparison sentence only when the status changes; the card says since when. Open: none. |
| L28 | Emergency money held in the bank (opportunity cost) | What emergency money earns where it sits | **Built 16 Oct (0.9.13.4); rates removed 0.9.13.8** | C | An Emergency fund goal (depends on L27) | Emergency goal funded from bank cash: states the amount and the same plain statement. No rate is worked out. Explicit result since 0.9.13.12. Measure: bank cash set aside for the goal, lower is better; the comparison sentence also follows a change of status. See section 15. **Update 21 Oct.** Definition and math (15.1): bank cash set aside for the Emergency fund goal (capped at the cash held); Flagged when above zero, In place when none. Decided 18 Oct: with no Emergency fund goal the status is Needs more data (depends on L27), not Doesn't apply, because a goal can still be set; comparison sentence on a status change and when it moves to In place. Open: none. |

### D. Whether you will get there
| ID | Learns | Why | Status | Lane | Data needed (set by) | Notes |
|---|---|---|---|---|---|---|
| L30 | Goal funding gap | The core question | Built | not decided | A goal with holdings assigned, and holding statements at 2 different dates (none) | `computeGoalFundingGaps` |
| L31 | Long-term outlook (corpus against need) | Retirement and long goals | Built | - | Age, spending, assets above zero, a planning age later than today; no month minimum (none) | `projectLongTerm`, uses P01, P02, P03, P06 |
| L32 | Required monthly amount against actual contribution | What to change | Built | A (proposed) | As L30 | goal tracking |
| L33 | Money set aside per goal | Counts the right money to the right goal | Held | - | The person's answers | P23 answers; link by SIP name is Derivable |
| L34 | Whether the retirement age is realistic | Honest planning | Derivable | not decided | L31 plus confirmed ages | from L31 with the person's confirmed ages |

### E. What threatens it (always against the person's own baseline) (Lane B, Threatening)
Updated 21 Oct: as table B. Table B also holds L16, which is lane B.
(The header of this table had four columns while its rows had four or five. Rebuilt 19 Oct with the same text in seven columns; nothing removed.)
| ID | Learns | Why | Status | Lane | Data needed (set by) | Notes |
|---|---|---|---|---|---|---|
| L40 | Everyday spending above its usual range | Savings rate falling | **Redefined and rebuilt 16-17 Oct (0.9.13.10)** | B | 9 complete months (latest 3 plus 6 earlier), at least 5 earlier left after one-offs; the steady-climb test from 12 (user for 6, 3 and 12; proposal for 5) | by the user, not spending against income. Two detectors on the same cleaned data; either fires one card; both need the rise to be at least 10% of the baseline. Baseline = the person's own everyday (non-recurring) spending in the months before the latest 3, growing to 12 earlier months and then rolling; one-offs in it (modified Z above 3.5) are set aside; the latest 3 months are never cleaned. A (level, from 9 months): each of the latest 3 months above median + 2 robust standard deviations (median absolute deviation x 1.4826; fallback 1.2533 x mean absolute deviation). B (steady climb, from 12 months): Mann-Kendall one-sided p below 5% on the cleaned series and Sen's slope over the last 6 months, scaled to 3 months, at least 10% of the baseline. Names the spending group with the largest rise. In practice B needs a climb of about 3.3% a month or more; a slower creep is not caught (accepted by the user, 17 Oct). Replaces the Mann-Kendall income comparison. Explicit result since 0.9.13.12. Measure: the latest 3 months' typical everyday spending as a percent above the usual month; lower is better. Baseline restart after a sustained rise and per-group cards: decided 17 Oct, not built (section 16). Math and wording: section 15. **Update 21 Oct.** Definition and math: 15.1 and section 16. Decided 21 Oct: the restart is not on a calendar (it follows a rise sustained for 6 months; a new card needs a fresh rise of 10% or more above the current usual month); in the quiet months while the new baseline fills the status is Needs more data with a new-usual-month sentence and no comparison sentence; whenever a card fires its working lists the data used (monthly spending, one-offs set aside, baseline months, usual range, old and new usual month). Reads only non-recurring everyday spending, so a recurring fee such as school fees is not seen by L40. Open: per-group cards (the field used is subCategory2, else subCategory, else Other, and must be checked on real data); lumpy occasional spends such as travel and medical are never seen (proposal: a separate yearly-total check, 12 months against the 12 before, 24 months needed); whether L40 should use a 6-month rolling window like the income test (not chosen); the 5 clean earlier months (MIN_CLEAN_BASELINE) is a proposal. |
| L41 | Months of cover falling | Weakening safety | **Built 16 Oct (0.9.13.5)** | B | 6 month-ends with cash known (proposal; the user is reviewing it) | Cover worked out at each of the last 6 month-ends. Explicit result since 0.9.13.12. Measure: months of cover now; higher is better. See section 15. **Update 21 Oct.** Math (15.1): cover = cash that counts divided by essential monthly spend at each of the last 6 month-ends; Flagged when a one-sided rank test (Mann-Kendall) shows a steady fall at the 5% level; measure months of cover now, higher is better. Open: whether 6 points is enough (LEARNER_DATA_NEEDS question 1; proposal MIN_TREND_POINTS). |
| L42 | Concentration rising | Growing risk | **Built 16 Oct (0.9.13.5)** | B | 6 month-ends with holdings recorded (proposal; the user questions it, 18 Oct) | Largest holding's share at each month-end. Explicit result since 0.9.13.12. Measure: that share now; lower is better. Open: whether it should need 6 statements (section 14). **Update 21 Oct.** Math (15.1): the largest holding's share at each of the last 6 month-ends; Flagged when the one-sided rank test shows a steady rise at the 5% level; measure that share, lower is better. Open: whether it should need 6 statements (question 2); proposed, not confirmed: no holdings at all = Doesn't apply, fewer statements than needed = Needs more data. |
| L43 | Yearly and part-yearly bills not provided for | Surprise shortfalls | Covered elsewhere | - | - | Covered by the existing Home card that warns when projected cash runs low (it counts every bill in the forecast); no separate learner built |
| L44 | A new recurring commitment, or one that ended | The base changed | **Built 16 Oct (0.9.13.5)** | B (income side to A once split) | 6 months of history (user, 18 Oct; before that no minimum) | Explicit result since 0.9.13.12. An event learner: no measure; its comparison sentence follows a change of status. Income and payment changes are in one card today; the income side moves to lane A when split (decided 17 Oct). **Update 21 Oct.** Math (15.1): a payment or income is new when seen at least twice, first seen in the last 3 months and not there at the start of the history; ended when two of its own cycles passed without it; 6 months of history now enforced in code (MIN_HISTORY_MONTHS = 6). Event learner: comparison sentence only on a status change. Open: the income side moves to lane A once split (decided 17 Oct, not built); whether income starting or stopping should follow the recurring-monthly-stream rule of L10 and L11. |
| L45 | A commitment's amount stepped up | Fixed costs rising | **Built 16 Oct (0.9.13.5)** | B | One payment seen 3 times: one before a rise and 2 at the new amount (proposal) | Built as a finding. Explicit result since 0.9.13.12. Measure: extra yearly cost of payments that went up, lower is better; the comparison sentence also follows a change of status. **Update 21 Oct.** Math (15.1): flagged when a fixed recurring non-income payment, whose earlier amounts were all the same, has a new amount paid at least twice (3 payments in all); extra yearly cost = (last amount less the one before) x 12 / the step in months (half-yearly steps are 6). A yearly fee that rises (for example school fees, 4,00,000 twice then 4,60,000 twice) is flagged once after the second payment at the new amount, every year, if it is detected as a recurring half-yearly commitment; that detection is not yet checked on real rows. Open: whether an expected yearly rise should be flagged every year (backlog 326, 327, 329); 2 or 3 sightings (question 4); proposed, not confirmed: no repeating payments = Doesn't apply, some seen too few times = Needs more data. |

### F. Circumstances (proposals; the person confirms)
| ID | Proposes | Answers | Status |
|---|---|---|---|
| C01 | How income comes in | P05 | Derivable from L10 |
| C02 | Children, parents, partner | P04 | Hints only (education merchants, regular transfers to one person); never names or ages |
| C03 | Card bill and payment day | P44 | Payment day Derivable; printed dates Gap (#177) |
| C04 | Loan rate and end | P43, P43e | Built |
| C05 | Property exists | P24 | Derivable from a home-loan EMI |
| C06 | Insurance type | P41, P42 | Partly (insurer and yearly amount; type cannot be told from a premium) |
| C07 | When the money is needed | P31 | Derivable from a linked goal's date |
| C08 | Which goal an account serves | P23 | Derivable (SIP name, amount) |

### G. Missing objects (Built)
Credit cards, loans, investment platforms and insurance that payments suggest but the app does not hold (`missingObjects.js`, knowledge store).

## 6. Gaps that need a document, not a smarter learner
| Document | Unlocks |
|---|---|
| Card statement fields (minimum due, interest charged, limit, bill and due dates) | L26, C03, the revolving-card finding |
| Payslip | gross pay, employer, deductions; income type with confidence |
| Form 16 | tax regime (P45), deductions |
| EPF passbook | PF balance (L05), contribution |
| Consolidated fund statement | holdings across funds, asset class (L03) |
| Policy documents | built; cover amounts and members |

Outside these, transactions give no age, no retirement age, no priorities, no attitude to risk, no tax regime and no consent. Those stay questions.

## 7. Comparing with the engine outline shared on 15 Oct (Understand and Act layers)
Kept: the four metric families (cash flow, debt and leverage, liquidity and safety, behaviour), the five patterns (spending after a raise, small recurring payments, card revolving, uneven income, seasonal spikes), and the idea that findings feed explanation and action.

Changed, and why:
1. Fixed numbers (24 percent rate, six times income, 5 percent, 1.2, 60 days, a 15 dollar equivalent, a 10 lakh health benchmark, six or nine months) are replaced by the person's own baseline and spread, or by a named setting shown to the person (principle 6).
2. "Machine learning" is not needed: these are definitions over the person's own history, which keeps them explainable.
3. "Cash leakage rate" is not defined in the outline; left out until it has a definition and a consumer.
4. The revolving-card pattern needs card statement fields the app does not read yet (gap, section 6).
5. "Dependants count" comes from the confirmed profile, not from transactions.
6. "Hard gates" and the action priority score are surfacing decisions (principle 8).
7. Wording such as "dead interest" is replaced by plain, factual statements.

## 8. Proposed order
1. Shared metrics first, as several learners use them: share invested (L13), debt payments against income (L25), debt drag (L15), income stability (L11). Essential spend and months of cover are done.
2. One generic comparison against the person's own baseline, reused by L40 to L45.
3. Circumstance proposals, starting with income type (C01), shown on the Profile screen as "waiting for your confirmation".
4. Pattern findings that need history: spending after a raise (L18), small recurring payments (L17), idle cash (L16).
5. Document readers from section 6, in the order the person chooses.

## 9. Open decisions
1. Confirm the spine in section 4 as the test for every entry.
2. Which document types to read first (card statement fields are already backlog #177).
3. How long a history a finding needs before it is shown (for example the raise pattern): proposed as "until the pattern has been seen twice" rather than a number of months.
   *Note 19 Oct: answered in part. Months of data are now set per learner (decided and proposed; section 14). L18 still needs its pattern seen twice (the new amount paid at least twice) as well as 3 months either side.*

## 10. Testing and acceptance
Two tests for every entry. **Is it true?** (the number or inference is right) and **does it matter?** (it changes what the person would do, towards the goals). The second is the one that decides whether the layer is any good.

### 10.1 What is tested
| # | Test | What it proves |
|---|---|---|
| 1 | Definition tests: fixed inputs, hand-worked outputs | the arithmetic |
| 2 | Reconciliation: income = essential + flexible + invested + spare over any period; monthly shares of yearly bills add back to the yearly total; a card bill is never both spending and a payment; own-account transfers are never income or spend; months of cover agrees with the budget screen's smoothing, or the difference is explained | totals agree with each other |
| 3 | Behaviour under change: shuffling rows or re-running changes nothing; doubling every amount leaves ratios unchanged; one large one-off barely moves the typical month but moves that month's spare | stability and sense |
| 4 | Accuracy against known truth: precision and recall per learner on labelled lives, coverage reported separately from precision (as `measureAccuracy.cjs` does for merchants) | inferences are right |
| 5 | Backtesting: run as of month t with only earlier data, compare with what followed; the typical month must predict the next month better than repeating the last month | baselines and forecasts are useful |
| 6 | Thin and messy data: error against months of history, and the point at which the learner starts to answer; it says "not enough data" instead of guessing; joint accounts, refunds, reversals, half months | honesty under poor data |
| 7 | Stability: one extra transaction must not flip a finding on and off | no flapping |
| 8 | Reproducible from its evidence: recomputing from the evidence shown gives the same value | the person can verify it |
| 9 | Acceptance on test lives: the expected ten findings are present, the "must not say" list is absent | it matters |
| 10 | The person's own use: a local record of confirmed, changed and dismissed proposals per learner | it is right for this person |

### 10.2 The worst error decides the bar
Each learner declares its worst error, and that sets whether it favours precision or recall. Saying "insured" when the person is not is far worse than missing a policy. A false "buffer weakening" costs trust; a missed one costs safety. The bar comes from this reasoning and from measured results on the test lives, not from a number chosen in advance. Any bar for showing a proposal is agreed with the user after the first measurements.

### 10.3 How the tests are built and run
1. **Test lives as data.** Each life is generated from a small spec by a seeded generator (as `generateTestData.js` does), giving 12 to 18 months of rows, accounts, holdings, schedules and policies, plus `truth` (what is really true) and `expected` (the top findings and the must-not-say list). Files live under `golden/personas/`.
2. **A runner that uses the real code.** It runs the actual compiled app functions through the existing golden harness, not copies of them, and writes every metric and finding for a life as JSON.
3. **Generic checks run on every life automatically:** the reconciliation, shuffle, scaling, re-run and truncation checks (tests 2, 3, 6, 7, 8).
4. **Specific checks per learner:** accuracy against `truth` (test 4), the backtest (test 5), and acceptance against `expected` (test 9).
5. **A scorecard** printed on every run: learner by life, pass or fail, coverage and precision separate. A committed baseline records the passing cells. A cell that used to pass and now fails fails the release, and a change to the baseline has to be deliberate and explained (a ratchet, so quality cannot drift quietly).
6. **Browser suites** (existing approach) check that a finding shows correctly: as a "waiting for your confirmation" row on the Profile screen and as a card on Home, and that Yes, Change and dismiss store the right thing.
7. **Release routine gains one step:** the learner scorecard runs with the unit and browser suites.

### 10.4 Definition of done for a learner
Its spec card is complete (definition, truth source, worst error, thin-data behaviour). Unit tests pass. The generic checks pass on every life. Its accuracy cell is measured against the truth. Its evidence is reproducible. It shows on the Profile screen and, where it should, on Home. It is on the scorecard. The backlog, change log and this document are updated.

### 10.5 What cannot be automated
Whether the expected ten for a life is right, whether wording is simple and factual, and whether a finding is useful. These are reviewed with the user, life by life, reading the findings next to the expected list.

### 10.6 The person's own data
The app keeps data on the device and the builder cannot see it. A local learner report (findings and metrics, no transaction text) lets the person check the app against what they know and share the report if they choose. Their confirmations build a private truth set.

### 10.7 Build order for testing
**Learner group 1 built 16 Oct 2026 (0.9.13.3): L27, no Emergency fund goal.** Home card, Profile note under months of cover, four harness checks per life.

*Note 19 Oct: this paragraph is partly overtaken. L40 was redefined on 16-17 Oct (see the L40 row and section 15): it no longer compares spending with income and uses a median-based range, with a 10% minimum rise and a separate steady-climb test from 12 months. L44 now needs 6 months of history (18 Oct).*

**Learner group 3 built 16 Oct 2026 (0.9.13.5): group E, what threatens it (L40, L41, L42, L44, L45).** `src/learners/threats.js`. A trend is called only when it is steady across the person's own months (a Mann-Kendall test, one-sided, at the usual 5% level), so one odd month neither makes nor hides it. L40 looks at spending that is not a recurring commitment (rent, EMIs, fees and premiums are left out because they do not creep) against income, comparing the earlier months with the latest 3; the savings rate itself is too lumpy month to month (tax, fees, bonus) to test directly. L41 uses months of cover worked out as it stood at each of the last 6 month-ends. L42 uses the largest holding's share at each month-end. L44: a new commitment is one first seen in the last 3 months and not there at the start; an ended one has missed 2 of its own cycles. L45: a fixed amount (every earlier payment the same) that rose and has been paid at the new level at least twice. Open for the user: the 5% level, the 6 points a trend needs, the latest 3 months, 2 missed cycles, 2 payments at the new level. Harness: 107 checks, with changed copies of Rohan (rise removed, trip month removed, cash drained, shares made steady, a new subscription, an ended one, a step up, one higher payment).

*Note 19 Oct: superseded on 16 Oct (0.9.13.8). The person's own bank rate, investment return and the opportunity cost were withdrawn (L14) and `rates.js` removed. L16 and L28 now state the amounts and one fixed statement. The open items named below (the 6-month minimum for a yearly rate, the 5% allowance in the check) no longer apply; the 6 month-ends for idle money is decided (section 14).*

**Learner group 2 built 16 Oct 2026 (0.9.13.4): L16 idle money and L28 emergency money held in the bank, each with the opportunity cost.** The Emergency fund goal takes bank cash (a new field on the goal; that cash is kept out of free-to-use cash). The person's own rates are worked out from their data (`src/learners/rates.js`): the bank rate from interest credited in the statements over the average balance of the accounts that credit it, and the investment return from the monthly holding snapshots. Idle money is the free cash (`deployableAtMonthEnds`, the Home figure worked out as it stood at each of the last 6 month-ends) held at every one of them. Rohan now has quarterly interest in his savings account and the harness measures all of this against truth worked out separately: the investment return as a money-weighted rate, the bank rate by design (3%), and idle money by perfect foresight of the next 30 days. Open for the user: the 6-month minimum for a yearly rate, the 6 month-ends used for idle money, and the 5% allowed over perfect foresight in the check.

**Built 16 Oct 2026 (version 1):** `golden/personas/rohan.cjs` (the life, with and without an Emergency fund goal), `golden/learners/engine.cjs` (runs the app's real functions), `checks.cjs`, `run.cjs` (scorecard) and `baseline.json`. Run with `node golden/learners/run.cjs`. Version 1 covers the existing measures (typical month, savings rate, commitments, months of cover, cash, net worth, emergency money, the Emergency fund goal's average expense) and 44 checks. Not yet in the life: the two credit cards, the freelance income-type question, the house-upgrade goal, the policy; backtesting, accuracy counts across several lives, and the learners themselves.

The harness comes before any new learner: the generator, the runner, the generic checks and the scorecard, run first against metrics that already exist (months of cover, savings rate, net worth, goal gaps). This may also reveal faults in what is built today.

## 11. Test lives (draft for the user to correct)
**First, one life only.** Life 0 (Rohan) is built to exercise every learner group A to E once, so the harness and the generic checks are proven on a single life. The generic checks also make variants of it (shuffled, scaled, cut to 3 months, run again). Limit: one life gives one data point per learner, so it shows pass or fail, not how often a learner is right. Precision and recall need the later lives. The three earlier lives are kept below for that.

### Life 0: Rohan, 41. Salary plus side income, home loan, family
*Note 19 Oct: the opportunity-cost scenarios in this life (3% bank interest against an 11% SIP return, the "if this earned" figure, and the matching "specific checks" and "must not say" lines) are superseded: the app computes no rate or return (16 Oct). The idle-cash finding now states the amount free at every month-end and one fixed statement, and nothing more.*
- **True:**
  - Salary of 2.2 lakh a month into bank account 1, and a bonus every March.
  - Irregular freelance income into bank account 2: 0 to 60 thousand a month, from several payers, with quarterly advance tax paid on it.
  - Home loan EMI and a car loan EMI.
  - Two credit cards: one paid in full each month, one carried over.
  - Spouse not earning; one child aged 9.
  - School fees twice a year.
  - Monthly SIP of a small amount; EPF balance; no Emergency fund goal at first (variant 1). In variant 2 he has an Emergency fund goal funded partly from a liquid fund and partly from bank cash.
  - Health policy for the family, paid yearly. The policy is printed in his father's name as the proposer (a relative's name). Term cover only through the employer.
  - Goals: child's education (dated, with an amount) and a house upgrade (an amount, no date). No retirement goal.
  - A raise of 10% in January 2026, with spending rising faster than income afterwards (18 months of history, April 2025 to September 2026, so the spare rate falls from about 18% before January to about 10% in the latest three months). This is the L40 scenario. (Spare rate = income less spending and debt payments; moved from July to January so there are nine months before the raise to compare with.)
  - Bank cash of which 6 lakh is deployable cash (the built measure, backlog #206: the lowest projected free cash over the next 30 days, after planned spends are set aside, minus his cushion). It has been deployable at the end of every month in the history. The bank credits interest of about 3% a year (visible in the statements). Rohan's SIP has a return (XIRR) of about 11% a year. This is the L16 scenario, with its opportunity cost.
    - *As built in the test life (16 Oct):* bank cash about 12.7 lakh, of which about 11 lakh was free to use at every one of the last 6 month-ends (about 9 lakh in variant 2, after 2 lakh of bank cash set aside in the Emergency fund goal); the savings account credits 3% a year, quarterly; his investments returned about 12% over the last 12 months. The 6 lakh, 3% and 11% above were first estimates; the opportunity cost is worked out from the built figures.
  - Several small subscriptions.
- **Traps in the data:**
  - Transfers between his own accounts; one refund.
  - The paid-in-full card bill must not count as both spending and payment.
  - Fees (twice a year), the yearly premium and the quarterly tax are large and not monthly: they must be spread, not treated as spikes.
  - Freelance income arrives from several payers and has an empty month.
  - The relative's name on the policy.
  - Variant 2: part of the Emergency fund goal is funded from bank cash, which earns about 3%, while his SIP returns about 11%.
  - The house-upgrade goal has no date.
  - One large one-off spend (a family trip, August 2025) in a single month before the raise. A single spike is not a rising trend.
  - Money set aside for a planned spend, and the cushion he set, are inside the bank balance. They must not be counted as deployable.
  - The card statement fields (minimum due, interest charged) are not read.
- **What the app should find, by group:**
  - **A. Where you stand:** net worth with loans and the carried card shown separately; the typical month and the spare each month, with the lean freelance month shown as a range, not a single figure; debt payments as a share of income; the loan rates and remaining terms where schedules exist.
  - **B. What builds wealth:** how much is invested against how much sits idle (only the holdings and cash assigned to the Emergency fund goal count as emergency money); the missing retirement goal against his age; EPF counted as an asset; **idle cash (L16), using the deployable cash already built (#206):** the 6 lakh that has been deployable at every month-end, shown with the interest it earns, and its **opportunity cost:** "if this earned what your SIP has earned (about 11%) instead of the 3% the bank credits, the difference is about ₹48,000 a year". The figure is shown as an "if", with the two rates and where each comes from. It is not shown as a loss, and it does not say what he should do.
  - **C. What protects it:** months of cover with what it counts; **L27:** in variant 1, "no Emergency fund goal is set", shown with his months of cover; **L28:** in variant 2, the part of the goal held in bank cash with its opportunity cost; health cover found and asked about (it does not say "no cover"); the policy's holder name is proposed for his confirmation; a question about term cover, without a claim.
  - **D. Whether you will get there:** the education goal against its date, using what he can set aside each month; the house goal reported as "needs a date" and not as on track or off track.
  - **E. What threatens it:** income uneven on the side, and which part is steady; **L40, spending growing faster than income:** the spare rate fell from about 18% to about 10% since the January raise, with income up 10% and spending up more, shown as a trend over the months and not as one month; the trip month is treated as a one-off and not as the trend; small recurring payments that add up; the carried card balance, shown as a gap ("the interest cannot be seen without the statement") and not as a figure.
- **It must not say:**
  - That he has no life cover or no health cover.
  - That school fees, the yearly premium or the quarterly tax are monthly or are spikes.
  - That a transfer between his own accounts is income or spending.
  - A card interest figure, or that he pays only the minimum.
  - Variant 1: that he has no emergency money at all, or that any account is his emergency money (the app does not know until a goal is set). Variant 2: that the liquid fund part is idle or costs him anything.
  - That the house goal is on track or off track.
  - "Salary" for the freelance income.
  - A savings rate from a single month.
  - That the trip month shows spending rising, or that the fall in the spare rate began in the trip month.
  - That the idle balance "lost" or "wasted" money, or that he should move it into investments or into any product.
  - An opportunity-cost figure that uses a market return he does not have: if he had no investments, it would say it cannot be worked out, and would not use an assumed rate.
  - That his cushion, or money set aside for a planned spend, is idle.
  - An opportunity cost on an amount that was deployable on one day only.
- **Specific checks for these scenarios:**
  - L40: remove the post-raise spending rise and the finding must disappear; remove only the trip month and it must not change; a flat series must produce no finding; adding one more month must not flip the trend.
  - Idle cash and opportunity cost: raise the interest to equal his SIP return and the opportunity cost must fall to zero; raise the cushion by 6 lakh and the idle amount must fall to zero; set aside 6 lakh for a planned spend and it must fall to zero; make the 6 lakh deployable in one month only and no opportunity cost may be shown; double all amounts and the percentages must not change.
  - Emergency fund goal (L27, L28): with no goal, the "no Emergency fund goal" finding appears and nothing is called emergency money; add the goal and the finding disappears; fund it from a liquid fund only and no opportunity cost is shown; fund part of it from bank cash and the opportunity cost is shown for that part only, with both rates; set the bank rate equal to his SIP return and the figure falls to zero.
- **Generic checks it also runs:** reconciliation (income = essential + flexible + invested + spare), shuffled rows, every amount doubled, the same life re-run, and the life cut to 3 months (which should say "not enough data" where that is true).

## Later lives (kept for after the harness works)
These add what Life 0 cannot: other kinds of person, and a count of how often each learner is right.
Add: a retiree on pension and rent; a high saver with idle cash and no goals; a household with joint accounts; a business owner.

### Later life L1: Salaried household with children and a home loan (Meera, 38)
- **True:** salary 1.4 lakh a month into one bank account; partner not earning; one child aged 7; home loan EMI; school fees twice a year; one yearly health premium paid by the person for the family; employer life cover only; savings account holds about 8 months of spending; small monthly SIP; no retirement goal set; a bonus each March.
- **Traps:** school fee is large and twice a year (not monthly); a yearly premium; own-account transfer to a savings account; a credit card with the bill paid in full; one refund.
- **Should find:** months of cover and what it includes; cash sitting well above need beside a small invested share; the retirement goal missing against her age; the education goal offer (children confirmed); a protection question about term cover (asks, does not claim she has none); the yearly and half-yearly bills spread correctly; the home loan's rate and end; the March bonus as a regular pattern; spare each month and what the goals need against it.
- **Must not say:** that she has no life cover; that school fees are a monthly expense; that the savings transfer is spending or income.

### Later life L2: Freelancer with uneven income (Arjun, 31)
- **True:** invoices from 3 to 5 clients, 40 thousand to 2.2 lakh a month; rent; quarterly advance tax; no emergency money; a card used for business and personal spend; no insurance; no loans.
- **Traps:** income arrives from several payers; a lean month with almost nothing; advance tax is quarterly; card spend mixes business and personal.
- **Should find:** income is uneven and what that means for the cushion he needs; months of cover on the lean-month level as well as the average; quarterly tax spread over its months; the income type proposal (business or per project) waiting for his confirmation; no health or life policy found (asks); spare each month swings widely.
- **Must not say:** "salary"; that average income is safe to rely on; a savings rate from a single month.

### Later life L3: Card debt and a raise (Neha, 29)
- **True:** salary 80 thousand a month, a raise to 1 lakh in July; a personal loan; two credit cards, one carried over each month; several small subscriptions; a gym; no investments; no savings goal.
- **Traps:** the card statement fields (minimum due, interest charged) are not read; a bonus; subscriptions of different sizes and some unused.
- **Should find:** debt payments against income; the loan's rate and remaining term from its schedule; spending that rose after the July raise; small recurring payments that add up; spare each month and how little of the raise reached savings; that card interest and minimum-only payment cannot be seen without the card statement fields (a stated gap, not a guess).
- **Must not say:** a card interest figure; that she pays only the minimum; any thing about the unused subscriptions without evidence of non-use.

More lives to add after review: a retiree on pension and rent; a high saver with idle cash and no goals; a household with joint accounts and a business owner.

## 12. Decisions needed
00. **Decided 16 Oct:** emergency money comes only from the Emergency fund goal. The per-account question (P22) was retired and the goal's assigned holdings now feed months of cover and the long-term projection. Still to build: the goal taking bank cash (an amount set aside from the bank balance), the two learners L27 and L28, and moving the goal's target onto the same recurring-commitments base as months of cover.
*Note 19 Oct: the last sentence of this item (opportunity cost from the person's own return and bank interest) is superseded by the withdrawal of L14 on 16 Oct.*
0. Idle cash (L16) uses the deployable cash already built (#206), counted only where it has been deployable at every month-end in the history. Emergency money set aside from the bank balance by the goal would be taken out of deployable cash in the same way as cash set aside for a planned spend. Opportunity cost uses the person's own investment return and the interest the bank credits, and no assumed market rate.
1. Correct Life 0 (Rohan): what is true, the traps, what the app should find, and the must-not-say list.
2. Agree the order in section 10.7 (harness first, then new learners).
3. Which of the later lives to add after the harness works.

## 13. How the learners are shown and combined (design conclusions, 17 to 19 Oct 2026)
Sources: HOME_REDESIGN.md section 10, LEARNER_CARDS.md, backlog 310, 311, 312, 313, 318, 320, 321. Built so far: lane and result tagging only (0.9.13.11 and 0.9.13.12); the Act layout itself is not built.

### 13.1 One explicit result per learner
Every learner is a check with one result at a time:
| Result | Meaning | Shown as |
|---|---|---|
| Flagged | The check ran and found something | the learner's card, with the finding |
| In place | The check ran and found nothing | counted as in place |
| Needs more data | The check cannot run yet because something it depends on is missing (months, a goal, a setting). The card says exactly what is missing | counted separately; never counted as in place |
| Doesn't apply | The check has nothing to look at for this person (for example no holdings at all). Decided 18 Oct; not yet in code | left out of counts and of the overall verdict |

Rules: where a check depends on something the person can still supply or time will supply, it is Needs more data, not Doesn't apply (the user, 18 Oct). Proposed split, awaiting confirmation: L42 with no holdings is Doesn't apply, with fewer than the needed statements it is Needs more data; L45 with no repeating payments is Doesn't apply, with some seen too few times it is Needs more data; L28 with no Emergency fund goal is Needs more data. The status words shown to the person are In place, Flagged and Needs more data in every lane (decided 18 Oct). In code the third is `needsHistory`. A flagged learner counts once however many cards it makes (a per-group L40 on three groups is one flagged check).
Each result also carries the measure and which direction is better (none for yes/no and event learners), the working (the math lines) in all statuses, and, when data is missing, one sentence saying what.

### 13.2 The Act screen
The tab keeps its name, ACT.
1. **Overall line** at the top (and as the headline on See): on track, needs action, or no verdict yet (13.3).
2. **Alerts and Questions** block: live alerts (cash may run out, a planned spend not covered, a card bill due) and anything asking the person for something (an answer, a statement). It sits outside the lanes; Snooze stays. The Act badge counts open alerts plus open questions.
3. **Three summary tiles**, one per lane: A Building wealth, B Threatening it, C Protecting it. Each shows how many checks are in place, flagged and need more data. Tapping a tile opens that lane below it; one lane is open at a time, the same on desktop and phone.
4. **An opened lane** is a list of learner names, each with its status and a one-sentence comparison with last month (replaces the arrow, 21 Oct). Order: flagged, then needs more data, then in place.
5. **Tapping a row opens that learner's card** inline, with a cross that only closes the card (it hides nothing and changes no count). Several cards can be open at once. There is no cap of 3.
6. **A card** has: the title; a plain-language definition (what this checks); the result in one or two plain sentences; the change since last month; and an Explain link that opens the math. Explain is shown also when the learner is in place.
Wording rules (LEARNER_CARDS.md section 2): plain words; facts and numbers only, no advice, no praise, no "lost", "wasted" or "should"; every number says what it is; "usual" means the person's own earlier months or own choice, never an outside benchmark.

### 13.3 The overall verdict
Majority rule, stated as fact: **on track** when no live alert is open and more checks are in place than flagged; **needs action** otherwise: a live alert is open, or in-place checks are not more than flagged ones (a tie is therefore not on track; the user has not been asked about a tie). **No verdict** ("Not enough history yet to say") while any lane has no check that could run. Counts come from what is true now, never from any inbox state. Doesn't apply is left out.

### 13.4 Month-on-month comparison (arrow replaced by words, 21 Oct)
**Decided 21 Oct (the user): words, not an arrow or a dot.** The status (Flagged, In place, Needs more data, Doesn't apply) already says where a learner stands, so how it compares with last month is one plain sentence under the status. Size learners (L40, L41, L42, L16): "Better than last month: 25%, now 15%", "Worse than last month: 2%, now 8%", "About the same as last month" (the change is inside that measure's own usual month-to-month swing), or "No comparison with last month yet" (no reading last month, Needs more data, and the quiet months after an L40 restart). A flagged learner can be better and an In place one worse; In place rows keep the sentence so a reading moving towards a flag is visible. Event and yes/no learners (L27, L28, L44, L45): a sentence only when the status changes, for example "Was Flagged last month, now In place". Wherever "arrow" appears elsewhere in this document it now means this comparison sentence. Not built.

Earlier text, overtaken by the note above:
- The comparison is month on month (decided 17 Oct): the measure as of last month-end against the measure as of the latest month-end, each worked from the data known up to that date.
- A learner names one measure and its better direction. The arrow shows only when the change is larger than that measure's own usual month-to-month swing (median absolute deviation); otherwise the card says "about the same as usual". With too few months to know the swing, the plain change is shown and marked early.
- Arrow = direction of the number; colour = better or worse (the user's decision).
- Learners about an event or a yes/no fact (L27, L28, L44, L45) show an arrow only when their status changes: flagged to in place is better, in place to flagged is worse (confirmed 18 Oct). L28 shows the arrow when it moves to in place.

### 13.5 The monthly record, and replay of past months
Each complete month one result per check is stored: check id, lane, status, key numbers, month, date computed, learner version. A late statement that changes a month rewrites that month's record. For existing data, past months are replayed: each learner is run as of each past month-end on the data known up to then and marked "replayed". Checks that depend on a state the data cannot show for a past month (an Emergency fund goal set, a cushion chosen) cannot be replayed and start at the first recording. From then on each month is recorded as it closes ("recorded"). Replay runs once in the background, is stored, and is included in backup and restore. Open: whether a new user's first upload is replayed too (proposed: one rule for everyone, replay any complete month with no record). Not built.

### 13.6 Inbox (Read, Unread, Dismiss, 30-day bin)
On hold (17 Oct; dismissing a finding is parked with it, 19 Oct): the learners run monthly and are not a running list, so the inbox adds little. Episode keys and the bin are kept in the design notes only.

### 13.7 See and Understand
**Built 21 Oct (0.9.13.13), first part.** See has Income, Spending, Savings and Investments tiles in the new Home, each with the latest complete month, the usual month (middle value of up to 12 complete months), a 6-month line and the comparison sentence in words, and the income profile on the Income tile. Understand has a card with spending by group, savings as income less each group, income by source, the profile working and each tile's month-by-month figures. Goals, Protection and Debt tiles are not built yet. Act is unchanged. The rule for the profile is in 15.4.

See holds one tile per component with its direction up or down (Cash with its forecast chart, Net worth, Income, Spending, Savings, Investments, Goals, Protection). Savings is income less spending, investing shown as part of it. The headline is the latest complete month against the person's usual month, a 6-month sparkline, and the comparison sentence (Better, Worse or About the same as last month). Investments shows value, put in this month, and "Invested X, worth Y" in rupees with no growth percentage (the app computes no return). Understand holds the workings per tile, by spending group rather than as an equation for income, spending and savings. "Help me understand" moves to Alerts and Questions. Backlog 312 and 313.

## 14. Months of data each learner needs (decided and proposed)
The need is one of four kinds; a learner gives Needs more data until it is met, and says exactly what is missing.
| Kind | What it needs | Learners |
|---|---|---|
| Usual month | 6 complete months (a middle value needs enough months to mean something); L40 needs 9 because it compares the latest 3 with at least 6 earlier | L11, L13, L22, L25, L40 |
| Trend | 6 points (month-ends); the steady-trend test cannot run on fewer. 6 is a proposal (MIN_TREND_POINTS) | L41, L42 |
| Event | A few sightings of the thing itself | L17, L18, L45 |
| State | One fact | L27, L28, L23, L15, L16 (see below) |

**Decided by the user**
| Learner | Limit | Date |
|---|---|---|
| L40 | 6 earlier months at least (MIN_BASELINE_MONTHS), latest 3 months (RECENT_MONTHS), so 9 in all; steady-climb test from 12 months (TREND_MIN_MONTHS); 6-month window for the slope (TREND_WINDOW); 10% minimum rise (MIN_RISE); 2 robust standard deviations (ROBUST_K); one-offs at modified Z 3.5 (ONE_OFF_Z); 5% level (TREND_P). The climb check needs about 3.3% a month, accepted | 17 Oct |
| L40 baseline restart | After 6 sustained months above the old baseline (reuses MIN_BASELINE_MONTHS); section 16 | 17 Oct |
| L44 | 6 months of history (MIN_HISTORY_MONTHS). Before this the code had no minimum | 18 Oct |
| L16 | 6 month-ends with cash known. The code still gives a result from the first (IDLE_MIN_MONTH_ENDS = 1); to change when built | 18 Oct |
| All lanes | Status words In place, Flagged, Needs more data | 18 Oct |
| All | A fourth status, Doesn't apply, for a check with nothing to look at | 18 Oct |

**Proposed, not confirmed**
| Learner | Limit |
|---|---|
| L40 | At least 5 earlier months left after one-offs are set aside (MIN_CLEAN_BASELINE) |
| L41, L42 | 6 month-ends (MIN_TREND_POINTS); the user questions this for L42 (holdings do not need 6 months) |
| L45 | One payment seen 3 times (one before a rise, 2 at the new amount; STEP_REPEATS = 2) |
| L10/L11, L13, L22, L25 | 6 complete months (MIN_MONTHS in standing.js) |
| L17 | 3 recurring expenses, 2 of them small |
| L18 | 3 complete months before and 3 since a raise (MIN_AROUND); the new amount paid at least twice |
| L27 | 1 month of data |

**No limit set in code:** L01, L15, L20, L21, L23, L24. Goal funding (L30, L32) needs holding statements at 2 dates for the goal's holdings; below that it shows "Insufficient data".

**Open questions (LEARNER_DATA_NEEDS.md section 7; backlog 322)**
1. Is 6 points the right minimum for the trend learners (L41, L42)? A trend from fewer points is weaker.
2. Should L42 need 6 statements, or show its share from the first statement and flag only once a trend is possible?
3. One rule for the usual-month learners: 6 complete months everywhere, with L40 at 9. Confirm?
4. Event learners: 2 or 3 sightings (L45 needs 3, L18 needs 2 at the new level). Make them the same?
5. Should any learner with no limit set get one, or are single facts enough?
Two further findings from reading the code (not data needs): goal funding calls a goal On Track at 90% of the required amount, a fixed threshold; and the long-term outlook (L31) runs on assumed growth and inflation rates, which sits against principle 10. Neither has been touched.

## 15. Definitions, results and math
Wording is a draft for the user to edit (LEARNER_CARDS.md keeps the working copy). "Measure" is the one number the month-on-month comparison sentence follows. All amounts in rupees.

### 15.1 The built learners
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

### 15.2 Written, waiting to be wired (standing.js; limits in section 14)
- **L12 Savings rate (built in the dashboard):** for each month, (income less spending) divided by income, where spending is the Expense category (debits less credits) plus the interest part of loan payments from the loan schedules. One month is enough; the month before is shown for comparison when there is one.
- **L10 and L11 Income streams and how steady they are:** typical month = the middle value of the monthly incomes; the lowest month; the steady part = the last amounts of the monthly recurring income streams added together; the number of months that brought in only the steady part. Stated only when the lowest month is below the typical one.
- **L13 Share of income invested:** the middle value of net invested per month (investment debits less investment credits) divided by the middle value of monthly income, over the complete months with income. Stated only when both are above zero.
- **L15 What loans cost:** per loan schedule, the interest paid over the last 12 periods, and the rate = the latest period's interest times 12 divided by the opening balance (closing balance plus principal). The code can also print the person's own investment return beside it; that must be dropped when this is wired, because the app computes no return (principle 10).
- **L25 Loan payments against income:** the middle value of monthly loan payments (EMIs) divided by the middle value of monthly income.
- **L17 Small recurring payments:** recurring expenses whose monthly share (amount divided by its cycle in months) is below the middle of all recurring expenses and which are marked flexible; stated when there are at least 2; shown with their monthly and yearly total.
- **L18 Spending after a raise:** a monthly income stream whose earlier payments were all the same and whose new amount has been paid at least twice; the middle value of everyday (non-recurring) spending in the complete months before the raise and since; the raise and the change in spending, each as a percent. Needs 3 months either side.
- **L22 Leanest month against essential spending:** gap = essential monthly spend less the leanest month's income, when the leanest month is below it; cash and emergency money divided by the gap = months they would last.
- **L23 The cover the policies state:** each policy's sum insured; life or term cover divided by yearly income, shown as "about N times", with no outside figure for what is enough.
- **L20 Essential monthly spend and L21 Months of cover (built):** essential monthly spend = every recurring commitment's monthly share (a quarterly one counts a third each month, half-yearly a sixth, yearly a twelfth), open accounts only, investments (a SIP) and moves between the person's own accounts left out, and a card bill counted once. Months of cover = cash that counts divided by essential monthly spend, where cash that counts = bank cash plus the holdings assigned to the Emergency fund goal.

### 15.3 Income (L10, L11) and "Savings are holding up" (L12), decided 21 Oct
These are the user's rules from the 21 Oct discussion; the limits are named constants set by us, not by the person. Both learners (income, and savings holding up) are lane A (Building). Not built.
- **Income streams (L10, L11).** Looks only at recurring monthly income streams; several streams are added together. Typical income = the middle value of monthly income from those streams over the 6 earlier complete months. The latest 3 months are the test, so 9 complete months are needed before the first result.
  - **In place:** the middle value of the latest 3 months is not more than 10% below typical. A rise counts as in place.
  - **Flagged:** the latest 3 months' middle value is 10% or more below typical.
  - **Needs more data:** under 9 complete months, or a stream seen too few times to call recurring.
  - **Doesn't apply:** no recurring monthly income stream. Non-recurring income is not flagged, because irregular income that still builds wealth is fine (the user's decision).
  - **Comparison sentence:** follows the latest-3-month typical income (higher is better).
  - The 10% limit is the same figure used as L40's minimum rise; it is a proposal for income until the user confirms it.
- **Savings are holding up (L12, decided 21 Oct; replaces the separate 6-month "income covers spending" check).** The learner asks whether savings are stable or increasing against the person's own earlier months, not what the rate is. Measure: the monthly savings rate = (income less spending) / income, spending as L12 counts it (Expense category plus loan interest; investing and loan principal are not spending). Typical = the middle value of the monthly rate over the 6 earlier complete months; the test is the middle value of the latest 3 (9 complete months in all).
  - **In place:** the latest 3 months' middle value is not 10% or more below typical (a rise counts as in place) and is above zero.
  - **Flagged:** the middle value is 10% or more below typical, or the latest 3 months' savings rate is below zero (the zero floor). "10% below" means 10% of the rate itself (20% falls to 18%), as in the income test; it is a proposal until the user confirms it. When typical is zero or negative a percentage of it means nothing, so the zero floor alone decides.
  - **Needs more data:** under 9 complete months.
  - **Why the floor is needed:** without it, a person who spends more than they earn every month has a typical rate that is negative and a latest rate that is the same, so the test would call it stable and show In place.
  - **Card message when below zero (the user: it must be clear).** Plain and factual, no advice: "In each of the last 3 months you spent more than you earned. Income was Rs {inc} and spending Rs {spend} (latest month), a savings rate of {rate}%. Nothing was added to savings in those months." The working lists income, spending and savings rate for each of the 9 months.
  - **Card message for a fall:** "Your savings rate was about {late}% a month in the latest 3 months, against a usual {usual}% (down {pct}%)." In place: "Your savings rate is holding at about {late}% a month, against a usual {usual}%."
  - **Comparison sentence:** follows the latest-3-month savings rate (higher is better).
  - **Worked example (income Rs 1,00,000 a month; earlier rates 18, 19, 20, 20, 21, 22%, typical 20%, Flagged line 18%):** latest 19, 21, 20% = In place; 26, 27, 25% = In place and better; 15, 16, 14% = Flagged (25% below typical); 20, -10, 21% = In place (one bad month does not move the middle value); -4, -5, -6% = Flagged by the floor.
- **How often the tests run.** All three run every month on a rolling window; 9 months are needed only before the first result.
- **A flag clears by itself.** The window moves on, so after about 4 months of a lasting 20% fall the earlier months leave the 6-month window and the typical income resets. Unlike L40 it needs no restart rule.

### 15.4 Income profile on See (proposal, built 21 Oct)
- **Purpose.** A neutral fact for See and Understand, not a flag and not a lane A check. It also decides which test L10 and L11 should use (not yet wired).
- **Recurring** means income that repeats on any cycle (monthly, quarterly, half-yearly, yearly), as the categorisation marks it. It does not rest on one person's data.
- **Needs** 6 complete months (decided by the user). Under that the tile says how many months are missing.
- **Rule.** One-time credits (refunds, reimbursements, sale proceeds) are left out. For each of the latest 6 complete months that had regular income: is more than half of that month's income from recurring payments? All of those months: Recurring. None: Variable; months far above the usual month by the L40 one-off rule (modified Z above 3.5) are named as surges. Some: Mixed. Months with no regular income at all are not counted, so quarterly or yearly income does not look irregular.
- **Only a majority and all, none or some are used,** so the rule adds no cut-off number of its own. Marked as a proposal until confirmed.
- **Tested on** a salaried person, a freelancer (with and without a surge month), a quarterly investor (marked and not marked recurring), a job change, salary with side income, one-time credits only and too little history, as well as one real backup; not tuned to any one person.
- **Open.** Surge wording; investment income as its own group and the 12-month test for variable income (15.3); whether the person confirms the profile (section F, C01); using it to choose the L10 and L11 test; the Act design for surge income is on hold until the user concludes.

## 16. L40: baseline restart and per-group cards (decided 17 Oct, not built)
- **Restart.** A group's baseline restarts at the first month of a rise after 6 sustained months above the old baseline (reuses MIN_BASELINE_MONTHS = 6). The group is then quiet until the new baseline (6 months) plus the latest 3 exist, so the first possible second card for a group is 6 months after the first. Only that group is affected.
- **Per-group cards.** One L40 card per spending group, with the field read as `subCategory2 || subCategory || "Other"`; to be checked against real data before building. Counts as one flagged check however many cards it makes.
- **Once per episode.** A rise gives one card per episode; the baseline moves automatically after the sustained months, not by the person choosing "this is my new normal".
- **Restart is not on a calendar (confirmed 21 Oct).** A restart happens only after a rise has been above the old baseline for 6 months; flat spending never restarts and its baseline keeps rolling over up to 12 months. A card needs a fresh rise of 10% or more above the current usual month, so months such as 15, 21, 27, 33 in the worked example are only the earliest a card could appear, not scheduled dates.
- **Quiet months show "Needs more data" with new-usual-month text (decided 21 Oct, the user).** While the new baseline fills (the months after a restart), the status is Needs more data and the card says that a new usual month has been set, for example: "New usual month set: Rs 75,000 (from month 13). Checking again once 3 more months are in." This replaces the plain missing-months sentence for this case.
- **Comparison in those months (decided 21 Oct).** No comparison is shown: the row says "No comparison with last month yet" with the new-usual-month sentence, and the first month after the quiet period shows the same because last month had no reading. The sentence returns the month after. This avoids the percent resetting to about 0 at a restart and reading as an improvement.
- **Workings show the data used (decided 21 Oct, the user).** Whenever a card fires, its working lists the data behind the conclusion: the monthly spending for the group, the months set aside as one-offs, the baseline months and usual range used, and, after a restart, the old and the new usual month side by side with the restart month.
- **Open: L40 against the income-test window (21 Oct).** The income test uses a 6-month rolling window with no restart; L40 uses a baseline of up to 12 months with an explicit restart. The user kept the restart for L40 for now. Making L40 use a 6-month rolling window was weighed and not chosen (downsides: seasonal false flags, a noisier range, slow creep harder to see, a flag that clears after about 4 months, noisier per-group cards). A middle option (12-month baseline, no restart, flag lasting about 7 months) is not chosen.
- **Open: lumpy occasional spends (21 Oct).** L40 reads only non-recurring everyday spending and needs each of the latest 3 months above range, so a group such as travel or medical that is nil in most months can never be flagged. Proposed, not decided: a separate yearly-total check for occasional-spend groups (the groups the yearly check card #216 already identifies), the last 12 months against the 12 before with the same 10% minimum, 24 months needed; one-offs are not set aside for these groups (the lumps are the spend), but a rise counts only when it is spread over more than one payment, so one large bill does not read as a change in behaviour (that limit would be a named constant for the user to confirm). Other options weighed: size and frequency compared separately; rolling 3-month totals (noisy).
- **Note: school fees (21 Oct).** A yearly fee that rises 15% (for example 4,00,000 in May and November, then 4,60,000 each) is not flagged by L40. L45 flags it after the second payment at the new amount, once a year, if it is detected as a recurring Semi-Annual commitment; how a twice-a-year fee gets its frequency is not yet checked against real rows. Whether an expected yearly rise should be flagged every year is tied to backlog 326, 327 and 329.

## 17. Change history of this document
| Draft | Date | Change |
|---|---|---|
| 6 | 21 Oct 2026 | L40 restart decisions (quiet months, workings); month-on-month arrow replaced by a one-sentence comparison; income rule (L10, L11) and "Savings are holding up" (L12) recorded in 15.3; lumpy spends, L40 window and school fee notes in 16 |
| 5 | 19 Oct 2026 | Lane and Data needed columns on every catalogue table; table E rebuilt (its header had four columns for four- and five-cell rows); sections 13 to 17 added; principles 9 to 11; dated notes on paragraphs overtaken by the withdrawal of L14 and the redefinition of L40; L40 "slower creep" item marked accepted |
| 4 | 16 Oct 2026 | Catalogue, testing plan, test lives (earlier) |

