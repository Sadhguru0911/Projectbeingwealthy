# Home traffic control: how it works today (19 Oct 2026, version 0.9.13.12)

Status: a description of the code as it stands. Nothing here is a proposal. Where the code does something the design documents do not say, it is listed in section 9 as an observation, not decided. Companion to LEARNER_LAYER.md (principle 8: learners derive, the surfacing layer decides what to show first) and HOME_REDESIGN.md (the Act redesign, not built).

Sources read: `src/inference/homeTrafficControl.js` and its test, `src/App.jsx` (`homeCandidates`, `homeFeed`, `nextStepsBase`, `nextStepsForHome`, `attentionItemsForHome`, `helpMeUnderstandItemsForHome`), `src/home/HomeScreen.jsx`, `src/inference/knowledgeStore.js`, `src/profile/pacing.js` and `questions.js`, `src/accounts/status.js`, `src/projection/freeCash.js`.

## 1. What it is, in one paragraph
Everything that wants to appear on Home (a missing card, a question, a cash warning, a learner finding) is first turned into one common shape, a **candidate**, with a score from 0 to 1. One small function, `selectHomeFeed`, then sorts all candidates by score and splits them in two by a single test: does the candidate carry an **action**? Candidates with an action become **Next steps** (no limit). Candidates without one become **Worth your attention** (at most 3). `App.jsx` then adjusts the Next steps list (a fallback ladder, a merged "richer picture" card, a conflicts card) and hands both lists to the Home screen. Nothing else decides what is shown, except a few separate lists that do not pass through it (section 7).

## 2. The flow
```
detectors and learners ──► candidates (id, title, body, score, action, evidence, + extras)
                                   │          built in App.jsx `homeCandidates`
                                   ▼
                    lane and stance tags added (0.9.13.11; do not affect ranking)
                                   ▼
                    selectHomeFeed(candidates)      ← src/inference/homeTrafficControl.js
                    sort by score, highest first
                    ├─ has an action  ──► nextSteps  (no cap)
                    └─ no action      ──► attention  (cap 3)
                                   ▼
        nextStepsBase  (App.jsx)               attentionItemsForHome (App.jsx)
        - under 3 months: replaced by one      - plain copy of title, body, id,
          "Add more months" card                 evidence, why, lane, stance
        - "add an account" items merged
          into one card
        - fallback ladder if the list is empty
                                   ▼
        nextStepsForHome: conflicts card put first when any merchant is filed two ways
                                   ▼
        HomeScreen: See pane signal line · Act pane: Worth your attention, Next steps, Sorting
```

## 3. The candidate
Fields: `id` (set only for a persisted Knowledge Item, so it can be snoozed; null otherwise), `title`, `body`, `score` (0 to 1, one scale for every source), `action` (`{ label, act }` or null), `evidence` (short strings for the Evidence or Why? link), and optional extras: `inlineType` (the answer is taken in place on the card), `why` (`lowest`, `card` or `goal`, used by Ask), `learner` (L16, L27, L28, L40 to L45), `lane` and `stance` (0.9.13.11).

Three constructors in `homeTrafficControl.js`: `cashDipCandidate` (score 0.95), `cardBillDueCandidate` (0.6), `goalShortfallCandidate` (0.45). All three have `action: null`. `fromKnowledgeItem` converts a stored item and keeps the score it was given when created.

## 4. The one decision rule (`selectHomeFeed`)
1. Sort all candidates by score, highest first. The sort is stable, so equal scores keep the order in which they were added (section 5 lists that order).
2. **nextSteps** = every candidate with an `action`. No cap. (The design reason, from the code comments: a person with four real untracked cards should see four, not one.)
3. **attention** = every candidate without an `action`, first 3 only (`attentionLimit`, default 3).

It knows nothing about months of history, lanes, sources, snoozes or who produced a candidate. That gating happens where each candidate is built.

## 5. Every source of candidates
In the order they are added in `homeCandidates` (this is the tie-break order). "Next step" or "Attention" is the list it lands in, which follows only from whether it has an action.

| # | Source | When it is built | Score | Action | Lands in | Notes |
|---|---|---|---|---|---|---|
| 1 | Knowledge Items (missing card, loan, investment, bank account, insurance) | Item is unresolved and not snoozed | 0.8 / 0.5 / 0.25 for High / Medium / Low confidence, plus 0.02 per matching transaction up to 0.15 (so at most 0.95) | add a statement | Next step | Snooze button (30 days). Several of these are merged into one card (section 6) |
| 2 | Household question | not answered, 1+ month of history | 0.65 | Answer (in place) | Next step | counts against the two-question limit |
| 3 | Priority question | not answered, 1+ month | 0.6 | Answer (in place) | Next step | counts against the limit |
| 4 | Family confirm (a person a policy named) | one waiting | 0.7 | Answer (in place) | Next step | one at a time |
| 5 | Name confirm (a name read from a statement) | one waiting, only if no family card | 0.68 | Answer (in place) | Next step | one at a time |
| 6 | Profile questions | slots = 2 less the open cards above (including an unset cushion) | tier A 0.7, B 0.55, C 0.3 | Answer (in place) | Next step | Skip, or Never from the third ask |
| 7 | Stale account | open bank or card account, last activity over 30 days ago, not snoozed; 1+ month | 0.85 | Answer (in place) | Next step | at most 2 |
| 8 | Free cash to park | 1+ month, cash known, balance not older than 30 days, free cash exists, not snoozed | 0.87 | "Not now" (30-day snooze) | Next step | |
| 9 | Cash may run out | same gate, projected cash goes below zero in 30 days | 0.89 | Open Cash Flow | Next step | lane: alerts |
| 10 | Learners L40, L41, L42, L44, L45 | whatever the learner finds | L40 0.7, L41 0.66, L44 0.58, L45 0.57, L42 0.54 | Open Cash Flow / goals / investments / recurring | Next step | |
| 11 | L16 idle cash | learner finds cash free at every month-end | 0.5 | Open Cash Flow | Next step | |
| 12 | L28 emergency money in the bank | cash set aside in the goal | 0.52 | Open goals | Next step | |
| 13 | L27 no Emergency fund goal | 1+ month, no goal of that type | 0.55 | Open goals | Next step | |
| 14 | Planned spend cash may not cover | a Short-term goal date | 0.9 | Open goal | Next step | at most 2; lane: alerts |
| 15 | Money set aside leaves less free | planned spends reduce free cash below the cushion | 0.86 | Open goals | Next step | lane: alerts |
| 16 | Yearly check ("was that a normal year?") | an occasional-spend group with a full year of statements, unanswered | 0.8 | Answer (in place) | Next step | one at a time, biggest year first; "later" is 30 days |
| 17 | Cash cushion not set | no cushion, 1+ month | 0.7 | Set your cash cushion (in place) | Next step | |
| 18 | **Cash dip** | 3+ months and a cash projection, and projected lowest cash is below 70% of cash today | 0.95 | none | **Attention** | |
| 19 | **Card bill due** | 3+ months and a projection, a credit card exists, a bill leaves within 10 days | 0.6 | none | **Attention** | |
| 20 | **Goal behind plan** | 3+ months and a projection, goal set, investments held, and a goal's SIP shortfall above zero | 0.45 | none | **Attention** | |

Because every learner finding and every question carries an action, the only things that can reach "Worth your attention" today are rows 18, 19 and 20.

## 6. What `App.jsx` does to the Next steps list after the control room
1. **Under 3 months of history:** the whole list is replaced by one card, "Add more months". Nothing else is shown in Next steps, even if candidates exist (questions, a learner finding).
2. Otherwise each ranked candidate is turned into a step (title, body, button label, act, evidence, id, the extras for in-place answers, lane and stance).
3. **"Add another account" items are merged.** Every knowledge-store step that adds a statement (cards, loans, investments, other bank accounts, insurance) becomes one card, "Want to make the picture richer?", with one line per kind, placed where the first of them stood. It snoozes all of them together.
4. **Fallback ladder, only if the list is empty:** no goal set gives "Set a goal target"; under 12 months gives "Add earlier months"; otherwise "You're all set". Only one fallback card is ever shown.
5. **Conflicts:** if any merchant is filed in more than one way, a "N conflicts to check" card is put first (and "You're all set" is removed). Skipped in demo mode.

The attention list is copied unchanged (title, body, id, evidence, why, lane, stance).

## 7. What reaches the screen
**Act pane** (`HomeScreen.jsx`):
- **Worth your attention:** the attention items. Each shows its title and body, then a "Why?" link when Ask can answer it for that kind (`lowest`, `card`, `goal`), otherwise the Evidence link. No Snooze and no Dismiss. Empty text: "No material changes requiring your attention", with a note when there are under 3 months.
- **Next steps:** every step in order, separated by lines. A Snooze button shows only for steps that have an `id` (knowledge items and the merged card). Below the text, one of: the in-place control for its `inlineType` (cushion, household, priority, stale account, free cash "Not now", yearly check, name, family, profile question), or its button.
- **Sorting:** not from the control room. It shows "Finish sorting N merchants" (the review deck), or "Review the N still incomplete", or "Everything is complete".

**See pane:** if any attention item exists, a signal line shows the first title with "(+N more)" and links to Act.

**Act badge:** attention count + next steps count + 1 if the sorting deck has merchants. It counts every entry, fallback cards included.

**Not through the control room:** "Help me understand your money" (up to 3 recurring payments seen twice or more, with no linked account, not debt payments, whose latest row is not fully categorised) is built separately in `helpMeUnderstandItemsForHome`; the Sorting block; the conflicts card is added after it.

## 8. What is remembered, and how a card goes away
| Kind | Gone when | Comes back |
|---|---|---|
| Knowledge Item (missing object) | resolved: the account is added (the app resolves it itself, kept 90 days then pruned); or dismissed by the person (kept for ever, never re-raised); or snoozed 30 days | snooze returns by itself; if the account is later deleted, an item the app resolved reopens; a person's own dismissal never does |
| Free cash card | "Not now": 30 days | after 30 days |
| Stale account | answered (add a newer statement, balance unchanged as of today, or closed on a date) or put off for 14 days | after 14 days |
| Profile question | answered, skipped, or "Never" (offered from the third ask) | a skipped question returns after 14 days, then 45, then every 45; answered ones never return |
| Yearly check | answered (asked again after a year), "later" (30 days), or "don't ask again" | as stated |
| Household, priority, name, family | answered | no |
| Cash dip, card bill, goal behind, cash may run out, planned shortfall, squeeze, learner findings | when the data no longer shows them | recomputed every time; nothing is stored, so there is nothing to snooze or dismiss |

Dismissal exists in the code for Knowledge Items (`dismissKnowledgeItem`, passed to Home as `onDismissItem`), but **no button for it is rendered in the Act pane today**; only Snooze is. (Dismissing a learner finding is parked, backlog 325, and is a different thing: learner findings store nothing.)

## 9. Observations from reading the code (not decided; for the backlog)
1. **Learner findings sit in Next steps, not in Worth your attention.** They carry an "Open ..." button, so the split sends them to Next steps. Only a cash dip, a card bill and a goal behind plan can be in Worth your attention.
2. **Under 3 months, Next steps is only "Add more months".** Questions that need only 1 month (household, priority, cushion) are built but not shown until the third month.
3. **Fixed numbers in this layer:** the cash dip fires when the projected lowest cash is below 70% of today's cash (the card text compares with the cushion, but the trigger does not); a card bill counts as due within 10 days; accounts are stale after 30 days; snoozes are 30 days (knowledge items, free cash, yearly "later"), 14 days (a stale account), and 14 then 45 days (a skipped profile question); at most 2 profile questions, 2 stale accounts, 2 planned shortfalls; the attention cap is 3. All are hand-set and none is derived from the person (compare LEARNER_LAYER.md principle 6).
4. **Scores are hand-set and not calibrated across sources.** A 0.7 question (profile tier A, family confirm, cushion) ties with L40's 0.7 and keeps insertion order. A free-cash card (0.87) and a planned shortfall (0.9) outrank a learner finding, but the cash dip (0.95) never competes with Next steps at all because it is in the other list.
5. **The attention cap of 3 has little effect today** because only three kinds can land there.
6. **The Act badge counts the "You're all set" card as one step.**
7. **No de-duplication across sources.** Two candidates about the same underlying fact (for example the cash dip and the "cash may run out" step) can both appear.
8. **The control room is blind to the lanes.** Lane and stance tags (0.9.13.11) are attached after the decision and do not change it. The redesigned Act pane (HOME_REDESIGN.md section 10, backlog 310) would change how these lists are shown, not how a candidate is scored, unless decided otherwise.
9. **A stale comment in `App.jsx`** says the idle and emergency-cash cards carry an opportunity cost "as an 'if'"; they carry one fixed statement (decided 16 Oct). The code is right; the comment is old.

## 10. Where it is tested
- `src/inference/homeTrafficControl.test.cjs` (12 checks): four real next steps are never dropped; an action-less candidate never displaces a next step and never appears in Next steps; ranking is by score; the attention cap of 3 holds while Next steps has none; empty in, empty out; constructors have no action and the goal score is below the card-bill score.
- Browser suites: `golden/browser-nextsteps.cjs`, `browser-homepanes.cjs`, `browser-threats.cjs` (lane and stance on learner cards), `browser-idlemoney.cjs`, `browser-noemergency.cjs`, `browser-yearlycheck.cjs`, `browser-freecash.cjs`, `browser-staleaccount.cjs`, `browser-offers.cjs`.
