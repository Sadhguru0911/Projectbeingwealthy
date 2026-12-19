#!/usr/bin/env python3
"""V5.3e (backlog 571): the row-level Necessary / Lifestyle review workbook. Usage: python3 tools/necessityReviewRowsXlsx.py data.json out.xlsx"""
import json, sys
from collections import Counter
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
d = json.load(open(sys.argv[1])); rows = d["rows"]
F = lambda **k: Font(**{"name": "Arial", "size": 10, **k})
head = PatternFill("solid", fgColor="1F3A5F"); ans = PatternFill("solid", fgColor="FFF2CC")
lib = PatternFill("solid", fgColor="E2F0D9"); gss = PatternFill("solid", fgColor="FCE4D6"); non = PatternFill("solid", fgColor="E7E6E6")
thin = Side(style="thin", color="CCCCCC"); box = Border(left=thin, right=thin, top=thin, bottom=thin)
src = lambda r: ("guess" if r["proposed"]["guess"] else "library" if r["proposed"]["necessity"] else "none")
cnt = Counter((src(r), r["proposed"]["necessity"]) for r in rows)
wb = Workbook(); rm = wb.active; rm.title = "Read me"
lines = [
 ("Expenses: current labels, proposed Necessary / Lifestyle, and your answer (one line per expense row)", True),
 (f"Book as of {d['asOf']}. {len(rows)} Expense rows, grouped by payee, biggest payee first, then by date. Income, Investment and Transfers are not here.", False), ("", False),
 ("What to do", True),
 ("1. Read the green, orange and grey 'Proposed Necessary / Lifestyle' cell on each row. 2. In the yellow 'YOUR answer' column, pick Necessary or Lifestyle only where you disagree, or where there is no proposal. 3. Send the file back.", False),
 ("A blank answer means: green (from the library or a library group) is accepted; orange (my guess) and grey (nothing) are left with no Necessary / Lifestyle until you answer.", False), ("", False),
 ("Colour of the proposed cell", True),
 (f"Green = from the library entry for this payee (High, Medium or Low confidence shown in 'Proposed by') or the library's group default: {sum(v for (s, n), v in cnt.items() if s == 'library')} rows.", False),
 (f"Orange = my guess, from the merchant group you made (for example Rent, School Fees, Eating Out, Shopping) or from the name. These are not the library and may be wrong: {sum(v for (s, n), v in cnt.items() if s == 'guess')} rows.", False),
 (f"Grey = no proposal: {cnt[('none', '')]} rows.", False), ("", False),
 ("Meaning", True),
 ("Necessary = a cost you would keep paying if money got tight (rent, school, groceries for the household, insurance, utilities, medicine). Lifestyle = a cost you chose and could drop.", False),
 ("How often, Repeats every and Control are shown for information: 'Now' is what your rows store; 'Proposed' is what the new analysis reads. You do not answer those here.", False),
 ("Nothing in your book changes until you send the file back and I apply it to a backup, with a before and after count.", False),
]
for i, (t, b) in enumerate(lines, 1):
    c = rm.cell(i, 1, t); c.font = F(bold=b, size=12 if i == 1 else 10); c.alignment = Alignment(wrap_text=True, vertical="top")
rm.column_dimensions["A"].width = 135
cols = [("Row ID", 12), ("Date", 11), ("Payee", 30), ("Description", 46), ("Amount Rs", 11), ("Rows for this payee", 8), ("Account", 14),
 ("Your merchant group", 18), ("Rule group", 14), ("Old tag (Household / Personal)", 12),
 ("Now: How often", 11), ("Now: Repeats every", 11), ("Now: Control", 11),
 ("Proposed Necessary / Lifestyle", 14), ("Proposed by", 34),
 ("Proposed: How often", 11), ("Proposed: Repeats every", 11), ("Proposed: Control", 11), ("YOUR answer", 14), ("Your note", 26)]
ws = wb.create_sheet("Expenses")
for j, (h, w) in enumerate(cols, 1):
    c = ws.cell(1, j, h); c.font = F(bold=True, color="FFFFFF" if j != 19 else "000000"); c.fill = ans if j == 19 else head
    c.alignment = Alignment(wrap_text=True, vertical="center"); ws.column_dimensions[c.column_letter].width = w
ws.row_dimensions[1].height = 44
for i, r in enumerate(rows, 2):
    n, p = r["now"], r["proposed"]
    by = (p["source"] + (f" ({p['library']}, {p['confidence'] or 'no confidence'})" if p["library"] else "")) if p["necessity"] else ""
    v = [r["id"], r["date"], r["payee"], r["description"], r["amount"], r["payeeRows"], r["account"], r["mgroup"], r["group"], r["tag"],
         n["howOften"], n["repeats"], n["control"], p["necessity"], by, p["howOften"], p["repeats"], p["control"], None, None]
    for j, x in enumerate(v, 1):
        c = ws.cell(i, j, x); c.font = F(); c.border = box; c.alignment = Alignment(wrap_text=j in (4, 15, 20), vertical="top")
        if j == 5: c.number_format = "#,##0"
    fill = gss if src(r) == "guess" else lib if src(r) == "library" else non
    ws.cell(i, 14).fill = fill; ws.cell(i, 15).fill = fill; ws.cell(i, 19).fill = ans
ws.freeze_panes = "D2"; ws.auto_filter.ref = f"A1:T{len(rows) + 1}"
dv = DataValidation(type="list", formula1='"Necessary,Lifestyle"', allow_blank=True); ws.add_data_validation(dv); dv.add(f"S2:S{len(rows) + 1}")
wb.save(sys.argv[2]); print(len(rows), "rows;", dict(cnt))
