Being Wealthy

**Data model and implementation plan**

Draft 7, 26 October 2026. Design only: no code is changed by this
document. Adds Policy to the model, the cash projection, and the V1b/V1c
split. Backlog 352 to 392.

**1. Purpose**

This document describes the data the app holds in terms of entities,
attributes, relationships and business rules, settles how transactions
and balances relate across every kind of account, and proposes how new
users get a data layer built on that model instead of the way data is
stored today. It builds on the EPF passbook design
(PF_PASSBOOK_DESIGN.md) and the migration programme (backlog 45) and the
single knowledge store (backlog 178).

**2. How to think about the data**

**2.1 The four parts**

- **Entities:** the real-world things the app keeps records about (a
  person, an account, a transaction).

- **Attributes:** single facts that describe one entity (an account's
  number, a transaction's amount).

- **Relationships:** how entities connect (an account has many
  transactions; a policy covers several people).

- **Business rules:** constraints the data must obey (an amount is never
  negative; opening plus movements equals closing).

Everything the app stores is an entity: accounts, events, positions,
policies, instruments, merchants, institutions, people, rules, goals.
Rules and goals are entities like any other, each with its own
attributes and links. What makes Event and Position special is not that
they are entities and the others are not, but that they are the two that
record money that exists. Every rupee of real money is one or the other.
A goal's target amount is a rupee figure too, but it is intent, not
money held or owed.

**2.2 Attribute or entity?**

A fact is an **attribute** when it is one value that describes the thing
and changes rarely: an account's number, type, nickname, institution. It
is a separate **entity** when there are many of it over time, each with
its own attributes, and people will ask questions about them on their
own: "what was the balance on 30 June?", "show every debit in March". An
account has one number but thousands of movements and many balance
readings, so movements and balance readings are entities that point back
to the account.

**2.3 Two primitives: event and position**

- **Event:** something moved on a date, for an amount, in a direction,
  in one account. A bank transaction, a passbook line, a loan payment, a
  premium.

- **Position:** a claim about an account's value on a date, with a
  source that says how good the claim is. A bank statement's printed
  closing, a passbook's closing, a holdings snapshot, a loan schedule's
  closing balance for a period. Corrected 26 Oct: the earlier wording,
  "a balance actually observed", would have left a loan with no balance
  at all, because a loan has no statement and the amortisation schedule
  is the only document that ever gives the figure. Refusing the only
  source available is worse than using it and saying what it is.

A bank's own system can keep "balance" as a single attribute updated by
every transaction, because it owns the ledger. This app does not own the
ledger; it reads statements after the fact. So a balance here is a dated
reading with a source, and the **current balance is a derived value**:
the latest position, or the latest position plus the events after it.
Reasons:

1.  History is needed: net worth over time, month-end cash, the lowest
    projected cash. A single stored balance keeps only the latest value
    and cannot say how old it is.

2.  A running total hides gaps: a missing month, an overlapping
    statement, a duplicate row or an edit makes it drift with no sign.
    The import check compares the balance computed from movements with
    the balance the statement prints, which needs both.

3.  Many accounts have no movements at all: a PF passbook, a holdings
    snapshot, a loan schedule, a ULIP fund value give balances, not
    transactions. For those the position is the primary data.

4.  Accounting systems already work this way: balances are derived from
    entries and stored only as dated checkpoints.

- **Money record, and plan.** A **money record** is a claim about a real
  account at a real date: an amount that moved (Event) or an amount held
  or owed (Position). Every one carries a source saying how good the
  claim is. A **plan** is an expectation with its own terms: a loan
  schedule row's instalment and its split, a goal's target. The line is
  what kind of statement it is, not how certain it is — certainty is
  carried by the source and the state (3.8). A bank statement's closing
  can be an untrusted parse and is still a Position; a schedule's
  closing is contractual rather than observed and is still a Position. A
  plan never counts as money until the thing it predicts actually
  happens.

**2.4 One reconciliation identity per account type**

| **Account type**          | **Closing position equals**                                                                                                                                                              |
|---------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Bank                      | opening + credits - debits                                                                                                                                                               |
| Credit card (amount owed) | opening + purchases - payments + interest and fees                                                                                                                                       |
| Loan                      | opening - principal paid. Interest is a cost and does not reduce the balance                                                                                                             |
| EPF / PPF                 | opening + contributions + transfer-ins - withdrawals + interest, per column (EPF: employee, employer, pension)                                                                           |
| Market investments        | opening + added - redeemed + growth. Growth is the remainder, which is why it is derived                                                                                                 |
| Any account with holdings | the instrument positions on a date add up to the account total printed for that date. The app already keeps a reconciled flag on each snapshot; this makes it the same check as the rest |
| Insurance                 | no balance of the person's own, except a fund or surrender value for ULIP and similar. Events are premiums, claims and maturity                                                          |

One shared check, reconcile(account, from, to), runs this for any type.
Where a check cannot run it says so; it never reports a pass it did not
compute. Direction is always relative to the account: a card purchase is
a debit on the card and increases what is owed; an EMI is a debit on the
bank and reduces the loan. The effect on net worth is derived from
whether the account is an asset or a liability and is not stored.

**2.5 Months are derived; coverage is stored**

Reporting is monthly, so the accounting month is the bucket: an event
belongs to the month its date falls in, and a month-end balance is
balanceOn(account, last day of the month). A credit card billed 25th to
24th therefore splits across two months, which is the correct answer and
not a complication to be worked around.

The month itself is **not stored**. It is the calendar, not data, so it
is derived the same way the financial year already is: monthOf(date)
beside fyOf(date), and byMonth(account, range) beside byFinancialYear. A
stored month-end would duplicate what the events and positions already
say and would go stale the moment a statement is re-imported. byMonth
returns money in, money out, the derived month-end balance and whether
the month is covered.

**Coverage** is what is stored, and it answers the one question the
calendar cannot: do we have data for this month at all. Without it, "no
transactions" and "no data" are the same row in the events table and
mean opposite things. A month with no rows that IS covered is a quiet
month, a fact about the person's money. A month with no rows that is NOT
covered says nothing about their money.

- **Coverage is judged on the claimed span, never on the rows found.** A
  card's row spans look full of holes that are only days without
  spending, while its claimed spans run end to end.

- **Where the span is not printed, it is worked out in this order
  (decided 26 Oct):** the claimed span if the statement prints it;
  otherwise the statement date as the end, with the previous statement's
  end plus one day as the start; and only where neither exists, the
  first and last row found, marked as inferred so a gap it produces
  reads "not stated" rather than "missing". Inferring from rows alone
  was rejected on evidence: two of this app's own statements end their
  rows on the 27th while the statement runs to the 28th and the 31st, so
  row inference would have invented gaps in both and withheld two
  month-end balances that are in fact exact.

- **A holdings snapshot creates no coverage.** It is a point in time,
  not a span, so there is nothing to cover. What matters for a holdings
  account is how old the last reading is, which is a different question
  and is answered by staleness, not coverage.

- **An opening position is dated the day before the span starts**, so
  consecutive statements land their opening and closing on the same date
  and two documents disagreeing about one day becomes visible instead of
  silent. The app already does this on import.

**3. Entities**

| **Entity**        | **What it is**                                                                                                             | **Key attributes**                                                                                                                                                                               | **Held today as**                                                                                                                                                                                                                                 |
|-------------------|----------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Person            | you, partner, children, parents, others                                                                                    | name, relation, age, UAN, PAN, date of birth (person-level identifiers)                                                                                                                          | profile family list                                                                                                                                                                                                                               |
| Institution       | any organisation the money sits with or comes from. Insurers are not separate: an insurer is an institution with that type | name, type (bank, insurer, employer, EPFO, fund house, NBFC, broker). One record per organisation whatever role it plays, so the bank that holds your account and gives you a loan is one record | a text field on accounts. Decided 23 Oct: becomes an entity in version 2                                                                                                                                                                          |
| Account           | the central entity: anything that holds or owes money                                                                      | type, class (asset or liability), nickname, institution, status, identifiers (number, member id), type-specific fields                                                                           | accounts                                                                                                                                                                                                                                          |
| Holder            | the link between a person and an account                                                                                   | role: sole, joint, add-on, nominee                                                                                                                                                               | not stored. Decided 23 Oct: becomes an entity in version 2                                                                                                                                                                                        |
| Document          | an uploaded statement, policy or passbook                                                                                  | file name, kind, date imported, batch id                                                                                                                                                         | importBatchId and uploadHistory                                                                                                                                                                                                                   |
| Event             | a movement in one account                                                                                                  | account, date, amount (never negative), direction, source, classification, linked account (for transfers and investments)                                                                        | transactions; loan periods and passbook lines are new                                                                                                                                                                                             |
| Position          | a claim about an account's or a holding's value on a date                                                                  | account or holding, as-of date, value, state (3.8), units and invested value as printed for a holding, optional breakdown, source                                                                | balanceHistory, holdingSnapshots, otherInvestments                                                                                                                                                                                                |
| Coverage          | the span one source covers for one account: what the app actually has                                                      | account, claimedFrom and claimedTo, observedFrom and observedTo, statementDate, basis (observed or scheduled), document, opening and closing position, transactionCount                          | uploadHistory, nested inside the account                                                                                                                                                                                                          |
| Instrument        | the security itself, the same object whoever holds it                                                                      | name, ISIN or scheme name, asset class, instrument type, fund house. No amounts, no dates, no folio                                                                                              | inside holdingSnapshots                                                                                                                                                                                                                           |
| Holding           | your stake: this account holds this instrument, in this folio                                                              | accountId, instrumentId, folio, status. Identity that survives a statement rewording. No amounts: those are readings                                                                             | inside holdingSnapshots, with no identity across snapshots                                                                                                                                                                                        |
| Loan schedule row | the plan for one instalment                                                                                                | accountId, documentId, period, dueDate (to become optional, see 3.9), openingBalance, instalment, principal, interest, closingBalance, status (due, paid, missed); optional (3 Dec): kind, periodFrom, periodTo, adjustment, rate, months, instalmentReceivable | debtSchedules                                                                                                                                                                                                                                     |
| Merchant          | who the other party is                                                                                                     | name, type, default category, group, sign, confidence                                                                                                                                            | the library, plus a name string on each transaction                                                                                                                                                                                               |
| Group             | your own sub-category 2 (Eating Out, Grocery)                                                                              | name, member merchants                                                                                                                                                                           | merchantAliases                                                                                                                                                                                                                                   |
| Rule              | a learned or personal mapping                                                                                              | pattern, scope, category, priority, source                                                                                                                                                       | rules                                                                                                                                                                                                                                             |
| Goal              | something you are saving for                                                                                               | type, target, date, assigned accounts                                                                                                                                                            | goals                                                                                                                                                                                                                                             |
| Policy            | one insurance policy                                                                                                       | insurer, number, cover, premium, term, people covered with roles, surrender value and fund value as printed                                                                                      | inside the insurance account. Joins the model at V1b: net worth depends on it (6), and Person relates to it as insured, nominee and proposer                                                                                                      |
| Profile answer    | a fact you confirmed or the app learned                                                                                    | question, value, source, confidence, date                                                                                                                                                        | profile store. Joins the model at V5, together with its consolidation (backlog 178). Nothing in the model reads it, so there is no structural reason to move it sooner, but it is in scope for version 2: leaving it behind would ship two stores |

**Classification** is the only way the model says what an event is.
There is no separate "kind" attribute. Every event, from every account,
sits in one events store and is classified in the Review tab: category,
sub-category 1, group, control, frequency, purpose. Transfers and
investments also carry a link to the account on the other side (3.2).

**3.1 Event attributes**

| **Attribute**             | **Meaning**                                                                                                                                                                                                                                                                                                       |
|---------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| account                   | which account the movement is in                                                                                                                                                                                                                                                                                  |
| date, amount, direction   | when; how much (never negative); in or out of the account                                                                                                                                                                                                                                                         |
| channel                   | optional: how the money moved (UPI, NEFT, ATM, cheque, card, auto-debit)                                                                                                                                                                                                                                          |
| documentId and sourceType | the link to the Document it came from. sourceType is document, schedule (a contractual figure from an amortisation schedule, not a reading), typed by you, derived (for example growth worked out from two snapshots) or your answer. Today this is importBatchId, which points to an upload entry on the account |
| counterparty              | the other party's name exactly as read from the statement. Always kept, as evidence                                                                                                                                                                                                                               |
| remark                    | (V5.3b.4a) the free text on the payment, or, for a dividend credit, the tag the registrar printed read into words ("Final dividend 2025-26"). Written on the row once and shown in the transaction detail; matching reads the same words from the line, so writing it changes nothing |
| income kind and company name | (V5.3b.4a) for a credit the two readers disagree about, what the person answered (dividend, interest or other) and the company name they confirmed, both kept on the row. The name is a label only; the key never changes. Moves to the Merchant record later (backlog 511) |
| merchantId                | link to the Merchant, set when the library or a rule matches. Empty for a payment to a person. Today only a name string, which drifts                                                                                                                                                                             |
| matchKeyId                | (decided 25 Nov, backlog 620; not built) the Match key the row was read as: the cleaned name the AI read, or the merchant name where it gave none. The row is the authoritative source; rules take their text from it (3.4b). Today the key is re-derived from the AI name on every match |
| ruleId                    | the rule that classified it, if any                                                                                                                                                                                                                                                                               |
| classification            | category, sub-category 1, group (follows from the merchant), control, frequency, purpose. On every event, confirmed in Review (3.2)                                                                                                                                                                               |
| linked account            | for a transfer or an investment, the loan, card, PF or other account on the other side (3.2)                                                                                                                                                                                                                      |
| linked event              | the matching event in another account (EMI debit and loan payment, SIP and Added, EPFO credit and PF withdrawal)                                                                                                                                                                                                  |
| coverageId                | the span this event arrived in, where it came from a statement. Empty for an event typed by hand, which belongs to no document (2.5)                                                                                                                                                                              |

**3.2 Classification of every event (no separate kind)**

What an event is comes from its classification and nothing else. Events
reach the store from bank and card statements today, and later from loan
schedules, passbooks and broker or demat statements. All of them are
shown in the Review tab, and that is where the classification is
confirmed. Nothing is saved without your confirmation, so a source can
only suggest a classification, never set it silently.

| **Source**                             | **How its events are classified**                                                                                                                                                                                                                                                              |
|----------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Bank and card statement                | As today: merchant library, rules, your answers. Category Income, Expense, Transfer or Investment. Investment already has the sub-values Add and Redemption                                                                                                                                    |
| Loan schedule                          | Each period gives a principal part and an interest part, each its own event on the loan account. Principal is classified Transfer, debt payment. Interest is classified Expense (interest). The bank debit for the EMI is matched to the schedule period and is not counted again (rule below) |
| EPF or PPF passbook                    | A contribution is classified Investment, Add, on the PF account. A withdrawal or transfer-out is Investment, Redemption. Interest credited is Income, interest. The printed CR or DR and particulars ("Cont. For Due-Month", "Claim", "Transfer In") are the suggestion; you confirm           |
| Mutual fund or demat statement (later) | A buy or SIP instalment is Investment, Add. A sell or redemption is Investment, Redemption. A dividend is Income. A switch is a redemption on one holding and an add on another                                                                                                                |
| FD receipt (later)                     | Deposit is Investment, Add. Interest is Income, interest. Maturity is Investment, Redemption. TDS is a tax event                                                                                                                                                                               |

**What classification must carry.** Category and sub-category say what
the event was. For Transfer and Investment events the classification
also carries the **linked account**: which loan, card, PF or other
account the money went to or came from. Without it a loan balance or a
PF balance cannot be worked out from events. The link is part of the
classification, not a separate attribute of the event.

**Loan matching rule.** The bank shows one EMI debit and the schedule
shows its principal and interest split. The bank debit is matched to the
schedule period and linked to it. Only the schedule events are counted:
principal as a transfer, interest as an expense. The matched bank debit
is not counted a second time, so interest is spent once and principal is
not spent at all.

**PF has no bank side.** Employee and employer contributions never pass
through your bank account, so a PF contribution has no matching bank
debit. It is an Investment, Add, taken straight from the passbook.
Opening and closing balances on a passbook are positions, not events.

**Source is not kind.** The source of an event (bank statement, card
statement, loan schedule, passbook, broker statement) and its document
are kept as provenance, as in 3.1. They record where it came from and
play no part in what it means.

**3.3 Instrument, holding and the reading**

Three layers, not two. The mistake to avoid is putting amounts on the
security, because the same security can be held in more than one
account: in this app's own data ISIN INE074A01025 is held in both Kotak
Neo and Zerodha, so one Instrument record with units on it would collide
two different stakes.

| **Layer**  | **Holds**                                                                                                                                                                                                         | **Never holds**                        |
|------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------|
| Instrument | the security: ISIN or scheme name, asset class (equity, debt, gold or commodity, hybrid, cash-like), instrument type (stock, mutual fund, ETF, bond, SGB, NPS scheme, ULIP fund), fund house                      | amounts, dates, folio                  |
| Holding    | your stake: accountId, instrumentId, folio, status. The folio belongs here because it is your account number with the fund house, not a property of the fund: the same fund in a second folio is a second holding | amounts                                |
| Position   | the dated reading: units, current value, and invested value as printed                                                                                                                                            | nothing that does not belong to a date |

**Why a holding needs an identity of its own.** A statement rewording
must not create a new holding. Two readings of the same NPS account in
this app's data, 31 March and 31 August, carry the same three schemes
with units barely changed, yet their keys differ completely because the
provider rewrote the scheme names: "icici prudential pension fund scheme
e - tier i" became "nps trust a/c icici pension fund scheme e - tier i
direct". With no holding entity, three holdings vanish and three appear.
This is the merchant identity problem again, and it needs the same
answer: a stable key, an alias, and a confirmation from the person
(backlog 386).

**Built 30 Nov (V5.4a step 1, not released).** The answer is kept in the `merchantLinks` setting, under `fundLinks`: `sameAs` maps `"<accountId>|<new key>"` to the old key it is the same fund as, and `notSame` maps `"<accountId>|<old key>|<new key>"` to `"no"`. A Yes rewrites the new snapshot's lines to the old key (name, units and values stay as printed), and goals assigned to the new key follow. Keys are compared in lower case; the stored old key keeps its case. An ISIN-keyed fund keeps its key and is never asked; a folio is never used as proof. The model's Instrument is not given an alias yet, so a renamed fund still has two Instruments in the model store (backlog 633).

**Built 30 Nov (V5.4a step 2, not released): a unit fall as a derived expense.** Between two statements of an NPS or ULIP account, the units of a fund both hold can fall because the provider cancels units to take its charges. The person answers a card (backlog 636); on Yes one Event is written on that account: debit, category Expense, frequency class One-Time, necessity Necessary, purpose Personal, dated the newer statement, amount = units fallen times the newer price summed over the funds (an estimate, `estimate: true`), with `derivedFrom { kind: "unit fall", accountId, from, to }` (the two statement dates) and no document, rule or upload id (so the model reads it as typed by hand; backlog 640). Its id is `chg_<accountId>_<newer date>`, so it is written once. Its merchant is "NPS charges" or "ULIP charges", filed in the person's spending group (Bank Charges by default, Investment charges if there is none) or left for the ordinary filing card. The answer, yes or no, is kept in `merchantLinks.fundLinks.charges["<accountId>|<older date>|<newer date>"]`. Readers: Expenses and Savings count it; bank cash, net change in cash, balances, recurring commitments and net worth do not move; the Cash Flow expense split shows it on its own line, "Taken from an investment (units cancelled)". Which accounts qualify is read from `assetSubtype` (NPS, ULIP) or the funds' printed names (backlog 639).

**What is not an attribute at all.** Added, redeemed and growth need a
from and a to, so they belong to a period and are computed when asked.
Growth is the remainder in the identity above and is never stored,
because a stored remainder can drift from the figures it came from. The
same NPS account shows what that remainder really contains: between the
two readings the value rose by Rs 1,37,537 while the units fell, so the
figure holds both a price change and a reduction from charges, and with
no movements recorded the two cannot be separated. It is reported as
growth, meaning everything not otherwise accounted for, never as a
return, and no rate is computed from it.

**3.4 Rule**

| **Attribute**            | **Meaning**                                                                                                                                                                                                    |
|--------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| pattern                  | the words to look for in the counterparty                                                                                                                                                                      |
| scope                    | which part of the payment the rule reads. Default: the counterparty name. "remark": only the remark, so a rule on "RAPIDO COMMUNITE" sorts driver payments without touching other payments to the same drivers |
| category and the answers | what the rule decides: category, sub-category 1, group, control, frequency, purpose                                                                                                                            |
| matchId                  | the Match the rule looks for (V5.3b.1, backlog 498): a counterparty text, an optional remark text, a mode (contains or equals) and a source (library, typed, taught). A rule is one Match and one classification. Not read by any screen yet |
| matchMode, matchRemark   | (V5.3b.3, backlog 502) how the live app reads a rule: `matchMode` is `contains` (the words of the pattern appear in the line's key as whole words, in order) or `equals` (the key is exactly the pattern); absent means today's test, so a book without it behaves as before. `matchRemark` is an optional remark text; when present both the key and the remark must hit. A remark rule keeps `scope: remark` with the remark words in `pattern`. Both are carried as unknown rule fields (the store keeps them with the rule), so the saved model has no new column. The `matches` collection still exists and is filled only by the migration tests; the app derives a rule's Match from the rule |
| libraryId, libraryVersion, editedByYou, direction | (V5.3b.5, backlog 506) a rule made from a library entry: which entry (`libraryId`), the library version it was made from (`libraryVersion`, 5 today), whether the person has changed it (`editedByYou`: a library update leaves it alone) and, when the entry applies one way only, `direction` (debit or credit; the rule never reads the other). Carried by the store as extra fields, like `matchMode` (in the rule's `legacy` residue today; V5.9 gives them defined fields, see 3.4a and backlog 555); the rule is an ordinary learned rule |
| merchantGroupId (on a row) | (V5.3c, backlog 476) the id of the merchant group (Level 1: one merchant, several names) the row's name is in; written by the tidy-up on open and when a card is answered, removed when the name leaves the group. The recurring pile key reads it (`mgroup:<id>:<category>`). It is never Sub Category 2: spending groups stay in `merchantAliases` |
| groupId (and merchantId) | link to the group (and merchant) the rule belongs to, by id. Today a rule carries the group's name, so renaming a group breaks it                                                                              |
| source                   | who made it: typed (Rules tab), learned (made from your answer on a card) or system (starter rules, now dropped)                                                                                               |
| createdAt, updatedAt     | when it was made and last changed. Already stored                                                                                                                                                              |
| priority                 | see the next paragraph                                                                                                                                                                                         |

**Precedence today and the proposal.** Your answer on a row comes first,
then a rule, then the library, and a rule cannot revert a Review edit
(backlog 235). Between rules, priority is still the pattern length plus
1000 for learned and typed rules alike, with remark rules below 1000,
and the newest-saved rule winning a tie on new imports (backlog 240).
The +1000 now does nothing: the starter rules it was meant to beat are
dropped, and in a real backup 462 of 466 rules are learned and 4 typed.
Proposal, replacing the number with an explicit order: typed rules, then
learned rules, then the more specific pattern, then the newest.
Newest-first before specificity is the alternative, but it would let a
later broad "amazon" rule override an earlier "amazon prime" rule.
Decision needed (backlog 358).

**3.4a Library entry: shared reference data (decided 18 Nov, backlog 555)**

The merchant library is an entity with an identity, attributes and one
relationship, but it is **reference data, not person data**. It is the
same for everyone, it is owned and changed by us in a release, and the
person never edits it. Three kinds of data exist in the model:

| **Kind** | **Examples** | **Whose, and where it lives** |
|---|---|---|
| Person data | account, event, rule, group, goal, profile answer | the person's, in the store and the backup; created and edited by the person |
| Shared reference data | library entry; the fixed lists of categories and sub-categories | ours, shipped with the app, read-only, not in the backup |
| Derived data | control (from V5.3e step 5), cover, balances, totals | never stored |

An account is person data, not reference data: the person creates it, it
is in the backup, and a row's `accountId` is a hard link the model checks.

**Library entry attributes:** id (`lib_<merchant>_<sign>_<first pattern>`,
with `_low` for a Low entry), merchant, patterns, category, sub-category,
group, sign (debit or credit, optional), necessity (Necessary or
Lifestyle), how often (Recurring or Irregular, optional), repeats every
(Monthly, optional), classification confidence (High, Medium, Low). The
library has its own version (`LIBRARY_VERSION`, 5 today).

**The one link into person data:** a Rule may be made from one library
entry, by `rule.libraryId`, with `rule.libraryVersion` (the version it was
made from) and `rule.editedByYou`. A row never points at a library entry:
it points at its rule, and the rule and row carry copies of what the entry
said (category, group, necessity), so the person's book records what was
decided for them even if the library later changes. The link is **soft**:
an entry can be retired or its id can move (backlog 544), and then the
rule is left as it is and counted as retired. Where no rule exists yet,
the library is read by name at read time and nothing is stored.

**Decision (18 Nov):** the library stays reference data outside the store.
It is not copied into each person's book as a Merchant entity. That
question is taken up together with a Merchant entity, at V5.4 or later, so
rows migrate once. **Decision (18 Nov):** the library link must survive
V5.9. Today `libraryId`, `libraryVersion`, `editedByYou` and `direction`
live in the rule's `legacy` residue, which V5.9 deletes. At V5.9 they
become defined fields of the Rule entity, so the record of which library
entry and version a rule came from is kept (backlog 555).

**3.4b Match key (row) and Match (rule) (decided 25 Nov, backlog 619, 620; not built)**

Design agreed on 25 Nov; the reasoning, the library flow and the open checks are in RULE_MATCH_MODEL.md section 26. Here is the data.

| **Entity** | **Holds** | **Notes** |
|---|---|---|
| Match key | id, key text, type: **ai** (cleaned name the AI read), **merchant** (the merchant name, where the AI gave none) or **user created** | many rows share one key; the key never holds the remark. Person data, in the backup. The id form is to settle at build |
| Event (row) | `matchKeyId`, the authoritative source of what the row is matched on | As built in step 1: 798 of the 834 rows in the migrated book are type ai, 36 type merchant (the first estimate of 774 and 60 counted rows with no `aiKey`, but 24 of those have an AI name). The saved `aiKey` keeps meaning "AI-cleaned" (the library lookup treats a row with one differently), so the fallback is not written into it |
| Rule's Match | pattern: counterparty text and/or remark text; mode: equals or contains | the text is borrowed from the row's Match key and follows it when the key is corrected; a typed `contains` pattern keeps its own text. Mode is never on the row |
| Rule | one Match and one classification | classification borrowed from the row or the library |

**Business rules, in short.** Mode is equals by default for the library, a card answer and a tag in Review; contains is chosen in the rule editor. On a remark, equals compares the whole remark (same words, any order) and contains reads whole words in order. A Level 1 merchant group (one merchant, several keys) is a different thing and stays.

**Migration and the backup.** A Match key can be worked out from fields every backup already holds (`aiKey`, else `merchant`), so an older backup can be read by deriving it, and the migrated file carries it on all 834 rows. Whether the backup version number changes is to settle at build, with the migration plan and a round-trip check on the real book (the same rule counts and conflict lists before and after, and 834 of 834 rows keeping their rule).

**Built in step 1 (25 Nov, not released).** The key records are kept in the app's `matchKeys` setting, `{ id: { id, text, source } }` (`source` replaced `type` on 26 Nov, backlog 624: `ai read`, `bank text`, `counterparty printed` and `user created`; a saved `type` is moved to `source` on load), beside `merchantLinks` (saved, backed up, restored, reset with the rest); each row carries `matchKeyId` as an extra field. The id is `mk_<word>_<text as words>`, where the word is the one the key was first made with (`ai` for ai read, `merchant` for bank text), so it never moves. A backup without `matchKeys` is read by writing the keys again on open. It becomes a defined entity with its own validator at V5.9.

**Open.** How `matchKeyId` relates to the model event's `merchantId` (today the cleaned key); what a library update does to a rule whose pattern is a row key (RULE_MATCH_MODEL.md 26.10; decided 26 Nov: a library rule is the person's once made, corrections arrive as cards, built).

**Built in step 1 and 2 of 624 (26 and 27 Nov, not released), the rest proposed (RULE_MATCH_MODEL.md section 27, backlog 624 to 628).** Built: `source` replaces `type`; `role` (payee or remark) on every key record, a record with none is read as payee; `remarkKeyId` on every row once read: the remark key's id where the row has a remark (its text exactly what the matcher read before; source bank text, or ai read for the AI's remark part), or the empty string "" meaning checked, no remark (absent or null: not written yet); the matcher reads both saved keys. `keyReason` on a row whose key is bank text (step 3, 27 Nov): no name printed, handle only, name printed AI gave none, or name cut short; absent on a row with an AI name; for Review only. Step 4 and 5 (28 Nov): the three-tier check and the printed-counterparty fallback are built (below). **Step 4 (28 Nov, not released):** the AI's name has three tiers (exact, close, unverified; `aiNameTier`, not stored on the row); only an unverified name is kept out of the key, and its row carries `keyReason` "AI name failed the check" with a bank-text key. No new field; `aiKey` is not written for a close name. Real book: 789 exact, 9 close, 0 unverified, no key changed. **Step 5 (28 Nov, not released):** a row with no usable AI name may carry `printedKey: true`, meaning its Match key is the counterparty the bank printed (`parts.counterpartyName`, as words); its key's source is then counterparty printed (id `mk_printed_<text>`) and it has no `keyReason`. Written silently where the printed text already equals the key, and on the person's Yes to a card otherwise (the rule they follow takes the text). The answers are kept in the app setting `merchantLinks.printedKeys`, `{ "<old key>|<new key>": "yes" | "no" }`. Real book: 9 rows marked silently (2 keys), 9 more offered in 8 cards.

| **Entity** | **Holds** | **Notes** |
|---|---|---|
| Match key | `id`, `text`, `role` (payee or remark), `source` (ai read, counterparty printed, bank text, user created) | `source` replaces the old `type`: ai becomes ai read; merchant becomes bank text, then counterparty printed through a preview. No person / merchant type on the key |
| Event (row) | `matchKeyId` (payee, unchanged), `remarkKeyId` (new, absent when the row has no remark), a label for why the row has no AI-generated key (new), `counterpartyType` (unchanged, on the row) | the remark key is written once from what the matcher reads today, so no match changes; existing key ids are kept |


**3.5 Goal and allocation**

A goal's **assumptions** are attributes of the goal: type, cost today
and its date, target date, inflation, expected return, and months for an
emergency fund. The code today has default inflation per goal type
(education 10, marriage 10, house 10, car 7, retirement 8), which are
assumed numbers and sit uneasily with the rule of no assumed rates; how
editable they are in the wizard has not been checked (backlog 362). A
goal's **links** to accounts and holdings are not one attribute, because
each link has its own amount. So the link is a small entity, an
**allocation**: goal, account or holding, and amount or share. Today
only emergency and short-term goals link, through
assignedInstrumentKeys; the 16 October decision that an emergency fund
can take bank cash needs a link to a bank account with an amount.

**3.6 Interest**

Interest is an event classified as Income, interest (or Expense,
interest on a loan), not a separate entity: amount, date, account and
source are already event attributes. The percentage is a different
thing: a rate printed on an FD receipt or a loan schedule, so it is an
optional attribute of the account (a floating loan has a rate per
period, which the loan schedule already holds). The app computes no
rate. Interest that accrues inside an FD without being paid is still an
interest event in its financial year, which tax needs. One read
function, interestCredited(account, range), covers a bank interest
transaction, an FD interest event and a PF interest event.

**3.7 FD and tax (proposed additions)**

- **FD:** an account with one position (principal, or the maturity value
  if cumulative) and events: deposit, interest, TDS, maturity, premature
  closure. The rate and compounding are stored as printed.

- **Financial year:** April to March, a derived selector (fyOf(date)),
  never stored. PF passbooks, Form 16, FD interest and capital gains all
  use it.

- **Tax year record:** one per person and financial year, for the fixed
  printed figures of a Form 16 (employer, gross salary, deductions,
  regime as printed, taxable income, tax, TDS). It is neither a list of
  movements nor a balance.

- **Lot:** a purchase lot (units, buy date, cost) matched to a sale,
  needed for capital gains. A realised gain is an event on the holding
  and its lots. The short-term or long-term label is read as printed,
  because holding-period thresholds are set by law and have changed.

- **Tax events:** advance tax, self-assessment tax, TDS and refund, each
  linked to the bank debit or credit.

- **Reconciliation across sources:** Form 16 gross against bank salary
  credits plus PF plus TDS; TDS on Form 16 against TDS shown by the bank
  or FD; realised gains from a broker statement against the fall in
  holdings; interest in the return against interest credited in bank and
  FD.

- **Rule:** the app reads and shows printed tax figures and checks them
  against your other records. It does not compute tax payable (that
  needs rates and thresholds). Any computation would be a named setting
  shown to you with its source.

**3.7a A position's value is signed**

An event's amount is never negative, because direction carries the sign
separately. A position has no direction, so its value carries its own
sign, read in the account's own direction:

| **Account class** | **Positive value** | **Negative value**                |
|-------------------|--------------------|-----------------------------------|
| asset             | money there        | overdrawn                         |
| liability         | the amount owed    | in credit, usually after a refund |

Both of the negative cases are real. An unsigned magnitude cannot tell
them apart from the ordinary case, and the model held one until 27
October: an overdraft of 3,00,000 was read as 3,00,000 of cash, and the
app offered to park it in a liquid fund. Every card in the real data
stores what is owed as a positive number, so the sign changes nothing
there; what it fixes is the account that has gone the other way.

**3.8 How good is a position? Four states**

A position is a claim, so it carries what kind of claim it is. Today the
app records one boolean, trusted, which merges two different situations:
a balance the statement printed, and a balance that had to be derived
but whose reconciliation cleared. For the model these stay apart.

| **State**   | **What it means**                                                                                                              |
|-------------|--------------------------------------------------------------------------------------------------------------------------------|
| printed     | the statement stated this balance                                                                                              |
| derived     | worked out from the rows, and the reconciliation cleared                                                                       |
| confirmed   | you promoted it yourself, after it failed to earn trust on import                                                              |
| unconfirmed | parsed but neither trusted nor promoted. Held on the Coverage record so the figure is not lost, and never counted in net worth |

How the app decides, today: a balance printed on the statement is
trusted; a balance that had to be derived is trusted only if the
reconciliation cleared. That happens automatically on import, before the
person confirms anything, and a reconciliation break stops the import
and asks whether to go ahead. A separate Confirm action later promotes
an untrusted balance. Eight of the seventeen uploads in a real backup
carry no flag at all, so "not recorded" is a fifth possibility and must
never be read as printed.

A position reaches net worth only in the first three states. This is
what keeps the standing rule intact: nothing counts without either the
statement saying it or the person confirming it.

**3.9 The loan schedule**

A loan schedule row is its own entity, not a Coverage record. Coverage
answers whether the app has data for a span; a schedule row is the plan
for one instalment, and the two share no attributes. There is also a
level difference: the source is one schedule document covering, say,
March 2024 to February 2044, so a loan schedule produces ONE Coverage
record for the whole span, not one per row. The app already keeps
debtSchedules apart from uploadHistory, and a row already carries
period, opening balance, instalment, principal, interest and closing
balance with two checks of its own.

- Document 1---\* Loan schedule row, and Account 1---\* Loan schedule
  row.

- Each row produces one Position, its closing balance, with sourceType
  schedule. Positions are written for every row including ones dated
  years ahead, so the stored data does not change as the clock moves;
  balanceOn takes the latest position on or before the date asked, so
  future rows never reach today's figure.

- A row that has happened also produces two Events: principal classified
  Transfer / Debt Payment, interest classified Expense. The bank's EMI
  debit is matched to the row and linked, so the payment is not counted
  twice.

Added 3 Dec (backlog 668, from a real HDFC schedule). A lender's row
covers a period, not one due day, and can carry more than an instalment.
Seven optional fields were added to the row: kind (instalment, the
default, or disbursement or prepayment), periodFrom and periodTo, rate
(the yearly percentage that applied to that row: on a floating-rate loan
the rate history explains every interest figure), months, instalmentReceivable
(the "EMI Rcble" column) and adjustment (the Prep / Adj / Disb column,
signed: up for a disbursement, down for a prepayment). The balance rule
becomes opening + adjustment - principal = closing, which is the old rule
when there is no adjustment. A disbursement or prepayment that only moves the
balance is a row of its own (kind set, instalment, principal and interest
nothing); its id carries its kind, so it does not collide with the instalment
that starts the same day. A row written before these fields existed is read as
it was. The loan-level terms (sanctioned amount, original term, current rate
and EMI, rate type, product code, document date) are kept with the schedule in
the app, not on the row; where they live in the model is part of V5.5. The app
reads a schedule's disbursements and prepayments into `adjustments` beside its
instalments, so every month still has one instalment row.

Added 3 Dec (backlog 670, 677, 678, 679; design agreed with the person; the
period on the row, the importer and the arrears-or-advance question are built,
matching and dating are not). A row is a period, not a day, and lenders print the period in different
ways, so the model is prepared for all of them instead of for HDFC's layout.

- The period key. Every row has one, always a calendar month (YYYY-MM), whatever
  the bank prints. A row's identity is account + period key + kind. This is what
  every screen already reads, so nothing downstream changes. Built 3 Dec: a row
  carries `period`, and the importer reads the schedule as the app saves it
  (`entries`, one per month). The id is built from the due date where one is
  printed, so a row written before this keeps its id, and from the period
  otherwise, plus the kind.

- What the bank printed is kept as printed, and every part is optional: a From
  and To range, a due date, an instalment number, and months for a row that spans
  more than one. dueDate is optional (built 3 Dec): a row needs a dueDate or the
  period it covers (`period`, YYYY-MM).

- How the key is worked out, from what is printed: a From and To range (HDFC)
  gives the From date's month; a month only gives that month; a due date only
  gives the month before the due date's month (in arrears; the due date's
  own month for a loan paid in advance, below); an instalment number only gives the first-EMI date plus the number,
  which is the debit month, and the period is the month before it in arrears, and when no
  first-EMI date is printed the app asks, since the row cannot otherwise be
  placed on the calendar; a row that spans several months (quarterly,
  half-yearly) gives its first month, with the span kept. When a range and a
  due date are both printed, the range gives the key and the due date is kept as
  printed. Built 3 Dec (backlog 678): the reader asks for the From and To dates only
  when the table has them, and otherwise for a `month`, a `dueDate` or an
  `instalmentNumber`, never turning one into another. A row with a month takes it.
  A row with only a due date or only an instalment number is kept with no period
  and placed once the timing is known (above): the month before the due date in
  arrears, the due date's own month in advance; for a number n, the first EMI
  date's month plus n - 1 is the debit month, and the period is the month before
  it in arrears, the debit month in advance. When a numbered schedule prints no
  first EMI date the import screen asks for it, and Import waits. A single date
  printed in the period text is read as a due date, never as a From date. A
  disbursement or prepayment printed with only a date sits in that date's own
  month. The instalment number is kept on the schedule in the app; the model row
  has no field for it yet.

- When the bank's EMI debit is expected. Usually in the month after the period:
  EMIs are charged in arrears, so the January row is charged in early February.
  A lender that charges in advance takes the January EMI in January, in the
  period's own month. Decided 3 Dec (the person): the schedule is read for signs
  of which it is, and when it does not say, the person is asked on import.
  Built 3 Dec: every schedule is judged on all of its own evidence, the same way
  for every lender; no lender is treated as a special case. The reader is asked
  for what bears on it, and the assessment then decides, or shows the question.
  Five signs are read. (1) What the document says in words: the reader is asked
  for the EMI mode (arrears or advance) and the exact words, only when the page
  states it and never worked out from dates or numbers. (2) The first EMI date
  printed in the loan summary, against the end of the first period: after it is
  arrears, on or before it is advance. (3) A due date printed on the rows,
  against the period each pays for: after it is arrears, inside it is advance.
  (4) Which balance the interest was worked out on, tested against the printed
  rate (the row's own, else the loan's): the opening balance is arrears, the
  balance after the instalment is advance. (5) A first instalment with no
  interest while later ones have some, which is only a hint of advance and
  cannot decide alone or override another sign. Signs that agree decide. Signs
  that disagree, or none at all, mean the question is asked on the import screen
  with the two answers, and Import waits for the answer. The result is
  kept with the schedule in the app as `paymentTiming` (arrears or advance) and
  `timingBasis` (schedule, or you for the person's answer); like the loan terms,
  its home in the model is part of V5.5. A printed due date is kept as printed
  and never defines the period.

- Matching. A bank debit is matched to the schedule row whose period is the
  month before the debit's month (the debit's own month for a loan paid in
  advance). The EMI amount confirms the match (principal + interest = EMI), and
  the person confirms the candidate, as with every other match. A debit that fits
  no row stays unmatched. Built 3 Dec (backlog 679, `src/inference/loanEmiMatch.js`):
  the debits looked at are the person's own Debt Payment rows linked to a loan that
  has a schedule. The month decides, not the day (so no window is needed). A debit
  fits when the schedule has the row for its month, its amount is the row's EMI or
  the EMI receivable the row prints within Rs 5, it is not One-Time (a lump sum is
  not an instalment), and no other debit already pays for that month. One card per
  loan on Home, "Are these your ... EMIs?", lists each debit with the month it pays
  for; Yes writes the month on each debit as `emiPeriod` (YYYY-MM), No writes an
  empty `emiPeriod` so they are not offered again, Not now writes nothing. A
  schedule saved with no timing is read as arrears and the card says so. Not built:
  a card for debits that do not fit (wrong amount, no row), linking a debit that is
  not linked to a loan, and narrowing by a printed due date's day. `emiPeriod` is
  on the app's debit row; the model's event does not carry it yet.
  Shown 4 Dec (backlog 686): the tie is the debit's `emiPeriod` and the loan
  account (`linkedAccountId`), and a schedule row is found by loan account and
  period; no schedule row id is kept on the debit, because the id is built from
  the due date and can change when a schedule is imported again. A tied debit
  shows "Pays for <month> on the schedule" on its Review row and in a read-only
  audit drawer with that month's EMI, principal, interest and balance after; the
  Debt screen lists a loan's months as paid, to confirm, due, no debit, not
  checked or future. "No debit" is said only for a month the bank's statements
  cover; where they do not, the month is "not checked", never missed (3.11).
  Changed after import, 4 Dec (backlog 681): the timing can be set again from the
  Debt screen (it is saved on the loan's schedules with `timingBasis` "you") and
  the month a debit pays for can be changed from its drawer (`emiPeriod` on that
  row, or "" for not an EMI; a month another debit pays for cannot be chosen).
  Changing the timing keeps every tie: a tie is the month a debit pays for, and
  the timing is only which month it is expected in. Debits that no longer fit are
  shown, never moved.

  Built 4 Dec (V5.5 first pass, backlog 690): a schedule row's closing balance is a
  Position (id `loanpos:<row id>`, as-of the end of the period it closes, source
  schedule, state derived). The terms and timing each schedule document printed or
  was given are a `loanTerms` record (account, document, sanctioned amount, current
  rate, original term, current EMI, rate type, product code, document date, EMI mode,
  first EMI date, `paymentTiming`, `timingBasis`, import time), only what was read.
  `emiPeriod` is a defined field of the event. A loan's outstanding is read by
  period (the row for the current month, as the Debt screen always did), not by day,
  so the screens read `loanSummary`, not `balanceOn`; the Positions are the stored
  claims. The schedule's principal and interest are not written as events (683,
  option B).

  Built 5 Dec (backlog 691): Home's debt line (`loanSummaryAll`: every loan's rows
  together, one per month, the later import winning), the net worth trend (the
  outstanding at each month's end date) and the Dashboard's 30-days-ago figure now
  read the model as well. Where the model holds a different number of months from
  the saved schedules the saved-schedule figure is kept, so `computeDebtSummary`
  remains as that fallback. Home still merges loans by month (backlog 692).

  Design agreed 5 Dec (backlog 693 to 698; not built; the person: use the loan
  account summary as the main document and re-anchor with a revised one). The
  summary is the lender's portal page: terms and totals as of a date. It is the
  main loan document and each one is an anchor; the printed amortization schedule
  and the loan account statement become optional evidence. The example loan used
  to test the design is one person's; the rules below are for any lender.

  - What a summary gives: as-of date, outstanding principal (printed, or derived
    as amount disbursed less principal recovered and marked derived until the
    person confirms it), current rate and the rate as of the summary
    date (kept with their labels; they differ after a reset), rate type, EMI, next
    EMI due date, remaining tenure and end date, principal and interest recovered,
    borrower names, loan type and the loan account number where printed. An APR
    includes charges: shown, never used in a schedule. Email, mobile and postal
    address are not kept. Where the page does not print the loan account
    number, the person says which loan it is.
  - The anchor: a Position on the loan (printed, derived or confirmed by the person;
    nothing about a loan is typed) with principal and interest recovered as its
    breakdown, and a dated `loanTerms` record (as-of date, rates, EMI, tenure, end
    date, next due date, loan type, borrowers). A later summary adds an anchor and
    never overwrites an earlier one.
  - The forward plan is derived on read and never stored: from the latest anchor,
    each month's interest on the opening balance at the current rate (monthly
    rest), the EMI fixed, to zero with a smaller final EMI; labelled with its
    anchor date and the rate it assumed. Months before the first anchor are not
    generated: they show what an older schedule says, or "not itemised", never an
    estimate. A rate reset's date matters only for the few months between the
    anchor and today.
  - Two kinds of floating loan, recorded per loan: EMI fixed with tenure floating
    (usual for Indian home loans), and tenure fixed with EMI recalculated. Told
    apart by elapsed plus remaining tenure against the original tenure, and by the
    EMI history. Where the EMI is fixed the end date is an output and the printed
    end date is a soft check, because lenders show whole months (a gap up to about
    one EMI is rounding). Outstanding, rate and EMI are firm; any three of
    outstanding, rate, EMI and remaining tenure give the fourth, so a printed set
    that disagrees beyond the tolerance means a misread, a rate change or a
    prepayment, and the person is asked for the outstanding, only then.
  - Re-anchoring: a revised summary is compared with what the plan said for its
    date and the differences are shown first (a rate change as a rate difference, a
    prepayment as principal recovered rising by more than the EMIs paid between).
    The new anchor then replaces the plan from its date forward; earlier anchors
    stay as history.
  - Reminders: a summary is a point reading, so it makes no Coverage span record,
    but it is tracked in the coverage view like a holdings reading (3.13): covered
    through its as-of date, expected through today less a limit. The Debt screen
    asks for a revised one when the last is
    older than a limit (to decide, overridable per loan) or when evidence shows
    drift (a debit of a different amount, a tie that does not fit, a printed end
    date passed).
  - Ties: a debit linked to the loan matches the next expected EMI by month and
    amount and the person confirms; the tie stays account plus period. The EMI in
    the plan is the one the summary printed, so there is no separate schedule to
    reconcile with the Review screen. The audit drawer on Review and the link on
    the schedule show the tie, and nothing is posted as events (683, option B).
  - The debit month is learned, not read: documents describe when interest accrues,
    not when money leaves the bank. It is set from the person's own confirmed
    debits and the EMI count; the document's words are a hint (backlog 698).
  - The flow (agreed 5 Dec): the person is first asked for the summary, the
    easy document. It is checked against a fixed needs list: the anchor (as-of
    date, outstanding, rate, EMI, due date, tenure) and the identity (loan account
    number, borrowers, loan type). Each item is found, derived or missing. A
    missing item names the document that would supply it, which is usually the
    lender's latest loan account statement, and that runs through the same check.
    Once the loan account number is on the loan, a later summary without one is
    matched by borrower, loan type and amount, or by the person's pick, asked once.
  - The re-anchor rule (agreed 5 Dec): any document that gives an as-of date, an
    outstanding (printed or derivable), the rate and the EMI re-anchors, and the app
    uses the best available: printed, then confirmed, then derived. The
    summary is the routine re-anchor and what a reminder asks for. The statement is
    the exception: once for identity and what the lender received, and again when
    a debit does not fit, an amount is overdue or a prepayment is suspected. A
    lender whose statement prints a running outstanding can re-anchor from it.
  - Adjustments (agreed 5 Dec; names agreed; backlog 703, 704):
    anything that changes the money side of the loan, from any source. Balance-
    moving: disbursement and prepayment (an amount and an effective date; the plan
    restarts from the new balance). Term-changing: rate, EMI and tenure (a new
    value and an effective date; the plan runs on the new value from then). One
    record keyed on the fact, not the document; its source (schedule row,
    statement line, bank debit or credit, drift between two summaries; never typed by
    the person)
    and state (printed, confirmed, derived) are attributes. The date is an exact
    day or a range for a change found by comparing two anchors. A change of
    borrower is not an adjustment: it is the holder link with from and to dates.
  - Names (agreed 5 Dec): the adjustment record is `loanAdjustments`; a bank debit carries `adjustmentId` pointing to it.
  - A pending prepayment is not counted in net worth (decided 5 Dec, the person): it stays in the note on the Debt screens and Debt Control until the revised summary arrives.
  - No typing, reject and re-read (decided 5 Dec, the person; backlog 705): nothing about a loan is typed or edited, and no screen has a field for a rate, an EMI, a tenure or an outstanding. The documents are the source. On the review step the person confirms what the reader returned or rejects it with a reason; the reader reads the page again (at most twice), then another version of the document is asked for, with the reason in plain words. Nothing is saved on a reject. A rate or EMI change reaches the app only in a revised summary.
  - Screens (agreed 5 Dec): details and controls in Debt Control (Review); asks on Home via traffic control; plan and outstanding on Debt; reminder row in Coverage.
  - Built 5 Dec (backlog 695, `src/model/loanPlan.js`, not wired): an adjustment takes effect from the first month that starts on or after its date, and a balance-moving one may carry the EMI the lender printed (`emi`) or the months it was worked out over (`months`); on a real schedule the lender did that after each disbursement and left the EMI alone at a rate change.
  - Built 5 Dec (backlog 698, 697, V5.5 steps 8 and 9): the debit month is read from the person's own ties (`learnedTiming`, nothing stored: removing a tie un-learns it) and the generated plan is offered to the EMI ties as a schedule (`inference/loanPlanSchedule.js`, never stored). A loan account statement is a Document of kind `loanStatement` on the loan (fields periodFrom, periodTo, statementDate, borrowers, loanAccountNumber, receiptCount, matchedCount) plus a `coverage` record on the loan (claimedFrom, claimedTo, basis observed, spanSource claimed). It prints no outstanding and no split, so it is never an anchor. A statement line is matched to a bank debit by amount (within Rs 1) and date (effective or accounting date, within two days); a matched debit filed against the loan and not yet answered gets `emiPeriod` by the same rule as the Home EMI card; one the person marked "not an EMI" is never changed. Months before the first anchor have no row, so those debits stay untied and are counted.
  - A bank debit or credit can start an adjustment, but the summary confirms it.
    A lump-sum debit on a linked loan, or a credit from the lender, is put to the
    person on a card; a Yes records a pending adjustment that does not change the
    plan (a flag, not an input): the screens say it is paid and not yet in the
    outstanding, and a trigger asks for a revised summary. The summary confirms it
    when the rise in principal recovered matches the EMIs paid plus the pending
    amount; a
    difference is shown and the summary's outstanding wins. Bank data cannot show a
    rate change or a disbursement paid straight to a seller; the summary finds
    those.
  - Between two anchors the totals are facts and the month split is an estimate.
    The plan is bridged: it starts at one anchor and lands on the next, and the
    date of a change that no document gives is solved to the month from the two
    anchors' totals (principal plus interest recovered equals the EMIs paid, which
    leaves one equation) or kept as a range. Rows before the first anchor are not
    rewritten.
  - The loan account statement is optional evidence: debits with date, amount and
    receipt number, the borrowers, the loan amount disbursed to date and what is
    overdue. It covers a span (by financial year), so it is coverage. On the
    example lender it prints no outstanding and no split, so it cannot re-anchor.

- Dating. When a debit is matched, its principal event (Transfer / Debt Payment)
  and interest event (Expense) are dated on the debit date, because that is when
  the cash moved and it ties to the bank statement line. Each also carries the
  period it pays for, and anything that reads interest by month reads that period,
  so January's interest stays in January even though it was paid in February. The
  row's closing balance is the position at the end of its period. Built 3 Dec as
  far as it can be without counting twice: the debit keeps its own date and now
  carries its period (`emiPeriod`), and the savings rate already reads the
  schedule's interest by the schedule's own month. The schedule's own principal and
  interest events are NOT written: today the bank debit is the Transfer and the
  schedule's interest is counted by month, so writing both would count the interest
  twice (backlog 683).

- Settled 3 Dec (the person): arrears is the default, and a printed due date
  does not define the period. A due-date-only schedule's period is the month
  before the due date in arrears (the due date's own month in advance); the
  reader reads such a schedule from 3 Dec (backlog 678). A row that prints both
  a range and a due date takes its period from the range. The advance case is
  not parked after all: the schedule is read for it and the person is asked
  when it does not say (above; backlog 677).

A loan therefore has a balance from the day its schedule is loaded. The
scheduled figure is contractual, not observed: it is what will be owed
if every instalment is paid on time at the rate printed, with no
prepayment. Comparing it against the principal actually paid is what
surfaces a prepayment or a missed payment, which is why the two must not
be stored as the same kind of claim.

**3.10 Movements worked out by comparing two readings**

Where no transaction statement exists, comparing two holdings snapshots
is the only thing that can say what happened inside an investment
account. In this app's own data there are no instrument-level events at
all: all eighteen Investment-classified transactions are the bank side
of those movements, telling you money left a bank towards a broker but
not which instrument it bought or how many units.

So the comparison is a real source, and it produces Events with
sourceType derived. It may only **propose** them, never assert them. A
unit decrease can be a sale or it can be charges: the NPS readings above
fell in units with no sale at all, and a rule that turned that into a
redemption would have invented one. A unit increase can be a purchase, a
bonus issue, a split or dividend reinvestment, and a snapshot cannot
tell them apart.

The flow is the same as the loan schedule's, and the same as everything
else in the app: a structured source proposes a movement with a
suggested classification, a review card asks the person to confirm it,
and only then is it an Event. Where a transaction statement exists, the
events come from the document and nothing is inferred.

**3.11 Cash projection**

The projection is derived and needs no entity of its own, and its output
is never stored, for the same reason a balance is not: a saved forecast
drifts from the figures it came from. Every input it already takes is a
money record, a plan the model holds, a stored setting, or a pattern
read from events.

| **Input**                           | **Where it comes from**                                                                                                                                   |
|-------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------|
| start balance                       | today computeAggregateCashBalance over bank accounts; in the model, the bank positions, each with its own as-of date                                      |
| commitments                         | a pattern read from events. The person's confirmation is already stored, as the frequency, frequencyClass and control attributes on the events themselves |
| forecast streams, amount behaviours | read from events                                                                                                                                          |
| planned spends                      | short-term goals: a plan the model already holds                                                                                                          |
| cash buffer                         | a stored setting                                                                                                                                          |

- **The start carries its dates.** Today the starting cash is a bare
  number. In a real backup it would lean on a bank reading 61 days old,
  with nothing on screen to say so, and a projection built on a stale
  start is wrong from the first day by that amount.

- **A loan EMI stops being guessed.** Where a schedule exists, the
  instalment, its date and its principal and interest split are
  contractual and exact, and are taken in preference to a pattern
  inferred from past transactions.

- **An insurance premium likewise** comes from the policy's term and
  premium rather than from a pattern.

- **On assumptions.** Projecting that a recurring payment will repeat is
  an inference from the person's own observed behaviour, not a market
  rate, so it does not fall under the rule against assumed rates. It is
  allowed and it is shown: the projection states what it assumed, such
  as rent on the 5th from a pattern seen in eight months, and the person
  can change it.

- **A month with no statement is not a missed payment.** The detector
  already tolerates one missed month, but it cannot tell a missed
  payment from a missing statement, so that tolerance is luck rather
  than design. One account in a real backup has eight uncovered months
  out of nine: any commitment on it would run past the tolerance and be
  dropped on no evidence at all. Evidence that a commitment has stopped
  must come from covered months, and where it exists the app asks rather
  than drops (backlog 392).

**3.12 Other assets and debts: one family, a list of kinds (design agreed 1 Dec, the five open questions answered by the person the same day; backlog 642; not built, V5.7)**

Why. People hold things that no bank or broker statement describes: PPF,
fixed deposits, gold at home, a flat, money lent to a friend, a rent
deposit, a car, ESOPs, crypto, a chit fund, an account abroad, a share in a
business. They also owe things that no schedule describes (a loan from a
relative). The app cannot grow a new screen and new code for each. The
design must work for any person, so the person who wrote this down is one
test case, not the shape.

The idea. None of these is a new entity. Each is an Account (class asset or
liability, 3.7a) with Positions and, only where they really exist, Events.
What differs between kinds is four answers, kept once per kind in a list of
kinds (reference data, like the library in 3.4a), not in code:

1. How is the value known? Typed by the person with a date; printed on a
   document; units times a price; or worked out from principal, a printed
   rate and dates.
2. Which events can it have? None (a value and a date only), or some of
   contribution, interest, withdrawal, maturity.
3. What does it count in? Net worth (yes, or kept apart as PF pension is in
   section 8), liquidity (liquid, or locked until a date) and tax (interest
   by financial year, 3.7).
4. How old may the value be before the app asks again? A number of days.

Starting list (a row each; the first four exist in the app today as the
sub-types PF, Gold, Property and Other):

| **Kind**               | **Value known by**                         | **Events**                              | **Counts in**                         | **Asks again after** |
|------------------------|--------------------------------------------|-----------------------------------------|---------------------------------------|----------------------|
| EPF                    | printed (passbook)                         | contribution, interest, withdrawal      | net worth (pension apart), locked     | each passbook         |
| PPF                    | printed (passbook or statement)            | deposit, interest, withdrawal           | net worth, locked, tax-free interest  | 12 months             |
| FD or RD               | printed (receipt): principal and interest kept apart; interest accrues at the printed rate until maturity | deposit, interest, TDS, maturity, renewal | net worth (principal plus interest so far), liquid at maturity, tax | at maturity: "renewed?" card |
| Gold at home           | typed (weight, a rate the person gives)    | none                                    | net worth, liquid                     | 6 months              |
| Property or land       | typed: the person's own share         | none (rent in is a bank event)          | net worth, illiquid                   | 12 months             |
| Vehicle                | typed                                      | none                                    | net worth, illiquid                   | 12 months             |
| Money lent             | typed (amount owed to the person)          | repayment                               | net worth, liquid when repaid         | 3 months              |
| Deposit paid (rent)    | typed                                      | refund                                  | net worth, locked                     | 12 months             |
| Unlisted shares (allotted, not in a demat) | typed: the person's value with its date | none | net worth                             | 12 months             |
| Crypto or abroad       | typed, or units times a price the person gives | none                                | net worth, liquid                     | 3 months              |
| Money owed to a person | typed (liability)                          | repayment                               | net worth (debt)                      | 3 months              |

Rules.

- A typed value is a Position in the confirmed state (3.8): the person said
  it. It counts in net worth with its date shown, never rolled forward
  silently. A printed value from a passbook or receipt is printed; where
  both exist the newer date wins and the older stays as history.
- A value that has aged past its kind's number is not hidden or guessed. A
  Home card asks "Is this still worth about X?" with Yes, a new value, or
  Not now; the answer is a new position on the date it was given.
- The app fetches no price, no gold rate and no property estimate. A rate
  the person types is stored as theirs, with its date. A rate source is a
  separate decision (it needs a named source and a cost).
- The app computes no rate of return (3.6). For an FD it applies the
  printed rate and compounding to today and labels the interest derived,
  shown with the printed rate (decision 3 below).
- A kind is a row. Adding PPF or a chit fund adds a row; the readers (net
  worth, liquidity, the questions on Home) read the four answers and need no
  change. A person can add a kind of their own: a name, typed value, no events.
- Documents attach to the same account (an EPF passbook, a PPF statement, an
  FD receipt, a sale deed as a file note) and give printed positions; they do
  not make a second account.
- Liabilities have the same shape with class liability. A loan with a
  schedule stays 3.9; a loan from a person is a typed liability.
- Today's app keeps these in `otherInvestments` (accountId, asOfDate, units,
  costPerUnit, currentPerUnit, investedValue, currentValue). V5.7 turns each
  entry into a Position and each sub-type into a row of the list; the
  carve-outs in backlog 404 for other investments are then removed.

**Built so far (2 Dec):** the kinds list and the screen (steps 1 to 3); the FD value through time and its maturity card (step 5): an FD entry carries `terms` (deposit and maturity date, rate, interest added or paid out, compounding, maturity amount) and the account carries `maturityDate`; the interest so far is worked out on read (`src/model/fdTerms.js`), principal and interest apart, never stored; other-investment entries are now Positions in the model (confirmed, typed; a worked-out FD value is derived), which also fixed Net Worth leaving them out (backlog 663). Step 6: a gold bond entry (kind GoldBond) carries `bond` (series, ISIN, issue date, maturity date, rate) as the certificate prints it, beside the units, the issue price as cost per unit and the value from the gold rate the person types; the account carries no maturity date, so it is re-checked on its 180 days. Step 7: a PF or PPF entry carries `pf` (the balances, the passbook's entries as non-cash events, the checks) and the account carries `pfKind`, `memberId` or `accountNumber`, `uan` and `status`; the events are classified as section 3.2 says (contribution Investment/Add, withdrawal Investment/Redemption, interest Income/Interest) but are kept on the entry and are not in the transactions list or the model's events, so they reach no cash-flow, savings or invested total; cash flow reads the cash side from the bank statement (backlog 666). Step 8: a holding read from a statement in another currency is a market holding in a demat account; its Position holds the rupee value, and the holding element carries `fx` (currency, rate, the day the rate is for, its kind and source, how it was got, and the printed figures) and `ticker` as extra fields that ride through the translation as residue; a line with a ticker and no ISIN is identified by the ticker (backlog 647, 659, 667).

Decisions, 1 Dec (the person's answers to the five open questions):

1. **A kind of the person's own is allowed**, provided the person supplies
   the value. Any account of any kind, ours or theirs, keeps its history:
   each update (units, value, or both) is a new dated Position, and the
   older ones stay, so the person can see how it moved. Nothing is
   overwritten.
2. **A jointly owned flat is entered as the person's own share.** The
   person types their share as the value; there is no share percentage and
   no splitting in the app. Net worth counts what was typed.
3. **An FD keeps principal and interest apart.** Its position has two
   parts, principal and interest so far (the breakdown a Position can
   carry). The interest is worked out from the rate and compounding
   printed on the receipt, up to today, labelled derived and shown with
   the rate; the app applies the printed rate and never invents one (3.6).
   When the maturity date arrives the app asks "Was it renewed?" and asks
   for the new receipt; on Yes the new receipt becomes a new deposit and
   the old one closes, on No it is marked matured and its value is
   expected in a bank account. Until answered, the old figure stays, with
   its date.
4. **Every kind counts in net worth**, with illiquid ones marked as such
   (a flat, a vehicle, a locked deposit). The one exception already
   decided in section 8 stays, and the person confirmed it 1 Dec: the EPF pension (EPS) balance is not
   withdrawable, so it is left out of the net worth total and shown as a note on the Net Worth screen (backlog 656).
5. **ESOPs are left out for now (changed 1 Dec; the earlier answer, vested value counted, is superseded).** An option or RSU that has not been exercised and allotted is a right, not wealth held. Allotted shares are a holding: in a demat statement where there is one, otherwise the kind "Unlisted shares", a typed value with its date. Where a document shows another currency the app asks the person for the rupee value and fetches no rate. **Changed 1 Dec (second answer): a holding in another currency is read from a brokerage statement as a market holding, and Gemini converts it to rupees, the rate shown with its date and confirmed by the person (OTHER_INVESTMENT_READER.md section 12, backlog 647, 659); a position keeps its figures as printed plus the rupee value, the rate, its date and its source.** ESOP readers are parked (OTHER_INVESTMENT_READER.md section 11, backlog 654).

How these documents are uploaded and read (one common upload, a prompt for each document, market or other decided by the classifier) is in OTHER_INVESTMENT_READER.md (backlog 649 to 652).

What this means for building (V5.7, backlog 642): the list of kinds is data;
a Position carries optional units and an optional breakdown; the FD kind has
a maturity card; a typed value of any kind is updated by adding a dated
position. New backlog items from these answers: 646 (the FD maturity card
and the receipt), 647 (a value in another currency: asked in rupees, no
rates fetched).

**3.13 One coverage view: what the app sees for each money component, and where it has gaps (agreed 1 Dec 2026, backlog 662; built 1 Dec as `src/model/coverageView.js`, the Coverage screen and the Your data tile; Home shows one coverage line on the cash and net worth cards, not a card of its own)**

The person's idea: coverage is the single answer to "what does the app cover?". The gaps, and so the questions the app asks, come from comparing that with what should be there by now. This replaces keeping the stale-statement card (`accounts/status.js`: reads the old shapes, asks bank and card accounts only, after 30 days) apart from the coverage model (which can already list gaps with `coverageGaps` and `byMonth`, and is read by no screen).

One shape for every component: covered through D, expected through E, the gap is D to E. What "expected" means depends on how the component is known:

| Known by | Covered through | Expected through | A gap reads |
|---|---|---|---|
| Statements (bank, card) | end of the last statement span; earlier spans give the months in between | today, less a tolerance (30 days today) | a missing month, or a late statement |
| Holdings readings (demat, mutual fund, NPS, ULIP) | date of the newest reading | today, less a limit (to decide) | last reading dated D |
| A schedule (loan, FD) | end of the schedule; for an FD, its maturity date | the same | "matured, was it renewed?" |
| A typed value (gold, property, vehicle, money lent) | date of the newest value | that value's shelf life, from the list of kinds (3.12) | last valued on D |
| A policy (insurance) | to decide | to decide | to decide |

Rules:
- A shelf life is an assumption about how fast something moves, not evidence, so it is read from the list of kinds and never stored. Expected dates are worked out when read.
- A single reading creates no Coverage record (decided 26 Oct stands). The view is a selector over Coverage and the latest positions; no new records.
- One screen lists every account with its covered-through date, its gaps and one action. The Home card reads the same rows and offers the same answers (add a statement, nothing has changed, closed, later; and a new value for a valued one). The bank and card stale card moves onto the view so there is one process, not two.

Decided 1 Dec, later (the person):
- Coverage is its own screen, like Protection, Debt and Investments, with a tile in the data row beside Upload and Accounts, its subtitle giving the state ("2 gaps", "All up to date"). The Home dashboard also gets a high-level coverage tile (its exact shape to confirm). Net Worth keeps a short link into it.
- Other investments are shown like holdings, not as a month grid: name and kind, last updated (a date typed or uploaded), next check ("due 1 Dec 2027", "at maturity 14 Mar 2027") and one action. The rules for when to ask again are kept per kind in the list of kinds (3.12), and may be changed for a single account (for example a flat valued every two years); the per-account value is the person's own and is stored on the account.

Built (1 Dec): the view reads the data the screens read today, not the model store, because other-investment entries and loan schedules are not in the store yet (importV1 line 423: they become accounts and positions when the PF and manual paths are written); the store is read only for the month grid. When they move into the store the view's inputs change and its answers do not. A policy is covered to its end or renewal date, else its maturity date. The person's own number for one account is stored on the account as `checkEveryDays`; the defaults are read, never stored.

How it is moved safely: build the view as a pure selector; a twin test shows it names the same stale bank and card accounts as `status.js` does on the real backup; switch the Home consumers one at a time (the stale card, the "balances up to N days old" line, the free cash and projection checks); then remove the stale functions from `status.js`.

**4. Identifiers: which entity owns which number**

Rule of thumb: an identifier issued for one account belongs to that
account; an identifier issued to a person that links several accounts
belongs to the person.

| **Identifier**                      | **Belongs to**               | **Note**                                                             |
|-------------------------------------|------------------------------|----------------------------------------------------------------------|
| Bank account number, IFSC           | Account                      | one per account                                                      |
| Credit card number                  | Card, under the card account | a card account can have several cards; the number changes on reissue |
| Demat account (DP id and client id) | Account                      |                                                                      |
| Mutual fund folio, ISIN             | Holding                      | already the stable key for a holding                                 |
| Loan account number                 | Account                      |                                                                      |
| Policy number                       | Policy                       | stored in full, shown hidden with an eye                             |
| EPF member id                       | Account                      | one account per member id (one per employer)                         |
| UAN, PAN, Aadhaar, date of birth    | Person                       | span all of that person's accounts. One UAN, many EPF member ids     |
| Bank customer id                    | Account for now              | really between person and institution; not modelled                  |
| ULIP policy number                  | Policy, and the fund account | decided 29 Oct: the fund account carries the same number as identifier kind `policyNumber`; the two accounts differ by account type; the Policy keeps its own copy |
| NPS PRAN                            | Account                      | identifier kind `pran` on the NPS account; a person-level number in the family sense, kept on the account for now |

Statements usually print only masked numbers. The full number is stored
only when it is printed in full; otherwise the last 4 digits are stored
and, with the institution, route a new statement to the right account.
Full identifiers are hidden except the last 4, with an eye to reveal.
Decided 29 Oct: a policy's number stays on the Policy and the account screens
read it through the link, with nothing copied to the account, so the Account
box in the diagram should say "account number", not just "number". An
account has holders, not one owner: a joint account has a primary and a
joint holder, so person to account is many-to-many with a role.

Decided 29 Oct (V5.2b): statement readers read every identifier kind a
statement prints (bank: account number, IFSC, customer id; card: card number,
customer id; demat and mutual fund: DP id, client id; ULIP: policy number;
NPS: PRAN; loan: loan account number), keep each in full on the account and
show it masked with the eye. A number is filled only where the account has none
of that kind and never replaces one it holds. Names printed on a statement are
not identifiers: they go to the person's profile (backlog 454, 455), and the
account keeps a link to its holder, not the name. No account may be shown in
a person's view unless that person is a holder of it (backlog 456); a family
view of several people's accounts is a separate, later feature (457).

**5. Relationships**

Person \*---\* Account (through Holder, with a role)

Institution 1---\* Account

Account 1---\* Event Account 1---\* Position

Document 1---\* Event Document 1---\* Position (provenance)

Event \*---1 Merchant Merchant \*---1 Group

Event \*---0..1 Rule (the rule that classified it)

Rule \*---0..1 Library entry (reference data, soft link by libraryId and
libraryVersion; 3.4a)

Event \*---1 Match key (the key the row was matched on; 3.4b)

Rule \*---0..1 Match key (a rule made from a key follows it; 3.4b)

Event 0..1---0..1 Event (linked: bank debit \<-\> loan payment, SIP
\<-\> Added,

EPFO credit \<-\> PF withdrawal)

Goal \*---\* Account (assigned accounts or holdings)

Policy \*---\* Person (insured, nominee, proposer)

Account 1---\* Coverage (the spans the app actually has for it)

Document 1---\* Coverage Coverage 0..1---1 Position (opening, and
closing)

Event \*---0..1 Coverage (the span it arrived in)

Loan account 1---1 Coverage (one per schedule document, basis scheduled)

Account 1---\* Holding Holding \*---1 Instrument

Holding 1---\* Position (dated readings: units, value, invested as
printed)

Account 1---\* Loan schedule row Row 1---1 Position Row 1---\* Event

Linked events let the app cross-check one real movement seen in two
accounts. A candidate match is shown for the person to confirm; the app
does not decide silently.

**6. Business rules**

| **Rule**                                                                                                                                                                                                                                                                                                                                                                                                                    | **Status**                                                       |
|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------|
| A balance is not stated for a stretch the app has no coverage for. Finding no events after a reading is not the same as knowing nothing happened.                                                                                                                                                                                                                                                                           | Decided 26 Oct; not built. This is the defect in balanceOn today |
| A figure carries how old it is. A reading older than the date asked for is reported with its own date and its age, and a total built from several readings names the oldest.                                                                                                                                                                                                                                                | Decided 26 Oct; not built                                        |
| A month with no rows is a quiet month only where the month is covered. Uncovered months are left out of averages rather than counted as zero.                                                                                                                                                                                                                                                                               | Decided 26 Oct; not built                                        |
| A position counts in net worth only when printed, derived-and-reconciled, or confirmed by the person (3.8).                                                                                                                                                                                                                                                                                                                 | Enforced in effect today; to be made explicit                    |
| A fund value counts in net worth once, on the investment side. A ULIP statement sends the fund value to Investments and the policy document sends the cover to Protection, so the two do not meet. Where the same policy appears in both, matched by policy number, the statement is used.                                                                                                                                  | Decided 23 Oct; not built                                        |
| Where only a policy document exists, its fund value is the only record and counts, unless the document mentions a lock-in. The card says when no lock-in was found, because silence is not proof there is none.                                                                                                                                                                                                             | Decided 23 Oct; not built                                        |
| A surrender value is shown on the insurance card and never counted in net worth: it is what you would receive only if you cancelled the policy.                                                                                                                                                                                                                                                                             | Decided 23 Oct; not built                                        |
| A policy carrying a fund value creates an investment-side holding for it, and the fund value is a dated position on that holding. This is how the fund value reaches net worth at all: an insurance account's class is none, so net worth skips it, and without this there is nowhere for the figure to attach. It matches what the app already does when a ULIP statement is uploaded, which becomes a mutualFund account. | Decided 26 Oct; not built                                        |
| A commitment, once established, keeps being projected. A month with no statement never cancels it. Evidence that a commitment has stopped counts only from covered months, and where that evidence exists the app asks rather than drops.                                                                                                                                                                                   | Decided 26 Oct; not built                                        |
| Every event belongs to one account. Amounts are never negative; direction is stored separately.                                                                                                                                                                                                                                                                                                                             | Enforced                                                         |
| A linked account is carried only by an Investment or a Transfer that is not External (the other side of an External transfer is outside your accounts). The model refuses one on any other classification (an Expense, an Income or a Transfer / External carrying one is invalid; the importer removes it and reports it). Decided 13 Nov, backlog 483. | Enforced (13 Nov, not yet released: `schema.js`, `importV1.js`, `writeThrough.js`, `linkRule.js`) |
| A spending group applies only to Expense and Income. A Transfer or an Investment carries none, and a row's group is read from its match's group only while its category is Expense or Income, so changing a row's category drops or restores it with nothing to clean up. Decided 13 Nov, backlog 492. | Decided 13 Nov; not built (today `groupOfRow` ignores the category) |
| Opening plus movements must equal the printed closing, otherwise the import is flagged.                                                                                                                                                                                                                                                                                                                                     | Enforced for bank and card; passbook check built (backlog 347)   |
| Precedence: your answer, then your own rule, then the library, then the starter rule.                                                                                                                                                                                                                                                                                                                                       | Enforced                                                         |
| A library row applies only if its sign matches the direction and its confidence is not Low. It matches the counterparty only. A remark can only flag or suggest.                                                                                                                                                                                                                                                            | Enforced (0.9.13.15)                                             |
| A credit from an expense merchant is not Income or Expense until you confirm it as a refund.                                                                                                                                                                                                                                                                                                                                | Enforced for review cards (0.9.13.16)                            |
| Card payments, EMIs and SIPs are transfers or investments, never expenses, so nothing is counted twice.                                                                                                                                                                                                                                                                                                                     | Enforced                                                         |
| An Expense needs sub-category 1, a group and a control unless it is one-time. Income needs none of these.                                                                                                                                                                                                                                                                                                                   | Enforced                                                         |
| Net worth is the latest position of each asset account minus liabilities.                                                                                                                                                                                                                                                                                                                                                   | Enforced; PF and pension rules below are proposed                |
| Derived numbers are computed on read and never stored.                                                                                                                                                                                                                                                                                                                                                                      | Enforced                                                         |
| The app computes no interest rate and no investment return. Interest is the amount printed.                                                                                                                                                                                                                                                                                                                                 | Enforced                                                         |
| Nothing is saved without the person's confirmation.                                                                                                                                                                                                                                                                                                                                                                         | Enforced                                                         |
| One EPF account per member id. An account is closed when employee plus employer balances are zero. The pension (EPS) balance is not in net worth. PF interest is not income.                                                                                                                                                                                                                                                | Proposed (backlog 347, 348)                                      |
| Interest inside a locked account (PF, PPF) is growth of the balance, never income or cash flow. Bank interest stays income.                                                                                                                                                                                                                                                                                                 | Proposed                                                         |
| Current balance is derived from positions and events, never the stored truth.                                                                                                                                                                                                                                                                                                                                               | Proposed                                                         |
| The app reads and shows printed tax figures and does not compute tax payable.                                                                                                                                                                                                                                                                                                                                               | Proposed                                                         |
| A failed save of the main data is reported to the person, with a backup offered.                                                                                                                                                                                                                                                                                                                                            | Enforced (0.9.13.18, backlog 356)                                |
| A rule made from a library entry keeps the entry's id and the library version it was made from, and whether the person has changed it; those survive the removal of the `legacy` residue at V5.9. The library itself is shared reference data and is not stored in the person's book. | Decided 18 Nov; the three fields are carried today in `legacy`; defined fields at V5.9 (backlog 555) |
| Every event holds one Match key (type ai, merchant or user created), and the matcher reads that saved key; it never re-derives it from the AI name per test. A key changes only by a re-read that shows a preview first, and a user created key is never changed automatically. Decided 25 Nov, backlog 620. | Decided 25 Nov; not built |
| A rule's Match mode is equals unless the person chooses contains in the rule editor; it is a property of the rule, never of the row. Library lookup is by the Match key first, then the remark (a card to confirm, never filed from the remark alone). Decided 25 Nov, backlog 619, 620. | Decided 25 Nov; not built |

**7. Where today's model is weak**

- Institution, holder and document are not first-class: they are text or
  scattered ids. The person link matters for joint accounts and for
  whose policy or PF is whose.

- No account number or last-4 on accounts. Uploads are matched to
  accounts by institution and nickname, so a second upload can create a
  duplicate account.

- Merchant lives in three places (library, group list, a name string on
  each transaction). The string drifts, which is why merchant names are
  locked and healed.

- Balances are stored inside accounts (balanceHistory) and in three
  other lists, each with its own shape; "current balance" is stored as
  lastKnownBalance rather than derived.

- Profile answers live in four places (backlog 178).

- UAN would have been stored on the account in the PF design; it belongs
  to the person.

**8. How PF fits**

- **Person:** UAN (once). **Account:** type other investment, sub-type
  EPF, member id, establishment, status active or closed.

- **Positions:** employee, employer and pension balances at the
  printed-on date; the withdrawable corpus is employee plus employer;
  pension is kept apart and outside net worth.

- **Events:** contribution, transfer-in, withdrawal and interest, each
  with an amount and, for EPF, a split into the three columns. The
  generic amount is the movement in the withdrawable balance. The
  opening and closing lines of a passbook are positions, not events; the
  reader built in 0.9.13.17 labels them as lines and that is changed
  when the model layer lands.

- **Interest:** one shared read function, interestCredited(account,
  from, to). For a bank account it sums the Income / Interest
  transactions; for PF or PPF it sums the interest events. PF interest
  is never put into the transactions list, where it would count as
  income and be counted twice with the balance.

**9. Implementation: new users on the new data layer**

**9.1 What the app does today**

- State is saved as JSON in a key-value store (src/storage). One
  combined key, appData, holds transactions, rules, accounts, budgets,
  merchantAliases, merchantLinks (V5.3c: the merchant groups, the pairs
  said to be different, the "later" counts, and from V5.3d the answers to
  the two-letter name card, `shortNames`, and the "same fund?" answers for holdings, `fundLinks`), holdingSnapshots, goals,
  debtSchedules, otherInvestments, chat threads, saved prompts and the profile. Other
  keys hold the Gemini key, theme, license, schemaVersion and similar.

- schemaVersion is 1. It is recorded once per load; existing migrations
  (taxonomy, merchant identity, other investments) run on every load and
  are written to be harmless on migrated data.

- The backup file has a version (1) and a data object with the same
  lists.

- Screens read the arrays directly. App.jsx is one very large file, so
  any change to how screens read data is large unless it goes through a
  thin layer.

- Precedent: backlog 45 introduced an "experience" flag: existing users
  opt in, fresh installs get the new experience, rollback is one switch.
  The data layer should follow the same pattern.

**9.2 Storage: what was measured, and what follows**

The browser store used today is localStorage. Measured in Chromium on 23
October: about 5.0 million characters per site for all keys together,
and a single key cannot exceed that either. Your real backup (16
October) holds 834 transactions over 9 months, about 716 bytes each and
93 a month on average (53 to 118), about 1.0 MB in total: transactions
0.6 MB, chats 0.2 MB, rules 0.1 MB (466 rules), holdings snapshots 0.05
MB. That is about 20% of the limit after 9 months.

| **Transactions a month**  | **Years until the 5.0 MB limit** |
|---------------------------|----------------------------------|
| 60                        | about 9                          |
| 93 (your average)         | about 6                          |
| 118 (your busiest month)  | about 4.5                        |
| 300 (a heavier household) | under 2                          |
| 600                       | under 1                          |

The table counts transactions only, with about 4.6 MB free, and ignores
growth in rules, chats, holdings snapshots (2 to 22 KB each, one per
statement) and new data types such as FD and capital gains lots. Saving
a 4 MB blob took about 40 ms in desktop Chromium; phones were not
tested, and neither were Safari, iOS or the other saved keys. The test
browser had a 447 MB IndexedDB quota, which varies by browser and disk.

- **Fixed now (0.9.13.18):** a full store used to fail silently. The app
  now tells you and offers a backup (backlog 356).

- **Storage interface:** the model layer talks to storage through one
  interface (get and put by collection, and range reads). localStorage
  stays as the first adapter. An IndexedDB adapter is added, new
  installs start on it, and the browser is asked for persistent storage
  so it is not cleared. Existing users stay on localStorage until they
  choose to migrate, with the backup first (backlog 357).

- **What changes for the screens:** today they hold everything in memory
  and save one combined blob, and importers push rows into those lists.
  After, screens ask the model layer and importers write through it; the
  layer saves each kind of record under its own key. The backup file
  gets a version 2 and still reads version 1.

**9.3 Target: a model layer between the screens and storage**

A new folder, src/model, in new files only (the standing rule: App.jsx
changes stay small and wiring-only). It has four parts:

| **Part**  | **What it does**                                                                                                                                                                                        |
|-----------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Schema    | the entity shapes above and their validators (an amount is a non-negative number, a direction is in or out, a position has a date and a source). Pure code, tested.                                     |
| Store     | one place that writes: addAccount, addEvents, addPosition, addDocument, link. Every write validates and stamps the source document.                                                                     |
| Selectors | one place that reads: eventsOf(account, range), positionsOf(account), balanceOn(account, date), currentBalance(account), interestCredited(account, range), reconcile(account, range), netWorthOn(date). |
| Adapters  | read-only: turn today's stores (transactions, balanceHistory, holdingSnapshots, debtSchedules, otherInvestments, policy) into the same event and position shape, so the selectors work on old data too. |

Bank and card events keep their present row shape (the transaction row
already is an event plus its classification), so rules, review cards,
the library and inference keep working unchanged.

**9.4 Version 2 is a clean break, not a migration**

Decided 23 October. While you are the only user and your data is in a
backup file, version 2 can be built fresh instead of migrating anything
in place. Version 2 reads the new model only. It starts empty and you
bring your data in by uploading a backup, once, as an ordinary import.
This removes the riskiest part of the work: there is no copy-then-verify
over your live data, no rollback machinery, no permanent compatibility
projection and no two shapes running side by side.

- **What it does not remove.** The backup file is in the old shape, so
  something still has to translate it into events, positions and
  accounts. That mapping is most of the work either way. What changes is
  where it runs: as an importer it runs once, on your explicit upload,
  against a file that stays untouched on your disk. If it gets something
  wrong, nothing is lost, and it can be tested offline against the real
  file as often as needed.

- **The window closes.** This is available only while there is no other
  user. Once version 2 is hosted and anyone else has data in it, every
  later change needs a real migration.

- **The backup must be fixed first.** Compared against what the app
  saves, today's backup payload is missing knowledgeStore (what the app
  knows and needs from you, including dismissed and snoozed items),
  cardAnswers (the answers you gave on review cards, which feed
  labelling on later imports) and freeCashSnoozeUntil. The Gemini key,
  licence key, theme, experience and hasSeenTutorial are also not
  exported; re-entering the key is a minor cost. The 13 October file
  checked has no profile section at all, because it predates profile
  being added. So the payload is completed first, in version 1, and a
  fresh backup is taken before anything else (backlog 366).

**9.5 Write path**

Each importer writes through the store instead of pushing into arrays:
bank and card statements, loan schedules, holdings, the EPF passbook
reader, the policy reader and manual entry on Other Investments. New
sources (PPF, FD, a mutual fund statement with transactions) are written
against the model from the start. The EPF passbook reader (backlog 347)
already produces its record in the event and position shape, so it is
the first importer that needs no rework.

**9.6 Read path**

Screens read through the selectors. A projection that rebuilds the old
arrays is still useful, but only as scaffolding: it lets screens move
across one at a time rather than all at once, and it is deleted as each
screen moves. It is not a permanent compatibility layer for two kinds of
user, because there is only one kind.

**9.7 Build order**

| **Step** | **Work**                                                                                                                                                                                                                       | **Done when**                                                                                                                                                      |
|----------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| V0       | Complete the backup payload in version 1 and take a fresh backup                                                                                                                                                               | done, 0.9.13.19: a backup carries knowledgeStore, cardAnswers and freeCashSnoozeUntil                                                                              |
| V1       | src/model: schema, store, selectors, reconcile, the storage interface, as pure code with tests                                                                                                                                 | done, 0.9.13.20: 74 checks, no existing file changed                                                                                                               |
| V2       | IndexedDB adapter behind the storage interface, localStorage fallback, persistent storage                                                                                                                                      | done, 0.9.13.21: 24 checks, the real store exercised in a browser                                                                                                  |
| V1b      | Shapes and the store: Coverage; the loan schedule row; Policy; holding identity and its missing date; positions on holdings; position states; the schedule source type; Merchant, Group and Rule; the dead COLLECTIONS removed | tests pass; every entity in section 3 has a validator and a write, and no existing file is changed                                                                 |
| V1c      | Selectors and the rules that depend on them: the staleness signal on balanceOn and netWorthOn; balanceOn consulting coverage before stating a balance; monthOf and byMonth; the seventh reconciliation identity                | a balance is refused where coverage is absent; net worth names its oldest reading and its stale accounts; a month-end balance is derived and its coverage reported |
| V3       | The importer: read a version 1 backup into the model, including Coverage built from uploadHistory. Developed and tested offline against the real file                                                                          | every figure from the imported data equals what version 1 shows, and coverage matches the uploads                                                                  |
| V4       | Screens move to the selectors, Net Worth first, carrying per-account as-of dates and the coverage gaps                                                                                                                         | each screen passes the golden and browser tests                                                                                                                    |
| V5       | Importers write through the store: bank and card first, then holdings, then PF and policy. Profile answer joins the model here, with backlog 178                                                                               | the same file imported through the old and new paths gives identical figures                                                                                       |
| V6       | The items left out of V5: movements proposed from comparing two holdings snapshots (389), declared accounts (399), an uncovered month is not a missed payment (392), and moving the learners and the bucketing functions onto the model. Detail in V5_SCOPE.md | each item has its own done-when, set when it is scoped |
| V7       | Version 2 goes live. Upload the fresh backup. Version 1 stays reachable until the figures are confirmed                                                                                                                        | every figure matches version 1; then version 1 is retired                                                                                                          |

V1b and V1c are new. The corrections are model-layer work, so they
extend V1 rather than fitting inside the importer, and they have to land
before V3 because the importer must write Coverage records. They are
split in two because one step holding a dozen changes is hard to verify
and hard to stop halfway: V1b changes shapes and writes, V1c changes
what can be read and refused. V3 also grew: uploadHistory is the source
for coverage, and it already holds every field needed.

Merchant, Group and Rule move into the model at V1b rather than V5,
because an Event already carries merchantId and ruleId and the model
defines neither, so those are references to entities it does not hold.
Policy moves to V1b for the same reason: net worth depends on its fund
value. Profile answer stays at V5, because nothing in the model reads
it.

**9.8 How it is checked**

- **Twin test:** the same backup is read by version 1 and imported into
  version 2; every figure on Home, net worth, cash flow and the learners
  must match.

- **Control totals:** reconcile runs on every import; an import that
  changes a total is rejected.

- Existing unit tests, the golden render checks, the learner harness and
  the browser tests run before version 2 goes live.

**9.9 Risks and open checks**

- The importer must be exact. Hand edits (handEdited), locked merchant
  names, rule ids, card answers and review answers must all survive it,
  or labelling changes on the next import.

- Screens that read arrays directly are the bulk of V4. The scaffolding
  projection keeps this from being one large rewrite.

- The clean break depends on the backup being complete. V0 exists for
  that reason and should not be skipped.

- Storage capacity was measured (9.2). Not yet measured: whether
  derive-on-read needs caching for several years of history, phones,
  Safari and iOS, and the other saved keys.

- Hosting: a shared address such as a personal github.io domain puts
  every page published there in the same browser storage, where any of
  them could read this app's data and the Gemini key. Version 2 needs
  its own address, and that address must not change afterwards, because
  stored data belongs to the address it was saved under (backlog 369).

- Consolidation of profile answers (backlog 178) should use the same
  store and versioning, so the two pieces of work should be planned
  together.

**10. Decisions, settled 23 October**

All eight are decided. Each is recorded here as agreed, with what it
means in practice.

1.  **Events and positions. Agreed.** Every money record is either
    something that happened on a date or a balance on a date. Everything
    stored is an entity (2.1); these two are the ones that record money
    that exists. The earlier wording spoke of leaving existing data in
    place behind a permanent translator; that is replaced by the clean
    break in 9.4, where a one-time importer reads the backup instead.

2.  **Identifiers, Institution and Holder. Agreed, and widened.** The
    account number is stored in full and shown masked with an eye to
    reveal, the same pattern as the UAN. UAN and PAN belong to the
    person, not the account. Institution and Holder become entities now
    rather than waiting for a feature. An insurer is not separate: it is
    an institution with that type, so one record covers an organisation
    whatever role it plays.

3.  **Loan and fund movements in the Review list. Parked until after
    version 2.** The model allows for them from the start, because all
    events share one store (3.2). Only the screens wait, until the loan
    and fund readers exist.

4.  **ULIP and endowment values. Agreed, with the rules in section 6.**
    ULIP is already handled: a ULIP statement is read as a unit-based
    holding, stored as a mutual fund account labelled ULIP, and counted
    in net worth. Endowment is not handled, but the policy reader
    already extracts surrender value and fund value with their dates,
    and nothing uses them. Decided: show both on the insurance card;
    surrender value is display only; fund value counts in net worth
    once, on the investment side, and the statement wins where the same
    policy appears in both. Fund value properly belongs to the
    investment screen, which is not worth moving now.

5.  **Mutual fund statements listing each purchase and sale. Agreed.**
    The model provides for purchase lots and real buys and sells from
    the start. The reader and its mechanics come later (backlog 350,
    361).

6.  **Who moves to the new storage. Superseded.** The original proposal
    kept existing users on the old storage behind an opt-in. With the
    clean break there is one path: version 2 starts on the new storage
    and data arrives by uploading a backup. This holds only while there
    is no other user, and it depends on completing the backup payload
    first (9.4, backlog 366).

7.  **Rule order. Agreed.** Typed rules, then learned rules, then the
    more specific pattern, then the newest. This replaces the
    pattern-length number used today and needs a code change (backlog
    358).

8.  **Tax. Agreed as room, not as a build.** The model makes room for
    tax: a financial-year selector, tax events and purchase lots.
    Nothing about tax is built now. Form 16 and capital gains stay as
    backlog 360 and 361.

9.  **Coverage where the statement does not state its span. Settled 26
    Oct.** Use the claimed span where printed; otherwise the statement
    date as the end with the previous statement's end plus one day as
    the start; only then the rows, marked inferred. Inferring from rows
    alone was tried against the real data and rejected: it invents gaps
    wherever a month ends quietly.

10. **Coverage and uploadHistory. Settled 26 Oct.** Coverage replaces
    uploadHistory, and takes three fields the first design left out:
    statementDate, the parsed balances with their trust flags, and
    transactionCount. The mapping is not one to one: in a real backup,
    of 26 upload entries 18 become Coverage, 6 are holdings snapshots
    that become a Position with no coverage, and 2 are policy documents
    that become a Document only. Coverage also gains three attributes
    uploadHistory has no source for: an explicit accountId, the basis,
    and the plan block.

11. **The library is reference data, with its link kept. Settled 18 Nov.**
    The merchant library is a read-only entity shipped with the app,
    outside the person's store and backup (3.4a). The only link is a
    rule's `libraryId`, `libraryVersion` and `editedByYou`, which must be
    given defined fields on the Rule entity at V5.9 (backlog 555).
    Whether to make the library a Merchant entity in each book is left
    to V5.4 or later.

**11. Backlog**

| **\#** | **Item**                                                                                                                                                                                                    |
|--------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 352    | Data model programme: the model layer and the version 2 build order V0 to V7 (this document). Related: 45, 178, 347                                                                                         |
| 353    | Institution and Holder as entities (decided 23 Oct; insurer is an institution with that type); account number stored in full, shown masked with an eye; UAN and PAN on the person                           |
| 354    | Balance rule: current balance derived from positions and events; replace lastKnownBalance as a stored truth                                                                                                 |
| 355    | Shared interestCredited and reconcile selectors across bank, card, loan, PF and market accounts                                                                                                             |
| 356    | Failed save was silent: fixed in 0.9.13.18                                                                                                                                                                  |
| 357    | Storage capacity: storage interface, IndexedDB adapter for new installs, persistent storage                                                                                                                 |
| 358    | Rule precedence (decided 23 Oct): typed, then learned, then more specific pattern, then newest. Replaces the pattern-length number                                                                          |
| 359    | FD: account, reader for the FD receipt or statement, interest and TDS events                                                                                                                                |
| 360    | Form 16 reader and the yearly tax record, with reconciliation to salary, PF and TDS                                                                                                                         |
| 361    | Capital gains: lots, realised gains, reader for a broker statement or tax P&L                                                                                                                               |
| 362    | Goal assumptions: review the per-type default inflation numbers against the no-assumed-rates rule; model allocations                                                                                        |
| 363    | No separate kind: classification on every event carries the linked account; event source link; opening and closing lines of a passbook as positions                                                         |
| 364    | Instrument asset class and type; concentration by asset class (L03)                                                                                                                                         |
| 365    | Rule links by id (group, merchant) instead of names                                                                                                                                                         |
| 366    | Backup payload is incomplete: knowledgeStore, cardAnswers and freeCashSnoozeUntil are saved but never exported. Blocks the version 2 clean break (step V0)                                                  |
| 367    | Pre-appData keys (transactions, rules, accounts, budgets, merchantAliases) are read only as a fallback and never deleted, so an early user carries a stale second copy                                      |
| 368    | Folder auto-backup writes one file per day and nothing prunes them; a year leaves 365 full copies in the chosen folder                                                                                      |
| 369    | Hosting: version 2 needs its own address, not a shared github.io domain where other pages share the same browser storage and could read the data and the Gemini key. The address must not change afterwards |
| 390    | Policy into the model at V1b; a policy's fund value creates an investment-side holding                                                                                                                      |
| 391    | Projection inputs from the model: dated start cash, EMIs from schedule rows, premiums from policy terms                                                                                                     |
| 392    | Recurring detection: an uncovered month is not a missed payment; ask before dropping a commitment                                                                                                           |
| 385    | Loan schedule row as its own entity; one Coverage per schedule document, not per row                                                                                                                        |
| 386    | Holdings lose identity when the statement wording changes: stable key, alias and confirmation, as merchants have                                                                                            |
| 387    | Holding in src/model has no date and no identity rule (bug in V1)                                                                                                                                           |
| 388    | Instrument positions must add up to the printed account total: the seventh reconciliation identity                                                                                                          |
| 389    | Movements proposed by comparing two holdings snapshots, confirmed on a review card, then events with sourceType derived                                                                                     |
| 373    | Coverage as an entity, replacing uploadHistory; the span rule; coverage consulted before a balance is stated                                                                                                |
| 374    | Staleness: every balance reports its age; net worth names its oldest reading and its stale accounts                                                                                                         |
| 375    | monthOf and byMonth, with the derived month-end balance and the month's coverage                                                                                                                            |
| 376    | Position states: printed, derived, confirmed, unconfirmed, not recorded                                                                                                                                     |
| 377    | Merchant, Group and Rule into the model: Event already references them                                                                                                                                      |
| 370    | Insurance card: show the surrender value and fund value the policy reader already extracts; fund value counts in net worth once, on the investment side (section 6)                                         |
| 555    | The library is shared reference data; the rule's libraryId, libraryVersion and editedByYou get defined fields at V5.9 (decided 18 Nov, section 3.4a) |
| 619    | The new-rule form on the Rules screen gets an Equals / Contains choice; built together with 620 (decided 25 Nov, section 3.4b) |
| 620    | Match key on the row, Match on the rule (design agreed 25 Nov, section 3.4b; RULE_MATCH_MODEL.md section 26). Also the fix for the slowness in 616 |

## Change log of a transaction's label (built 17 Dec 2026, backlog 432)

One record per changed field in the `changes` collection: `{ id, eventId, field, from, to, at, by, ruleId? }`. `field` is one of category, subCategory, group, control, necessity, frequency, frequencyClass, purpose, linkedAccountId, merchant (the names the screens hold). `at` is an ISO moment. `by` is `you`, `rule` or `engine` (`import` and `merge` stay in the list of causes for later). `ruleId` is set when a rule did it. Written by `writeList` (the one place a screen's transaction write reaches the store) whenever the app gives a clock; the old arrays and the old localStorage copy do not carry it. A new row is not logged, amounts and dates never change, edits before 17 Dec are not in the log, and deleting a row drops its history. The version 2 backup holds it unchanged.

