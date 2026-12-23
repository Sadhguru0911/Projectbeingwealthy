/** The shape Gemini is asked to answer in for a PPF (Public Provident Fund) account statement or passbook (V5.7 step 7, backlog 347, 655), and the prompt. Pure data.
 *  A PPF statement reads like a bank statement: one account, a list of dated rows (deposits, the yearly interest, withdrawals) and a balance.
 *  Money is a plain number in rupees. Dates are YYYY-MM-DD. Nothing is calculated by the model. readPpfStatement (ppfStatement.js) cleans the answer. */
const n = (type) => ({ type, nullable: true });
const STR = n("STRING"), NUM = n("NUMBER");
const obj = (properties) => ({ type: "OBJECT", nullable: true, properties });

export const PPF_SCHEMA = {
  type: "OBJECT",
  properties: {
    document_type: STR,
    institution: STR, account_number: STR,
    period_from: STR, period_to: STR,
    opening: obj({ date: STR, amount: NUM, quote: STR }),
    lines: { type: "ARRAY", nullable: true, items: { type: "OBJECT", properties: { date: STR, particulars: STR, credit: NUM, debit: NUM, balance: NUM, kind: STR } } },
    closing: obj({ date: STR, amount: NUM, quote: STR }),
    not_found: { type: "ARRAY", nullable: true, items: { type: "STRING" } },
  },
};

export const PPF_PROMPT = [
  "You are reading one PPF (Public Provident Fund) account statement or passbook for a personal finance app. It reads like a bank statement: one account, dated rows, a balance.",
  "",
  "Return ONLY a JSON object, no other text.",
  "",
  "RULES",
  "1. Report only what is printed. Never guess, infer, calculate or use outside knowledge. If something is not printed, its value is null.",
  "2. Never add, subtract or combine printed numbers. Every number you return must be a number printed in the document.",
  "3. Money: a plain number in rupees, no commas, no symbol (1,50,000.00 becomes 150000). Keep the paise if printed. A printed 0 is 0. A dash is null.",
  "4. Dates: YYYY-MM-DD, as printed. Never today's date.",
  "5. institution is the bank or post office that holds the account, as printed (not the holder). account_number is the PPF account number as printed. Do not return the holder's name, address, PAN or any other number.",
  "6. Return EVERY row of the statement, one item each, in the order printed. credit is the amount in the credit or deposit column, debit is the amount in the debit or withdrawal column (the other is null). balance is the running balance printed on that row, or null if none is printed.",
  "7. kind is your reading of the row's own words: 'deposit' (money paid in by the holder, a subscription or a contribution), 'interest' (interest credited), 'withdrawal' (money paid out), or 'other' (anything else, such as a transfer, a charge or a reversal). Decide by the printed particulars only.",
  "8. opening is the opening balance and its date if the statement prints one. closing is the closing balance and its date if printed. If none is printed, return null for it; do not copy a row's balance into it.",
  "9. period_from and period_to are the statement period if printed.",
  "10. quote on opening and closing is the printed text of the line the number came from (at most 25 words).",
  "11. If the document is not a PPF account statement or passbook, set document_type to what it is and leave the rest null.",
  "",
  "JSON SHAPE",
  "{",
  ' "document_type": "ppf_statement" | "other" | "unclear",',
  ' "institution": "...", "account_number": "...", "period_from": "YYYY-MM-DD", "period_to": "YYYY-MM-DD",',
  ' "opening": { "date": "YYYY-MM-DD", "amount": N, "quote": "..." },',
  ' "lines": [ { "date": "YYYY-MM-DD", "particulars": "...", "credit": N, "debit": N, "balance": N, "kind": "deposit" | "interest" | "withdrawal" | "other" } ],',
  ' "closing": { "date": "YYYY-MM-DD", "amount": N, "quote": "..." },',
  ' "not_found": ["anything you looked for and could not find"]',
  "}",
].join("\n");
