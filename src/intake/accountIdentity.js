/**
 * The account's own printed number: cleaning what a reader returns, telling whether two
 * numbers are the same account, which kind of number an account has, and how to show one
 * (backlog 414 and 441; V5_SCOPE.md decision 6).
 *
 * A number is kept as the document printed it. Many statements print it already masked
 * ("XXXX 1234", "xxxxxx5678"), and then that is what is kept. Showing it masked, with an
 * eye to reveal it, is the screens' job (V5.2a); `maskForDisplay` gives them the text.
 *
 * Pure. Nothing here logs, stores or sends anything.
 */

/** Which of the account's identifiers a statement's number is, by account type. */
export function identifierKeyFor(accountType) {
  if (accountType === "bank") return "accountNumber";
  if (accountType === "creditCard") return "cardNumber";
  if (accountType === "debt") return "loanAccountNumber";
  return null; // holdings and policies are V5.4 to V5.6
}

/**
 * What a reader gave back, made safe to keep: trimmed, spaces tidied, and refused if it
 * cannot be a number as printed (empty, too long, or without enough digits to tell one
 * account from another). It is never repaired: a reader that dropped a digit gives a
 * number that is kept as given, and the person can correct it on the account.
 * @returns the text to keep, or null
 */
export function cleanIdentifier(raw) {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/\s+/g, " ").trim();
  if (!t || t.length > 40) return null;
  if (!/^[A-Za-z0-9 *xX•·\-/]+$/.test(t)) return null; // letters, digits and the usual masking marks only
  if (digitsOf(t).length < 4) return null;            // fewer than four digits tells nothing apart
  return t;
}

export const digitsOf = (s) => String(s == null ? "" : s).replace(/\D+/g, "");

/** The last four digits of a number, or null when there are fewer than four. */
export function last4(s) {
  const d = digitsOf(s);
  return d.length >= 4 ? d.slice(-4) : null;
}

/**
 * Are these two numbers the same account's? true / false, or null when it cannot be
 * told (one is missing, or too short to compare). A masked number is compared by what
 * it shows: the shorter run of digits must be the end of the longer.
 */
export function sameIdentifier(a, b) {
  const da = digitsOf(a), db = digitsOf(b);
  if (da.length < 4 || db.length < 4) return null;
  return da.endsWith(db) || db.endsWith(da);
}

/**
 * The number as the screens show it before the eye is pressed: every digit but the last
 * four hidden, with the grouping the number was printed in kept. A number already masked
 * keeps its own masking. Fewer than four digits are all hidden.
 */
export function maskForDisplay(s) {
  if (typeof s !== "string" || !s.trim()) return "";
  const text = s.trim();
  const total = digitsOf(text).length;
  let seen = 0;
  const out = [...text].map((ch) => {
    if (/\d/.test(ch)) { seen += 1; return total >= 4 && seen > total - 4 ? ch : "•"; }
    if (/[xX*]/.test(ch)) return "•";
    return ch;
  }).join("");
  return out;
}

/* ------------------------------------------------------------------ */
/* Which numbers an account can hold, and the check at import (V5.2a)   */
/* ------------------------------------------------------------------ */

/** What each kind of number is called on the screens. */
export const IDENTIFIER_LABELS = {
  accountNumber: "Account number", accountLast4: "Account number (last four)", ifsc: "IFSC", customerId: "Customer id",
  cardNumber: "Card number", cardLast4: "Card number (last four)",
  dpId: "DP id", clientId: "Client id", loanAccountNumber: "Loan account number",
  policyNumber: "Policy number", pran: "PRAN",
  memberId: "PF member id", establishmentId: "PF establishment id",
};

/** The kinds the account screen offers for an account of this type. A policy's number
 *  is kept on the policy and a PF account's with V5.6, so neither is offered here. */
const KINDS_BY_TYPE = {
  bank: ["accountNumber", "ifsc", "customerId"],
  creditCard: ["cardNumber", "customerId"],
  debt: ["loanAccountNumber"],
  demat: ["dpId", "clientId"],
  mutualFund: ["dpId", "clientId"],
};

/** The kinds to list for an account: those of its type, then any other kind it already holds. */
export function identifierKindsFor(accountType, held) {
  const own = KINDS_BY_TYPE[accountType] || [];
  const extra = Object.keys(held || {}).filter((k) => !own.includes(k) && IDENTIFIER_LABELS[k]);
  return [...own, ...extra];
}

/**
 * What a person typed for one kind of number, made safe to keep, or null when it cannot
 * be one. An IFSC has a fixed shape (four letters, a zero, six letters or digits) and is
 * kept in capitals; every other kind is cleaned as a printed number is.
 */
export function cleanIdentifierFor(kind, raw) {
  if (kind === "ifsc") {
    const t = typeof raw === "string" ? raw.replace(/\s+/g, "").toUpperCase() : "";
    return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(t) ? t : null;
  }
  return cleanIdentifier(raw);
}

/**
 * What a reader gave back for several kinds of number at once, each cleaned for its own kind;
 * a kind that cannot be one is left out. { dpId: " IN300095 ", ifsc: "bad" } gives { dpId: "IN300095" }.
 */
export function cleanFound(raw) {
  const out = {};
  for (const [kind, v] of Object.entries(raw || {})) { const c = cleanIdentifierFor(kind, v); if (c) out[kind] = c; }
  return out;
}

/**
 * The account with the numbers a statement printed added, for the kinds it holds none of. A number
 * the account already has is never replaced here: a different one is for the person to decide on the
 * account's Details. Returns the same object when there is nothing to add.
 */
export function withIdentifiers(account, found) {
  let identifiers = account.identifiers;
  for (const [k, v] of Object.entries(found || {})) {
    if (typeof v === "string" && v.trim() && !(identifiers && identifiers[k])) identifiers = { ...identifiers, [k]: v };
  }
  return identifiers === account.identifiers ? account : { ...account, identifiers };
}

/**
 * Does the number a statement printed fit the account it is being filed under?
 *
 * Asked before anything is saved. It answers only when it can tell:
 *  - { kind: "differs", held, read, elsewhere? }  the account holds a number of that kind
 *    and the statement's is a different one; `elsewhere` is another account of the same
 *    type that the statement's number does match, when there is one.
 *  - { kind: "elsewhere", account }  the account holds no such number, but another
 *    account of the same type has the statement's.
 *  - null  no number on the statement, no number to compare, or they agree.
 * A masked number is compared by what it shows (sameIdentifier).
 *
 * @param accounts  every account (old shape)
 * @param chosen    the account the statement is going into, or null for a new one
 * @param type      the account type the statement is being filed as
 * @param printed   the number the statement printed
 */
export function checkStatementAccount(accounts, chosen, type, printed) {
  const key = identifierKeyFor(type);
  const read = cleanIdentifier(printed);
  if (!key || !read) return null;
  const other = (accounts || []).find((a) => (!chosen || a.id !== chosen.id) && a.type === type && a.identifiers && sameIdentifier(a.identifiers[key], read) === true);
  const held = chosen && chosen.identifiers ? chosen.identifiers[key] : null;
  if (held) {
    const same = sameIdentifier(held, read);
    if (same === false) return { kind: "differs", held, read, ...(other ? { elsewhere: other } : {}) };
    return null;
  }
  return other ? { kind: "elsewhere", account: other } : null;
}

/** The question put to the person, in plain words. Numbers are shown masked here too:
 *  the eye is for the account screen, and a question on the page should not show a whole number. */
export function accountCheckQuestion(check, chosenName) {
  if (!check) return "";
  const name = `"${chosenName}"`;
  if (check.kind === "elsewhere") {
    return `The number on this statement (${maskForDisplay(check.account.identifiers[identifierKeyFor(check.account.type)])}) matches your account "${check.account.nickname}", not ${name}. Import it into ${name} anyway?`;
  }
  const also = check.elsewhere ? ` It matches your account "${check.elsewhere.nickname}".` : "";
  return `This statement shows ${maskForDisplay(check.read)}, but ${name} holds ${maskForDisplay(check.held)}.${also} Import it into ${name} anyway?`;
}

/* ------------------------------------------------------------------ */
/* A CSV or Excel file's own header block                              */
/* ------------------------------------------------------------------ */

const norm = (v) => String(v == null ? "" : v).toLowerCase().replace(/\s+/g, " ").trim();
const LABELS = {
  account: /^(?:(?:savings |current )?account|a\/c|acct)\s*(?:no|number|num|#)\.?\s*:?$/,
  card: /^(?:credit\s*)?card\s*(?:no|number|num|#)\.?\s*:?$/,
  period: /^(?:statement\s+)?period\s*:?$/,
  from: /^(?:statement\s+|period\s+)?from(?:\s+date)?\s*:?$/,
  to: /^(?:statement\s+|period\s+)?to(?:\s+date)?\s*:?$/,
  statementDate: /^statement\s+date\s*:?$/,
  ifsc: /^ifs(?:c)?(?:\s*code)?\s*:?$/,
  customer: /^(?:(?:customer|cust)\s*(?:id|no|number|num|#)|cif(?:\s*(?:id|no|number|num|#))?)\.?\s*:?$/,
};

/** A cell that is a label with its value after a colon in the same cell: "Account No: 1234". */
function splitLabelled(cell) {
  const m = /^([^:]{2,40}):\s*(.+)$/.exec(String(cell == null ? "" : cell).trim());
  return m ? [norm(m[1]), m[2].trim()] : null;
}

/** Every (label, value) pair in a row: a label cell and the next non-empty cell, or "Label: value" in one cell. */
function pairsOfRow(row) {
  const out = [];
  const cells = row || [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c == null || String(c).trim() === "") continue;
    const inCell = splitLabelled(c);
    if (inCell) { out.push(inCell); continue; }
    const label = norm(c);
    for (let j = i + 1; j < cells.length; j++) {
      if (cells[j] != null && String(cells[j]).trim() !== "") { out.push([label, String(cells[j]).trim()]); break; }
    }
  }
  return out;
}

/**
 * What a spreadsheet statement prints about itself above its column headings: its account
 * or card number, its period, its statement date. Only a labelled value is taken, and a
 * value that is not clearly a date or number is left out; nothing is guessed. Anything
 * missing is simply absent, and the statement is then judged by its rows as it is today.
 *
 * @param rowsAbove  the rows before the heading row, as cells
 * @param dataRows   the data rows (a card file may carry its number in a column; see below)
 * @param headers    the heading row's cells
 * @param parseDate  the app's date reader: text to YYYY-MM-DD, or anything else when it cannot
 * @returns { accountNumber?, cardNumber?, ifsc?, customerId?, periodStart?, periodEnd?, statementDate? } as found
 */
export function readSheetHeader({ rowsAbove, dataRows, headers, parseDate }) {
  const out = {};
  const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
  const date = (v) => { const d = parseDate ? parseDate(String(v)) : null; return isDay(d) ? d : null; };
  let from = null, to = null;
  for (const row of rowsAbove || []) {
    for (const [label, value] of pairsOfRow(row)) {
      if (LABELS.account.test(label) && !out.accountNumber) { const v = cleanIdentifier(value); if (v) out.accountNumber = v; }
      else if (LABELS.card.test(label) && !out.cardNumber) { const v = cleanIdentifier(value); if (v) out.cardNumber = v; }
      else if (LABELS.ifsc.test(label) && !out.ifsc) { const v = cleanIdentifierFor("ifsc", value); if (v) out.ifsc = v; }
      else if (LABELS.customer.test(label) && !out.customerId) { const v = cleanIdentifier(value); if (v) out.customerId = v; }
      else if (LABELS.statementDate.test(label) && !out.statementDate) { const d = date(value); if (d) out.statementDate = d; }
      else if (LABELS.period.test(label) && !out.periodStart) {
        const parts = String(value).split(/\s+(?:to|till|until)\s+|\s+[-–—]\s+/i);
        if (parts.length === 2) { const a = date(parts[0]), b = date(parts[1]); if (a && b && a <= b) { out.periodStart = a; out.periodEnd = b; } }
      }
      else if (LABELS.from.test(label) && !from) from = date(value);
      else if (LABELS.to.test(label) && !to) to = date(value);
    }
  }
  if (!out.periodStart && from && to && from <= to) { out.periodStart = from; out.periodEnd = to; }

  // A card file may carry its number in a column, repeated on every row ("Credit Card No", "XXXX 1234").
  // Taken only when every row shows the same number, so a column of different numbers is not one.
  if (!out.cardNumber && !out.accountNumber && Array.isArray(headers) && Array.isArray(dataRows)) {
    const kind = headers.map((h) => norm(h)).map((h) => (LABELS.card.test(h) ? "card" : LABELS.account.test(h) ? "account" : null));
    const col = kind.findIndex(Boolean);
    if (col >= 0) {
      const values = new Set(dataRows.map((r) => cleanIdentifier(r && r[col] != null ? String(r[col]) : "")).filter(Boolean));
      if (values.size === 1) out[kind[col] === "card" ? "cardNumber" : "accountNumber"] = [...values][0];
    }
  }
  return out;
}
