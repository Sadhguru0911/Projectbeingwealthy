# Gap analysis, sweep 1: the model against what the readers read (V5.0, backlog 403)

Date: 28 Oct 2026. Analysis only: no code was changed.

**Question asked:** which fields have we modelled that nothing fills, and which things do the readers read that the model has no place for?

**Correction, 28 Oct.** The first version of this document took its counts from an older export (16 Oct: 10 accounts, 25 uploads, 1 policy) while saying 27 Oct. Every count was rerun against the 27 Oct backup. What changed: 11 accounts, not 10; 26 uploads, not 25; 2 policies, not 1; a file name on 2 uploads, not 1; hand-edited transactions 99, not 96; parts on 775 transactions, not 776; nickname on 11 of 11 and status on none (the first version said both on every account); and the average-cost and price counts. None changes a conclusion. One finding was wrong and is corrected in item 7 and in the Policy section.

**Method.** The model side is the designed attributes in DATA_MODEL.md section 3 and 4 (the validators enforce only a minimum). The reader side is the schemas and prompts in the code: the document classifier, the bank and card statement reader (PDF and CSV/Excel paths), the holdings reader, the loan schedule reader, the other-investments reader, the policy reader and the EPF passbook reader. Where I give a count it is from your 27 October backup (11 accounts, 834 transactions, 26 uploads, 122 holding rows, 2 policies), and it is a count of records that hold a value, not records that merely have the key. Every count was checked by script against the backup, and three were corrected after the first draft counted keys instead of values.

**Sweep 2** (the modelled fields that no screen shows) is in GAP_ANALYSIS_SCREENS.md.

Verdicts used below: **Teach the reader** (it is printed on the document and nothing reads it), **Carry it** (it is read or saved today and the model or importer has no place for it), **Derive** (computed from something else, never stored), **Person types it**, **Not needed**, **Decide** (needs your answer).

## 1. What matters most

1. **No reader reads the account's own number.** Not the bank account number or IFSC, not the card number, not the demat DP and client id, not the loan account number. Only the EPF reader (member id, UAN) and the policy reader (policy number) read one. **0 of your 11 accounts carries a bank, card, demat or loan number.** (The two insurance accounts hold a policy number inside the policy.) The model's section 4 says to store the last 4 digits when the full number is not printed. Today a new statement is routed to an account by institution and type only, and there is no way to notice a statement filed under the wrong account.
2. **The model has no place for what rule matching needs.** 775 of 834 transactions carry the parsed parts of their description (counterparty, mode, reference, IFSC, sender, remark). The import runs rule matching on those parts, with the sender's name and phone removed. The model's Event holds only a counterparty string. If V5 stored events without the parts, every rule would match on the raw description alone and behave differently. The store keeps whatever it is given, so nothing would be refused, which is why this has to be decided rather than discovered.
3. **The loan reader reads two things the app then throws away.** It reads the sanctioned amount and the interest rate, and the save never stores either. Your data has no loan schedule, so nothing real has been lost yet.
4. **Only the PDF statement reader captures the statement period and statement date.** The CSV and Excel reader does not look for them, so those statements always get a span inferred from their rows. In your data a printed period range is rare: 2 of 11 bank statements print one, against 7 of 7 card statements; 15 of 18 statements print a statement date.
5. **The app does not record the file name.** The model's Document has one. 2 of 26 uploads in your backup carry a file name (both are the policy PDFs).
6. **Several things we must keep exist only as loose flags on the old transaction record** and have no home in the model (section 4 below). In V5 the store is the master copy, so a flag with no home is lost.
7. **The policy reader asks for some things and then drops them before saving.** It asks for the surrender value and fund value (each with an as-of date), and also the death benefit, maturity benefit, guaranteed part, declared bonus to date, premium-includes-riders, the vehicle and home details, and up to ten other important printed terms. The clean-up step (`readPolicy`) keeps only the fields and lists it names, so none of those is kept or shown. This corrects the first version of this document, which said they were read. It matters because the model's Policy holds surrender value and fund value, and a ULIP's fund value is how it would reach net worth (backlog 390). The EPF reader is not connected to the app yet.

## 2. Field by field

### Person
| Field | Read today | Saved today | Verdict |
|---|---|---|---|
| name | Yes: the classifier reads the account holder's name (first named holder only) | Yes, to the profile | Carry |
| UAN | Yes: EPF reader | **No: the EPF reader is built but not connected to any screen (backlog 347)** | Carry onto Person once the reader is connected; one UAN spans many member ids |
| PAN, Aadhaar | No reader reads either | No | Person types it. The EPF prompt deliberately avoids date of birth, and nothing should read Aadhaar |
| date of birth / age | The policy reader reads each insured person's age | Inside the policy | Person types it; the policy age is a cross-check |
| relation | No | Profile | Person types it |

### Institution
| Field | Read today | Saved today | Verdict |
|---|---|---|---|
| name | Yes, by every reader | Yes, as text on the account | Carry |
| type | No | No | **Derive from the document category, never from the account type.** A bank statement gives a bank, a holdings statement a broker or fund house, a policy an insurer, an EPF passbook EPFO. Your Tata AIA policy sits behind a mutual fund account, which is why account type cannot be used. A lender stays absent when the document does not say bank or NBFC |

### Account
| Field | Read today | Saved today | In your data | Verdict |
|---|---|---|---|---|
| type | Yes (classifier) | Yes | 11 of 11 | Carry |
| nickname, status | No | Yes (typed) | nickname 11 of 11; status on none (absent means open, and only a closed account is marked) | Person types it |
| bank account number, IFSC | **No** | No | 0 of 3 banks | **Teach the reader** (print as shown, masked is fine; keep last 4) |
| credit card number | **No** | No | 0 of 1 card | **Teach the reader** |
| demat DP id and client id | **No** | No | 0 of 2 demats | **Teach the reader** |
| mutual fund folio | Yes (holdings) | Yes, per holding | 50 of 122 holding rows | Carry (it belongs to the Holding) |
| loan account number | **No** | No | no loans | **Teach the reader** |
| policy number | Yes | Yes | 2 of 2 | Carry |
| EPF member id, establishment | Yes | **No: reader not connected** | no PF accounts | Carry once connected |
| rate printed on an FD receipt or loan | Loan reader reads the rate | **No, dropped** | no loans | Carry (loan); FD has no reader yet |
| loan type | Yes | Yes | no loans | Carry |
| other-investment sub-type | Yes (PF, Gold, Property, Other) | Yes | no entries | Carry |
| holders and their role (sole, joint, add-on, nominee) | Reader takes only the first named holder, by design | No | not recorded | Person types it. Reading every printed holder name is possible later |

### Document
| Field | Read today | Saved today | Verdict |
|---|---|---|---|
| file name | The app has it at upload | **No: 2 of 26** | Carry: record it at import |
| kind | Derived by the importer from the shape of the upload | 2 of 26 (the policies) | Derive |
| date imported, batch id | Not a reader field | Yes, 26 of 26 | Carry |

### Coverage
| Field | Read today | Saved today | In your data | Verdict |
|---|---|---|---|---|
| claimed span (from, to) | **PDF reader only** | Yes | 9 of 18 | **Teach the CSV/Excel reader** to look in the header block |
| statement date | **PDF reader only** | Yes | 15 of 18 | Same |
| observed span | Derived from the rows | Yes | 18 of 18 | Derive |
| opening and closing balance | Yes, both readers | Yes | 17 of 18 | Carry. Only 10 of 18 were trusted on import, so the printed-versus-derived state exists for new imports and was not recorded in the backup |
| the statement's own account number | **No** | No | 0 | Same gap as in section 1, item 1 |

### Event
| Field | Read today | Saved today | In your data | Verdict |
|---|---|---|---|---|
| date, amount, direction | Yes | Yes | 834 of 834 | Carry |
| counterparty | Yes (merchant name as printed) | Yes | 798 of 834 | Carry |
| counterparty type (person, merchant, unclear) | Yes | Yes | 834 of 834 | Carry: it decides whether merchantId stays empty (a payment to a person has no merchant) |
| channel | Read as the description part `mode` | Inside the parts | 430 of 834 | **Carry**: the importer reads `mode` into the model's `channel` |
| reference (UTR) | Read as the description part `reference` | Inside the parts | 429 of 834 | **Decide**: the model has no such attribute. It is what would match an EMI debit to its loan payment |
| the full parts (sender, phone, UPI id, IFSC, remark, cut-short flags) | Yes | Yes | 775 of 834 | **Decide**: needed for rule matching, section 1, item 2 |
| running balance per row | Yes | **No** (used for the reconciliation, then discarded) | not stored | Not needed as an attribute. It could catch a missing row, which is a feature, not a gap |
| linked event | No | Partly (18) | 18 | Derive by matching |
| merchantId, ruleId | No | Yes (aiKey, matchedRuleId) | 774, 829 | Derive |
| classification | No | Yes | 834 of 834 | Carry |

### Position
| Field | Read today | Saved today | Verdict |
|---|---|---|---|
| value, as-of date | Yes, all readers | Yes | Carry |
| state (printed, derived, confirmed) | The importer knows whether the closing was printed or derived | As a trusted flag | Carry for new imports |
| units, invested value (per holding) | Yes | Yes (122 of 122 hold units and values) | Carry |
| the account total's invested value | Yes (printed total) | Yes | Carried since 0.9.13.27 |
| average cost, current price per unit | Yes | Yes (113 of 122 hold an average cost, 117 a current price) | Derive: invested over units, value over units. The model rightly does not hold them |
| breakdown (employee, employer, pension) | Yes (EPF) | Yes | Carry |

### Instrument, Holding
| Field | Read today | In your data | Verdict |
|---|---|---|---|
| name | Yes | 122 of 122 | Carry |
| ISIN | Yes, only where printed | 63 of 122 | Carry. Mutual fund schemes and NPS/ULIP funds often print none |
| fund house | Yes (AMC) | 56 of 122 | Carry |
| category as printed (sectorOrCategory) | Yes | 113 of 122 | Carry as printed text |
| **instrument type** (stock, mutual fund, ETF, bond, SGB, NPS scheme, ULIP fund) | Not read. The document type is known (equity, mutual fund, NPS, ULIP) but the app collapses NPS and ULIP into "MutualFund" when it saves | Equity and MutualFund only | **Carry the document type through** instead of collapsing it. No reader change |
| **asset class** (equity, debt, gold, hybrid, cash-like) | **No** | none | **Decide**: it cannot be derived reliably. Options in section 5 |
| folio | Yes, MF only | 50 of 122 | Carry (belongs to the Holding) |
| status | Yes, only when printed | 17 of 122 | Carry |

### Loan schedule row
| Field | Read today | Verdict |
|---|---|---|
| period, opening, instalment (emi), principal, interest, closing | Yes, all six | Carry |
| due date | Only when the period column is a date | Derive from period where it is a date |
| status (due, paid, missed) | No | Derive by matching to bank debits; never read |
| sanctioned amount, interest rate | Read, **dropped at save** | Carry |
| tenure | Mentioned in the prompt as printed above the table, not extracted | Derive from the rows |

### Policy
The reader asks for insurer, policy number, cover, premium, term, each insured person with role and age, and the benefit and value facts. It keeps 29 single fields and 9 lists (the fields shown on the Protection screen). **It does not keep** the surrender value, fund value, death benefit, maturity benefit, guaranteed part, declared bonus to date, premium-includes-riders, the vehicle block (6 fields), the home block (3 fields) or the up-to-ten "other important printed terms". The first version of this document said surrender and fund value were read; they are asked for and dropped in `readPolicy` (src/insurance/policy.js). **Decide** (section 5, decision 6). Your two policies are both health policies (a family floater with 15 fields and 5 lists, an individual policy with 18 fields and 5 lists, 38 exclusions and 19 inclusions), so nothing is known to be lost on your data: a health policy has no surrender or fund value to drop. A ULIP, endowment or money-back policy would lose them. Mapping what is kept into the structured Policy is V5.6 work.

### PF (EPF)
Reads the member and establishment ids, UAN, three-way balances, every row with its wage month and wages (EPF and EPS), year totals and interest. **The reader exists as tested code only: no screen calls it, nothing is saved, and it has not been run against a live read (backlog 347).** So it is a reader to connect, not an importer to rewrite, and there is no EPF account in your data. One small gap: the model's Event has no place for the **wage month** or the **wages** on a contribution row. Section 5, decision 4.

### Not reader territory
Merchant, Group, Rule, Goal, Allocation and Profile answer come from the library and from what you do in the app, not from a document.

## 3. Two things the readers read that have nowhere to go
Both are in the tables above: the parts of a description (Event) and the loan's sanctioned amount and rate (Account). A third, running balance per row, is read and used and deliberately not kept.

## 4. App fields on a transaction that the model does not define
These are not reader fields. They are the app's own flags, and they matter because V5 makes the store the master copy. Counts are from your backup (834 transactions).

| Flag | Count | What it does |
|---|---|---|
| `handEdited` | 99 | You changed it yourself. The importer already carries this |
| `merchantLocked` | 68 | You fixed the merchant; the app must not re-label it |
| `labelSource` | 63 | Who labelled it |
| `noLinkedAccount` | 41 | You said there is no account on the other side |
| `pendingAccountName` | 41 | You named an account that has no statement yet |
| `linkedTransactionId`, `transferDismissed` | 18, 0 | A matched transfer, and a dismissed match. The app supports the second; none is set in your data |
| `aiRegime`, `aiKey`, `partsRead`, `partsCut`, `partsDropped` | 834, 774, 776, 142, 9 | Internal bookkeeping for the name keys and the parts. `partsCut` and `partsDropped` record descriptions that were cut off or discarded |

Several are decisions you made in Review. Losing `merchantLocked`, `noLinkedAccount` or `pendingAccountName` would silently undo them.

## 5. Decisions needed
1. **[AGREED 28 Oct] Read each account's own printed identifier** (account or card number as printed, masked is fine; DP and client id; loan account number) in the statement readers. Recommended: yes. It is what lets a statement be routed to the right account and checked against it.
2. **[AGREED 28 Oct] Add to the model's Event:** the parsed parts (as evidence, and because rule matching needs them), channel, reference, and counterparty type. Recommended: yes. They are already read and saved; the model just has to name them.
3. **[DECIDED 28 Oct: read it from the document where it is printed; never infer] Asset class for an instrument.** (a) Leave it absent until you say; (b) map from the printed category text by fixed rules, shown as a mapping; (c) read it only where a statement prints one. Recommended: carry the printed category as text, never infer an asset class, and ask you in Review when an allocation needs it.
4. **[AGREED 28 Oct] EPF wage month and wages:** add an optional period to the Event, or keep them inside the breakdown. Recommended: an optional wage month on the Event; the wages stay in the breakdown.
5. **[AGREED 28 Oct] The app's own flags in section 4:** keep all of `merchantLocked`, `noLinkedAccount`, `pendingAccountName` and `transferDismissed` as defined Event attributes, since each records a decision you made. Recommended: yes. The rest are bookkeeping and can be dropped once nothing reads them.

6. **[AGREED 28 Oct: keep them] Policy facts the reader asks for and drops** (surrender value, fund value, death and maturity benefit, guaranteed part, declared bonus, vehicle and home details, other printed terms): keep them. Recommended: yes for surrender value, fund value, death and maturity benefit, guaranteed part and declared bonus, because the model holds the first two and a ULIP's fund value is what would reach net worth. The vehicle and home blocks and the free-form terms are a smaller question: they can wait until you hold a motor or home policy.

## 6. What this changes in the V5 plan
| Step | Added by this analysis |
|---|---|
| V5.1 | The Event definition gains parts, channel, reference, counterparty type, the four decision flags, and (if agreed) wage month. Account gains last-4 identifiers. Document gains file name. The version 2 backup carries all of them |
| V5.2 | The bank and card readers read the account identifier; the CSV/Excel reader looks for the period and statement date; the file name is recorded; `mode` becomes `channel` |
| V5.4 | The document type is carried through to instrument type; DP and client id are read; asset class per decision 3 |
| V5.5 | The loan save keeps the sanctioned amount and rate; the loan account number is read |
| V5.6 | The EPF reader has to be connected first (a screen, a save, a live read): it is more than a rewrite, which V5_SCOPE.md currently implies. UAN to Person; wage month per decision 4; the policy reader keeps what it asks for (decision 6) and the policy is mapped into the structured Policy |
