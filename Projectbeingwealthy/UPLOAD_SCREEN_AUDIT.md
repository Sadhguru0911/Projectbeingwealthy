# One Upload screen: audit of today's entry points and a plan (backlog 746; 10 Dec 2026)

Read-only audit. No code was changed. To be reviewed by the person before anything is built.

**The goal (the person, 10 Dec):** every document, a loan summary, a loan statement or a loan schedule included, is added from the Upload screen. The Debt screen has no upload of its own: it shows which documents are on file and how old they are, and one button takes the person to the Upload screen, already pointed at the loan.

## 1. The finding in one paragraph
The Upload screen is already the main door. One drop zone identifies any file (`handleUnifiedFile`, then `routeClassifiedFile`) and hands it to the right reader: bank and card statements, holdings, loan schedules, insurance policies, other investments, and the loan account summary and statement (the same `LoanSummaryAsk` and `LoanStatementAsk` components the Debt screen uses). So 746 is smaller than feared: the loan documents do not need a new reader on the Upload screen. What is missing is (a) removing the second copy of the loan upload from the Debt screen, (b) a way to point the Upload screen at one loan, (c) loan documents in the first-run intake, and (d) the places that send the person to the Debt screen to share a document.

## 2. Where a document can be added today
| # | Entry point | What it does | Verdict for 746 |
|---|---|---|---|
| 1 | Upload screen, drop zone (`UploadTab`, `handleUnifiedFile`) | Identifies the file, routes by kind. Needs the AI key for the identifying step. | **The one screen.** Keeps. |
| 2 | Upload screen, "Pick the type manually" tabs (CSV, PDF with AI, investment, loan schedule) | Same readers, type chosen by hand when identifying fails. | Keeps, as the fallback under the same screen. |
| 3 | Debt screen, loan summary card (`LoanSummaryAsk` in `DebtOverview`, own file input `loan-summary-file`) | Reads the summary without identifying it first (the key is loaded by the host), review, confirm. | **Moves.** Remove from the Debt screen. |
| 4 | Debt screen, loan statement card (`LoanStatementAsk`, `loan-statement-file`) | Same, for the optional statement. | **Moves.** Remove from the Debt screen. |
| 5 | Debt screen, empty state button "Import a loan schedule or credit card statement" | Goes to the Upload screen. | Already right. Keep. |
| 6 | Home "newer loan summary" line (`home-newersummary`) and Coverage answer "summary" | Both open the Debt screen, where the card is. | **Change** to open the Upload screen pointed at the loan. |
| 7 | Coverage "upload" for a bank or card statement; Next steps `addStatement` | Goes to the front intake (`landing`) with a title, or to Upload. | Keep for bank and card; the intake needs item 9. |
| 8 | Statement-link prompts (`TransferRow` "Upload statement"), Investments and Protection "Upload" buttons, Cash flow "as of" panel | Open the Upload screen. | Already right. |
| 9 | First-run intake (`OnboardingFlow`, own file inputs; `intakeRoute`) | Reads a first bank or card statement. A loan summary or statement is refused: "Share it on the Debt screen once you have finished setting up." | **Change** the wording to point at the Upload screen. Reading loan documents during first run is not needed. |
| 10 | Other Investments forms on the Investments screen | Typed entry (not a document). Already says "add it from Upload and the figures are filled in". The reader hands the figures to the form. | Keep. Not a document upload. |
| 11 | Document Classifier test screen | Test only, never imports. | Not an entry point; ignore. |

## 3. What is missing for the goal
1. **Pointing the Upload screen at a loan.** It takes a file (`initialFile`) and nothing else. A `for` input is needed ("this loan", and optionally "a summary" or "a statement"), carried from the button on the Debt screen, the Home line and the Coverage answer. For a loan summary the review step already has a loan pick; it would start on the right loan.
2. **A documents row on the Debt screen** (read only): per loan, the summary with its date and age, the statement with its date, the schedule if one is saved, and the one button. Everything it needs is already on the card (the chips and the "documents up to" line).
3. **The review step location.** The summary and statement reviews (confirm, reject with a reason, drift words, statement evidence) are components that already render on the Upload screen (`loanSummaryFile`, `loanStatementFile`). After confirming, the person should land back on the Debt screen with the saved note; today the saved note shows where the card is.
4. **One extra step to check.** On the Upload screen a loan document is first identified (one AI call) and then read (a second call). The Debt screen's card skips identifying. Pointing the screen at a loan should skip identifying when the person said which kind it is (fewer calls, no wrong guess); otherwise the cost is one more call per loan document.
5. **744 and 747 attach here.** The warning for a different kind of document than last time, and the ask for a newer summary when the uploaded one is old, both belong in the review step on the Upload screen once it is the only door.

## 4. What changes in the tests
Ten browser tests share a helper that opens the Debt screen and sets the file on `loan-summary-file` or `loan-statement-file`: debtcard, debthome, loanderive, loanfullschedule, loanlump, loanpast, loanreanchor, loanstatement, loansummary, loanties. They would set the file on the Upload screen instead (the same inputs, reached through the Upload screen and the loan pointer). The reading, review and saving logic is unchanged, so the checks after the upload stay as they are.

## 5. Plan (each step small, tests kept green; nothing built yet)
1. **Pointer.** Upload screen takes a `for` (loan, kind). Debt screen, Home line and Coverage answer pass it. The Debt screen keeps its cards for now. Test: opening it with a loan starts the review on that loan.
2. **Move the cards.** Remove the two cards from the Debt screen; add the documents row and the one button. Update the ten browser tests to upload from the Upload screen. After confirming, return to the Debt screen with the saved note.
3. **First-run wording** (item 9) and the Home and Coverage wording.
4. **744, 747** on the Upload review step, with 745 (Help) linked from it.

Step 2 is the step that changes what the person sees on the Debt screen; steps 1 and 3 are invisible or wording only.

## 6. Decisions needed
1. Skip the identifying call when the person came with a loan and a kind (recommended), or always identify first?
2. After confirming a loan document, return to the Debt screen (recommended), or stay on the Upload screen?
3. Loan documents during first-run setup: keep refusing, with the wording pointing to the Upload screen (recommended), or read them there?
