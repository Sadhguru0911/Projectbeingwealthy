# Reading documents for other investments

Status: PROPOSED 1 Dec 2026, design only, no code changed. Backlog 649 to 652. Part of V5.7 (V5_SCOPE.md), beside DATA_MODEL.md 3.12.
**ESOP documents parked 1 Dec (section 11): grant letter, acceptance and vesting statement are not read for now.** Prompts amended 1 Dec after a layout check against public samples (section 10). Needs the person's check of section 9 before anything is built.

## 1. What the person asked for (1 Dec)

1. Uploading a document for an other investment must not live inside the Other Investments screen. The common upload screen is used for everything.
2. The reader needs a prompt for each document that has to be read for other investments: FD receipts, gold bonds, and ESOP documents (grant letter, acceptance agreement, vesting statement), and demat reports.
3. The reader must identify the document first and then decide whether it is a market investment or an other investment.

## 2. What exists today (read in the code, 1 Dec)

- The common upload (`UploadTab`) already has one dropzone. A Stage 1 classifier (`callDocumentClassify`) names the document: bank statement, credit card statement, equity holding, mutual fund holding, NPS holding, ULIP holding, insurance policy, debt schedule, `other_investment_statement`, or unknown. Each known kind is sent down its own flow.
- For `other_investment_statement` the upload does not read anything. It says: "those are imported from Investments, Other Investments, not here."
- The Other Investments screen has its own upload button (`OtherInvestmentUploadFlow`). It uses one prompt for "PF, Gold, Property or similar": institution, a sub-type guess, the as-of date, and whichever of units, cost and value are printed. Nothing else: no FD rate or maturity, no grant, no vesting.
- The classifier describes `other_investment_statement` as "a PF passbook, or a gold/property valuation". An FD receipt, a gold bond certificate or an ESOP letter would be called unknown.
- The classifier already treats a document that mixes categories (for example an NSDL or CDSL consolidated statement) as unknown, and asks.

## 3. The design in one paragraph

One upload. The classifier gets specific names for the documents below and, for every name, a `family` that is either `market` or `other`. Market documents go to the holdings flow exactly as today. Other documents go to a reader of their own, with its own prompt and its own list of fields, then to the same preview-and-confirm step as every other upload; nothing is saved before the person confirms. The Other Investments screen keeps manual entry (typing a value, units and a date) and loses its upload button; in its place a line sends the person to the common upload.

## 4. Market or other: the rule

The question is decided from what the document is, not from the name of the instrument.

| Document | Family | Why |
|---|---|---|
| Demat holdings report (equity, ETF, SGB held in demat, bonds in demat) or a brokerage or stock plan statement (for example Fidelity, foreign shares, vested RSUs) | market | Lines with ISIN, quantity and a market price. This is the existing equity holdings flow. A gold bond held in demat is one line in it, with instrument type SGB (DATA_MODEL.md 3.3) |
| Mutual fund, NPS, ULIP statement | market | As today |
| Gold bond certificate or RBI holding statement (not in demat) | other | The document is the only record: series, units in grams, issue price, issue date, maturity |
| FD or RD receipt, advice or statement | other | Principal, rate, dates; no market price |
| ESOP grant letter, acceptance agreement, vesting statement | other | Rights to shares, not shares held; no market price on the document |
| Shares already allotted and sitting in demat | market | They are ordinary holdings. Exercised units stop counting as ESOP (rule in section 7) |
| EPF or PPF passbook | other | Already read by the PF reader |
| Gold at home, property: a valuation or a sale deed | other | A typed value with a date |

When the classifier is not confident, or the document mixes both families, the app does not guess. It asks one question with three choices: a market investment, another investment, or neither. The answer decides the route for that file only.

**What each answer does (agreed 1 Dec; built 2 Dec as V5.7 step 4, `src/intake/documentRoute.js`):** the question is asked on Upload only when the classifier's confidence is low or it says the document is an investment but not which family (`investment_unclear`); a confident classification asks nothing. The family is worked out in code from the category name, not asked of the model. The onboarding intake never asks; it says the document can be added from Upload afterwards.
- *Another investment (second look agreed 1 Dec):* a second look names the file again from the other-investment kinds only (FD or RD receipt, gold bond certificate, PF passbook, fallback). A specific reader reads it if one fits with reasonable confidence; otherwise the fallback reader reads institution, a type guess, as-of date and whichever of units, cost and value are printed. Then the usual preview and confirm; nothing is saved before it. If nothing readable comes out, the app says so and offers manual entry (name, value, date) on the Other Investments screen.
- *Market investment:* the file goes to the holdings reader.
- *Neither:* the file is skipped; nothing is read or saved.
- The answer applies to that file only; nothing is learned from it.

## 5. New classifier categories

`other_investment_statement` is kept as the fallback for an other-investment document that has no reader of its own (a chit fund passbook, a loan to a friend). The new names, each with a one-line description for the classifier:

| `documentCategory` | `family` | The classifier is told |
|---|---|---|
| `fd_receipt` | other | A fixed or recurring deposit receipt, advice or statement: deposit amount, interest rate, deposit date, maturity date and maturity amount |
| `sgb_certificate` | other | A sovereign gold bond certificate or holding statement not in a demat account: series, grams, issue price, 2.5 per cent interest, maturity |
| `esop_grant` | other | An employee stock option, RSU or SAR grant letter: grant date, number granted, exercise price, vesting schedule |
| `esop_acceptance` | other | An acceptance or agreement signed by the employee for a grant: refers to the grant, carries the same terms |
| `esop_vesting` | other | A vesting or equity statement: per grant, vested, unvested, exercised and exercisable units, price or value as of a date |
| `pf_passbook` | other | Unchanged (today inside other_investment_statement) |
| `other_investment_statement` | other | Fallback: any single-balance investment with no market price |

A demat holdings report stays `equity_holding`.

## 6. The reading prompts

Common rules, written once and put at the top of every prompt below:

- Read only what is printed. Never compute, estimate or fill in a figure, even when two figures would let you work out a third. Where a figure is not printed, return null.
- Dates as YYYY-MM-DD, as printed on the document, never today's date.
- Amounts as plain numbers with no currency symbol or separators; the currency goes in its own field exactly as printed (INR, USD, and so on). Do not convert.
- Return numbers that identify the instrument (FD number, ISIN, grant number, folio) exactly as printed; they are kept masked and are never sent to Ask (V5.2b).
- Return the holder's name as printed, for the "Is X your name?" question. Do not return an address or any other personal detail.
- Say in one short sentence which words on the page decided the document type.

### 6.1 FD or RD receipt (`fd_receipt`)

**Built 2 Dec 2026 (V5.7 step 5, `src/intake/fdReceipt.js`), not run on a real receipt.** What differs from the draft below: the deposit number and the holders are not asked for (nothing uses them until a renewal is matched to the deposit it replaces); a balance printed with its date on a statement is read (`currentBalance`, `balanceAsOf`) and taken as the value on that date; the interest mode is `cumulative` or `payout` and the compounding is one of monthly, quarterly, half-yearly, yearly or simple, each null when not printed; a deposit in another currency enters no amount and says so; a recurring deposit enters no figure of its own and asks for a balance. The value through time is worked out in `src/model/fdTerms.js`: cumulative interest compounds on whole periods since the deposit date and earns simple interest for the days left, a payout deposit holds only its principal, interest stops at the maturity date, a printed maturity amount replaces the worked-out figure from that date, and a compounding that was not printed is worked out quarterly and the card says so.

> You are looking at a fixed deposit or recurring deposit receipt, advice or statement. Find: the bank; the deposit number; the account holder or holders; the deposit type (fixed, recurring, tax saver); the amount deposited (for a recurring deposit, the instalment and the number of instalments); the interest rate per year; whether interest is paid out (monthly, quarterly, yearly) or added to the deposit (cumulative), how often it is paid, and the compounding if printed; the deposit date; the tenure as printed; the maturity date; the maturity amount if printed; the interest paid so far and the TDS if printed; and the instruction for maturity (credit to an account, renew the principal, or renew principal and interest). If the deposit date or the maturity amount is not printed, return null for it; never work either out from the tenure or the rate. Report only what is printed.

Fields returned: bank, depositNumber (the receipt may call it the account number), holders[] (joint holders included), depositType, principal, instalment, instalments, ratePercent, interestMode, interestFrequency, compounding, depositDate, tenure (as printed, text), maturityDate, maturityAmount, interestPaidToDate, tdsToDate, maturityInstruction, currency.

Becomes: an account of kind FD, a principal position as of the deposit date, and the terms the "interest so far" is worked out from (decision 3 in DATA_MODEL.md 3.12). The maturity date makes the "Was it renewed?" card (backlog 646).

### 6.2 Gold bond certificate or holding statement (`sgb_certificate`)

> You are looking at a sovereign gold bond certificate or holding statement that is not part of a demat account. Find: the series or tranche name; the ISIN if printed; the holder or holders; the number of units, and the unit of measure (grams); the issue price per unit; the issue date; the maturity date; the interest rate; any value per unit and the date of that value if one is printed; and the depository or issuer. A certificate may print only the holder, the quantity and the series; return null for anything not printed (issue price, issue date, maturity date). Never fill a figure from what you know of the series. Report only what is printed.

Fields returned: series, isin, holders[], units, unit (grams), issuePricePerUnit, issueDate, maturityDate, ratePercent, valuePerUnit, valueAsOf, issuer, currency. Expect several of them to be null; the review step then asks the person for the missing issue price and maturity date, and for a value with its date.

Becomes: an account of kind gold bond with a position of units and the value the person gives or the document prints (the app fetches no gold rate). A gold bond in a demat report is not read here; it is a line in the holdings (section 4). A depository statement that lists the SGB series, ISIN, quantity and date of acquisition is a demat statement: market.

**Built 2 Dec 2026 (V5.7 step 6, `src/intake/sgbCertificate.js`), not run on a real certificate.** What differs from the draft above, for the person to overrule: the holders are not asked for (nothing uses them until holders are matched to people, backlog 454, 455); a value per gram counts only when its date is printed (without one the form would date it today, so it is dropped and the note says so); the account is named after the series (the issuer if no series); the form works the amount put in out from the grams and the issue price when it is printed; the certificate's own terms (series, ISIN, issue date, maturity date, rate) are kept on the entry as `bond` and shown on the account card, and the maturity date is **not** put on the account, so the bond is re-checked on its own shelf life (180 days, because its value is a typed gold rate) and not at maturity; the 2.5 per cent a year is paid in cash to a bank account, so it is income in the bank statement and is not worked out here; a certificate in another currency enters no amount and says so. The note always tells the person that a certificate does not say what the bond is worth today and that the app looks up no rate. **Not run live: the prompt has not been tried on a real certificate.**

### 6.3 ESOP grant letter (`esop_grant`)

> You are looking at an employee stock option, restricted stock unit or stock appreciation right grant letter. Find: the employer and the plan name; the employee; the grant reference; the grant date; the kind of award (stock option, RSU, SAR); the number granted; the exercise price per unit and its currency (RSUs have none; some letters do not print it, then return null); the face value and any valuation at the grant date if printed; the vesting schedule exactly as printed (each date with its number or percentage, or the rule in words such as "25 per cent a year over four years, one year cliff"), with the cliff, the vesting start and how often it vests; the expiry date of the options; how long vested options can be exercised after leaving, in the words printed; and the currency. Many letters print no employee name or grant reference; return null for what is absent. Report only what is printed.

Fields returned: employer, plan, employee, grantRef, grantDate, awardKind, optionType (for example ISO or non-qualified, if printed), unitsGranted, exercisePrice, faceValue, valuationAtGrant, currency, vestingSchedule[{date, units or percent, cumulative if printed}] or vestingRule (text), cliff, vestingStart, vestingFrequency, expiryDate, exerciseWindowAfterExit (text).

A grant is matched to later documents by its reference where one is printed; otherwise by employer, grant date and units granted together.

Becomes: a grant under an ESOP account, with its terms. No value: a grant letter does not state what the units are worth.

### 6.4 ESOP acceptance agreement (`esop_acceptance`)

> You are looking at an agreement or acceptance form signed by an employee for a stock option, RSU or SAR grant. Find: the employer; the employee; the grant reference or the grant date it refers to; the date of acceptance or signature; and, if the terms are repeated (number granted, exercise price, vesting schedule), those exactly as printed. Report only what is printed.

Fields returned: employer, employee, grantRef, grantDate, acceptedOn, and the same terms as 6.3 where repeated.

Becomes: a mark on the matching grant, "accepted on <date>". If no grant matches by reference or date, the terms it repeats create the grant, and the card says so. It adds no number of its own.

### 6.5 ESOP vesting statement (`esop_vesting`)

> You are looking at an equity award or vesting statement from an employer or its plan administrator. Statements come in two shapes: a table with one row per vesting date (vest date, shares vested, price at vesting, value, vested or unvested), or one row per grant (grant number, exercise price, granted, vested, unvested, exercised, expiry or cancel date). Read whichever is printed, and both if both are. For each grant find: the grant reference or grant date; the number vested; the number unvested; the number exercised; the number exercisable only if a figure is labelled exercisable (otherwise null); the exercise price; the price per unit and the date it is as of, if a current price is printed; and, for each vesting date, the price and value at that date. Also find the statement date and the currency, and if only a symbol such as $ is printed, return the symbol. Report only what is printed.

Fields returned: statementDate, currency (as printed, or the symbol), grants[{grantRef, grantDate, vested, unvested, exercised, exercisable (null unless labelled), exercisePrice, expiryDate, pricePerUnit and priceAsOf (a current price, usually absent), vestEvents[{vestDate, units, priceAtVesting, valueAtVesting, status}]}].

A price or value at a vesting date is a past figure, not today's. It is never used as the current value without the person's say; where no current price is printed the card asks for one, with its date.

Becomes: a dated position per grant. What counts in net worth is the vested part only (decision 5), in rupees: the vested units times a current price (printed with its date, or given by the person). Where the document's currency is not INR, the review step shows the figure as printed and asks the person for the rupee value (backlog 647); no rate is fetched.

### 6.6 Demat report

No new prompt. It is the existing equity holdings reader. Two additions for the reader's checking, so a gold bond or an employer's shares is not missed: a line whose instrument is a sovereign gold bond gets instrument type SGB; a line the person says came from an ESOP exercise is linked to the grant (section 7).

## 7. Rules that follow

(Rules 1 and 2 are about ESOPs and are parked with them, section 11.)

1. **Exercised units are not counted twice.** Units exercised on a vesting statement are removed from the ESOP vested count. Once they appear in a demat report they count there, as market holdings.
2. **Unvested is never counted** (decision 5). It is shown on the grant, not in net worth.
3. **A figure the document does not print is not made up.** A grant letter gives no value; a vesting statement without a price gives units only, and the card asks the person for the value, with its date.
4. **A document that names a foreign currency asks for the rupee value** (backlog 647).
5. **Same account, not a new one.** A second FD receipt from the same bank is a new deposit; a vesting statement for a known grant is a new dated position on that grant; an acceptance agreement is a mark on an existing grant. The duplicate gate (document and coverage, V5.2) applies.

## 8. What changes in the app when this is built (not now)

| Part | Change |
|---|---|
| `DOCUMENT_CLASSIFY_SCHEMA` and its prompt | the new categories and their descriptions, and a `family` for each category |
| `routeClassifiedFile` | the `other_investment_statement` message is replaced by routes to the new readers; a low-confidence or mixed result asks the market / other / neither question |
| New readers | one schema and prompt per section 6, and a preview-and-confirm step for each; nothing is written before the person confirms |
| Other Investments screen | the upload button and `OtherInvestmentUploadFlow` go; manual entry stays; a line sends the person to the common upload |
| Tests | the classifier on recorded outputs for each new document; each reader on recorded outputs from masked real documents; a browser test of the common upload routing an FD receipt and a vesting statement |

Backlog 649 (one upload, routing and the screen change), 650 (the classifier categories, the family and the question), 651 (the reader prompts and schemas), 652 (real masked documents needed to test them).

## 9. For the person to decide

1. **Gold bonds in demat stay market. Agreed 1 Dec.** A sovereign gold bond that is a line in a demat report is read by the holdings reader (instrument type SGB); the person adds that gold held in demat may also be ETFs, which are market holdings in the same way. Only a certificate or an RBI holding statement outside demat is read as other.
2. **The three-choice question** (market, other, neither) when the app cannot tell. **Agreed 1 Dec**, with the second look among the other-investment kinds before the fallback reader (section 4, backlog 658).
3. **Samples.** The public samples found (section 10) are descriptions and a few example statements, not real documents, and none was an image or a scanned page. A document of your own for each kind, with your name, account numbers and amounts masked or changed, would still be the real test. If you would rather not, the prompts stay untested until the first live read, like the policy reader before its first live read.
4. **A live read is not yet run** for any of these. Nothing is built, so nothing has been run.
5. **(Parked with ESOPs, section 11.) Options: count the full price or only the gain?** A vested option costs its exercise price to turn into a share, so what it is worth today is the price minus the exercise price (the spread), times the vested units. Counting the full price would overstate net worth. Proposed: for options count the spread (never below zero); for RSUs, which have no exercise price, count the full value. Agree? (Decision 5 said "vested value" and did not settle this; backlog 653.)

## 10. Layout check against public samples (1 Dec 2026)

What this is. The person has no sample documents and asked for public ones to be found and used. This session cannot download a file from arbitrary sites and has no AI key, so no document was read by the reader. What was done: the web was searched for each document type, the pages that describe or show a layout were read, and each prompt's fields were checked against what those layouts print. It is a paper check of the prompts, not a test of the reader. Nothing in it is a person's real data.

| Document | What was found | Verdict |
|---|---|---|
| FD receipt | Bank pages (Bajaj Finserv, BankBazaar) list what a receipt prints: depositor, age, account (deposit) number, principal, rate, tenure, maturity date, interest on maturity, interest payment frequency, nominee, TDS and Form 15G or 15H, maturity instructions (account transfer or rollover), joint holder, IFSC, early withdrawal terms. No specimen receipt was shown; the HDFC and Axis pages returned only navigation text | Prompt amended: tenure, interest frequency, joint holders, the maturity instruction (not only "renew"), and a rule that a missing deposit date or maturity amount is null, never worked out. The deposit number may be called the account number. **Unverified:** a real receipt's layout, a scanned image, a specific bank |
| Gold bond certificate | RBI's FAQ says only that a certificate of holding is issued at allotment, by the issuing bank, SHCIL, post office or by RBI by email, and gives the scheme terms (grams, 8 years, 2.5 per cent a year paid half-yearly, early exit after year 5). A broker article says a physical certificate shows the holder, the quantity and the series, and a depository statement shows series, ISIN, quantity, date of acquisition and description | Prompt amended: expect most fields null on a certificate; the app asks the person for issue price and maturity date and never fills them from the series name. A depository statement is classified market. **Unverified:** the real certificate's layout (only a secondary source); the RBI Retail Direct statement was not found |
| ESOP grant letter | A sample letter (1,600 options, grant date, one-year cliff, 25 per cent a year, a dated vesting table with running totals, expiry date, option type, acceptance clause) and two Indian guides (vesting stated as a rule in words; exercise window from 90 days to 10 years after exit; face value and valuation at grant; exercise price sometimes absent; employee name and grant reference not in the sample) | Prompt amended: option type, cliff, start, frequency, face value, valuation at grant, exercise window after exit; exercise price may be null; a grant is matched by reference or, where none is printed, by employer, grant date and units together |
| ESOP acceptance agreement | A template page (Zegal) was only a landing page; a platform help page (Qapita) shows what the employee sees (grant date, exercise price, number granted, the grant letter) but not a record, an acceptance date or a signature field; a second template (Paperform) was not reachable | **Not verified.** The prompt stays as drafted. Nothing found shows whether an acceptance repeats the terms |
| ESOP vesting statement | Three example statements (RSU, non-qualified options, ESPP) from a planning firm's article: the RSU one is a table per vest date (vest date, shares, price at vesting, value, vested or unvested); the options one is per grant (grant number, exercise price, granted, vested, unvested, exercised, expire or cancel date). Neither prints a field labelled "exercisable", a current price, or a currency (only a $ sign). All are US-style | Prompt amended for both shapes, "exercisable" only if labelled, a currency symbol returned as printed, and the price at a vesting date is never used as today's value. This raised a new question (section 9, item 5): options should count the spread, not the full price. The ESPP statement is a share purchase into a brokerage account, so it is not an ESOP: market or ask |
| Demat report | Not searched: it is the existing holdings flow, already tested on real statements | no change |

**Expected reads.** Two of the example statements are small enough to serve as expected outputs for a future test, with the figures as printed: the RSU summary (granted 4,000; vested 3,000 across three dates at prices 50, 75 and 150; one vest on 15 Jan 2026 unvested) and the options statement (grant 001, exercise price 50, granted 4,000, vested 3,000, unvested 1,000, exercised 0, expires 15 Jan 2032). They are US dollar examples, so they test the shape, not an Indian layout.

**What would settle the rest.** One real, masked document of each kind: the FD receipt (any bank), the gold bond certificate, and an ESOP letter, acceptance and vesting statement from an Indian employer or plan platform (Qapita, Carta, Eqvista and similar). Backlog 652.

Sources read: Bajaj Finserv, BankBazaar, RBI SGB FAQ, Sahi, Xumane (sample grant letter), Equitylist, Plancorp (equity statements), INDmoney, Qapita help, Zegal.

## 11. ESOP documents parked (1 Dec 2026)

The person's decision: leave ESOPs out for now. An option or an RSU that has not been exercised and allotted is a right, not wealth held. Once shares are allotted they show up as a holding, so nothing is lost by waiting.

**Parked, kept in this document and not deleted:**
- the classifier names `esop_grant`, `esop_acceptance` and `esop_vesting` (section 5);
- the three prompts and field lists, 6.3 to 6.5;
- rules 7.1 and 7.2 (exercised units, unvested never counted) and the question of counting the spread (9.5, backlog 653);
- decision 5 in DATA_MODEL.md 3.12 (a vested value counted in net worth), which this supersedes.

**What happens to an ESOP document if it is uploaded now:** the classifier has no category for it, so it ends in the existing "couldn't confidently identify this file" answer with the choice to pick a type by hand; the app says plainly that ESOP documents are not read yet, and reads nothing.

**Two things to watch:**
1. Shares allotted by a private company are often not in a demat account (a share certificate or the company's cap table instead). So "it will be in a demat statement" does not always hold. Until a reader exists, such shares are entered by hand as the kind "Unlisted shares" (a typed value with its date, DATA_MODEL.md 3.12).
2. A foreign employer's RSUs are shares in a brokerage account the moment they vest. That is a holdings statement in another currency, not an ESOP document, and is not covered here (rupee value asked, backlog 647).

**What is left to read for other investments:** FD or RD receipts and gold bond certificates (sections 6.1, 6.2), and the proposals in backlog 655.

## 12. Brokerage statements in another currency, including RSUs (proposed 1 Dec 2026, backlog 647, 659)

The person's decision: an employer's RSUs, once vested, are shares in a brokerage account, so they are read from the brokerage statement and recorded as market investments. Where the holding is not in rupees, Gemini is used to convert it to rupees. This replaces the earlier answer (ask the person for the rupee value, fetch no rate; DATA_MODEL.md 3.12 decision 5, backlog 647).

**Reader.** The existing equity holdings reader (`equity_holding`, section 6.6) is extended, not a new category: a brokerage statement (for example from a US broker or a stock-plan platform) is a market document. It reads each line as printed: instrument name, ticker or ISIN, quantity, price per unit, value, the statement date, and the currency (a code, or the symbol if only a symbol is printed). Nothing is converted by the reader and nothing is computed. A broker line carries no Indian ISIN, so the holding is keyed by ticker plus the broker account.

**Recording.** The holding is a market holding in an account of the brokerage's kind. Each position keeps the figures as printed in the statement's currency (units, price, value) and, beside them, the rupee value and how it was converted: the rate, the date the rate is for, and its source (Gemini). Net worth counts the rupee value.

**Conversion.** One Gemini call per statement, asking for the rupee rate of the statement's currency on the statement date, never on today's. The preview card shows the figures as printed, the rate with its date, and the rupee value; the person can accept it or type a rate of their own (a typed rate is stored as theirs, with its date). Nothing is saved before the person confirms.

**What needs deciding before this is built:**
1. **Can Gemini look the rate up on the web? Yes, with a separate call (checked 1 Dec against Google's pages; not run, this session has no AI key).** The Gemini API has a Google Search tool, listed as supported on the app's default model (Gemini 3.6 Flash). The model decides what to search and returns the queries it ran and links to its sources. It is billed to the person's own key: the first 5,000 searches a month are free across the Gemini 3 models, then $14 per 1,000; one rate is one or two searches. The app does not use the tool anywhere today. The catch is that search combined with the app's strict JSON answer format is unreliable: a thread of 3 Aug 2026 reports the JSON starting mid-sentence on Gemini 3.5 and 3.6 Flash with search on (a later post says 3.7 no longer shows it), and another reports source links coming back empty when a schema is forced. The workaround reported in both is two calls. So: **call 1** asks in plain words, search on, no schema: the rate from the currency to rupees at the close on the statement date, the date it is for, and the source; **call 2** (or code) pulls the number out. The card shows the rate, its date and the source, and the person confirms or types their own. If search is unavailable the rate is labelled "estimated by AI, please check" and never saved unconfirmed.
2. **A rate goes stale.** A dollar holding's rupee value moves with the rate even when the statement does not. Proposed: the rupee value is fixed at the rate dated at import and shown with that date, as any other position is; the Home card "Is this still worth about X?" asks again after the usual age, and the person can re-convert at today's rate on request. The app does not re-fetch silently on every open.
3. **Which currencies.** Any currency the statement prints; the call names the currency code. If only a symbol is printed (a $ sign), the reader returns the symbol and the app asks which currency before converting.
4. **Prices stay as printed.** The statement's own price and date are used; no live market price is fetched.
5. **What is sent to Gemini.** Only the currency code and the date for the rate call; no holding, name or account number. The statement itself goes to Gemini for reading exactly as other statements do today.
6. **ESOP documents are still parked** (section 11). This section covers shares already vested and sitting in a brokerage account. A vested RSU that is not yet in a brokerage statement is not counted.
7. **The same conversion for other non-rupee entries** (a foreign bank account, typed foreign holdings). Proposed: the same rate card; open for the person to confirm.

### 12.1 A real brokerage statement (given by the person 1 Dec 2026, a stock plan account at Fidelity)

Read page by page. Names and account numbers are left out of this note on purpose; the file is not kept in the project.

| What the statement shows | What it means for the reader |
|---|---|
| Four pages, "Year-End Investment Report", 1 Jan to 31 Dec 2025: one statement date, 31 Dec 2025 | One position date per holding. The statement was 11 months old on 1 Dec 2026, so the rupee value would carry that date (item 2) |
| Image only, no text layer (printed to PDF) | Read by sight, as the other statements are |
| Page 1 and 2: account value, beginning value, change, taxes withheld, value by type (stocks, core account) at 1 Jan and 31 Dec, income summary (dividends, year totals) | Per-holding values exist only for 31 Dec, on page 3. Income is a year total, not dated credits: no events are made from it. Whether to record it is open |
| Page 3: a core account line (a money market fund, ticker in brackets, 24.720 units at 1.0000 = 24.72, cost basis "not applicable") and a common stock line (8.000 units at 879.0000 = 7,032.00, cost basis 1,163.22, gain, income earned); total 7,056.72 | Instrument keyed by the ticker in brackets plus the account; no ISIN anywhere. The money market fund is cash-like. Seventh identity passes: 8 x 879 = 7,032.00 and 7,032.00 + 24.72 = 7,056.72 |
| The currency is printed only as a $ sign, never as a code | The symbol case (item 3) is real: the app must ask which currency before converting |
| The stock's name carries "USD0.01" (its par value) | The prompt must say a currency inside a security's name is not the statement's currency |
| The word RSU does not appear | The statement does not say how the shares were got; they are ordinary holdings of a stock plan account, which is what section 12 assumes |
| A footnote marks the cost basis as third-party provided | Cost basis is read as printed and flagged where a footnote qualifies it |

**Expected read, for a future test:** statement date 2025-12-31; currency symbol "$"; two holdings, FYIXX 24.720 at 1.0000 value 24.72, GS 8.000 at 879.0000 value 7,032.00 with cost 1,163.22; account total 7,056.72. Section 12 asks for a rate and not a value, so nothing here is converted by the reader.

### 12.2 Prompts to test live (drafted 1 Dec 2026; the person runs them in Gemini; not yet run)

**Reading prompt** (attach the statement; the shape below is what is compared):

```
You are looking at a brokerage or stock plan statement (a PDF or page images). Read it and return JSON only, in exactly the shape below.

Rules:
1. Read only what is printed. Never compute, estimate or fill in a figure, even when two figures would let you work out a third. Where something is not printed, return null.
2. Dates as YYYY-MM-DD, as printed on the statement. statementDate is the date the statement is as of (the end of the period); never today's date.
3. Numbers as plain numbers: no currency symbol, no commas.
4. Currency: if a three-letter code is printed as the statement's currency, put it in currencyCode. If only a symbol such as $ is printed, put the symbol exactly as printed in currencyPrinted and leave currencyCode null. Never guess a code from the symbol, the broker, or the account holder's address. A currency inside a security's name (for example "USD0.01", which is a par value) is not the statement's currency.
5. List every holding line on every page: name exactly as printed (a note under the name, such as a 7-day yield, is not part of the name and is left out); ticker if printed (often in brackets after the name); isin only if a 12-character code is printed on that line; quantity; pricePerUnit; value; costBasis; unrealisedGain; incomeEarned. holdingKind is "core" for a line under a core account, cash or money market sweep, otherwise "stock", "fund", "bond" or "other" as the statement classifies it.
6. Do not infer how shares were acquired (purchase, RSU, ESPP). Return acquisitionNote only if a line or note on the statement says so; otherwise null.
7. Do not return the account holder's name or address.
8. isComplete is true only if every holding line visible on every page is included.
9. evidence: one short sentence naming the words on the page that tell you this is a brokerage statement.

Shape:
{
  "broker": string|null,
  "statementTitle": string|null,
  "periodStart": "YYYY-MM-DD"|null,
  "statementDate": "YYYY-MM-DD"|null,
  "accountType": string|null,
  "accountNumber": string|null,
  "currencyCode": string|null,
  "currencyPrinted": string|null,
  "beginningValue": number|null,
  "endingValue": number|null,
  "totalMarketValue": number|null,
  "totalCostBasis": number|null,
  "taxesWithheld": number|null,
  "incomeSummary": [ { "label": string, "amount": number } ],
  "holdings": [ { "name": string, "ticker": string|null, "isin": string|null, "holdingKind": "core"|"stock"|"fund"|"bond"|"other", "quantity": number|null, "pricePerUnit": number|null, "value": number|null, "costBasis": number|null, "unrealisedGain": number|null, "incomeEarned": number|null, "acquisitionNote": string|null } ],
  "isComplete": boolean,
  "evidence": string
}
```

Expected from the Fidelity statement (read by hand on 1 Dec): broker Fidelity; statementDate 2025-12-31; periodStart 2025-01-01; accountType as printed ("TRUST: UNDER AGREEMENT"); currencyCode null; currencyPrinted "$"; beginningValue 4970.41; endingValue 7056.72; totalMarketValue 7056.72; totalCostBasis 1163.22; taxesWithheld 31.32; incomeSummary one line, dividends 124.98; two holdings: FYIXX (core, quantity 24.720, price 1.0000, value 24.72, cost basis null, gain null, income 10.29) and GS (stock, quantity 8.000, price 879.0000, value 7032.00, cost basis 1163.22, gain 5868.78, income 112.00, no isin); acquisitionNote null on both; isComplete true. The things to look for: the $ staying a symbol; "USD0.01" not read as a currency; no ISIN invented for GS; nothing computed.

**Rate prompt** (a separate call, Google Search on, no output schema; the currency is given here because the statement printed only a $ sign and the app would ask the person first):

```
What was the exchange rate from US dollars (USD) to Indian rupees (INR) at the close on 31 December 2025? Search the web; do not answer from memory. Reply in this form:
Rate: <INR per 1 USD, as a number>
Date it applies to: <YYYY-MM-DD>
Kind of rate: <closing, reference rate, or other, as the source calls it>
Source: <name and link>
If you cannot find a figure for that exact date, say so, give the nearest earlier date's figure and say clearly that it is for that earlier date.
```

For a rough check only: a Business Standard article of 31 Dec 2025, 10:46 IST, quoted the rupee at 89.8650 per dollar at 10 a.m. That is a morning quote, not the close, and no closing figure was found.

**Result of the first live run (the person, 1 Dec, Gemini app on Auto, so the model is not known):** every figure matched the expected read: statement date, period start, "$" kept as a symbol with no code guessed, beginning, ending, market value, cost basis, taxes withheld, dividends 124.98, both lines with their quantity, price, value, cost, gain and income, no ISIN invented for the stock, "USD0.01" not read as a currency, nothing computed, no acquisition note, complete. The account number came back as printed, as the design wants (kept in full on the account, shown masked). One difference: the money market line's name came back with the yield note joined on ("... (FYIXX) -- 7-day yield: 3.48%"). Left as it was, the name would change with every statement as the yield changes, so a holding keyed by name would not match its earlier reading. Two fixes: the rule added above (a note under the name is left out), and the holding is keyed by ticker plus account, as section 12 says, never by the name. Not yet run: the rate prompt, and the same prompt on the app's own model (Gemini 3.6 Flash) through the API.

**Result of the first rate run (the person, 1 Dec, Gemini app):** rate 89.9198, applying to 2025-12-31, "reference rate", source FBIL / RBI reference rate archive, with links to two documents that quote it (a SEBI draft letter of offer and an NSE draft prospectus). Checked the same day: a news report (Siasat, 31 Dec 2025, 8:24 pm IST) puts the interbank close at 89.88, and a Business Standard article had 89.8650 at 10 a.m., so 89.9198 is in the right place (it is an official reference rate fixed during the day, not the close). The figure 89.9198 itself was not confirmed against the FBIL or RBI page, which could not be reached, and the two documents cited were not opened. Two things follow. **Two rates exist for one day** (the official reference rate, and the market close), so the rule has to name one: proposed, the FBIL reference rate published by RBI for the statement date, falling back to the nearest earlier working day and saying so. **A cited source can be a document that merely quotes the rate**, not the FBIL page, so the card shows the source as given and the person confirms. Prompt change for the next run: ask for the FBIL reference rate, and for the page the figure was taken from. Illustration of what the card would show for this statement: 7,056.72 dollars x 89.9198 = 634,538.85 rupees (the stock 632,316.03, the money market fund 2,222.82), dated 31 Dec 2025.

### 12.3 Decided 1 Dec 2026

- Rate rule agreed: the FBIL reference rate that RBI publishes for the statement date, else the nearest earlier working day (the card says so); source shown; saved only after the person confirms or types a rate.
- Conversion is at the statement date, so the price and the rate are from the same day; the holding shows that date and the app asks for a newer statement when the value is old.
- Documents read at go-live: FD/RD receipt, gold bond certificate (outside demat), brokerage statement, PPF statement (backlog 655, 661).
- A brokerage or stock plan statement is a market document (confirmed by the person 1 Dec): it is read by the holdings reader and recorded in Investments (market), never in Other Investments. It sits in the V5.7 plan only because it shares the common upload routing and the rate card (backlog 659, 661).

## 13. PF and PPF statements (decided and built 2 Dec 2026, V5.7 step 7, backlog 347, 348, 655, 656, 666)

**Decided 2 Dec (the person).** A PPF statement is read like a bank statement, by a simple reader of its own (not the EPF passbook reader, which understands only the three-column EPF layout). It gives the institution, the account number, the opening and closing balance, and every row as a deposit, interest, withdrawal or other. The BALANCE is recorded on Other Investments as a PF card. The ENTRIES (contribution, interest, withdrawal) are kept as EVENTS and are all non-cash. Cash flow reads deposits and withdrawals from the bank side only, never from the PF events, so a PPF deposit that left the bank is not counted a second time. An EPF contribution has no bank side at all (it is taken from salary before the salary is paid).

**One category, two documents.** The classifier's `pf_passbook` goes to one caller: the EPF passbook reader first, and, only if the document is not an EPF passbook, the PPF statement reader. A document that is neither says so and the person types the balance in.

**What the PPF reader returns** (`src/pf/ppfSchema.js`): document type, institution, account number, period, opening and closing (amount, date, the printed line), and the rows (date, particulars, credit, debit, running balance, kind). Not returned: the holder's name, address or PAN. The column an amount is printed in decides its direction; the model's word decides the kind only where the two agree. **Checks** (`readPpfStatement`): an opening and a closing balance are printed; opening + credits - debits = closing, to the paisa; each printed running balance follows the one before. A check that cannot run is shown as not checked, never as passed. A failed check is shown before anything is saved and never blocks.

**What is saved.** The account (`pfKind` EPF or PPF; `memberId` or `accountNumber`; `uan`; `status`) and an entry with the value (EPF: employee + employer, PPF: the closing balance), `pf.balances`, `pf.events`, the checks. EPS is kept in `pf.balances.pension` and is in no total; Net Worth shows it as a note.

**Not built or not run.** Neither prompt has been run on a real statement or passbook. The PPF layout was not seen: no real sample was found on 2 Dec (public ones are other people's records); the schema follows the bank-statement shape the person described. The events are on the entry, not in the model's events (666). Contribution view by wage month (348) is not built.

## 14. Brokerage statements in another currency: as built (2 Dec 2026, V5.7 step 8, backlog 647, 659, 667)

**Reader.** The equity holdings reader (section 6.6) is extended, not a new category. The schema gains `currencyCode` (only if a three-letter code is printed) and `currencyPrinted` (the symbol as printed, only when no code is), and per line `ticker` and `holdingKind` (core or stock). The prompt says: a brokerage statement prints no ISIN, so read the ticker; a note under a name (a 7-day yield) is not part of it; a currency inside a name (USD0.01) is a par value; never turn a symbol into a code; do not say how shares were acquired; read the figures in the statement's own currency. The classifier's description of `equity_holding` names brokerage and stock plan statements. Only the PDF path reads a currency.

**Currency.** A printed code is taken as it is. A bare symbol is never turned into a code: a $ offers USD, CAD, AUD, SGD, HKD and NZD, and the person picks. Nothing printed at all is read as rupees, as before.

**Rate card.** Until the person confirms a rate, the review table is replaced by the card: the figures as printed in their currency, the total as printed, a button to find the rate for the statement date, boxes for the rate and its day (typing either makes it hers), the source line, and the rupee total the rate would give. "Use this rate" is available only for a rate that is for the statement date or up to seven days before it (never after). Import is refused while the rate is unconfirmed, and nothing is saved by the card. Once confirmed, the review table shows rupees, with a line saying how they were converted and a "Change rate" button that goes back to the printed figures.

**Lookup.** Call 1: Google Search on, no schema, plain text in four labelled lines (RATE, RATE_DATE, KIND, SOURCE); the prompt asks for the FBIL reference rate for USD, GBP, EUR and JPY (else the nearest earlier working day), and for other currencies the RBI or FBIL rate if one exists, else a well known interbank closing rate, and says to give one unit. Call 2 runs only if the lines cannot be read: it reads the number out of call 1's answer, with a schema and no search. If search is refused (HTTP 400, 403 or 404) the same question is asked once without it, and an answer with no web page behind it is labelled "Estimated by AI, please check"; either way the person must click to use it. Only the currency code and the date are sent.

**Saved.** An account of type demat, named after the broker, one snapshot dated the statement's day. Each holding is in rupees at the confirmed rate (units unchanged, each figure rounded to the paisa), with `ticker`, `holdingKind` and `fx`: currency, rate, the day it is for, kind, source, how it was got (search, ai-estimate or typed) and the printed figures (price, cost, value, average cost). The snapshot total is the sum of the rupee lines, so the seventh identity holds. No change to the model's records: the extra fields ride as residue (unit test). A line with a ticker and no ISIN is identified by the ticker, so a reworded name does not make a second instrument. Net Worth counts the rupee value (browser test).

**Not built or not run.** See backlog 667: the printed figures are saved but not shown on the holdings screens; no "re-convert at today's rate"; the same card for other non-rupee entries; CSV and Excel files; income; real-key runs of the reading prompt and the rate lookup (the prompts in 12.2 are still the way to try them).

