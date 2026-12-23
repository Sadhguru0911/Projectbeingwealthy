# Debt screen redesign (accepted 10 Dec 2026; steps 1 to 4 built; backlog 750)

**Status, 10 Dec:** the person accepted the design. Decisions taken at the recommended answers: Debt-free by stays on the top row; 3 paid and 6 upcoming rows on the card; the provisional part-payment Undo stays on the card; Debt screen first. **Built:** build steps 1 to 3 below (top tiles, loans table, key-terms strip, chips, schedule on the card, plain dates, one collapsed "How this was worked out", one collapsed "Full schedule"). **Step 4 (Home) built the same day** after the person agreed to the Debt tile on See: a Debt tile on See, a Debt card on Understand, a live line on Explore (the month-ago comparison is plain, not the usual-swing rule: backlog 754). **Not built:** step 5 (Debt Control and the ties with their Undo), step 6 (Documents row and the one upload button). Two small differences from this page: the "Full schedule" holds the two existing views unchanged instead of one merged view (backlog 751), and the schedule on the card gets its upcoming months from the plan because the list that pairs months with the bank stops at next month.

Mockup: `debt-screen-redesign.html` (sent with the proposal). Numbers are from the test loan; two sample loans are invented.

## 1. Role of the screen (the person's framing, 9 Dec)
- **Detail screens capture the underlying details and show them so the person can understand them.** Home reads all of them and shows the overall picture: See, Understand, Act (HOME_REDESIGN.md).
- So the **Debt screen** does three things only: it takes documents in, shows the key terms of every loan, and shows the payment schedule. It asks no questions (questions live in Act), explains only briefly (explanations live in Understand and one collapsed "How this was worked out"), and does not reconcile to the bank (Debt Control does).
- **Debt Control** reconciles: the Debt screen's schedule entries against the bank side, differences highlighted (682, 711, 712, 749).

## 2. The screen
Top: three tiles across all loans: Total still owed, EMIs each month, Debt-free by (the latest last EMI). Below: a compact table of the loans (loan, lender, still owed, rate, EMI, next due, last EMI, how old its documents are). A tap opens a loan's card; with one loan it opens already. A loan with no summary shows what is known and one button, "Add the loan summary". Credit cards stay as they are today.

A loan's card, in this order:
1. Header and progress: name, type, lender, masked account number; "18% repaid, Rs 1,59,55,853 borrowed"; "Based on documents up to <date>, schedule worked out to <today>".
2. Four tiles: Still owed today, Repaid so far, Interest paid so far, Next EMI (amount and date).
3. **Key-terms strip:** loan amount, rate, EMI, due day, EMIs left, last EMI. Each term tagged "printed" (read from a lender document) or "worked out".
4. **Payment schedule on the card:** the last three paid and the next six, with EMI, principal, interest, balance after and status (Paid 15 Oct / Due / Upcoming / "no payment seen yet"); "Show the full schedule to <month year> (n rows)" one tap away. Principal, interest and balance are worked out (interest on the opening balance at the rate, a month at a time); the line says so.
5. **Chips, not paragraphs:** the summary and its age, the statement and its date, a provisional part-payment or disbursement with its Undo, and a disagreement ("the statement shows 8.1%, the summary 7.4%: see Act on Home").
6. **Documents row:** the summary, the optional statement, and one "Add or update documents" button (the single upload screen, 746; which document is preferred is explained in the Help screen, 745).
7. One collapsed **"How this was worked out"**: the plan starts from the summary and a statement never changes it; the due day as printed and the day the EMI leaves; the interest basis (rate / 12, assumed); the lender's printed principal and interest totals (721); what a provisional item means.

Plain dates everywhere ("5 Jan 2027"), never "2026-12".

## 3. What Home takes from Debt
Per loan and in total: still owed and as of when (and its source: printed, worked out, provisional), rate, EMI, due day, next due, last EMI, principal and interest in the current EMI, how old the documents are, and the open items.
- **See:** one new Debt tile: Still owed, "EMIs a month, last EMI <month year>", direction against 30 days ago only when bigger than the person's usual swing (as for the other tiles). Net worth already counts the debt.
- **Understand:** a Debt section: this month's EMI split into interest and principal; what the plan is based on and assumes; what is not known (a loan with no summary).
- **Act (Alerts and Questions):** the cards that already exist stay here: share a newer summary (old, or a later statement disagrees), confirm a part-payment or disbursement, EMI plus extra or a changed EMI, a closing payment, add a missing loan summary.
- **Explore:** the Debt tile's live line: "3 loans, Rs 1.43 cr owed, next EMI 3 Jan".

## 4. What moves where
| Today on the Debt screen | After |
|---|---|
| Two upload cards | One "Add or update documents" button and a documents row |
| Notes: source, interest basis, due-day readings | One collapsed "How this was worked out" |
| Disagreement box, newer-summary ask | A chip on the card; the ask lives in Act |
| Printed totals from the statement | Inside "How this was worked out" |
| Automatic-tie note and Undo | Debt Control |
| Provisional part-payment with Undo | Stays on the card as a chip with Undo (it corrects a captured detail) |
| Schedule behind two links | On the card |
| Rate, EMI, months left only in sentences | Key-terms strip |

## 5. Build order (each step small, tests kept green)
1. Debt screen: key-terms strip, plain dates, schedule on the card, tile wording. Debt screen only.
2. Notes into the chips and the one collapsed "How this was worked out".
3. Multi-loan table and the three tiles on top.
4. Home: Debt tile on See, Debt section on Understand, Explore line (needs the See tiles from backlog 310 to 317 or a small addition to the current Home).
5. Debt Control reconciliation, and the ties and their Undo move there (682, 749).
6. Documents row and the one upload button, after the single upload screen (746).

## 6. Decisions (all taken 10 Dec)
1. A Debt tile on See: yes (the person agreed). Built.
2. "Debt-free by" on the Debt screen's top: kept.
3. Schedule on the card: three paid and six upcoming.
4. Provisional part-payment Undo: stays on the card.
5. Order: Debt screen, then Home, then Debt Control and the single upload screen.
