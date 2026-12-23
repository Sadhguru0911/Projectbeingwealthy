/** Tests for V5.2.3 (backlog 414, 441): the account's printed number. Run: node src/intake/accountIdentity.test.cjs */
(async () => {
  const assert = require("assert");
  const A = await import("./accountIdentity.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  // a plain reader of the date formats the fixtures use, standing in for the app's own
  const parseDate = (s) => { const x = String(s).trim(); let m;
    if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x))) return x;
    if ((m = /^(\d{2})[\/-](\d{2})[\/-](\d{4})$/.exec(x))) return `${m[3]}-${m[2]}-${m[1]}`;
    return x; };

  await t("a number is cleaned, never repaired: trimmed and tidied, refused when it cannot be a number as printed", () => {
    assert.strictEqual(A.cleanIdentifier("  XXXX   1234 "), "XXXX 1234");
    assert.strictEqual(A.cleanIdentifier("50100123456789"), "50100123456789");
    assert.strictEqual(A.cleanIdentifier("xxxxxx5678"), "xxxxxx5678");
    assert.strictEqual(A.cleanIdentifier("4111-XXXX-XXXX-1111"), "4111-XXXX-XXXX-1111");
    for (const bad of ["", "   ", null, undefined, 1234567, "not available", "12", "a".repeat(41) + "1234", "1234; DROP TABLE", "<b>1234</b>"]) assert.strictEqual(A.cleanIdentifier(bad), null, String(bad));
  });

  await t("the last four digits, and whether two numbers are the same account's, masked or not", () => {
    assert.strictEqual(A.last4("XXXX 1234"), "1234");
    assert.strictEqual(A.last4("50100123456789"), "6789");
    assert.strictEqual(A.last4("XX12"), null);
    assert.strictEqual(A.sameIdentifier("50100123456789", "XXXXXXXXXX6789"), true);
    assert.strictEqual(A.sameIdentifier("XXXX 1234", "XXXX 1234"), true);
    assert.strictEqual(A.sameIdentifier("50100123456789", "XXXX 4321"), false);
    assert.strictEqual(A.sameIdentifier("50100123456789", "50100123456780"), false);
    assert.strictEqual(A.sameIdentifier("50100123456789", null), null, "a missing number tells nothing");
    assert.strictEqual(A.sameIdentifier("XX12", "XX12"), null, "too short to tell");
  });

  await t("which kind of number an account has follows its type; holdings and policies are for later steps", () => {
    assert.strictEqual(A.identifierKeyFor("bank"), "accountNumber");
    assert.strictEqual(A.identifierKeyFor("creditCard"), "cardNumber");
    assert.strictEqual(A.identifierKeyFor("debt"), "loanAccountNumber");
    assert.strictEqual(A.identifierKeyFor("demat"), null);
    assert.strictEqual(A.identifierKeyFor("insurance"), null);
  });

  await t("the masked form keeps the grouping and the last four, and hides the rest", () => {
    assert.strictEqual(A.maskForDisplay("50100123456789"), "••••••••••6789");
    assert.strictEqual(A.maskForDisplay("4111 2222 3333 4444"), "•••• •••• •••• 4444");
    assert.strictEqual(A.maskForDisplay("XXXX 1234"), "•••• 1234");
    assert.strictEqual(A.maskForDisplay("xxxxxx5678"), "••••••5678");
    assert.strictEqual(A.maskForDisplay("123"), "•••");
    assert.strictEqual(A.maskForDisplay(""), "");
    assert.strictEqual(A.maskForDisplay(null), "");
    assert.ok(!/\d{5}/.test(A.maskForDisplay("50100123456789")), "no run of five digits survives");
  });

  await t("a sheet's header block gives its account number, period and statement date, when they are labelled", () => {
    const rows = [
      ["HDFC Bank Statement", "", ""],
      ["Account No", "50100123456789", ""],
      ["Statement Period", "01/04/2026 to 30/04/2026", ""],
      ["Statement Date:", "30/04/2026"],
    ];
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: rows, parseDate }), { accountNumber: "50100123456789", periodStart: "2026-04-01", periodEnd: "2026-04-30", statementDate: "2026-04-30" });
  });

  await t("a label and its value may share a cell, and a period may be given as from and to", () => {
    const rows = [["A/C No: XXXXXX5678"], ["From", "2026-03-01", "To", "2026-03-31"]];
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: rows, parseDate }), { accountNumber: "XXXXXX5678", periodStart: "2026-03-01", periodEnd: "2026-03-31" });
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [["Period", "2026-03-01 - 2026-03-31"]], parseDate }), { periodStart: "2026-03-01", periodEnd: "2026-03-31" });
  });

  await t("nothing is guessed: an unlabelled number, a value that is not a date, or a backwards period is left out", () => {
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [["50100123456789"], ["Statement Date", "last month"], ["Period", "30/04/2026 to 01/04/2026"], ["Account No", "n/a"]], parseDate }), {});
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [], parseDate }), {});
    assert.deepStrictEqual(A.readSheetHeader({ parseDate }), {});
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [["Opening Balance", "1,000.00"], ["Closing Balance", "2,000.00"]], parseDate }), {});
  });

  await t("a card file that repeats its number in a column gives it, only when every row shows the same one", () => {
    const headers = ["Date", "Description", "Amount", "Credit Card No"];
    const same = [["2025-10-08", "X", "5", "XXXX 1234"], ["2025-10-13", "Y", "6", "XXXX 1234"]];
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [], headers, dataRows: same, parseDate }), { cardNumber: "XXXX 1234" });
    const mixed = [["2025-10-08", "X", "5", "XXXX 1234"], ["2025-10-13", "Y", "6", "XXXX 9999"]];
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [], headers, dataRows: mixed, parseDate }), {});
    const blanks = [["2025-10-08", "X", "5", ""], ["2025-10-13", "Y", "6", ""]];
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [], headers, dataRows: blanks, parseDate }), {});
  });

  await t("a number in the header block is preferred to one in a column, and a card label is a card number", () => {
    const out = A.readSheetHeader({ rowsAbove: [["Card Number", "4111 XXXX XXXX 1111"]], headers: ["Account No"], dataRows: [["50100123456789"]], parseDate });
    assert.deepStrictEqual(out, { cardNumber: "4111 XXXX XXXX 1111" });
  });

  /* ---- V5.2b: several kinds of number at once, filled only where absent ---- */
  await t("several kinds are cleaned each for its own kind, and what cannot be one is left out", () => {
    assert.deepStrictEqual(A.cleanFound({ dpId: " IN300095 ", clientId: "12345678", ifsc: "bad", policyNumber: null, pran: "110012345678" }), { dpId: "IN300095", clientId: "12345678", pran: "110012345678" });
    assert.deepStrictEqual(A.cleanFound({ ifsc: "sbin0000123" }), { ifsc: "SBIN0000123" });
    assert.deepStrictEqual(A.cleanFound(null), {});
  });

  await t("numbers read are added only where the account holds none, and a held number is never replaced", () => {
    const bare = { id: "a", type: "demat" };
    const one = A.withIdentifiers(bare, { dpId: "IN300095", clientId: "12345678" });
    assert.deepStrictEqual(one.identifiers, { dpId: "IN300095", clientId: "12345678" });
    assert.strictEqual(bare.identifiers, undefined, "the account given is not changed");
    const held = { id: "a", type: "demat", identifiers: { dpId: "IN111111" } };
    const two = A.withIdentifiers(held, { dpId: "IN300095", clientId: "12345678" });
    assert.deepStrictEqual(two.identifiers, { dpId: "IN111111", clientId: "12345678" });
    assert.strictEqual(A.withIdentifiers(held, { dpId: "IN300095" }), held, "nothing to add: the same object");
    assert.strictEqual(A.withIdentifiers(held, {}), held);
    assert.strictEqual(A.withIdentifiers(held, undefined), held);
  });

  await t("a policy number and a PRAN are kinds an account can hold, with names to show", () => {
    assert.strictEqual(A.IDENTIFIER_LABELS.policyNumber, "Policy number"); assert.strictEqual(A.IDENTIFIER_LABELS.pran, "PRAN");
    assert.deepStrictEqual(A.identifierKindsFor("mutualFund", { policyNumber: "ULIP0012345", pran: "110012345678" }), ["dpId", "clientId", "policyNumber", "pran"]);
    assert.deepStrictEqual(A.identifierKindsFor("mutualFund", {}), ["dpId", "clientId"]);
  });

  /* ---- V5.2b: IFSC and customer id in a spreadsheet's header block ---- */
  await t("a header block gives the IFSC and the customer id as printed, under their own labels", () => {
    const out = A.readSheetHeader({ rowsAbove: [["Account No", "50100123456789"], ["IFSC Code", "hdfc0001234"], ["Customer ID", "123456789"]], parseDate });
    assert.deepStrictEqual(out, { accountNumber: "50100123456789", ifsc: "HDFC0001234", customerId: "123456789" });
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [["IFSC: SBIN0000123"], ["CIF No: 7788990011"]], parseDate }), { ifsc: "SBIN0000123", customerId: "7788990011" });
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [["CIF", "7788990011"]], parseDate }), { customerId: "7788990011" });
  });

  await t("an IFSC of the wrong shape, a customer name, and an unlabelled value are left out", () => {
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [["IFSC", "not an ifsc"], ["Customer Name", "A B Sharma"], ["Customer", "123456789"], ["Customer ID", "n/a"]], parseDate }), {});
    assert.deepStrictEqual(A.readSheetHeader({ rowsAbove: [["HDFC0001234"]], parseDate }), {});
  });

  /* ---- V5.2a: which numbers an account can hold, what a typed one must look like, the check at import ---- */
  await t("the kinds offered follow the account type, and any other kind already held is listed after them", () => {
    assert.deepStrictEqual(A.identifierKindsFor("bank"), ["accountNumber", "ifsc", "customerId"]);
    assert.deepStrictEqual(A.identifierKindsFor("creditCard"), ["cardNumber", "customerId"]);
    assert.deepStrictEqual(A.identifierKindsFor("debt"), ["loanAccountNumber"]);
    assert.deepStrictEqual(A.identifierKindsFor("demat"), ["dpId", "clientId"]);
    assert.deepStrictEqual(A.identifierKindsFor("otherInvestment"), []);
    assert.deepStrictEqual(A.identifierKindsFor("bank", { accountNumber: "1", cardLast4: "1234" }), ["accountNumber", "ifsc", "customerId", "cardLast4"]);
    assert.deepStrictEqual(A.identifierKindsFor("bank", { notAKind: "x" }), ["accountNumber", "ifsc", "customerId"]);
    for (const k of ["accountNumber", "ifsc", "customerId", "cardNumber", "dpId", "clientId", "loanAccountNumber"]) assert.ok(A.IDENTIFIER_LABELS[k], k);
  });

  await t("a typed number is cleaned as a printed one is; an IFSC must have the standard shape and is kept in capitals", () => {
    assert.strictEqual(A.cleanIdentifierFor("accountNumber", " 50100 123456789 "), "50100 123456789");
    assert.strictEqual(A.cleanIdentifierFor("cardNumber", "4111-XXXX-XXXX-1111"), "4111-XXXX-XXXX-1111");
    assert.strictEqual(A.cleanIdentifierFor("accountNumber", "12"), null);
    assert.strictEqual(A.cleanIdentifierFor("ifsc", "hdfc0001234"), "HDFC0001234");
    assert.strictEqual(A.cleanIdentifierFor("ifsc", " HDFC 0001234 "), "HDFC0001234");
    for (const bad of ["HDFC1001234", "HDF0001234", "HDFC000123", "HDFC00012345", "", null]) assert.strictEqual(A.cleanIdentifierFor("ifsc", bad), null, String(bad));
  });

  await t("the check at import: differs, matches another account, or nothing to say", () => {
    const alpha = { id: "a", type: "bank", nickname: "Alpha", identifiers: { accountNumber: "50100123456789" } };
    const beta = { id: "b", type: "bank", nickname: "Beta", identifiers: { accountNumber: "XXXX4321" } };
    const bare = { id: "c", type: "bank", nickname: "Bare" };
    const card = { id: "d", type: "creditCard", nickname: "Card", identifiers: { cardNumber: "4111 XXXX XXXX 1111" } };
    const all = [alpha, beta, bare, card];
    assert.strictEqual(A.checkStatementAccount(all, alpha, "bank", "XXXXXXXXXX6789"), null, "the same account, shown masked");
    assert.strictEqual(A.checkStatementAccount(all, alpha, "bank", "50100123456789"), null);
    assert.strictEqual(A.checkStatementAccount(all, alpha, "bank", null), null, "a statement with no number says nothing");
    assert.strictEqual(A.checkStatementAccount(all, alpha, "bank", "XX12"), null, "too short to compare");
    assert.strictEqual(A.checkStatementAccount(all, bare, "bank", "50100000000001"), null, "nobody holds it: nothing to say");
    const d = A.checkStatementAccount(all, alpha, "bank", "XXXX 9999");
    assert.strictEqual(d.kind, "differs"); assert.strictEqual(d.held, "50100123456789"); assert.strictEqual(d.read, "XXXX 9999"); assert.strictEqual(d.elsewhere, undefined);
    assert.strictEqual(A.checkStatementAccount(all, alpha, "bank", "XXXX4321").elsewhere.id, "b", "a different number that another account holds");
    const e = A.checkStatementAccount(all, bare, "bank", "50100123456789");
    assert.strictEqual(e.kind, "elsewhere"); assert.strictEqual(e.account.id, "a");
    assert.strictEqual(A.checkStatementAccount(all, null, "bank", "50100123456789").kind, "elsewhere", "a new account taking an existing account's number");
    assert.strictEqual(A.checkStatementAccount(all, null, "bank", "4111 XXXX XXXX 1111"), null, "a card's number is not looked for among bank accounts");
    assert.strictEqual(A.checkStatementAccount(all, null, "demat", "50100123456789"), null, "a type with no kind of number is not checked");
  });

  await t("the question shows numbers masked, never whole", () => {
    const alpha = { id: "a", type: "bank", nickname: "Alpha", identifiers: { accountNumber: "50100123456789" } };
    const q = A.accountCheckQuestion(A.checkStatementAccount([alpha], alpha, "bank", "XXXX 9999"), "Alpha");
    assert.ok(q.includes("•••• 9999") && q.includes("••••••••••6789") && !q.includes("50100123456789"), q);
    const q2 = A.accountCheckQuestion(A.checkStatementAccount([alpha], null, "bank", "50100123456789"), "New one");
    assert.ok(q2.includes('matches your account "Alpha"') && !q2.includes("50100123456789"), q2);
    assert.strictEqual(A.accountCheckQuestion(null, "x"), "");
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
