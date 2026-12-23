# Protection (insurance): data model and build order

Status: design agreed 14 Oct 2026. Built in 0.9.10.0: classifier (#246), policy reader and review dialog (#247), `insurance` account type with limit 1 (#248), Protection screen shell (#250). Everything from step 4 of section 12 onward is not built. Both open decisions settled (section 10).
Backlog: #245 to #256. Earlier items this replaces or extends: #12 (insurance screen), #53 (no insurance object type).

## 1. What it is
A Protection screen that covers every kind of insurance. The person uploads a policy through the same upload box used for statements. Gemini reads it and an insurance policy is added as an account. Facts only: no scores, no ratings, no thresholds.

## 2. Principles
1. One thing, one home. Fund values stay in Investments. Policy terms live in Protection. Nothing is counted twice.
2. Blank is honest. A field the document does not state stays empty. Nothing is guessed.
3. Every field remembers its source and date (which document, which date, or "entered by you").
4. Nothing saves until the person has seen what was read.
5. Derive, do not ask. Ask only what no document can tell us.
6. People come only from evidence (statements and policies). No hand-entered list of people.
7. Wording is plain and factual, never suggestive.

## 3. Policy (one account per policy, account type `insurance`)
Phase 1 is what is built first. Phase 2 follows.

| Group | Field | Phase |
|---|---|---|
| Identity | insurer | 1 |
| | product name | 1 |
| | policy number, stored in full on the device and hidden on screen behind an eye except the last 4 (changed 14 Oct 2026 at the user's request; the last 4 are used for matching) | 1 |
| | group: Life, Health or General | 1 |
| | type: term, whole life, endowment, money-back, ULIP, individual health, family floater, top-up, critical illness, motor, home, travel, personal accident | 1 |
| | status: active, lapsed, paid-up, matured, surrendered | 1 |
| Cover | sum assured (Life) or sum insured (Health, General) | 1 |
| | structure: individual or floater | 1 |
| | riders: type, sum assured, rider premium | 1 |
| | health terms: deductible, co-pay %, room-rent limit, waiting periods, bonus | 1 |
| | other limits as plain "name and value" pairs, as printed | 2 |
| Premium | base premium, riders, total premium | 1 |
| | frequency and next due date | 1 |
| | premium paying term (years, or "single premium") and grace period | 1 |
| | last premium due date: read if printed, otherwise first due date plus premium paying term; blank if neither is known | 1 |
| | premium status: paying, premiums complete, single premium paid, stopped early (paid-up) | 1 |
| Term | start date, policy term in years, renewal or maturity date | 1 |
| | guaranteed renewable: yes, no or not stated | 1 |
| | lock-in end, only if the document states it (ULIP) | 1 |
| Links | upload history | 1 |
| | matched premium payments from the bank | 1 |
| | auto-debit and paying account, worked out from those payments | 1 |
| | linked fund account in Investments (ULIP) | 1 |
| | liability covered, such as a home loan | 1 |
| People | policyholder name and relation | 2 |
| | insured members: name, relation, age (as printed; no birth date stored) | 2 |
| | nominees: name, relation, share % (flag if the total is not 100; do not reject) | 2 |
| Asset | motor: make, model, registration, declared value, no-claim bonus % | 2 |
| | home: address type, building or contents | 2 |
| Value | endowment and money-back only (no investment account): dated surrender or maturity value | 2 |

Dropped: distribution channel and intermediary contact (personal data, no decision depends on it).
Derived, not stored: tax section tag (from type; no tax amounts shown until tax is in scope).

## 3a. Premium paying term versus policy term
- Policy term: how long the cover or benefit runs. Premium paying term: how long premiums are paid. They can differ (pay 10 years, covered 20 or more).
- "Premiums complete" is not "paid-up". Premiums complete means the full term was paid and the cover continues; paid-up means premiums stopped early and the benefit is reduced.
- Cash flow reads the last premium due date. After it the policy still shows on Protection (cover, maturity date) but not in the calendar.

## 4. Terms (one per renewal)
- Each renewal document adds a term to the same policy. Match: insurer plus last 4 digits of the policy number.
- A term holds its own sum insured, premium, riders, start and end dates and source document.
- The policy shows the latest term; earlier terms give history (for example premium changes).

## 5. Field sources and conflicts
- Every field stores: value, source document, document date, and whether it was read or entered.
- A policy may start partial (for example from a ULIP fund statement). Missing fields show as "Not in what you have uploaded". No percentage score.
- A later document fills blanks only. Where two documents disagree, both values and dates are shown and the person chooses. A field the person edited is never overwritten.
- One calm prompt asks for the policy document, with the same pacing as the profile questions (skip returns after 14 days, then 45, then stops; "never ask" respected at once).

## 6. People (derived only)
- Sources: the account holder name on bank and card statements (and the second holder on a joint account), and the people named on policies.
- Profile gains "names I appear under" (a list; names vary: SAMEER GUPTA, Sameer Gupta, S Gupta). Read from the statement header and confirmed once.
- A policyholder whose name matches one of those names is the person. Loose matches are shown for confirmation, never merged on their own.
- Self-transfer use: a counterparty that matches one of the person's names is a self-transfer candidate, shown as a suggestion. New imports only; existing categorisations are not touched.
- Names stay on the device. Gemini may read names off a policy. Birth dates are not stored; age is stored with the document date.

## 7. How it joins the rest of the app
| Existing piece | Link |
|---|---|
| Accounts | policy is an account of type `insurance`; same upload history and status; its own plan limit of 1 account (section 10) |
| Commitments / cash calendar | premium becomes a committed payment on each due date up to the last premium due date, and none after it (limited pay: a 10-year premium term on a 20-year policy has no premium in years 11 to 20; a single premium has one). If no end is known, none is assumed and the premium keeps appearing. A matched payment dated after the last due date is shown as a fact for the person to look at, not changed. A premium due date with no matching payment is also shown as a fact (no "lapsed" verdict). The policy owns it; a matched bank payment is linked to the policy and not counted as a second commitment. Replaces the yearly-check answer (#216) for anything that has a policy |
| Transactions | a matched premium payment points to the policy through `linkedAccountId`, as card and loan payments do |
| Investments | ULIP fund value stays in the existing ULIP account (type mutualFund, label ULIP). The policy links to it by insurer plus policy number. Net worth counts the investment account only |
| Debt | a policy can name the loan it covers (link only) |
| Knowledge items | "premium seen, no policy" is a missing-object item that resolves itself once the policy exists. "Policy renews soon" is a derived event |
| Profile questions | P01 (age) and P21 (lock-in) are filled from the policy when it states them (section 9) |

## 8. Gap view (computed when the screen opens; nothing stored)
- Input 1: the household answer (Partner or spouse, Children, Parents, Someone else), already stored.
- Input 2: the relation of each insured member on each policy, read from the policy.
- Relation words map to the same four groups by fixed rules. An unplaceable relation goes to "Someone else", never guessed.
- Examples of plain lines: "You said children rely on you. No health policy lists a child." / "Term cover ends 2041; home loan ends 2039."
- Silent where the policy does not state members ("insured members not known"). Never says anyone is unprotected. Does not judge whether cover is enough.
- If dependants are ticked and no policy is uploaded, Home asks for the policy; no gap line is shown yet.

## 9. ULIP
- Fund statement (`ulip_holding`) keeps going to Investments exactly as today.
- Policy document (`insurance_policy`) goes to Protection.
- Uploading one does not need the other. Each links when the other arrives.
- A policy created from the fund statement alone is partial (section 5).
- Lock-in (P21): taken from the policy only where it states it. If it states only a start date, no lock-in length is assumed and the question stays. The current P21 explanation ("locked in for the first years after each premium") is to be checked against real policy wording before it is kept.
- Age (P01): the policy member with relation Self (or the policyholder whose name matches the statement name) gives the age. Stored as age plus document date. A policy for someone else is not used. P01 is still asked when there is no policy. Side effect: P02 and P13 are due once age is known, so they start to appear.

## 10. Decisions (14 Oct 2026, by the user)
1. Plan limit: insurance has its own limit, set at 1 account (free tier). It is a separate bucket in `FREE_TIER_LIMITS` and `accountBucket()`; it does not share the investment limit. Limits for paid tiers are not decided and belong to the entitlements registry (#3).
2. ULIP premium: counts as an investment, the whole premium (no split). A pure protection policy (for example term) stays an expense; the policy type decides.

## 11. Gemini reading
- Classifier gets a new category `insurance_policy`, described by what separates it from a fund statement: policy document has sum assured, term, premium paying term, nominee, rider sections, "policy schedule" or "certificate"; a ULIP statement lists funds with units, NAV and a valued-as-of date.
- A document with both is reported as both, not forced into one (same as the consolidated-statement gap).
- Current classifier (App.jsx `DOCUMENT_CLASSIFY_SCHEMA`) has no policy category, and a policy would land in `unknown` or be forced into `ulip_holding`. It must be tested on real documents before anything else is built.
- Field reader: each value is returned with the text it was taken from; a value not found in the document is dropped; blank when absent. Same approach as the parts reader.

## 12. Build order
1. Classifier: add `insurance_policy`, test on real policy and ULIP documents from several insurers, measure right and wrong, fix the wording (#246).
2. Policy reader and the review-before-save dialog (#247).
3. `insurance` account type, bucket and screen shell with partial-field display (#248, #250).
4. Premium as commitment, payment matching, ULIP link (#249, #251).
5. Names in the profile and self-transfer suggestion (#252), derived age and lock-in (#253).
6. Gap view, missing-policy item, renewals (#254, #255, #256).
Each step is released on its own with the usual tests.

## 13. Policies that pay out and carry a bonus (added 14 Oct 2026, #259)
Covers money-back, endowment, whole life, annuity and pension plans, and ULIP loyalty additions. Not in Phase 1.
- Benefit schedule: a list of dated payouts. Each has amount, due date, kind (survival benefit, maturity, annuity instalment) and status (expected, received). It is a cash inflow on the calendar, matched to the bank credit when it arrives. Annuity is the same shape with a regular instalment and no end date.
- Bonus: guaranteed additions and declared bonus (reversionary, terminal, loyalty) are kept apart, each with an as-of date. The maturity benefit is shown as its guaranteed part and its declared part.
- Only what the document states or the insurer has declared is used. A future bonus is never projected, and no rate is assumed.
- Open decision: does the surrender value of such a policy count in net worth? (ULIP fund value already does, through Investments.)

## 14. First real policy checked against the model (14 Oct 2026)
Document: a health policy kit (family floater, three insured) from Niva Bupa, read by hand from its text. It shows what a document can supply. It is not a Gemini result.
Phase 1 fields that apply to this policy: 27 (28 document fields less lock-in end, which does not apply to health).
- Printed on the document: 21. Insurer, product and variant, policy number, group (health), type (family floater), sum insured, structure, riders with premium (Hospital Cash, Safeguard+), deductible (not opted), co-pay (not opted), waiting periods, bonus layers (Booster+, Safeguard+), base premium, rider premiums, total premium, next due date, grace period, start date, policy term, expiry or renewal date, guaranteed renewable.
- Derivable but not printed: 4. Status (active, from the dates), payment frequency (one-year period, no instalment shown), premium paying term (one year), premium status (receipt present).
- Blank: 2. Room-rent limit (no figure printed) and last premium due date (the policy renews each year, so no end is assumed).
Phase 2 fields present: policyholder, three insured members with relation and age, nominee with relation. Nominee share is not printed (left blank). Four other limits are printed (air ambulance, health check-up, shared accommodation, hospital cash per day).
Found while checking:
- Sum insured has layers: base 50,00,000, Booster+ 50,00,000, Safeguard+ 10,69,500, total 1,10,69,500. Store base, bonus layers and total separately.
- The policyholder's relation is printed as "Applicant". The relation mapping must treat Applicant, Proposer, Policyholder and Self as the person.
- "Insured with this insurer since" is printed per member (#260).
- The wording contradicts itself on cover during the grace period (one clause says cover is available, a summary note says the person is not insured). Quoting the source text for each value keeps this visible.
- The bank paid 59,688.44 on 21 Mar 2026 against a receipt of 59,679.00; the 9.44 difference is not in the policy. Matching cannot use an exact amount.
- The certificate starts around page 3 of the kit (#257).
