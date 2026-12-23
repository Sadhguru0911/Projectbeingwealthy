# Gap analysis, sweep 2: the model against what the screens show (V5.0, backlog 403)

Date: 28 Oct 2026. Analysis only: no code was changed.

**Question asked:** which fields have we modelled that no screen shows, and which things do the screens show or compute that the model has no place for?

**Method.** For every field the model defines or the importer fills (schema.js, importV1.js), I found the old name it comes from, searched App.jsx and src/ for every place that name is used, and read the code that draws it. I judged by reading the code, not by clicking through each screen with your data, so a claim of the form "shown nowhere" means no code path draws it. For the model's own calculations (the selectors, the reconciliation, the movement rules) I searched for any use outside tests. Counts come from your 27 Oct backup, counting records that hold a value.

Verdicts: **Shown** (you can see the value after it is saved), **Calculation only** (it changes a figure but is never stated), **Preview only** (shown while you review an import, gone after saving), **Nowhere**, and **No model home** (a screen shows or stores it and the model has nowhere to put it).

## 1. What matters most

1. **Goals are not in any V5 step, and the model loses their time horizon.** The app stores a goal as a number of years plus the day it was created, and works out the target date. The importer looks for a target date, which none of your 4 goals has, so all 4 goals come into the model with no date at all. The goal's plan (planned monthly amount on 2 goals, funding method, spend group and amount already set aside on the short-term goal, a lump sum on 2) has no home in the model either. V5_SCOPE.md counts 9 places that write goals, and no step from V5.1 to V5.9 moves them.
2. **The goal card gives a target and a monthly amount without saying which rates produced them.** The target is inflated at the goal's inflation rate and the monthly amount uses its return rate (10 and 12 on your education and house goals). The rates can be typed when the goal is created and are shown nowhere afterwards. This is the same family as backlog 362 (assumed rates), seen from the screen side.
3. **The Debt screen calls a worked-out figure "original".** It shows "X original, Y remaining", where X is the principal repaid in the imported schedule plus what remains. If the schedule starts after the first instalment, X is understated. The sanctioned amount the loan reader does read (backlog 416) is the figure that belongs there.
4. **A transaction does not say where it came from or what labelled it.** The model holds which upload an event came from, which rule labelled it, whether you changed it by hand, and whether it was typed or read. The Transactions screen shows none of those. The Rules tab shows how many transactions a rule touched, but not the reverse. Delete-by-upload exists, but you cannot see which upload a row belongs to before deleting.
5. **Holdings detail stops at import.** ISIN, folio number and fund house are shown only in the review table before saving; after saving the Investments screen shows name, units, invested, current, growth and movement. Fund house is shown nowhere. The printed category is shown only inside the goal-assignment list. So reading the asset class (decision 3) would add a field no screen shows, unless a screen is given a place for it.
6. **Ten things the model can compute are used by no screen.** Section 4 lists them. Several are exactly what backlog 392 and the cash-flow screens need.
7. **Of what you can see, one area is complete:** the Protection screen shows all 29 single fields and 9 lists the policy reader keeps. The classification fields (category, sub-category, group, frequency class, frequency, control, purpose, linked account) can each be seen and edited on Transactions.

## 2. Field by field

### Person, Holder, Institution
| Field | Where shown | Verdict |
|---|---|---|
| Person: name, relation, age | Profile screen (family records), which the model does not yet hold: the profile joins the model at V5.8 | Shown, but not from the model |
| Person: UAN, PAN, Aadhaar, date of birth | Nowhere (no screen enters or shows them) | Nowhere. Follows from sweep 1, backlog 414 and the EPF reader not being connected |
| Holder (who is on which account, in what role) | Nowhere | Nowhere. The old record has no holders either |
| Institution: name | Account lists, Debt, Protection | Shown |
| Institution: type | Nowhere | Nowhere. It is derived, never typed, so nothing needs to show it yet |

### Account
| Field | Where shown | Verdict |
|---|---|---|
| nickname, type, institution | Everywhere accounts are listed | Shown |
| status, closed-on date | Accounts screen shows a Closed pill with the date | Shown |
| identifiers (account, card, DP, client, loan number) | Nowhere. Nothing reads them and no screen asks for them | Nowhere. Backlog 414 |
| loan type | Debt screen | Shown |
| interest rate (loan) | Nowhere | Dropped at save, backlog 416 |

### Document
| Field | Where shown | Verdict |
|---|---|---|
| file name | The review screens show it while you import (four importers). After saving: nowhere | Preview only. Backlog 418 records it on 2 of 26 uploads |
| kind | Nowhere | Nowhere. It is derived, so this is minor |
| date imported | Upload history table | Shown |

### Coverage
| Field | Where shown | Verdict |
|---|---|---|
| observed span (first and last row) | Upload history table | Shown |
| claimed span, statement date | Upload history, as "Printed: from to" or "Statement date" | Shown |
| transaction count | Upload history table | Shown |
| which basis the span rests on (claimed, statement date, or rows) | Nowhere | Nowhere. It decides how far to trust a gap, and you cannot see it |
| uncovered stretches | Net Worth, in the "what these figures are standing on" panel, per account | Shown there only. Cash Flow, Review and Home do not use coverage |

### Event
| Field | Where shown | Verdict |
|---|---|---|
| date, amount, direction, counterparty | Transactions, Review, Cash Flow | Shown |
| classification (category, sub-category, frequency class, frequency, control, purpose, linked account) | Transactions: each is editable in the row | Shown |
| group | Merchant groups panel and Transactions | Shown |
| the document it came from | Nowhere. Used only for delete-by-upload | Nowhere |
| the rule that labelled it | Nowhere on the row. The Rules tab shows a count per rule | Nowhere in this direction |
| hand-edited | Used to decide whether a rule may overwrite the row; never stated | Calculation only |
| typed or read from a document | Nowhere | Nowhere |
| merchant id | The merchant name is shown, not the id | Shown as a name |

### Position
| Field | Where shown | Verdict |
|---|---|---|
| value and as-of date | Net Worth (with the as-of panel), account cards, Cash Flow's starting balance | Shown |
| state (printed, derived, confirmed, unconfirmed) | Upload history shows two of the four: a confirmed balance, or "parsed, not confirmed" with a Confirm button. Net Worth does not say whether a reading was printed or derived | Partly shown |
| units, invested value (per holding) | Units and invested in the holdings table of the Investments screen; the account's invested total on the Goals screen | Shown |
| breakdown (EPF employee, employer, pension) | Nowhere. The EPF reader is not connected | Nowhere |

### Instrument and Holding
| Field | Where shown | Verdict |
|---|---|---|
| name | Investments, Goals | Shown |
| ISIN, folio | Review table before saving. After saving, only a note "(name match)" when neither is present | Preview only |
| fund house | Nowhere | Nowhere |
| category as printed | The goal-assignment list only | Nearly nowhere |
| status (closed) | Closed positions in the snapshot comparison | Shown |
| aliases | Nowhere. New in the model, nothing in the app uses them yet | Nowhere |

### Loan schedule row
| Field | Where shown | Verdict |
|---|---|---|
| opening, instalment, principal, interest, closing | A table in the review screen while importing. After saving, the Debt screen shows totals only: still owed, repaid, interest paid, next instalment, and "the period does not connect" warnings | Preview only |
| due date, status | Next instalment period; no per-row status | Partly shown |

### Policy
| Field | Where shown | Verdict |
|---|---|---|
| the 29 single fields and 9 lists the reader keeps | Protection screen, all of them | Shown |
| surrender value, fund value | Not kept by the reader, so not shown (backlog 421) | Nowhere |

### Merchant, Group, Rule
| Field | Where shown | Verdict |
|---|---|---|
| group name, members | Merchant groups panel | Shown |
| group kind | Chosen when a group is created | Shown |
| rule pattern, maps-to, source, saved date, scope | Rules tab columns | Shown |
| rule priority | Nowhere. The Rules tab lists newest first, and the order the app applies rules in is not stated | Nowhere |

### Goal and Allocation
| Field | Where shown | Verdict |
|---|---|---|
| name, type, target amount ("cost today") | Goal cards | Shown |
| target date | Years away is shown; the model has no date for your goals (section 1, item 1) | No model home |
| inflation rate, return rate | Typed in the create form; never stated afterwards | Calculation only |
| emergency months | Shown with the formula on the emergency card | Shown |
| cost is an estimate | Shown as "cost is an unverified estimate" | Shown |
| planned monthly amount, funding method, spend group, set aside so far, lump sum | Goal cards and Home | **No model home** |
| allocation (which account or holding backs the goal) | The goal-assignment list | Shown |

## 3. Where a screen shows or stores something the model cannot hold
The goal plan fields in the last table are the main case. The decision flags on a transaction were found in sweep 1 and are agreed. Everything else a screen shows from the old arrays has a place in the model.

## 4. Things the model can compute that no screen uses
I searched every exported function of the model for a call outside the tests, then followed the calls inside the model to see whether a screen reaches them. Ten are used by nothing that a screen uses.

| Capability | What it gives | Used? |
|---|---|---|
| coverage by month (`coverageOfMonth`) and by month (`byMonth`) | For each month: money in and out by class, and whether the month is covered, partly covered or not covered | No. `byMonth` is the only caller of `coverageOfMonth`, and nothing calls `byMonth`. Cash Flow and Review keep their own month-by-month code and do not ask whether a month was covered. Backlog 392 needs exactly this |
| by financial year (`byFinancialYear`) | The same by Indian financial year | No |
| interest credited (`interestCredited`) | Interest received on an account over a range | No |
| holding lots (`lotsOf`) | Purchase lots for a holding | No |
| a holding's readings (`holdingPositionsOf`) | The dated readings of one holding | No |
| current balance (`currentBalance`) | A balance as of a day, apart from `balanceOn` | No |
| the balance checks (`reconcile`, `reconcileAll`, `reconcileHoldings`: the seven identities) | Whether opening plus movements equals closing, and whether holdings add up to the printed total | No. The import screens run their own check when you import; nothing re-checks stored data |

Used by a screen, directly or through `balanceOn` and `netWorthOn`: `balanceOn`, `latestPositionOn`, `positionsOf`, `netWorthOn`, `eventsOf`, the coverage helpers that find covered spans and gaps (`coveredSpansOf`, `coverageKnownFor`, `coverageGaps`) and the movement rules (`applyEvents`, `effectOf`). This is why the Net Worth panel can name uncovered stretches.

None of these is a fault. They are built and tested, as far as the tests go. The question for V5 is whether a screen needs each one. Coverage by month (for 392) and the balance checks (for V5.2's duplicate-import gate and re-check) are needed; the rest are not yet.

## 5. Decisions needed
7. **[AGREED 28 Oct: the target date is stored as well as the created-on date]** (Continues the numbering of the sweep 1 document, which ends at 6 with the policy reader.) **Goals.** Add them to V5 as their own step, and give the model a date for each goal (derived once from created-on plus years, then stored as a date) and a place for the plan fields. Recommended: yes. The alternative is to leave goals on the old arrays through V5.9, which would leave the old arrays in place and V5.9's cleanup unable to finish.
8. **[AGREED 28 Oct; making the rates editable added as backlog 430] State the goal's rates on its card.** Show "assumes 10% inflation and 12% return" on each goal card, from the goal's own stored values. Recommended: yes. It adds no assumption; it states the ones already used. Whether the defaults themselves should exist stays with backlog 362.
9. **[AGREED 28 Oct] Debt's "original".** Show the sanctioned amount when the document printed one, and otherwise say "principal repaid in the imported schedule plus remaining" instead of "original". Recommended: yes.
10. **[AGREED 28 Oct: a Source column opens a drawer with the row's details and its change log; the change log is an append-only record per transaction; built last in the V5 order]** **Where it came from.** Let a transaction show its upload, the rule that labelled it, and whether you edited it. Recommended: yes, as a detail line on the row, not a new column.
11. **[AGREED 28 Oct] Holdings detail.** Show ISIN, folio, fund house and the printed category on the holding after saving, once the asset class is read. Recommended: yes, as a detail view on a holding.
12. **[AGREED 28 Oct: keep all ten calculations for now; revisit at V5.9]** **Unused model capabilities.** Keep them; V5 builds on them (coverage by month for 392, the balance checks for V5.2's duplicate-import gate). Revisit at V5.9, and delete any no screen has come to use. Recommended: yes.

## 6. What this changes in the V5 plan
| Step | Added by sweep 2 |
|---|---|
| V5.1 | Goal gains a stored date and the plan fields |
| V5.2 | The duplicate-import gate and re-check use coverage and the balance checks already built |
| V5.3 | A transaction's detail line shows its upload, rule and edit state (decision 10) |
| V5.4 | The holding detail view (decision 11) |
| V5.5 | Debt "original" fixed with the sanctioned amount (decision 9) |
| new, before V5.8 | **Goals** as their own step: the 9 write places move to the store (decision 7), and the card states its rates (decision 8) |
