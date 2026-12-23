# EPF passbook: fields, data model and reader plan (draft 1, 23 Oct 2026)

Status: design only. No code changed. Awaiting the person's go-ahead and answers in section 6.

## 1. What the two sample passbooks are
Both are the EPFO "Member Passbook" PDF: one page, one financial year, one establishment (employer), text-based (not a scan). The Hindi labels print as unreadable characters when the text is pulled out; the English side of every label is clean. A vision reader (as the app already uses) does not depend on the text layer.

| | Passbook A | Passbook B |
|---|---|---|
| Financial year | 2022-2023 | 2026-2027 |
| Establishment | a large services company (id ends 0035518000) | a different employer (id ends 0056193000) |
| Member ID | one per employer | a different one, same person |
| Opening balance (employee / employer / pension) | 13,41,446 / 11,38,817 / 1,27,591 | 1,32,442 / 1,21,634 / 7,500 |
| Rows | one withdrawal ("Claim"), no contribution rows | one withdrawal ("Claim Against PARA 43(1)(i)"), no contribution rows |
| Interest line | 27,164 / 23,061 / 0 | 911 / 836 / 0 |
| Closing balance | 0 / 0 / 1,27,591 | 0 / 0 / 7,500 |

Both samples are accounts that were closed out by a claim, so neither shows monthly contribution rows. The column headings show their shape (wages: EPF, EPS; contribution: employee, employer, pension), but a passbook for an active year is needed to see the real rows. This is the main gap in this design (section 6, item 1).

Both samples check out arithmetically: opening + contributions + transfer-ins - withdrawals + interest = closing, for each of the three balances, to the rupee. In both, the withdrawal equals the opening balance plus the interest line, and the pension balance is untouched by the claim.

## 2. Fields on the page
**Header (once):** establishment id and name; member id and name; date of birth; UAN. (Name and UAN are personal data. The date of birth is not asked for. The UAN and member id are stored in full and shown hidden except the last 4, with an eye to reveal; decided 23 Oct.)
**Period:** financial year, as printed ("2022-2023").
**Opening line:** "OB Int. Updated upto <date>": three balances (employee, employer, pension).
**Transaction rows (zero or more):** wage month; date; type (CR or DR); particulars (free text, e.g. Claim); wages on which EPF was paid; wages on which EPS was paid; contribution employee; contribution employer; contribution pension.
**Year totals (printed):** total contributions; total transfer-ins/VDRs; total withdrawals, each for the three columns.
**Interest line:** "Int. Updated upto <date>": three amounts.
**Closing line:** "Closing Balance as on <date>": three balances.
**Footer:** printed-on date and time.

Notes from the samples: the interest line carries a date that can be after the printed-on date (B prints on 12-08-2026 but says interest updated up to 31/03/2027), so that date is stored as printed and never read as "the balance is as of". The balance's own date is the printed-on date.

## 3. What the existing Other Investments reader gets from this
Only: institution (the employer, not EPFO), subtype PF, and one total as currentValue. Two of the three balances, the interest, the claim and every contribution are lost, and on these two samples it would offer a current value of 0 or of the pension balance, which is the wrong picture. So the current reader should not be used for EPF; an EPF-specific reader is needed.

## 4. Data model
Keep the existing otherInvestment account and its balance entries (nothing breaks), and add two small things.

**Account (otherInvestment, subtype PF) gains optional fields:**
- pfKind: "EPF" (from this passbook); later "PPF", "VPF", "Other". Asked or read, never assumed.
- memberId (full, used to match later passbooks to the same account; shown hidden with an eye), establishmentId, establishmentName, uan (full, shown hidden with an eye).
- holderName (as printed; checked against the profile's own name, a mismatch is shown, not blocked).
- status: "active" or "closed" (closed when the employee and employer balances are zero after a claim or transfer).
One account per member id, not per UAN: a person changing employers has one UAN and several member ids, as these two passbooks show.

**Balance entry (existing otherInvestments row) gains optional fields.** The existing currentValue is set to employee balance + employer balance (the withdrawable corpus). New fields: employeeBalance, employerBalance, pensionBalance (EPS, kept separate and not in currentValue), balanceAsOf (the printed-on date), financialYear, source: "epf_passbook". Existing entries without these fields are unchanged.

**New list: pfLines (one row per passbook transaction or line), each tied to the account and financial year:**
{ id, accountId, financialYear, kind, date, wageMonth, employee, employer, pension, wagesEpf, wagesEps, particulars }
kind is one of: opening, contribution, transfer-in, withdrawal, interest, closing, as the passbook prints them. Interest is stored as the printed amount; the app computes no rate and no return.

**Control totals, checked on every import and shown to the person if they fail:**
1. opening + contributions + transfer-ins - withdrawals + interest = closing, for each of the three columns.
2. The printed year totals equal the sums of the rows.
3. The withdrawal of a claim equals the opening balance plus the interest line in these samples; this is observed, not a rule, so it is not checked.
When a total fails the entry is still offered, marked "numbers do not add up", never silently saved as correct.

**Re-uploading:** the same member id and financial year replaces its earlier lines (the person is shown that); a different year adds.

## 5. Where it appears and what it feeds
- Net worth: an active EPF counts at employee + employer balance, as its own line (already separate from market-linked assets). A closed account counts as 0. Pension (EPS) is shown on the PF card but kept out of net worth and the projection (decided 23 Oct: it pays a monthly pension from age 60, it is not a lump sum).
- Long-term projection: PF stays excluded unless the person includes it (the earlier proposed one-tap toggle). Locked-until comes from the existing P20/P21 answers.
- Savings view: not changed. Contributions never appear in the bank salary credit, only in the passbook, so they are shown only on the PF card and on its contribution view (decided 23 Oct). Whether they should ever count in savings views is a later decision.
- Bank link: an EPFO claim settlement arrives in the bank as a credit. EPFO is not in the merchant library today. Proposed library row: EPFO / provident fund, credit only, Investment, Redemption, with the claim date and amount on the passbook as the cross-check, so the credit is not counted as income. (The earlier profile hint "EPFO interest credits show a PF" is wrong for EPF: interest is added inside the passbook, not paid to the bank. The bank signal is the claim credit.)

## 6. Reader plan
1. Reader: an EPF-specific extraction (new schema and prompt), chosen when the document is an EPF passbook. The unified upload screen classifies it as "EPF passbook" instead of rejecting it. Same pattern as the policy reader: fixed answer schema, every number read as printed, never computed, quote and page for each single field, raw reply kept ("show what the reader returned").
2. Extraction schema: header block, financialYear, opening{employee,employer,pension, uptoDate}, lines[ {wageMonth, date, type, particulars, wagesEpf, wagesEps, employee, employer, pension} ], yearTotals{contributions, transferIns, withdrawals}, interest{employee,employer,pension, uptoDate}, closing{employee,employer,pension, date}, printedOn. Numbers in Indian grouping (1,33,353) parsed to plain numbers.
3. Checks on the device (pure code, tested): the control totals in section 4, plus: closing date and financial year agree; the three columns all present.
4. Review screen: the person sees the header (employer, last four of the member id), the three closing balances, and each failed check; confirms before anything is saved. Nothing saves on its own.
5. Tests: the two samples as fixtures (name, date of birth, UAN and member ids masked), a made-up active-year passbook with contribution and transfer-in rows, a passbook whose totals do not add up, an unreadable page, a password-protected PDF.
6. Multi-page: a long active-year passbook runs to several pages; the page limit of the current renderer must be raised or the read done per page and merged, and the control totals catch a missing page.

## 7. Decisions and gaps for the person
1. Share an active-year passbook (with contribution rows) before the schema is frozen; the two samples show no contribution rows.
2. Pension (EPS) balance: kept out of net worth and projection by default. Agree?
3. Employee and employer contribution: show as a separate "saved through salary" line, not inside the savings rate. Agree?
4. One account per member id (so a job change gives a new account and the old one is marked closed). Agree?
5. The UAN: store only the last four digits. Agree?
6. Build order: (a) the library row for EPFO claim credits, (b) the reader with checks and fixtures, (c) the PF card and net-worth change.


## 8. Update 23 Oct (2): active-year passbook, decisions, what is built
**Passbook C (active year, FY 2023-2024, printed 12-12-2023).** Eight contribution rows, wage months Mar-2023 to Oct-2023, each posted the following month, particulars "Cont. For Due-Month 042023" to "112023". Each row: EPF wages 15,000, EPS wages 15,000, employee 1,800, employer 550, pension 1,250. Printed totals 14,400 / 4,400 / 10,000; transfer-ins 0; withdrawals 0. The interest line reads "Interest details N/A" (not yet credited for the year). Opening 1,10,337 / 32,949 / 53,750; closing printed "as on 31/03/2024" 1,24,737 / 37,349 / 63,750, although the passbook was printed in December 2023, so the closing line carries a future date and the balance is as of the printed-on date. The balance equation holds in all three columns with interest taken as nothing.

**Decisions (23 Oct).** EPS balance is kept out of net worth and the projection (monthly pension from 60). Contributions are shown only on the PF card and its contribution view, not in the salary line, savings or cash flow. One account per member id. Full UAN stored, hidden with an eye to reveal. Build order: reader and fixtures, then the PF card and the net-worth change. The EPFO claim credit row in the library was not part of that order and is a separate backlog item.

**Screen (proposed, for the next step).** On Other Investments, a PF summary card like the insurance card: employer, member id and UAN (hidden, eye), holder, financial year, balance as of, the three balances, the year's contributions, withdrawals and interest, status, and the result of the checks. A separate link opens the contribution details: the rows by wage month with year totals, one financial year at a time.

**Built in 0.9.13.17 (no screen yet).** src/pf/epfSchema.js (answer shape and prompt), src/pf/epfPassbook.js (clean-up, four checks, the record that would be saved), src/pf/epfAsk.js (the Gemini call, schema first, retried without it on HTTP 400), three masked fixtures in src/pf/fixtures, src/pf/epfPassbook.test.cjs (25 checks). Not tested against a live Gemini read.

**Checks.** (1) opening and closing printed for all three columns; (2) opening + credits - debits + interest = closing, per column, exact rupees; (3) the rows add up to the printed year totals; (4) the closing date is 31 March at the end of the financial year. A check that cannot run is shown as not checked, never as passed.

**Still open.** Two consecutive years of one member id have not been seen, so how the next year's opening relates to the previous closing (interest) is not yet checked. Several-page passbooks have not been seen.


## 9. Update 2 Dec 2026 (V5.7 step 7): wired, and what changed from sections 4 to 6
**Decided 2 Dec (the person).** A PPF statement is read by a simple bank-statement-like reader (institution, account number, opening and closing balance, every row as deposit, interest or withdrawal). The balance is recorded on Other Investments as the PF card. The passbook's entries (contribution, interest, withdrawal) are EVENTS, and all of them are non-cash. Cash flow reads deposits and withdrawals from the bank side only, never from these events.

**Changed from section 4.** The new list `pfLines` is not built. The entries are event-shaped records kept on the balance entry as `pf.events` ({ kind, date, amount, direction, cash: false, category, subCategory }; EPF also keeps employee, employer, pension and the wage month). They are not in the transactions list, because several cash-flow and Ask totals add every transaction without checking its account type. Promoting them to the model's events is backlog 666. Opening and closing lines are the balance, not events.
**Built as designed.** The account fields (`pfKind`, `memberId`, `uan`, `status`), one account per member id, the balance entry (value = employee + employer, pension kept apart in `pf.balances`), the review of failed checks before anything is saved, the pension kept out of net worth and shown as a note (656), the UAN and member id hidden except the last four with a Show button.
**Not built.** The contribution view by wage month (348); the name-match check; a re-upload of the same member id and year replaces its earlier entries (today the exact same passbook is refused and a corrected one is a second entry); several-page passbooks are read as images up to the page limit and the balance check shows a missing page.
