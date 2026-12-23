# Profile questions: design (backlog #189), 11 Oct 2026

Status: DESIGN ONLY. No code yet. Waiting for "go ahead" on the first slice.

## Why
Long-term projection (#184), Ask, Goals and advice all need facts the transactions cannot give: age, retirement age, which assets are locked, which money is emergency money. Today these are either asked once on a card, or not asked at all. The app should hold ONE list of profile questions and ask them slowly, at the right moment.

## One registry, one store
Each question is a record: id, section (you, household, goals, assets, protection), the question, why we ask, answer type, "can data answer this already?" check, trigger, prerequisites, priority, and what reads the answer.
Answers go to the single profile store (#178) with date and source (asked / inferred / imported). Nothing is asked twice; an inferred answer is shown for confirmation, not asked from scratch.

## What can be asked (first set)
- Age or date of birth (#188). Feeds: retirement, projection.
- Retirement age; life expectancy (default 90, editable). Income stop age 70 is the default until told.
- Retirement goal missing: shown when age is 40 or more (or retirement age within 25 years) and no Retirement goal exists. Offers "Define it now" (opens the goal form with age, inflation 8 and return prefilled) or "Not now".
- Per investment account: sellable any time, or locked? If locked, until when? (NPS: default age 60; ULIP: ask the lock-in end date.) (#187)
- Per investment account: is this your emergency money? (7-8 percent return assumption vs 12-15 percent.)
- Dependants and who relies on the income (exists today as household).
- Insurance cover (term, health), later.

## When to ask (timing rules)
1. Never during first import or review. Earliest: after the person has seen their first result and has at least one month of data.
2. At most TWO open at a time, and at most two new per visit to Home. A third waits until one is answered or snoozed.
3. Ask only if the answer changes something the person will see (accuracy, relevance or experience). Each question names that thing in its "why".
4. Data first: if transactions, account type or a goal already answer it, do not ask; offer a confirmation instead.
5. Triggered questions beat scheduled ones. Order: (a) a missing item that blocks something the person is trying now (they asked a long-term question in Ask, so ask age/retirement age); (b) data-triggered (age 40+ and no retirement goal; new NPS/ULIP account just added); (c) background profile questions, oldest-unanswered last.
6. Not while the person is mid-task (editing a goal, reviewing transactions, in Ask with a pending answer).
7. Skip = not now: comes back after 14 days, then 45, then stops (after 3 skips it is only shown in Profile screen). "Never ask" is respected immediately.
8. Dependencies: lock-in end date is asked only after "locked". Retirement age only after age.
9. One calm card, in plain language, with the why in one line and Skip. No percentages, no jargon.

## Where it surfaces
- Home next-steps card, through Home traffic control (#57): profile questions become candidates on the same 0-1 scale (blocked-by-question 0.7, data-triggered 0.55, background 0.3), so they never outrank a cash dip but do outrank idle suggestions. The cap of two applies after ranking. This also moves #172/#174 toward one ranked queue.
- Ask: when a question cannot be answered for want of a profile fact, the answer says what is missing and offers the question inline ("I need your age to project this. Add it now?").
- A Profile screen lists every question, answer, date, and lets the person edit or clear.
- Profile pack in Ask reads the store (what is known, asked on, what is still unknown).

## Privacy
Answers stay on the device. Ask sends only the fields a question needs (age band is enough for some), same trimming rule as the other packs.

## Proposed first slice
1. Registry + store + pacing rules (pure, unit-tested: two-at-a-time, cooldown, dependencies, triggers).
2. Questions: age, retirement age, retirement-goal-missing, per-account lock-in and emergency tag.
3. Surfaced on Home through traffic control; answers visible in the profile pack.
Not in slice 1: projection engine (#184), Profile screen, insurance, Ask inline prompt.

---
# FINAL QUESTION LIST (11 Oct 2026, v2: adds risk profile)
"Exists" = already asked somewhere in the app today. Tier: A = blocks something now (asked when needed), B = triggered by data, C = background (two at a time).

## 1. About you
| ID | Question | Trigger / condition | Feeds | Tier |
|---|---|---|---|---|
| P01 | Date of birth (or age) | Asked early; also on first long-term Ask | Projection, retirement, risk capacity | A |
| P02 | Planned retirement age | After P01 | Retirement goal, projection | A |
| P03 | Planning age (life expectancy), default 90 | After P02, shown as a default to confirm | Projection | C |
| P04 | Who relies on your money (Exists: household) | After first result | Cash cushion, protection, advice | C |
| P05 | Income type: fixed / salary plus variable / business / commission / multiple / pension | Variable income detected or after 2 months of data | Forecast confidence | B |
| P06 | Expected years of working income (age income stops, default 70) | After P02 | Projection | C |

## 2. Goals and priorities
| ID | Question | Trigger / condition | Feeds | Tier |
|---|---|---|---|---|
| P10 | Top priorities, up to 3 (Exists) | Early | Advice leaning | C |
| P11 | Major goals coming up (home, education, retirement, travel, purchase, debt) | After P10 | Goal setup prompts | C |
| P12 | Most important goal right now | After P11 | Ranking of advice | C |
| P13 | "You have no Retirement goal. Define it now?" | Age 40+ (or retirement within 25 years) and no Retirement goal | Goals | B |
| P14 | "You have dependants but no Education goal. Add one?" | Children in household, no Education goal | Goals | B |
| P15 | Preferred cash cushion (Exists) | After first result | Forecast, dip alerts | C |

## 3. Your assets (asked per account or holding)
| ID | Question | Trigger / condition | Feeds | Tier |
|---|---|---|---|---|
| P20 | Can this be sold any time, or is it locked? | New investment account or holding | Spendable assets, projection | B |
| P21 | If locked: until when? (NPS default age 60; ULIP: end of lock-in date) | After P20 = locked | Projection | B |
| P22 | **RETIRED 16 Oct 2026.** Was: Is this emergency money? Emergency money is now what the Emergency fund goal holds. | (not asked) | Return assumption (7-8 vs 12-15), emergency goal | B |
| P23 | Is this meant for a particular goal? | Account not linked to any goal | Goal funding | C |
| P24 | Property, gold, PF or other assets you own that are not in the app | After net worth is shown and the other-assets line is empty | Net worth | C |

## 4. Risk profile (asked as scenarios, never as "pick a risk level")
Only asked once an investment account or holding exists. Answers combine with what the data already shows (equity share, whether SIPs continued through a fall); where the data contradicts the answer, the app says so gently instead of silently choosing.
| ID | Question | Feeds | Tier |
|---|---|---|---|
| P30 | If an investment fell 25 percent in a downturn, what would you most likely do? (sell / sell some / hold / invest more / not sure) | Risk behaviour | B |
| P31 | When will you need most of the money you invest? (under 3 / 3-5 / 5-10 / 10+ years / differs by goal) | Horizon | B |
| P32 | For long-term investments, which would you prefer? (stability / balance / higher growth with bigger swings / not sure) | Stated preference | C |
| P33 | If your income stopped, how many months could you run on cash without selling investments? (under 3 / 3-6 / 6-12 / over 12) | Risk capacity, emergency fund | C |
| P34 | How much of your total wealth are you comfortable having in one asset or one stock? (under 10% / 10-25% / 25-50% / any) | Concentration alerts | B (fires when one holding passes 25% of market assets) |
| P35 | Have you invested through a fall before? (yes stayed / yes sold / no) | Behaviour confidence | C |
| P36 | Do you have people who depend on this money if something happens to you? (derived from P04, confirm only) | Protection | C |

## 5. Debt and protection
| ID | Question | Trigger / condition | Feeds | Tier |
|---|---|---|---|---|
| P40 | How do you feel about debt? (avoid / manageable / strategic / depends) | Loan or EMI detected | Pay-down vs invest advice | B |
| P41 | Do you have term life cover? Amount? | After household shows dependants | Protection gap | C |
| P42 | Do you have health cover for you and family? Amount? | After P04 | Protection gap | C |
| P43 | Is this loan rate fixed or floating? Which month does it end? | Loan detected with no schedule | Debt pack | B |
| P44 | Card due date and statement date (#177) | Card account added | Cash calendar | B |

## 6. How the app talks to you
| ID | Question | Trigger | Feeds | Tier |
|---|---|---|---|---|
| P50 | When something needs attention, what helps most? (numbers only / options and trade-offs / what to do first / detailed analysis / keep it simple) | First time Ask or Money Coach opens | Tone and layout of answers | B |
| P51 | Allow the app to send summary numbers (no transaction text) to the AI for Ask? | First AI answer | Privacy setting | A |

Total: 31 questions (corrected from 38; see v3 below, which supersedes this list). Slice 1 stays as agreed (P01, P02, P13, P20-P22) plus registry and pacing; P30-P34 are slice 2 so risk gets built once the registry is proven.

## Risk profile: how the answers are used
- Behaviour (P30, P35) and capacity (P33, age, dependants, debt, cash months) are kept separate. A person can be willing but unable to take risk, or the reverse; advice names which one limits them.
- Result is a plain label per goal (cautious / balanced / growth), not one label for the person, because P31 may differ by goal.
- It sets the return range the projection offers (default stays 12-15 percent growth, 7-8 percent emergency) and the wording of warnings. It never recommends a product.
- Re-asked after 12 months, or after a fall of 20 percent or more in market assets (then only P30, because that is when the answer is most honest).

---
# v3 (11 Oct 2026): user's refined list, reviewed, with plain-language wording. SUPERSEDES v2 above.
29 questions in 6 modules (P10-P12 is one question). Added P45 (tax filing), dropped P36 (derived from P04), merged P10-P12.
Asking modes: A = when needed or at first use, B = triggered by data, C = background, two at a time.

## Changes made to the proposed list, and why
1. P22 (emergency money) drives BOTH liquidity and the return assumption (7-8 percent vs 12-15 percent). The proposed note said "not return" which contradicts the decision on 11 Oct.
2. P13 trigger: "age 40, or within 25 years of retirement age, whichever comes first" (for retirement at 60 that is age 35). The proposal's two rules disagreed.
3. P21: the app has no product metadata, so nothing is prefilled from it. Fixed rules by name: PPF 15 years, ELSS 3 years from each instalment, NPS age 60. ULIP: ask (5 years from each premium is the usual rule; confirm).
4. P10-P12 stays "pick up to 3, in order" (the stored priorities are up to 3) and keeps debt, travel and security options.
5. P15 stored in months; rupee amount shown beside it; the existing rupee cushion keeps working. "Essential" comes from the Control/category tags.
6. P05: pension/rent and "more than one source" are separate options.
7. P31 asked per goal or account group, not once.
8. P51 asked at first use of an AI feature, not in onboarding.
9. Every question has "Not sure" where it makes sense and always "Skip".

## Plain-language rules
- One idea per question, at most 5 options, no jargon (not: portfolio, liquid, concentration, horizon, accumulation, regime, floating, matures).
- Use rupees and percentages the person can see; fill from data and ask to confirm.
- One line "why we ask" under every question.
- Reading level: a teenager should understand it without help.

## Wording (what the person sees)
| ID | Mode | Question | Options |
|---|---|---|---|
| P01 | A | When were you born? | Date, or "I'd rather give my age" |
| P02 | A | At what age do you want to retire? | Age (60 suggested, not filled in); Not sure yet |
| P03 | C | Up to what age should your money last? | 85 / 90 / 95 / pick an age. Note: planning too long is safer than too short |
| P04 | C | Who depends on your money? | Only me / Spouse or partner / Children / Parents / Someone else (pick all that apply) |
| P05 | B | How does your income usually come in? | Same every month (salary) / Salary plus bonus or incentives / Business, changes month to month / Commission or per project / Pension or rent / More than one of these |
| P06 | C | Until what age do you expect to earn? | Age (70 suggested); Not sure |
| P10-12 | C | What matters most to you right now? Pick up to 3, in order. | Feel financially safe / Build wealth / Buy a home / Children's education / Retire comfortably / Become debt-free / Travel and lifestyle / Something else |
| P13 | B | You haven't set a retirement goal. Want to set one now? It takes about a minute. | Yes, set it up / Remind me later / No thanks |
| P14 | B | You have children in your household but no education goal. Want to plan for it? | Yes, set it up / Remind me later / No thanks |
| P15 | C | How many months of essential expenses do you want kept as emergency money? (6 months is about ₹X) | 3 / 6 / 9 / 12 / Other |
| P20 | B | Can you take this money out whenever you want? | Yes, any time / Only after a date or age / Some of it / Not sure |
| P21 | B | Until when is it locked? | Date or age; Not sure |
| P22 | B | (retired 16 Oct 2026, see above) | |
| P23 | C | Is this money for something particular? | Pick a goal / Make a new goal / Nothing in particular |
| P24 | C | Do you own anything that isn't in the app? | Property / Gold / PF or EPF / Something else / None / Not sure |
| P30 | B | Say your investments fall by a quarter within a few months. What would you most likely do? | Sell everything / Sell some / Do nothing and wait / Invest more / Not sure |
| P31 | B | When will you need most of this money? | Under 3 years / 3 to 5 years / 5 to 10 years / After 10 years |
| P32 | C | Which would you choose? | Steady, with lower returns / A mix of both / Higher returns, with bigger ups and downs / Not sure |
| P33 | C | If your income stopped today, how long could you manage on your cash and savings alone, without selling investments? | Under 1 month / 1 to 3 months / 3 to 6 months / 6 to 12 months / More than a year |
| P34 | B | {Name} is {31}% of your investments. How do you feel about that? | Fine with it / A bit worried / Not comfortable / Not sure |
| P35 | C | Have you stayed invested through a big market fall (like March 2020)? What did you do? | Stayed invested / Sold some / Sold most or all / Bought more / I haven't been through one |
| P40 | B | How do you feel about loans? | I prefer to avoid them / Fine if manageable / Fine if they help me build wealth / Depends / Not sure |
| P41 | C | Do you have life insurance for your family? | Yes, pure cover (term) / Yes, one that also invests (endowment, ULIP, money-back) / No / Not sure. Then: cover amount |
| P42 | C | What health insurance do you have? | Only through my employer / My own policy / Both / None / Not sure. Then: cover amount |
| P43 | B | Does your loan's interest rate stay the same, or change with the bank's rate? When does the loan end? | Stays the same / Changes / Not sure; then month and year |
| P44 | B | When is your card bill date, and when is payment due? | Two dates (read from the statement when possible) |
| P45 | B | How do you file your income tax? | Old way (with deductions like 80C and 80D) / New way (lower rates, fewer deductions) / Not sure / Someone else files it for me |
| P50 | B | When something needs your attention, how should we explain it? | Just the numbers / A few options with pros and cons / Tell me what to do first / Full detail / Keep it short and simple |
| P51 | A | Can Being Wealthy send totals (never your transaction details) to Google Gemini so it can answer your questions? You can change this any time. Everything else works without it. | Yes / No |

---
# v4 (11 Oct 2026): learn first, ask only to confirm. Adds to v3 (wording in v3 stays; this sets HOW each is asked).
Result of 29 questions: 1 is computed and never asked (P33), 14 become one-tap confirmations, 11 stay real questions, 2 are offers (P13, P14), 1 (P40) moves to the moment of a decision.

## Rule
Every question first runs its "learn from" check on the device. Confidence decides the form:
- High: shown as a statement with Yes / Change. ("Your card statement is on the 12th and payment is due on the 28th.")
- Medium: "We think X because Y. Is that right?" with Yes / No / Not sure.
- Low or none: the plain question from v3.
Inferred answers are stored with source = inferred, then confirmed or asked once the person responds. Nothing inferred is silently used for risk, insurance or tax answers. Inference never sends anything off the device.

## Per question
| ID | Learn from | Form |
|---|---|---|
| P33 months of cover | cash and savings divided by essential monthly spend (already computed) | Computed, shown, never asked |
| P44 card dates | statement date and due date printed on the statement (extract; #177); usual payment day learned from card-bill payments | High: confirm. If the statement has no date, show the learned usual day and ask to confirm |
| P43 loan | loan schedule: EMI, end date, implied rate = interest / opening balance x 12, rate change between periods = floating | With a schedule: confirm. Without one: ask rate and end month |
| P20 can take out | account and statement type: bank, demat, mutual fund = any time; NPS = locked; ELSS (name) = locked 3 years per instalment; PPF = locked; ULIP = locked | Known types: not asked, shown. Unknown type: ask |
| P21 locked until | NPS age 60; PPF 15 years from opening; ELSS 3 years from each instalment date; ULIP 5 years from each premium date; FD maturity from statement | Confirm. Ask only the missing start date (PPF opening, ULIP start) |
| P22 emergency money | liquid, overnight or money-market funds; savings or FD with no goal linked; cash balance | Medium: "Your ₹X in savings and liquid funds looks like emergency money. Right?" |
| P23 goal for this money | goal links already stored; fund names ("child", "retirement"); SIP amounts matching a goal's required monthly | Medium: confirm |
| P15 months to keep | current cushion divided by essential spend | Confirm: "You keep about 4 months. Keep that?" |
| P04 who depends | school or tuition fees, regular transfers to parents or a spouse, family-floater health premium | Medium: "We see school fees of ₹X a month. Do you have children?" Never assumed silently |
| P05 income type | credits: same amount same day each month = salary; spread of amounts; bonus months; number of payers | High: confirm |
| P24 other assets | home-loan EMI = property exists; EPFO interest credits = PF; gold ETF or SGB purchases = gold; rent received | Medium: "You pay a home-loan EMI. Add the home's value?" |
| P31 when needed | linked goal's date | Confirm for goal-linked money. Ask only for money with no goal |
| P35 behaviour in a fall | whether SIPs continued and whether units were sold during a past fall of 15 percent or more, if history covers one | If history covers a fall: confirm what the data shows. Otherwise ask |
| P41 life cover, P42 health cover | premium debits to insurers (name, amount, month); a yearly premium of this size and insurer name suggests the type | Confirm "We see ₹X a year to HDFC Life. Is it term cover?" then ask only the cover amount. Employer cover cannot be seen, so ask once if no premium is found |
| P13, P14 | age, retirement age, children in household, existing goals | Offers triggered by data, not questions |
| P40 attitude to loans | prepayments, EMI count | Not asked in the background. Asked at the moment of "pay down loan or invest?" |
| P01, P02, P03, P06 | none | Ask |
| P10-12 priorities, P30 fall reaction, P32 style, P34 how you feel about one big holding, P45 tax filing, P50 explain style, P51 consent | none (feelings, intent and legal choices; the app can show the facts but not the answer) | Ask |

## New things the app must learn or extract (backlog #190)
1. Card statement due date and statement date from the PDF (with #177).
2. Insurer premium detection: insurer names in the merchant library, yearly or monthly rhythm, amount.
3. Implied loan rate and rate changes from the loan schedule.
4. Income regularity and bonus months from credits.
5. Account and fund type to lock-in rules (NPS, PPF, ELSS, ULIP, FD).
6. Emergency-money candidates (liquid fund, savings, FD without a goal).
7. Home-loan EMI to property prompt; EPFO, gold ETF and SGB signals.
8. Behaviour in a past fall (needs history; otherwise unknown).
9. Confidence and "because" text for every inferred answer, so the app can say why it thinks it.

---
# Slice 1 as built (0.8.0.0, 11 Oct 2026)
Code: src/profile/questions.js (registry, learn, triggers), src/profile/pacing.js (store, skip, pause, never, pick), src/profile/ProfileQuestion.jsx (card input), Home wiring in App.jsx and HomeScreen.jsx, profile pack in src/ask/packs/profile.js.
Questions live: P01, P02, P13, P20, P21, P22.
- Learned, never asked: P20 for stocks and funds (any time) and for NPS, ULIP, PPF, PF (locked). Names are matched on the device: Protean and NPS = NPS; ULIP, Tata AIA, HDFC Life, SBI Life, Max Life, ICICI Prudential Life, Bajaj Allianz Life = ULIP; PPF; PF.
- Confirmed: P21 NPS ("locked until you are 60. Is that right?"); P22 for accounts holding only liquid, overnight, money-market, ultra-short or arbitrage funds.
- Asked: P01, P02, P13, P21 for a ULIP (date or age) and a PPF (year opened), P22 for other fund accounts, P20 for gold, property and similar.
Pacing as built: at most two profile cards, counting the older household, priorities and cushion questions that are still open; best first (blocked-by 0.7, data-triggered 0.55, background 0.3; within a tier by question order, then bigger account first); skip returns after 14 days, then 45, then it is parked; Yes to the retirement offer pauses it 3 days and opens the goal wizard set to Retirement with the years filled in from the two ages; Don't ask again is final; answers are kept on the device and removed by Reset.
What Ask sees: age in a five-year band, the retirement age, and counts of accounts marked locked or emergency. Never the birth date.
Known gaps: see backlog #189, #191, #192.
