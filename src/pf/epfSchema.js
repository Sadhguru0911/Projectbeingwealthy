/** The shape Gemini is asked to answer in for an EPF member passbook (backlog 347), and the prompt. Pure data.
 *  Money is a plain number in rupees. Dates are YYYY-MM-DD (the wage month is YYYY-MM). Nothing is calculated by the model.
 *  readEpfPassbook (epfPassbook.js) cleans the answer; if the service refuses the schema (HTTP 400), epfAsk.js sends the same prompt without it. */
const n = (type) => ({ type, nullable: true });
const STR = n("STRING"), NUM = n("NUMBER"), INT = n("INTEGER"), BOOL = n("BOOLEAN");
const obj = (properties) => ({ type: "OBJECT", nullable: true, properties });
const three = { employee: NUM, employer: NUM, pension: NUM };

export const EPF_SCHEMA = {
  type: "OBJECT",
  properties: {
    document_type: STR, pages_in_document: INT,
    establishment_id: STR, establishment_name: STR, member_id: STR, member_name: STR, uan: STR,
    financial_year: STR, printed_on: STR,
    opening: obj({ upto_date: STR, ...three, quote: STR }),
    lines: { type: "ARRAY", nullable: true, items: { type: "OBJECT", properties: { wage_month: STR, date: STR, type: STR, particulars: STR, wages_epf: NUM, wages_eps: NUM, ...three, page: INT } } },
    year_totals: obj({ contributions: obj(three), transfer_ins: obj(three), withdrawals: obj(three), quote: STR }),
    interest: obj({ printed: BOOL, upto_date: STR, ...three, quote: STR }),
    closing: obj({ as_on_date: STR, ...three, quote: STR }),
    not_found: { type: "ARRAY", nullable: true, items: { type: "STRING" } },
  },
};

export const EPF_PROMPT = [
  "You are reading one EPF (Employees' Provident Fund) member passbook for a personal finance app. It is usually one page for one financial year and one employer. The Hindi labels may be unreadable; use the English labels.",
  "",
  "Return ONLY a JSON object, no other text.",
  "",
  "RULES",
  "1. Report only what is printed. Never guess, infer, calculate or use outside knowledge. If something is not printed, its value is null.",
  "2. Never add, subtract or combine printed numbers. Every number you return must be a number printed in the document.",
  "3. Money: a plain number in rupees, no commas, no symbol (1,33,353 becomes 133353). A printed 0 is 0. A dash or N/A is null.",
  "4. Dates: YYYY-MM-DD. The wage month is YYYY-MM. printed_on is the 'Printed On' date, YYYY-MM-DD.",
  "5. The three columns are Employee, Employer and Pension. Return every amount in the column it is printed in. Never move an amount between columns.",
  "6. Return the member name, establishment id and name, member id and UAN exactly as printed. Do not return the date of birth.",
  "7. Return EVERY transaction row, one item each, in the order printed, including debit rows (withdrawals, claims) and transfer rows. type is the printed type (CR or DR). particulars is the printed text of the row.",
  "8. The opening line is the line that starts 'OB Int. Updated upto'. The interest line starts 'Int. Updated upto' or says 'Interest details N/A'. If it says N/A, set interest.printed to false and leave its amounts null. The closing line starts 'Closing Balance as on'.",
  "9. year_totals are the three printed lines 'Total Contributions for the year', 'Total Transfer-Ins/VDRs for the year' and 'Total Withdrawals for the year', each with the three columns.",
  "10. quote is the printed text of the line the numbers came from (at most 25 words). The numbers must appear in it.",
  "11. If the document is not an EPF member passbook, set document_type to what it is and leave the rest null.",
  "",
  "JSON SHAPE (three = employee, employer, pension, each a number or null)",
  "{",
  ' "document_type": "epf_passbook" | "other" | "unclear", "pages_in_document": N,',
  ' "establishment_id": "...", "establishment_name": "...", "member_id": "...", "member_name": "...", "uan": "...",',
  ' "financial_year": "2023-2024", "printed_on": "YYYY-MM-DD",',
  ' "opening": { "upto_date": "YYYY-MM-DD", "employee": N, "employer": N, "pension": N, "quote": "..." },',
  ' "lines": [ { "wage_month": "YYYY-MM", "date": "YYYY-MM-DD", "type": "CR" | "DR", "particulars": "...", "wages_epf": N, "wages_eps": N, "employee": N, "employer": N, "pension": N, "page": N } ],',
  ' "year_totals": { "contributions": three, "transfer_ins": three, "withdrawals": three, "quote": "..." },',
  ' "interest": { "printed": true | false, "upto_date": "YYYY-MM-DD", "employee": N, "employer": N, "pension": N, "quote": "..." },',
  ' "closing": { "as_on_date": "YYYY-MM-DD", "employee": N, "employer": N, "pension": N, "quote": "..." },',
  ' "not_found": ["anything you looked for and could not find"]',
  "}",
].join("\n");
