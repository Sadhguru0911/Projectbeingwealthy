/**
 * V5.3b.2: a plain reader (no AI) for the text of a dividend credit (backlog 493, decided 13 Nov).
 *
 * A dividend arrives as a NACH credit, in one of two shapes:
 *   `6687496 NACH CR IW: 20260211MA00430000070 PRAJ FNL 2025 2026 HDFC04813000023611 560036003`  (payer and tag, then the bank code)
 *   `NACH-ECS-CR-PRAJ FNL 2025 2026-303323`                                                      (payer and tag between dashes)
 * The payer's name is followed, about half the time, by a tag the registrar printed: final or interim, and the year
 * (`FNL 2025 2026`, `FINALDIV 25 26`, `FDIV2025 26`, `INT DIV 26 27`, `1ST INT 26 27`, `FNLDIV202526`), and sometimes glued to
 * the name (`BLUESTARFNLDIV202526`, `TATAPOWERDIV10072026`, `GRINDWELLDIV280726`). This reads the tag and splits it from the name.
 *
 * `INT` in `INTDIV`, `INT DIV` or `1ST INT` is an INTERIM DIVIDEND, never interest (decided 13 Nov).
 * A date glued to DIV (`DIV070826`) is the payment date, not a year: no year is read.
 * Pure. It says what is printed; it never guesses a company's full name (that is the AI's `displayName`, a suggestion).
 *
 * @returns null when the text is not a NACH credit in one of these shapes, else
 *   { payer, kind: "final" | "interim" | "dividend" | null, year: "2025-26" | "2026" | null, tag, remark }
 *   `tag` is the printed text; `remark` is the readable form ("Final dividend 2025-26"), null when no tag is printed.
 */

const BANK_CODE = /(?:^|\s)(?:[A-Z]{4}\d{9,}|NACH\d{9,})(?=\s|$)/; // an IFSC with an account, or a NACH id: where the payer's text ends
const MARKER = "(?:FNLDIV|FINALDIV|FINAL\\s*DIV|FIN\\s*DIV|FL\\s*DIV|FDIV|INT\\s*DIV|INTDIV|FNL|FINAL|INT|DIV)";
const SPACED_TAG = new RegExp("(?:^|\\s)((?:\\d(?:ST|ND|RD)?\\s+)?" + MARKER + "(?=[\\d\\s]|$).*)$"); // the tag starts at a word
const GLUED_TAG = /(FNLDIV|FINALDIV|INTDIV|DIV)(?=\d)(\d.*)$/;                                             // the tag is glued to the name

const dayOk = (d, m) => d >= 1 && d <= 31 && m >= 1 && m <= 12;
const fy = (a, b) => (((a + 1) % 100) === (b % 100) ? `${a}-${String(b % 100).padStart(2, "0")}` : null);

/** The financial year or year printed in the digits of a tag, or null. A bare date is not a year. */
function yearOf(digits) {
  const d = digits.replace(/\s+/g, " ").trim();
  let m;
  if ((m = d.match(/^(20\d\d) ?(20\d\d)$/))) return fy(+m[1], +m[2]);
  if ((m = d.match(/^(20\d\d) (\d\d)$/))) return fy(+m[1], +m[2]);
  if ((m = d.match(/^(\d\d) (\d\d)$/))) return fy(2000 + +m[1], 2000 + +m[2]);
  if ((m = d.match(/^(20\d\d)(\d\d)$/))) return fy(+m[1], +m[2]);
  if ((m = d.match(/^(\d\d)(\d\d)$/)) && fy(2000 + +m[1], 2000 + +m[2])) return fy(2000 + +m[1], 2000 + +m[2]);
  if ((m = d.match(/^(20\d\d)$/))) return m[1]; // a lone year: 2026 is not 20 and 26
  return null; // 280726, 10072026 and the like are dates
}

export function dividendRead(description) {
  const s = String(description || "").replace(/\s+/g, " ").trim().toUpperCase();
  let span = null;
  let m = s.match(/NACH CR IW: \d{8}MA\d+ (.+)$/);
  if (m) { const rest = m[1], at = rest.search(BANK_CODE); span = (at < 0 ? rest : rest.slice(0, at)).trim(); }
  else if ((m = s.match(/^NACH-(?:ECS|10)-CR-(.+?)-\d+$/))) span = m[1].trim();
  if (!span) return null;

  let payer = span, tag = "";
  const spaced = span.match(SPACED_TAG), glued = span.match(GLUED_TAG);
  if (spaced) { tag = spaced[1].trim(); payer = span.slice(0, spaced.index).trim(); }
  else if (glued) { tag = glued[0]; payer = span.slice(0, glued.index).trim(); }
  if (!payer) { payer = span; tag = ""; } // the whole text looked like a tag: it was the name
  if (!tag) return { payer, kind: null, year: null, tag: "", remark: null };

  const kind = /FNL|FINAL|\bFIN\b|\bFL\b|FDIV/.test(tag) ? "final" : /INT/.test(tag) ? "interim" : "dividend";
  const digits = tag.replace(/^\d(?:ST|ND|RD)?\s+/, "").replace(/^[A-Z\s]+/, "");
  const year = yearOf(digits);
  const word = kind === "final" ? "Final dividend" : kind === "interim" ? "Interim dividend" : "Dividend";
  return { payer, kind, year, tag, remark: year ? `${word} ${year}` : word };
}
