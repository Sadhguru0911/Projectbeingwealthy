#!/usr/bin/env python3
"""V5.3e (backlog 571): the migration review workbook from tools/migrationReviewData.mjs output. Usage: python3 tools/migrationReviewXlsx.py data.json out.xlsx"""
import json, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
d = json.load(open(sys.argv[1])); piles = d["piles"]
F = lambda **k: Font(**{"name": "Arial", "size": 10, **k})
head = PatternFill("solid", fgColor="1F3A5F"); ans = PatternFill("solid", fgColor="FFF2CC"); grey = PatternFill("solid", fgColor="EEEEEE")
thin = Side(style="thin", color="CCCCCC"); box = Border(left=thin, right=thin, top=thin, bottom=thin)
wb = Workbook()
rm = wb.active; rm.title = "Read me"
lines = [
 ("Migration review: Necessary / Lifestyle and How often, one row per payee", True),
 ("Book as of " + d["asOf"] + ". Expense rows only (Income, Investment and Transfers are not touched). A payee is a pile: a merchant group, a linked account, a rule or a merchant, the same piles the commitment analysis uses.", False),
 ("", False),
 ("Columns", True),
 ("Stored now: what your rows hold today. Proposed: what the new logic would show (library entry, library group, the dates, the Rs 100 minimum). Why it needs you: the reasons the payee is on this sheet.", False),
 ("Your answer columns (yellow): fill only what you want to set. Blank means: accept the proposed value where there is one, otherwise leave the payee as it is.", False),
 ("Necessary / Lifestyle: Necessary = a cost you would keep paying if money got tight (rent, school, groceries, insurance, utilities). Lifestyle = a cost you chose and could drop.", False),
 ("How often: Recurring (a bill that repeats, give Repeats every) or Irregular (varies, no schedule) or One-Time. Repeats every: Monthly, Quarterly, Semi-Annual, Annual.", False),
 ("Control follows from the two: Necessary and Recurring = Committed, anything else = Flexible. You do not set it.", False),
 ("", False),
 ("Sheets", True),
 ("Review: payees that need you, biggest rupees first. No change needed: payees where the proposal matches what is stored and a library entry or group gave a Necessary / Lifestyle.", False),
 ("Nothing in your book changes until you send the file back and I apply it to a backup, with a before and after count. This file is read-only output.", False),
]
for i, (t, b) in enumerate(lines, 1):
    c = rm.cell(i, 1, t); c.font = F(bold=b, size=12 if i == 1 else 10); c.alignment = Alignment(wrap_text=True, vertical="top")
rm.column_dimensions["A"].width = 130
cols = [("Payee", 30), ("Merchants in the pile", 34), ("Rows", 6), ("Total Rs", 11), ("First", 11), ("Last", 11), ("Library entry", 24),
 ("Stored: Group", 16), ("Stored: How often", 12), ("Stored: Repeats every", 12), ("Stored: Control", 11),
 ("Proposed: Necessary / Lifestyle", 14), ("Source", 13), ("Proposed: How often", 12), ("Proposed: Repeats every", 12), ("Proposed: Control", 11),
 ("Why it needs you", 44), ("YOUR Necessary / Lifestyle", 15), ("YOUR How often", 13), ("YOUR Repeats every", 13), ("Your note", 28)]
def sheet(name, rows, answers):
    ws = wb.create_sheet(name)
    for j, (h, w) in enumerate(cols, 1):
        c = ws.cell(1, j, h); c.font = F(bold=True, color="FFFFFF"); c.fill = ans if (answers and j >= 18) else head
        if answers and j >= 18: c.font = F(bold=True)
        c.alignment = Alignment(wrap_text=True, vertical="center"); ws.column_dimensions[c.column_letter].width = w
    ws.row_dimensions[1].height = 42
    for i, p in enumerate(rows, 2):
        s, q = p["stored"], p["proposed"]
        v = [p["payee"], p["members"], p["rows"], p["rupees"], p["first"], p["last"], p["library"], s["group"], s["howOften"], s["repeats"], s["control"],
             q["necessity"], p["necessitySource"] if q["necessity"] else "", q["howOften"], q["repeats"], q["control"], "; ".join(p["reasons"]), None, None, None, None]
        for j, x in enumerate(v, 1):
            c = ws.cell(i, j, x); c.font = F(); c.border = box; c.alignment = Alignment(wrap_text=j in (1, 2, 17, 21), vertical="top")
            if j == 4: c.number_format = "#,##0"
            if answers and j >= 18: c.fill = ans
    ws.freeze_panes = "B2"; ws.auto_filter.ref = ws.dimensions
    if answers and rows:
        n = len(rows) + 1
        for col, opts in (("R", '"Necessary,Lifestyle"'), ("S", '"Recurring,Irregular,One-Time"'), ("T", '"Monthly,Quarterly,Semi-Annual,Annual"')):
            dv = DataValidation(type="list", formula1=opts, allow_blank=True); ws.add_data_validation(dv); dv.add(f"{col}2:{col}{n}")
    return ws
need = [p for p in piles if p["reasons"]]; rest = [p for p in piles if not p["reasons"]]
sheet("Review", need, True); sheet("No change needed", rest, False)
wb.save(sys.argv[2])
print("review rows", len(need), "| no change", len(rest))
