# Ask by components: a fixed grid, a catalogue the AI can read, and a way to ask for more (backlog #176, supersedes #175)

Status: DRAFT SPEC for review. No code yet. Builds on #42 (core pack, number check, "What was sent") which stays as built.

## The idea in one paragraph
Every question is four slots: **Component x Scope x Period x Lens**. The app owns the list of components and what is inside each one (a *data pack* built on the device). Gemini is given a **catalogue** of every component, whether this person has it, and how much history it has, so it always knows what exists. It first says which cells it needs (a **plan**), the app builds exactly those packs, and Gemini writes the answer from them. If it finds something is missing it can **ask for more** in a structured way; the app answers from the catalogue or tells the person what to add. It never has to guess, and it never sees a component we did not choose to send.

## 1. Components (what the person has)
| Id | Component | What its pack holds (aggregates, never rows) | Drills into (Scope) |
|---|---|---|---|
| `cash` | Cash today | balance per bank account, cushion, as-of date, how fresh | account |
| `forecast` | Cash forecast | daily balance summary, lowest point and date, biggest dips, upcoming big events (bills, EMIs, card due dates), assumptions | event, month |
| `spending` | Spending | monthly totals, by category and sub-category, change vs average, high/low month, normal month | category, sub-category, merchant group |
| `income` | Income | monthly totals, by source, steadiness, normal month | source |
| `savings` | Savings | savings rate by month, normal month left over | - |
| `bills` | Bills and learned patterns | each pattern the app has learned (bills, EMIs, SIPs, income, **card bill payments**): name, cadence, usual amount, Fixed/Variable, confidence (well-established / still learning / not enough history), last seen, next expected date, whether the person confirmed it; monthly total; changes | item |
| `debt` | Cards and debt | card spend vs paid, outstanding, EMIs, interest where known, due dates | card, loan |
| `invest` | Investments | invested value, monthly contributions, consistency, by holding type | account, holding |
| `networth` | Net worth | owned, owed, change between snapshots, what is missing | asset class |
| `goals` | Goals | target, date, planned monthly amount, progress, gap | goal |
| `channels` | Payment channels | totals and counts by channel (UPI, card, bank transfer, auto-debit, ATM cash, cheque), by month; share of spend | channel, category |
| `accounts` | Accounts | each account: type, balance, money in and out by month, months covered, last statement date | account |
| `profile` | What the app does not know yet (the knowledge store's open items) | counts and kinds of open findings (a payment pattern with no matching account, a pending account, a balance not verified), what the person dismissed or confirmed; never the sample transaction text | finding kind |

Each pack always carries **coverage** (months available vs asked) and **freshness** (days since the latest transaction) and a plain-words **definition** of every field. Packs are small (hundreds of numbers at most).

## 2. Periods and lenses
- **Periods** (computed by the app, never by the AI): this month, last month, last 3 / 6 / 12 months, this financial year (Apr-Mar), last financial year, next 30 / 90 days (forecast), since the start of my data. Ambiguous words ("last year") get a stated assumption plus a one-tap alternative.
- **Lenses**: What is it / How has it trended / How does it compare / Why did it change / What are the biggest items / What is unusual / What if / Can I afford. Each lens fixes what the app computes (trend = monthly series, change %, average, high and low month; compare = two periods side by side; and so on). The AI narrates; it never calculates.

## 3. The catalogue (how Gemini "understands everything we have")
Sent with every plan request, about a page of text, built from the live data:
```
components: [
  { id: "spending", means: "...", status: "available", coverage: "5 months (Apr-Aug 2026)", scopes: ["Food", "Rent", ...], lenses: [...], privacy: "totals; merchant names only if asked" },
  { id: "invest", means: "...", status: "empty", why: "no investment account added", how_to_add: "Upload a demat statement" },
  ...
],
periods: [...], lenses: [...], rules: [...]
```
Three statuses: **available**, **partial** (with what is missing, e.g. "3 of 12 months"), **empty** (with how to add it). Because "empty" is stated, the AI can say "I cannot see your investments because none are added" instead of guessing. The catalogue holds names and availability only, no amounts.

## 4. The three calls
1. **Plan** (replaces the small router). Input: the question, today's date, the catalogue. Output (strict schema): a list of cells `{component, scope, period, lens}` (1 to 3), the voice (Explain or Decide), and `needs_user` if the question cannot be placed ("I don't have a component for that"). Library questions, saved prompts and "Why?" cards skip this call: they already are cells.
2. **Answer**. Input: core pack + the packs for the planned cells + the voice prompt. Output: the structured answer, plus an optional `need_more: [{component, scope, period, lens, reason}]`.
3. **Follow-up** (only if `need_more` came back). The app validates each request against the catalogue and a budget, then either builds the pack and asks again, or replies "not available" with the reason and how to add it. At most 2 follow-ups per question; then the answer is shown with what is still missing stated plainly.

Guards: only catalogue ids are accepted; unknown ids are ignored and logged in the answer's footer; total size is capped; the person sees each extra pack in **What was sent** (and, for the privacy tier below, can decline). Numbers by reference and the number check from step 1 apply to every pack.

### 4-pre. Who decides which components a question uses
The app owns the menu; the AI proposes; the person has the last word.
1. A chip or library question **declares** its components (the decision templates are fixed lists, e.g. "Can I afford" = cash + forecast + goals + spending).
2. For free text, the Plan call proposes 1 to 3 cells from the catalogue; the app validates them (only catalogue ids, cap of 3).
3. Every answer shows "Based on: ..." as removable chips plus "Add more"; the person can drop or add a component and re-ask.
4. Extra components the AI later asks for are one-tap suggestions (4b).

### 4a. Three kinds of question, so not everything goes to the AI (user direction 10 Oct)
- **Look up** (a data question: "What is my cash?", "What did I spend on Food in August?", "Next card due date"): the app answers from its own numbers. No AI call. It shows the figure, the period, its source and a "Why?" / "Explain this" button.
- **Explain** (why / what changed / what is unusual): AI call with the packs for the cell. Offered from a look-up answer by one tap.
- **Decide** (afford / what if / should I): AI call with the cross-component decision template.
**How Instant vs AI is decided:** by the lens, a fixed property in the catalogue, never by the AI at run time. Lenses the app can fully compute and show (What is it, Biggest items, Compare as numbers, Trend as a series, Next due, Total) are **Instant**. Lenses that need a cause, a judgement or a trade-off (Why did it change, What is unusual, What if, Can I afford, Should I) are **AI**. Every Instant answer has an "Explain this" button that turns it into an AI question with the same cell. Edge cases default to Instant plus the Explain button.
Each catalogue question carries its kind; free text is classified into one of the three by the Plan step, and a Look-up needs no AI at all when local rules can place it.

### 4b. The person can add a component to a question
Instead of a hard cap only the app decides, every answer shows "Based on: Spending (Food, 6 months), Cash forecast" with an **Add more to this question** control listing the other components (with their status). Tapping one builds that pack, shows it in What was sent, and re-asks. Gemini's own `need_more` requests appear as one-tap suggestions ("It also wants: Food by merchant. Add?") rather than being fetched silently when they go beyond Tier 1. The automatic cap of 2 stays only as a runaway guard.

## 5. Privacy tiers per pack
- **Tier 1, aggregates** (totals, series, percentages): sent without asking.
- **Tier 2, names** (merchant names, item names, goal names): sent only when the lens or scope needs them (biggest items, a merchant group); shown in What was sent.
- **Tier 3, rows**: never sent. "List my Zomato orders" is answered on the device.

## 6a. Layout learned from a research-assistant screen the user shared (10 Oct; two phone screenshots, not the live site)
- A row of **component chips** sits at the top of Ask (Cash, Forecast, Spending, Income, Savings, Bills, Debt, Investments, Net worth, Goals). Tapping one picks the component; nothing needs routing.
- Under it, **starter chips for that component**; some carry an **inline dropdown** for the scope or period ("Spending check [Food v]", "Trend [last 6 months v]"). A "Pick up where you left off" row shows recent and saved questions; ours is ranked by what is happening in the data.
- The **question box is pre-filled with the template text** and the fill-in words ([category], [period]) are highlighted so typing replaces them. The box always shows exactly what will be asked. A library icon and the send button sit inside the box.
- **"Browse all N questions"** opens a bottom sheet (full-width on desktop): component groups, then lens groups with counts, then questions. We also grey out questions the data cannot answer, with the reason.
- **Our difference:** each chip and library row is marked **Instant** (looked up on the device, no AI) or **AI** (Explain or Decide). A picked chip already is a cell, so no Plan call is needed; only free text uses it.

## 6. The person's side
- **Sentence builder** (primary on the empty state): "I want to ask about [Spending v] [Eating out v] for [last 6 months v] - [How has it trended? v]". Options not available are hidden or greyed with the reason (no forecast under 3 months; no investments added).
- **Ranked questions**: the question list per component, ordered by what is happening in this person's data ("Food is up 44% on your average: why?" first).
- **Sentence builder stays with free text:** when the person types, the app shows "I understood: Spending > Eating out > last 6 months > Trend" as the same editable chips under the box, so the builder doubles as a confirmation they can correct before anything is sent.
- **Free text** still works: it goes through the Plan call and lands on the same cells, so typed, Home and "Why?" behave identically.
- **Home "Why?"** carries its cell (for example `forecast` / the event / next 90 days), so the AI sees the bills behind a dip.
- **Saved prompts** keep their `[category]` / `[amount]` placeholders; a placeholder fills a Scope slot.

## 7. First question catalogue (about 50; * = Decide voice)
**Cash today**: Where is my cash right now? - Which account holds most of it? - Is my cash enough for a normal month? - How old is this balance?
**Cash forecast**: When is my cash lowest, and why? - Will my cash get tight in [month]? - What big bills land in the next 30 days? - What does the forecast assume? - What happens to my lowest point if I skip [event]? *
**Spending**: How did I do this month? - Which category grew most? - What is unusual this month? - How has [category] trended over [period]? - Which merchants drive [category]? - What is my biggest category? - What is a normal month for me? - Where could I cut back? * - How does this month compare with last month?
**Income**: Is my income steady? - How much came in this month vs normal? - Where does my income come from?
**Savings**: What is my savings rate? - Why did it change? - How much is left in a normal month?
**Bills that repeat**: What do I pay every month in total? - Which bills went up? - What is due in the next 30 days? - Which repeating items might I have forgotten?
**Cards and debt**: What is my card spend made of? - Am I paying cards in full? - What do my EMIs add up to? - When is the next card due?
**Investments**: Am I investing every month? - How has my invested amount grown? - Is my monthly investing on plan? - What mix do I hold?
**Net worth**: What is my net worth? - What moved it? - What is missing from this number?
**Goals**: Am I on track for [goal]? * - What monthly amount closes the gap? * - What if I invest [amount] more? * - Can I afford [amount] now? *
**Across components (decision templates)**: Can I afford [amount]? * - What if my income dropped by [%]? * - Can I skip this month's investing? * - How long could I last without income? *

## 8. What happens to what exists
- The ten built-in prompts become cells; saved prompts become user templates on the same grid.
- `router.js` becomes the slot-filler (local rules for the obvious ones, the Plan call for the rest); the bundle builders become pack builders taking a period and a scope.
- Core pack, number check, "What was sent", the Ask screen and Home bar wiring stay.
- The scripted engine stays as the no-key fallback only.

## 9. Build order (each step shippable and tested)
1. Component packs for spending, income, savings, forecast, cash (pure code + tests, with coverage and definitions).
2. Catalogue builder (statuses, scopes, how-to-add) + tests.
3. Plan call + slot-filler + validation; free text and Home use it.
4. Need-more loop with caps and visible follow-ups.
5. Remaining packs (bills, debt, invest, networth, goals, profile) and the decision templates.
6. Sentence builder and ranked question list.
7. Eval set (#39): every cell run against the demo data; check numbers, coverage statements and the "empty" behaviour.

## Decisions I need from you
1. Component list above: add, remove or rename anything? (For example, should Bills and Debt be one?)
2. Tier 2 (merchant names; now: suggested to the person as a one-tap add, see 4b): send only when needed and show them (proposed), or ask each time?
3. DECIDED: the person can add components to any question (4b); the cap of 2 is only a guard.
4. Sentence builder as the main entry on the empty state, with free text below it?


## Addendum 10 Oct: the knowledge store and learned patterns (user question on card payments)
- The knowledge store holds the app's **open findings** (missing accounts, pending accounts, dismissals); the **learned patterns** (cadence, usual amount, Fixed/Variable, confidence, next expected date) live in the commitments and cash-flow events. Both matter to Ask, and they are different things.
- **Learned patterns go in the Bills component** (renamed "Bills and learned patterns"), with the confidence and whether the person confirmed it, so the AI can say "still learning this pattern" rather than state it as fact.
- **The knowledge store's open items go in the Profile component**, as counts and kinds only. The stored evidence samples (raw description text) are never sent.
- **Card payments:** the usual payment day, usual amount, confidence and next expected payment come from the learned pattern for the card-bill payments. This is the *usual payment day*, not the bank's due date; the pack labels it that way until the due date is captured (#177).
- The raw store is never shared as a whole: only these derived views, each with a plain definition and a tier.

## Addendum 10 Oct (2): Profile reads three sources today
Profile (what the app does not know yet) combines: (1) the knowledge store's open findings and pending accounts (counts, kinds and titles; never evidence samples); (2) what the person told the app: household, priorities in order, when each was answered; (3) the review-card answers (`cardAnswers`). Until the single consolidated store exists (backlog #178) the pack reads these three and the catalogue treats them as one component.


## Addendum 11 Oct: what counts as spending, and control totals (#179, #180, #181)
- **One rule, the Cash Flow screen's:** spending = rows whose category is Expense; a refund (Expense credit) subtracts. Transfers (to yourself, to others, debt payments, card bills paid from the bank), investments and income are never spending. They are shown beside it as "not counted as spending", so every rupee that left an account appears once.
- **Categories vs groups:** Household and Personal are the Expense sub-categories. The breakdown people mean is the merchant group (Rent, Grocery, Eating Out); the pack reports groups, other groups and the part not in any group, and (on the device only) single merchants.
- **Control totals** travel with the pack and are checked before anything is sent: months, categories and groups add up to the total; each month equals a plain re-sum of the Expense rows; money out is fully accounted for; spending = purchases minus refunds. A failed check stops the send and says which one.
- **Send only what is needed:** core facts are trimmed to the components in the question; the catalogue in an answer call has no scope names; the number check runs against what was sent. The model may not add, subtract or average figures: if a figure is not in the data it is named to the person.


## Addendum 11 Oct (2): long-horizon questions (#184) and what "normal" means (#183)
**"Normal" is now named.** Core facts carry the average (mean), the median (typical month) and the last three months, for money in and for spending, counted over months that have data. On the user's data, income mean ₹1,11,452 vs median ₹19,430: for lumpy income the average alone misleads.

**Why the AI cannot answer "will I last 30 years?" from the 92-day forecast.** The forecast is a day-by-day walk of known bills and learned patterns; repeating it for 30 years just compounds guesses. And the AI must not do arithmetic (it adds and rounds wrongly, and the number check would flag it). The answer depends more on the assumptions than on the data, so the assumptions must be visible and the person's to change.

**Proposal: a Long-term component, computed on the device.**
- *Inputs, all shown and editable before and after:* horizon (from the question, 30 years); starting spendable assets (bank + market investments; provident fund, gold and property excluded by default, with a toggle); monthly spending basis (last 3 months, average or median: all three shown); monthly income basis (median, average, or none); inflation on spending; return on spendable assets; goals as costs in their target year (existing goal maths).
- *Outputs (named metrics the AI cites by reference):* the year spendable assets run out, or "lasts the whole horizon"; the starting amount that would be enough; shortfall or surplus; a yearly table; the same under each basis; sensitivity to return and inflation.
- *Control totals:* each year closes as opening + income - spending + returns; the closed-form present value of the withdrawals reproduces the simulated depletion; the starting assets equal the net worth split.
- *The AI's job:* explain, say which assumptions drive the result, point out when the answer flips with them, and suggest which assumption to change. Never a computed figure of its own.
- *Decisions needed from the person:* default inflation (proposal 6%) and return (proposal 8% on a blended mix); whether income continues (proposal: show median-income, average-income and no-income side by side); whether provident fund, gold and property count (proposal: no, with a one-tap "include"); retirement age if income stops.


## Addendum 11 Oct (3): long-horizon projection, decisions and where it lives (#184, #186, #187, #188)
**Decisions from the person (11 Oct):** use cash and market-linked assets; inflation as in the goals; return 12-15% on assets not tagged as emergency, 7-8% on the emergency fund; income at the average; income stops at 70.

**Correction.** An earlier reading said only about ₹24 lakh was spendable. That came from a bug (#186): the "invested" fact was one account's last statement. On the 9 Oct backup, bank balances are ₹6,61,894 and the latest statements are Groww mutual funds ₹3.78 Cr, Zerodha ₹2.25 Cr, Kotak Neo ₹59.3 L, Tata AIA (ULIP) ₹22.3 L and Protean (NPS) ₹17.4 L: about ₹7.02 Cr market-linked. Other assets (provident fund, gold, property) are nil in this data.

**What "spendable" means.** My word, not the app's: assets that can be turned into cash to pay living costs. For this person: bank plus mutual funds, equity and ULIP. Not NPS (locked until 60; counted from then, or left out as a reserve). Emergency-fund holdings are included but grow at the lower rate.

**Where it is built.** Retirement already exists as a goal type (inflation default 8%), but the Goals wizard is the generic one-off-cost form: cost today, years, inflation, return, SIP. It does not ask current age, retirement age, how long to fund, or spending after retirement, and it treats retirement as one lump target, not years of spending. So the projection is built as the engine behind a proper Retirement goal; Ask's Long-term component reads that goal's assumptions and the same engine, so the Goals screen and Ask can never disagree. Assumptions live once (with the goal and the profile, #178).

**Engine (pure, tested):** monthly steps from today to life expectancy. Before the income-stop age: income at the average, spending at the chosen basis (last 3 months, average or median; all three shown), inflation on spending. After: no income. Assets split into three buckets with their own return (growth bucket 12% base / 15% optimistic; emergency bucket 7.5%; NPS locked until 60). Goals with a target year draw from the growth bucket in that year. Outputs by reference: age or year the money runs out (or "lasts to life expectancy"), shortfall or surplus at the end, the starting amount that would be enough, yearly table, each basis and return side by side. Control totals: each year closes as opening + income - spending + returns - goal draws; the sum of yearly returns equals closing minus opening minus flows; starting buckets add up to the net worth split.

**Inputs still needed from the person:** current age (#188), life expectancy (proposal 90, editable), which holdings are the emergency fund (the goal already assigns them), NPS treatment, and whether ULIP has a lock-in left (#187).

## Addendum 11 Oct (4): long-term outlook built (#184), 0.8.1.0
Where it lives: a standalone engine, src/projection/longTerm.js (pure), fed by src/projection/inputs.js (what the app knows plus the profile answers). Not part of the 92-day cash forecast (that stays short-term and event-based) and not inside the goal (goal maths is per goal). Ask reads it as the component "Long-term outlook"; the Retirement goal will read the same engine (#193), so the two can never disagree.
Model (annual): income at its average until the stop age (default 70); spending plus tax rise with inflation (the Retirement goal default of 8, or the goal's own); surplus goes to the growth pot; shortfalls come from the growth pot, then the emergency pot; locked money joins the growth pot at its unlock age. Withdrawals are taken before the year's growth, which is slightly cautious.
Pots: growth (market money not marked emergency), emergency (cash and money marked emergency), locked (NPS to 60 unless corrected; ULIP only if its lock-in end is known).
Return cases: low 12 / base 13.5 / high 15 percent on growth money, 7 / 7.5 / 8 on emergency money and cash, and a stress case at 8 / 6 percent so the answer is not only as good as the optimistic range.
Learned from the data: average income and spending (months with data), tax paid (by name), lock-in kind, bank cash. Asked: age, retirement age (and later planning age, income stop age, spending after retirement). Left out and said so: PF, gold, property.
Every answer shows its assumptions and notes ("Protean is counted as locked until 60", "Averages come from only 4 months").
Instant: Will my money last? and the year-by-year view. AI (numbers checked against the pack): what if returns are lower.
