# Home redesign: See, Understand, Act, Explore (proposal, 10 Oct 2026)

Status: step 1 built (0.7.0.0): panes, Settings menu, Home + Ask nav, Explore tiles. Steps 2-3 open. Backlog #172, #173, #174.

## 1. Why
Today's Home (screenshot "Homescreen4") puts nine cards on one scroll: cash, net worth, 3-month forecast, patterns (a long list), worth your attention, next step, plus "finish sorting", profile questions and backup status further down. Above it sit nine header buttons and twelve navigation items. Each card is good alone; together they compete, and the person cannot tell which one to read first.

Principle: **one question per pane, three things at most per card, one primary action per pane.**

## 2. The four panes
Order is a story: *Where am I? Why does it look so? What should I do? Where is the rest?*

| Pane | Question it answers | Contents (from today's cards) | Never contains |
|---|---|---|---|
| **See** | Where do I stand today? | Cash today. Net worth (own / owe). 3-month cash line with the lowest point as ONE sentence. Freshness pill ("Up to date through 2 Oct"). One signal line when something needs attention. | Lists, patterns, questions |
| **Understand** | Why does it look this way, and how sure are we? | Patterns learned (the "Scapia 15x" list, collapsed to top 5 + "all 33"). A normal month (in / out / left). What the forecast assumes. History and coverage (months per account, gaps, what more history unlocks). What we do not know yet. "How is this calculated?" drawer on every figure (#44). | Anything the person must answer |
| **Act** | What should I do next? | ONE ranked queue: the top item is large ("Do this next"), the rest compact. Fed by the existing traffic control: worth your attention (max 3), next step, finish sorting N merchants, profile questions (cushion, household, priority), backup nudge. Empty state: "Nothing needs you today." | Charts, explanations |
| **Explore** | Take me into the detail. | Tiles: Cash Flow, Net Worth, Investments, Debt, Goals, Ask (Analyst and Money Coach). A second group "Your data": Upload, Review, Rules, Accounts, Recurring, History and coverage, Backup. Each tile has a live one-line subtitle ("Review: 33 to finish"). | Anything that is not a doorway |

## 3. Navigation
- A segmented control under the page title: **See | Understand | Act | Explore**. Act carries a count badge; See carries a small dot only when data is stale.
- Sideways movement: swipe on touch, left/right arrow keys on desktop, buttons on click. Pane slides 180 ms; with "reduce motion" it simply swaps.
- Built as ARIA tabs (tablist / tab / tabpanel), not a carousel: only the active pane is visible and focusable, so nothing hidden can be tabbed into.
- Deep links: `#home/see`, `#home/act`. Returning from a drill-down screen lands on the pane you left. Opening the app always lands on See.
- "Why?" next to a figure opens Ask, as today. A persistent Ask button stays on all four panes.
- Wide screens keep the same tabs (no second navigation style to maintain). A side rail is an option if you prefer; see questions.

## 4. Wireframes (real numbers from the current screenshot)
```
SEE
+----------------------------------------------------------+
| Home                         (o) Up to date through 2 Oct |
| [ See ] Understand  Act (4)  Explore                      |
+----------------------------------------------------------+
|  YOUR CASH TODAY                                          |
|  Rs 6,41,792                                    Why?      |
|  Net worth  Rs 7,07,44,473   (own 7.08 cr, owe 72,101)    |
|                                                           |
|  NEXT 3 MONTHS     ____        Lowest point: -Rs 3,92,141 |
|  Today  \___  \__________o     around 1 Jan 2027          |
|                                                           |
|  ! Cash dips below your cushion around 1 Jan.  See Act -> |
+----------------------------------------------------------+

UNDERSTAND
|  A NORMAL MONTH   In 1,10,000 - Out 96,000 = 14,000       |
|  WHAT WE'VE LEARNED  (8 months of history, stronger)      |
|    Scapia 15x - nasreen 8x - Netflix 8x - ... all 33 ->   |
|  THE FORECAST ASSUMES  your bills that repeat + usual     |
|    spending. No cushion set, so no line shown.            |
|  WHAT WE DON'T KNOW YET  cushion - SBI card - investments |
|  HISTORY  Bank 8 mo - Card 3 mo (July missing)  Add ->    |

ACT
|  DO THIS NEXT                                             |
|  You seem to invest via Axis Mutual Fund.                 |
|  [ Add investments ]        Why we think so (collapsed)   |
|  ----------------------------------------------------    |
|  Finish sorting 33 merchants (about 4 min)           ->   |
|  Set a comfortable cash cushion                      ->   |
|  Back up now (last: 1 day ago)                       ->   |

EXPLORE
|  [Cash Flow] [Net Worth] [Investments] [Debt] [Goals]     |
|  [Ask]       "Ask about your money..."                    |
|  YOUR DATA   Upload - Review 33 - Rules - Accounts -      |
|              Recurring - History - Backup                 |
```

## 5. Rules that keep it uncluttered
1. See shows at most three numbers and one sentence of signal. Nothing to scroll on a phone.
2. A card holds one idea. Anything longer than five lines collapses behind "Show the working".
3. Questions only live in Act. Explanations only live in Understand. A figure never asks for an answer.
4. Act is ordered by the traffic control that already ranks items; the top one is shown large, the rest as single lines. Maximum 5 lines, then "and N more".
5. Urgency is never hidden by the tabs: the Act badge and the one-line signal on See carry it.

## 6. States
- **New / demo:** See shows the first-look sentence; Act is the onboarding next step; Understand explains what more history unlocks; the demo banner stays on all panes.
- **Stale data:** See switches "today" to "as of <date>" and shows the dot on the tab; Act's top item becomes "Add a newer statement".
- **Nothing to do:** Act reads "Nothing needs you today" and links to Explore.
- **Missing data in a domain:** its Explore tile says what to add ("Investments: add holdings") instead of a blank.

## 7. What moves where from today's code
`HomeScreen.jsx` keeps its data props and the Ask layer. Cards are regrouped (no card is rewritten): cash/net worth/forecast to See; patterns, normal month, evidence and history to Understand; attention, next steps, deck, profile questions, backup to Act; navigation targets to Explore. New: a small `HomePanes` wrapper (tabs, swipe, keyboard, deep links) and an `ExploreGrid`. Engine, traffic control and numbers are unchanged, so the "every figure equals the engine" tests carry over.

## 8. Related clutter, outside this scope (suggested as a follow-up)
The header's nine buttons (Licensed, About Us, Take a tour, Dark, Classic view, Backup, Auto-backup, Restore, Reset, plus AI names) and the two navigation rows are what make the page feel busy before Home even starts. Proposal: one "Menu" (settings, backup, restore, theme, tour, reset) and the primary nav reduced to Home / Ask, because Explore now carries the rest. That is a separate change.

## 9. Build plan and tests
1. HomePanes shell with the four panes holding today's cards regrouped (no content change). 2. See and Act refinements (single signal line, ranked queue). 3. Understand and Explore grids. 4. Header/menu cleanup (separate approval).
Tests: browser test for tab order, arrow keys, swipe, deep link, badge counts, focus never lands in a hidden pane, return-to-pane; existing Home acceptance tests re-pointed at the new containers; hook-count and golden suites unchanged.

## 10. Revision, 17 Oct 2026 (user decisions; not built; backlog 310 to 317)
Replaces sections 2 and 4 where they differ. Explore stays its own screen.

**See** is tiles, each with a headline number and a direction: Cash (with the 3-month forecast chart), Net worth, Income, Spending, Savings, Investments, Goals, Protection. Headline is the latest complete month. Direction is against the person's usual month; an arrow shows only when the change is bigger than that person's own normal swing, otherwise 'about the same as usual'. A 6-month sparkline sits on each. Arrow shows direction, colour shows good or bad. Investments shows value, what was put in this month (part of Savings) and 'Invested X, worth Y' with no percentage, because the app computes no investment return. Goals shows funded share; Protection shows months of cover.

**Understand** is the workings, one section per tile. Income, Spending and Savings are worked by spending group (each group: this month, usual, direction), not as an equation; Savings is income, then each group, then what is left; Income is by source (to confirm).

**Act** keeps its name and has four lanes:
1. Alerts and Questions (top): live alerts and anything that asks the person for something. Not in the inbox; they go when answered or resolved; Snooze stays.
2. A. What is building wealth.
3. B. What is threatening it (includes idle cash).
4. C. What is protecting it.
Lane cards are an inbox: Unread (shown), Read (separate view), Dismissed (bin for 30 days, then the content is deleted but a marker keeps the episode from returning). A card is a frozen copy of what it said when it fired. Each learner gives an episode key with no numbers in it.

**Lane rule.** A finding goes where it says, never judged against an outside benchmark. 'Right' means relative to the person's own choices (cushion, goal amount) or their own earlier months. Wording stays factual, with no praise.

**Placement today.** B: goal behind target, L40, L41, L42, L44, L45, idle cash L16. C: L27, L28, a premium with no policy. A: nothing built yet (backlog 314).

**Build order.** 1 Lanes and layout, no states. 2 Inbox states, bins and backup. 3 See tiles. 4 Understand workings. 5 Lane A learners. Steps 1 and 2 change the Home tests (badge, browser-threats, hook count).

