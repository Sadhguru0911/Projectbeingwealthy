# Profile model (design approved 15 Oct 2026; step 1 built in 0.9.10.6)

## 1. What the profile is
Everything we learn about the person whose financial life the app holds, other than what the components already hold (cash flow, transactions, accounts, debt, investments, insurance policies).
Examples: age, retirement age, family members and their relation, dependants, risk appetite, income type, preferences (cash buffer, priorities), names the person appears under.
Observed patterns (spending, investing style) are NOT stored; they are worked out from the data each time. The profile may hold the person's own stated view next to them.

## 2. One place
All profile facts live in ONE store, in the existing form `{ value, source, at }` (source: asked | inferred | imported | confirmed). No component keeps a second copy.
A component (a policy, a statement, a card) that learns a profile fact WRITES it to the profile and keeps only a reference.

## 3. Sections (keys in the same store)
- Person: age (P01), retirement age (P02), names the person appears under.
- Family: one record per person `F:<id>` = { name, relation (me/partner/children/parents/other), age + its date, dependant yes/no }.
- Risk and style: risk appetite, stated investment style (not yet asked).
- Work and income: type, stability (not yet asked).
- Preferences: cash buffer, priorities, retirement goal, lock-in and emergency answers (P13, P20-P22).
`household` (me/partner/children/parents/other) becomes a view over the Family records, so screens that read it keep working.

## 4. What the insurance policy keeps and what it gives
Gives to the profile: for each member, name, relation, age (with its date and basis), and which one is the policyholder (the person). Written as Family records / P01 with source "imported" and a "from this policy" line; the person confirms.
Keeps on the policy: the policy facts about each member only: role (insured / nominee / appointee), share %, insured-with-insurer-since, and a reference `personId` to the Family record. No name, age or relation is stored on the policy.
Deleting a policy removes the policy and its references. The imported Family records stay (they are now the person's profile) until the person removes them.

## 5. Other sources, same rule
Statement account-holder names -> "names I appear under". Card owner names -> Family. Each writes to the profile and keeps only a reference.

## 6. The gap view (#254)
Computed on open from Family records and each policy's insured references. Stores nothing. Silent when members are unknown.

## 7. Migration (additive)
On load, copy existing values into the store once: household switches -> Family placeholders (no names), priorities, cash buffer, card answers, yearly answers, policy people already saved (move name/age/relation to Family, leave role/share/reference on the policy). Old fields keep working until each is retired. Existing categorisations and rules are untouched. The backup file carries the store (#191).

## 8. Build order
1. Store sections, Family records, migration, backup (#178, #191).
2. Policy save writes people and age to the profile; the policy keeps references; Protection screen reads names from the profile; age comes from P01 only (retire the read-through).
3. Confirmation card on Home; household view over Family.
4. Statement holder names; gap view.
5. Risk, income and style questions.

## 9. Agreed rules for the household question and policies (15 Oct)
1. Home asks the household question early. The ticks are saved in the profile as placeholders (partner, children, parents, other): "has children", no name, no count.
2. A policy fills a placeholder when it agrees with the tick (first named child fills "children"). It never concludes how many there are.
3. If the policy disagrees (a child on the policy but children not ticked; a second, different partner; a relation that fits no tick; a relation stated against someone other than the person), the app asks one short question quoting the policy. Nothing is guessed.
4. Imported people stay marked "from this policy" and unconfirmed until the person confirms; they are not used for risk, insurance or tax before that.
5. The same person on several policies is one record (matched by name).
## 10. Status
Step 1 built (0.9.10.6): family.js (placeholders, addPerson, householdView), placeholders from the ticks, profile in backup and restore.
Step 2 built (0.9.10.7): toProfile.js moves a policy's people into the profile when a policy is saved or restored, and once for policies saved earlier. Age (the policyholder, or "Self") goes to P01 (source policy, dated), the name goes to "names I appear under" (key N:names), other people become family records (unconfirmed, with a doubt kept on the record where the policy and the ticks disagree). The policy keeps per person only role, share, insured-since and a personId. The Protection screen looks names, relations and ages up in the profile. The read-through (policyAgeOf, derivePeople, ageFromPolicies) is removed.
Step 3 built (0.9.10.8): people a policy named wait on Home as one card at a time ("Is Ankita your partner or spouse?", with the policy's wording and the reason for any doubt). Yes, or a relation (Partner or spouse / Child / Parent / Someone else), is saved as confirmed. The household the screens read is the ticks the person gave plus any group confirmed through a named person; the ticks themselves are never changed. Unconfirmed people do not count.
Step 4 built (0.9.11.0): statement holder names. The document check that runs on every upload also reads the account holder's name as printed (null if none, never for a policy). It is kept as a candidate under "names I appear under" (N:names: names, candidates, rejected) and Home asks "Is X your name?" (Yes / No, someone else). Only confirmed names (or the policyholder's name from a policy) are used to recognise the person; a family record with a confirmed name is the person, not a family member. A spouse's statement is never taken as yours without the yes. Statements read as CSV/Excel without the AI check give no name.
Step 5 built (0.9.11.0): questions P03 planning age, P06 earning age, P05 income type, P14 education-goal offer (children confirmed or ticked, no education goal), P30 reaction to a fall, P31 when the money is needed, P32 preferred style, P35 past behaviour in a fall, P41 life cover and P42 health cover (not asked when a saved policy of that group exists), P45 tax filing. Wording from PROFILE_QUESTIONS.md v3; same pacing (two at a time, skip 14/45 days, never). Answers go to the profile store; planning age and earning age already feed the long-term outlook; all are in the Ask profile pack as choices only.
Step 5b built (0.9.11.1): P23 money for a goal (per investment account, once a goal exists; stored as a goal id or "nothing in particular", so the link lives in the profile), P24 other assets (property / gold / PF or EPF / something else / none, pick all that apply), P34 one big holding (the biggest holding when it is over a quarter of market assets), P43 loan rate that stays or changes (quotes the schedule's implied rate and end month when there is one), P43e loan end year (only when there is no schedule), P44 card bill and due dates (two dates), P50 how to explain (once Ask has been used). All ask-only for now; learning them from data (home-loan EMI to property, EPFO credits to PF, gold purchases, card payment day) is open.
Not built: P33 months of cover (nothing computes it today, so it is a computation plus a Home statement, not a question), P40 attitude to loans (asked at the moment of a pay-down decision; that screen does not exist), P51 consent for the AI (changes what the app sends; needs a decision), reading card bill and due dates from the statement (#177). Gap view on hold by decision (15 Oct).
Step 6 built (0.9.12.0): Settings > Your profile (`view.js`, `ProfileScreen.jsx`). Lists the built questions by section with the answer, its source and date, and a status (answered, confirmed, worked out, waiting for your confirmation, stopped, snoozed, waiting, not yet asked), plus names, people, household, priorities and cushion. The person answers, changes or removes an answer, confirms a suggestion, confirms a person or a name. A proposal from the (future) learner layer fits the same "waiting for your confirmation" row; unconfirmed proposals are not written to the profile. Asking rules changed (15 Oct): a skip snoozes 14 days, then 45, then every 45 days (no parking); "Stop asking" is offered from the third ask, shows why the question is asked and that it can be answered under Settings, Your profile, then stops it on Home only. Fix: the household question saves the Children tick as "kids"; the sync now reads both (#280).
Step 7 built (0.9.12.1): P33 months of cover (`projection/cover.js`). Computed and shown, never asked: bank cash plus money confirmed as emergency money, divided by every recurring commitment's monthly share (quarterly, half-yearly and yearly spread over their months), counted as the cash forecast counts commitments. On Home under the cash headline, on the Profile screen as a worked-out row, and as 3, 6 and 12 month choices on the cash cushion question (P15). Card bill treatment set aside by the user.
Not built: P40 attitude to loans, P51 consent for the AI, card bill and due dates read from the statement (#177).

Step 8 built (0.9.13.0): the per-account emergency question (P22) is retired. Emergency money is now only what the Emergency fund goal holds (its assigned holdings); months of cover (P33) and the long-term projection read it. Each Profile screen row shows its question number. Still to build: the goal taking bank cash, and the learners "no Emergency fund goal" and idle money with opportunity cost (LEARNER_LAYER.md).
