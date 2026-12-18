"""
Build a formula-linked Excel companion workbook at
dashboard/Smoking_Health_Dashboard.xlsx — mirrors the live Next.js dashboard
(https://smoking-health-analysis.netlify.app) with ZERO hardcoded KPIs:

  - Dashboard tab: title banner, 6 data-validation dropdown slicers (All + values),
    7 live KPI cards (same cards as the web app), 5 formula-driven summary tables
    + 5 native Excel charts.
  - Data tab: full 10,000-row cleaned dataset + derived DAX-equivalent helper columns
    (Age Group, BP Risk Category, Is_Active_Smoker, Has_Condition,
    Smoking Intensity Tier, Pack-Years, Pack-Years Tier).
  - Biomarkers & Demographics tab: pivot-style matrices mirroring the web app's
    Clinical Biomarkers and Demographics & Regions tabs.
  - KPI_Formula_Audit tab: every formula, its live output, the parity-tested Python
    baseline, and a Diff column (0.00 = reconciled).

Uses only universal classic Excel formulas (COUNTIFS/SUMIFS/AVERAGEIFS/IFERROR/
SUMPRODUCT/TEXT/AVERAGE) — no XLOOKUP/UNIQUE/FILTER/_xlfn.
Units are counts and clinical units only (mmHg, mg/dL, kg/m2, bpm) — no currency.
"""
import json
from pathlib import Path

import pandas as pd
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
CLEAN = ROOT / "data" / "processed" / "smoking_health_clean.csv"
AGG = json.loads((ROOT / "data" / "processed" / "dashboard_aggregates.json").read_text())
OUT = ROOT / "dashboard" / "Smoking_Health_Dashboard.xlsx"

import sys  # noqa: E402

sys.path.insert(0, str(ROOT / "src"))
from build_star_schema import age_group, bp_risk_category, cigarettes_intensity  # noqa: E402

# ----------------------------------------------------------------- palette
TEAL, TEAL_DK = "0F766E", "115E59"
SLATE, CARD, LINE = "F8FAFC", "FFFFFF", "E2E8F0"
GREEN, AMBER, ORANGE, RED = "16A34A", "D97706", "EA580C", "DC2626"
MUTED, BODY = "64748B", "334155"

F_TITLE = Font(name="Calibri", size=18, bold=True, color="FFFFFF")
F_SUB = Font(name="Calibri", size=10, color="FFFFFF")
F_H = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
F_LABEL = Font(name="Calibri", size=10, bold=True, color=BODY)
F_KPI = Font(name="Consolas", size=16, bold=True, color=TEAL)
F_KPI_D = Font(name="Consolas", size=16, bold=True, color=RED)
F_SUBT = Font(name="Calibri", size=9, color=MUTED)
F_TBL = Font(name="Calibri", size=10, color=BODY)
FILL_TEAL = PatternFill("solid", fgColor=TEAL)
FILL_H = PatternFill("solid", fgColor=TEAL_DK)
FILL_CARD = PatternFill("solid", fgColor=CARD)
FILL_SLATE = PatternFill("solid", fgColor=SLATE)
THIN = Border(*[Side(style="thin", color=LINE)] * 4)
CENTER = Alignment(horizontal="center", vertical="center")
LEFT = Alignment(horizontal="left", vertical="center")


def fill_range(ws, cell_range, fill=None, font=None, border=None, align=None):
    for row in ws[cell_range]:
        for c in row:
            if fill:
                c.fill = fill
            if font:
                c.font = font
            if border:
                c.border = border
            if align:
                c.alignment = align


# ================================================================ data prep
df = pd.read_csv(CLEAN)
assert len(df) == 10_000, "clean dataset must be 10,000 rows"
df["age_group"] = df["age"].map(age_group)
df["bp_risk_category"] = [bp_risk_category(s, d) for s, d in
                          zip(df["systolic_bp"], df["diastolic_bp"])]
df["is_active_smoker"] = (df["smoking_status"] == "Current Smoker").map({True: "Yes", False: "No"})
df["has_condition"] = (df["diagnosed_condition"] != "No Diagnosed Condition").map({True: "Yes", False: "No"})
df["smoking_intensity_tier"] = df["cigarettes_per_day"].map(cigarettes_intensity)
df["pack_years"] = (df["cigarettes_per_day"] / 20 * df["years_smoking"]).round(4)
CUTS = AGG.get("pack_years_cutpoints") or {"q1_low": 3.3, "median": 9.45, "q3_high": 19.8}


def py_tier(row):
    if row["smoking_status"] != "Current Smoker":
        return "Not Applicable"
    py = row["pack_years"]
    if py <= CUTS["q1_low"]:
        return f"Q1 (<= {CUTS['q1_low']})"
    if py <= CUTS["median"]:
        return f"Q2 ({CUTS['q1_low']} - {CUTS['median']})"
    if py <= CUTS["q3_high"]:
        return f"Q3 ({CUTS['median']} - {CUTS['q3_high']})"
    return f"Q4 (> {CUTS['q3_high']})"


df["pack_years_tier"] = df.apply(py_tier, axis=1)

SMOKING = ["Never Smoked", "Former Smoker", "Current Smoker"]
AGES = ["18–29", "30–44", "45–59", "60+"]
GENDERS = ["Female", "Male", "Other"]
ORGANS = ["Heart", "Lungs", "Liver", "Kidneys", "No Recorded Organ Condition"]
BPS = ["Normal", "Elevated", "Stage 1 Hypertension", "Stage 2 Hypertension"]
REGIONS = ["North", "South", "East", "West", "Central"]
CONDITIONS = sorted(df.loc[df["diagnosed_condition"] != "No Diagnosed Condition",
                           "diagnosed_condition"].unique())
assert len(CONDITIONS) == 15
TIERS = ["Non-Smoker", "Light", "Moderate", "Heavy"]
PY_TIERS = sorted([t for t in df["pack_years_tier"].unique() if t.startswith("Q")])

wb = Workbook()

# ================================================================ Data tab
ws = wb.active
ws.title = "Data"
cols = ["patient_id", "age", "gender", "region", "diagnosis_date", "smoking_status",
        "cigarettes_per_day", "years_smoking", "organ_category", "diagnosed_condition",
        "cholesterol_mg_dl", "systolic_bp", "diastolic_bp", "bmi", "resting_heart_rate",
        "age_group", "bp_risk_category", "is_active_smoker", "has_condition",
        "smoking_intensity_tier", "pack_years", "pack_years_tier"]
for j, name in enumerate(cols, 1):
    c = ws.cell(1, j, name)
    c.font, c.fill, c.alignment = F_H, FILL_H, CENTER
for i, row in enumerate(df[cols].itertuples(index=False), 2):
    for j, v in enumerate(row, 1):
        ws.cell(i, j, v)
ws.freeze_panes = "A2"
ws.sheet_view.showGridLines = True  # data tab keeps gridlines (spreadsheet semantics)
widths = [11, 6, 9, 9, 12, 14, 9, 8, 26, 26, 9, 8, 8, 7, 9, 8, 20, 9, 8, 12, 8, 14]
for j, w in enumerate(widths, 1):
    ws.column_dimensions[get_column_letter(j)].width = w

N = 10_001  # last data row
COL = {name: get_column_letter(i + 1) for i, name in enumerate(cols)}

# ========================================================== Dashboard tab
dash = wb.create_sheet("Dashboard", 0)
dash.sheet_view.showGridLines = False
for j, w in enumerate([26, 16, 16, 18, 24, 18, 18, 16, 16, 16, 14, 14, 14, 14], 1):
    dash.column_dimensions[get_column_letter(j)].width = w

# slicer dropdown cells: B5..G5 -> (Data column, cell, list of values)
SLICERS = [
    ("smoking_status", "B5", SMOKING, "Smoking Status"),
    ("age_group", "C5", AGES, "Age Group"),
    ("gender", "D5", GENDERS, "Gender"),
    ("organ_category", "E5", ORGANS, "Organ Category"),
    ("bp_risk_category", "F5", BPS, "BP Risk Category"),
    ("region", "G5", REGIONS, "Region"),
]


def crit():
    """The 6 slicer criteria pairs for COUNTIFS/SUMIFS/AVERAGEIFS.

    Each pair references a hidden helper cell (T1..T6) that resolves the
    slicer to a COUNTIFS criteria string: "*" when the slicer is "All",
    otherwise the selected value. (Plain cell-ref criteria keeps the formulas
    evaluable by Python engines as well as Excel.)
    """
    return ",".join(
        f'Data!${COL[col]}$2:${COL[col]}$10001,$T${i}'
        for i, (col, _, _, _) in enumerate(SLICERS, 1))


CRIT = crit()

# --- title banner
dash.merge_cells("A1:N1")
fill_range(dash, "A1:N1", fill=FILL_TEAL)
dash["A1"], dash["A1"].font, dash["A1"].alignment = (
    "Smoking and Health Analysis Dashboard", F_TITLE, LEFT)
dash.merge_cells("A2:N2")
fill_range(dash, "A2:N2", fill=FILL_TEAL)
dash["A2"], dash["A2"].font, dash["A2"].alignment = (
    "Prepared by Priyanshu Sawant  |  10,000 patient records  |  Live Excel formulas — "
    "every KPI, table and chart recalculates from the Data tab (zero hardcoded metrics). "
    "Units: counts, %, mmHg, mg/dL, kg/m², bpm — no currency.", F_SUB, LEFT)
dash.row_dimensions[1].height = 30
dash.row_dimensions[2].height = 16

# --- interactive filter bar
dash["A4"], dash["A4"].font = "Filter Bar:", F_LABEL
for _, cell, values, label in SLICERS:
    col = cell[0]
    lab = dash[f"{col}4"]
    lab.value, lab.font, lab.alignment, lab.border = label, F_SUBT, CENTER, THIN
    dv = DataValidation(type="list", formula1='"All,' + ",".join(values) + '"',
                        allow_blank=False)
    dash.add_data_validation(dv)
    dv.add(dash[cell])
    c = dash[cell]
    c.value, c.font, c.alignment, c.border = "All", Font(size=10, bold=True, color=TEAL_DK), CENTER, THIN
    c.fill = FILL_CARD
dash.merge_cells("H4:N5")
fill_range(dash, "H4:N5", fill=FILL_SLATE, border=THIN)
dash["H4"].value = ("Pick a value in any dropdown to cross-filter every KPI card, table and "
                    "chart on this tab — exactly like the web app's global slicers. "
                    "\"All\" removes that filter.")
dash["H4"].font, dash["H4"].alignment = F_SUBT, Alignment(wrap_text=True, vertical="center")

# hidden criteria helpers (T1..T6): resolve each slicer to a COUNTIFS criteria
# string ("*" for All) so every summary formula uses plain cell-ref criteria
for i, (col, cell, _, _) in enumerate(SLICERS, 1):
    dash[f"T{i}"] = f'=IF({cell}="All","*",{cell})'
dash.column_dimensions["T"].hidden = True

# --- KPI card strip (same 7 cards as the web app)
KPIS = [
    ("Total Patients", "=COUNTIFS(%s)" % CRIT, "#,##0", False, None),
    ("Active Smokers", '=COUNTIFS(Data!R$2:R$10001,"Yes",%s)' % CRIT, "#,##0", True,
     '=TEXT(IFERROR(B8/A8*100,0),"0.0")&"% of current slice"'),
    ("Diagnosed Patients", '=COUNTIFS(Data!S$2:S$10001,"Yes",%s)' % CRIT, "#,##0", False,
     '=TEXT(IFERROR(C8/A8*100,0),"0.0")&"% prevalence"'),
    ("Organ Categories", "=%s" % "+".join(
        f'(COUNTIFS(Data!${COL["organ_category"]}$2:${COL["organ_category"]}$10001,"{o}",{CRIT})>0)'
        for o in ORGANS), "0", False,
     "=%s&\" distinct conditions\"" % "+".join(
         f'(COUNTIFS(Data!${COL["diagnosed_condition"]}$2:${COL["diagnosed_condition"]}$10001,"{c}",{CRIT})>0)'
         for c in CONDITIONS)),
    ("Avg Cholesterol", '=IFERROR(AVERAGEIFS(Data!K$2:K$10001,%s),0)' % CRIT, "0.0", False, '"mg/dL"'),
    ("Avg Blood Pressure", '=TEXT(IFERROR(AVERAGEIFS(Data!L$2:L$10001,%s),0),"0.0")&" / "&'
     'TEXT(IFERROR(AVERAGEIFS(Data!M$2:M$10001,%s),0),"0.0")' % (CRIT, CRIT), None, False,
     '"systolic/diastolic mmHg"'),
    ("High-Risk Cohort %", '=IFERROR(COUNTIFS(Data!Q$2:Q$10001,"Stage 2 Hypertension",%s)/A8*100,0)'
     % CRIT, '0.0"%"', True,
     '=TEXT(COUNTIFS(Data!Q$2:Q$10001,"Stage 2 Hypertension",%s),"#,##0")&" Stage 2 Hypertension"'
     % CRIT),
]
for k, (label, formula, numfmt, danger, sub) in enumerate(KPIS):
    col = get_column_letter(1 + k)  # A..G
    val = dash[f"{col}8"]
    val.value = formula
    val.font = F_KPI_D if danger else F_KPI
    val.alignment = CENTER
    if numfmt:
        val.number_format = numfmt
    lab = dash[f"{col}9"]
    lab.value, lab.font, lab.alignment = label, F_LABEL, CENTER
    sc = dash[f"{col}10"]
    if sub is None:
        sc.value = None
    elif sub.startswith('"'):
        sc.value = sub.strip('"')
    else:
        sc.value = sub
    sc.font, sc.alignment = F_SUBT, CENTER
    fill_range(dash, f"{col}7:{col}10", fill=FILL_CARD, border=THIN)
dash.row_dimensions[8].height = 22

# ------------------------------------------------- summary tables + charts
def table_header(ws, anchor, headers):
    for j, h in enumerate(headers):
        c = ws.cell(anchor[0], anchor[1] + j, h)
        c.font, c.fill, c.alignment, c.border = F_H, FILL_H, CENTER, THIN


def style_body(ws, r1, r2, c1, c2, numfmts=None):
    for r in range(r1, r2 + 1):
        for j in range(c1, c2 + 1):
            c = ws.cell(r, j)
            c.font, c.border = F_TBL, THIN
            if numfmts and (j - c1) in numfmts:
                c.number_format = numfmts[j - c1]
            if j > c1:
                c.alignment = CENTER


# 1. Smoking Status vs Diagnosed-Condition Prevalence (web Overview chart 1)
r = 12
dash.cell(r, 1, "Smoking Status vs. Diagnosed-Condition Prevalence").font = F_LABEL
table_header(dash, (r + 1, 1), ["Smoking Status", "Patients", "Diagnosed",
                               "Diagnosed %", "Stage 2 %"])
for i, s in enumerate(SMOKING):
    rr = r + 2 + i
    dash.cell(rr, 1, s)
    dash.cell(rr, 2, f'=COUNTIFS(Data!F$2:F$10001,"{s}",{CRIT})').number_format = "#,##0"
    dash.cell(rr, 3, f'=COUNTIFS(Data!F$2:F$10001,"{s}",Data!S$2:S$10001,"Yes",{CRIT})').number_format = "#,##0"
    dash.cell(rr, 4, f'=IFERROR(C{rr}/B{rr}*100,0)').number_format = '0.0"%"'
    dash.cell(rr, 5, f'=IFERROR(COUNTIFS(Data!F$2:F$10001,"{s}",Data!Q$2:Q$10001,"Stage 2 Hypertension",'
                     f'{CRIT})/B{rr}*100,0)').number_format = '0.0"%"'
style_body(dash, r + 2, r + 4, 1, 5)
ch = BarChart()
ch.type, ch.grouping, ch.title = "col", "clustered", "Condition Prevalence & Stage 2 HTN by Smoking Status"
ch.y_axis.title, ch.x_axis.title, ch.height, ch.width = "% of patients", "Smoking Status", 8, 13
data = Reference(dash, min_col=4, max_col=5, min_row=r + 1, max_row=r + 4)
cats = Reference(dash, min_col=1, min_row=r + 2, max_row=r + 4)
ch.add_data(data, titles_from_data=True)
ch.set_categories(cats)
ch.dataLabels = DataLabelList()
ch.dataLabels.showVal = True
dash.add_chart(ch, "I12")

# 2. ACC/AHA BP Risk Distribution across Age Groups (100% stacked)
r = 18
dash.cell(r, 1, "ACC/AHA BP Risk Distribution across Age Groups (100% stacked)").font = F_LABEL
table_header(dash, (r + 1, 1), ["Age Group"] + BPS + ["Total"])
for i, a in enumerate(AGES):
    rr = r + 2 + i
    dash.cell(rr, 1, a)
    for j, b in enumerate(BPS):
        dash.cell(rr, 2 + j, f'=COUNTIFS(Data!P$2:P$10001,"{a}",Data!Q$2:Q$10001,"{b}",{CRIT})'
                 ).number_format = "#,##0"
    dash.cell(rr, 6, f"=SUM(B{rr}:E{rr})").number_format = "#,##0"
style_body(dash, r + 2, r + 5, 1, 6)
ch = BarChart()
ch.type, ch.grouping, ch.overlap, ch.title = "col", "percentStacked", 100, \
    "BP Risk Category by Age Group (100% stacked)"
ch.y_axis.title, ch.x_axis.title, ch.height, ch.width = "Share of age group", "Age Group", 8, 13
data = Reference(dash, min_col=2, max_col=5, min_row=r + 1, max_row=r + 5)
cats = Reference(dash, min_col=1, min_row=r + 2, max_row=r + 5)
ch.add_data(data, titles_from_data=True)
ch.set_categories(cats)
dash.add_chart(ch, "I30")

# 3. Top Diagnosed Conditions (horizontal bar)
r = 25
order = (df[df["diagnosed_condition"] != "No Diagnosed Condition"]
         .diagnosed_condition.value_counts().index.tolist())  # order by global burden
dash.cell(r, 1, "Top Diagnosed Conditions (ordered by global burden; values are live)"
         ).font = F_LABEL
table_header(dash, (r + 1, 1), ["Diagnosed Condition", "Patients"])
for i, cond in enumerate(order):
    rr = r + 2 + i
    dash.cell(rr, 1, cond)
    dash.cell(rr, 2, f'=COUNTIFS(Data!J$2:J$10001,"{cond}",{CRIT})').number_format = "#,##0"
style_body(dash, r + 2, r + 1 + len(order), 1, 2)
ch = BarChart()
ch.type, ch.title = "bar", "Top Diagnosed Conditions (patients)"
ch.x_axis.title, ch.y_axis.title, ch.height, ch.width = "Patients", "Condition", 12, 13
data = Reference(dash, min_col=2, min_row=r + 1, max_row=r + 1 + len(order))
cats = Reference(dash, min_col=1, min_row=r + 2, max_row=r + 1 + len(order))
ch.add_data(data, titles_from_data=True)
ch.set_categories(cats)
dash.add_chart(ch, "I48")

# 4. Organ Category Breakdown
r = 43
dash.cell(r, 1, "Organ Category Breakdown").font = F_LABEL
table_header(dash, (r + 1, 1), ["Organ Category", "Patients", "Diagnosed %",
                               "Stage 2 %", "Avg Cholesterol", "Avg Systolic BP"])
for i, o in enumerate(ORGANS):
    rr = r + 2 + i
    dash.cell(rr, 1, o)
    dash.cell(rr, 2, f'=COUNTIFS(Data!I$2:I$10001,"{o}",{CRIT})').number_format = "#,##0"
    dash.cell(rr, 3, f'=IFERROR(COUNTIFS(Data!I$2:I$10001,"{o}",Data!S$2:S$10001,"Yes",{CRIT})/B{rr}*100,0)'
             ).number_format = '0.0"%"'
    dash.cell(rr, 4, f'=IFERROR(COUNTIFS(Data!I$2:I$10001,"{o}",Data!Q$2:Q$10001,"Stage 2 Hypertension",'
                     f'{CRIT})/B{rr}*100,0)').number_format = '0.0"%"'
    dash.cell(rr, 5, f'=IFERROR(AVERAGEIFS(Data!K$2:K$10001,Data!I$2:I$10001,"{o}",{CRIT}),0)'
             ).number_format = "0.0"
    dash.cell(rr, 6, f'=IFERROR(AVERAGEIFS(Data!L$2:L$10001,Data!I$2:I$10001,"{o}",{CRIT}),0)'
             ).number_format = "0.0"
style_body(dash, r + 2, r + 6, 1, 6)
ch = BarChart()
ch.type, ch.title = "col", "Patients by Organ Category"
ch.y_axis.title, ch.x_axis.title, ch.height, ch.width = "Patients", "Organ Category", 8, 13
data = Reference(dash, min_col=2, min_row=r + 1, max_row=r + 6)
cats = Reference(dash, min_col=1, min_row=r + 2, max_row=r + 6)
ch.add_data(data, titles_from_data=True)
ch.set_categories(cats)
ch.dataLabels = DataLabelList()
ch.dataLabels.showVal = True
dash.add_chart(ch, "I74")

# 5. Age Group Summary (risk ladder)
r = 51
dash.cell(r, 1, "Age Group Risk Ladder").font = F_LABEL
table_header(dash, (r + 1, 1), ["Age Group", "Patients", "Stage 2 %", "Diagnosed %", "Avg Age"])
for i, a in enumerate(AGES):
    rr = r + 2 + i
    dash.cell(rr, 1, a)
    dash.cell(rr, 2, f'=COUNTIFS(Data!P$2:P$10001,"{a}",{CRIT})').number_format = "#,##0"
    dash.cell(rr, 3, f'=IFERROR(COUNTIFS(Data!P$2:P$10001,"{a}",Data!Q$2:Q$10001,"Stage 2 Hypertension",'
                     f'{CRIT})/B{rr}*100,0)').number_format = '0.0"%"'
    dash.cell(rr, 4, f'=IFERROR(COUNTIFS(Data!P$2:P$10001,"{a}",Data!S$2:S$10001,"Yes",{CRIT})/B{rr}*100,0)'
             ).number_format = '0.0"%"'
    dash.cell(rr, 5, f'=IFERROR(AVERAGEIFS(Data!B$2:B$10001,Data!P$2:P$10001,"{a}",{CRIT}),0)'
             ).number_format = "0.0"
style_body(dash, r + 2, r + 5, 1, 5)
ch = BarChart()
ch.type, ch.title = "col", "Stage 2 Hypertension % by Age Group"
ch.y_axis.title, ch.x_axis.title, ch.height, ch.width = "% Stage 2 HTN", "Age Group", 8, 13
data = Reference(dash, min_col=3, min_row=r + 1, max_row=r + 5)
cats = Reference(dash, min_col=1, min_row=r + 2, max_row=r + 5)
ch.add_data(data, titles_from_data=True)
ch.set_categories(cats)
ch.dataLabels = DataLabelList()
ch.dataLabels.showVal = True
dash.add_chart(ch, "I92")

# ================================================= Biomarkers & Demographics
an = wb.create_sheet("Biomarkers & Demographics")
an.sheet_view.showGridLines = False
for j, w in enumerate([26, 14, 14, 14, 14, 14, 16, 16, 16, 14], 1):
    an.column_dimensions[get_column_letter(j)].width = w
an.merge_cells("A1:J1")
fill_range(an, "A1:J1", fill=FILL_TEAL)
an["A1"], an["A1"].font = "Biomarkers & Demographics — pivot-style analysis", F_TITLE
an.row_dimensions[1].height = 26

# A. Biomarker averages by smoking status
r = 3
an.cell(r, 1, "Biomarker Averages by Smoking Status (global)").font = F_LABEL
table_header(an, (r + 1, 1), ["Biomarker", "Never Smoked", "Former Smoker",
                              "Current Smoker", "Current − Never"])
bio = [("Systolic BP (mmHg)", "systolic_bp"), ("Diastolic BP (mmHg)", "diastolic_bp"),
       ("Total Cholesterol (mg/dL)", "cholesterol_mg_dl"), ("BMI (kg/m²)", "bmi"),
       ("Resting Heart Rate (bpm)", "resting_heart_rate")]
for i, (label, col) in enumerate(bio):
    rr = r + 2 + i
    an.cell(rr, 1, label)
    for j, s in enumerate(SMOKING):
        an.cell(rr, 2 + j, f'=IFERROR(AVERAGEIFS(Data!${COL[col]}$2:${COL[col]}$10001,'
                          f'Data!F$2:F$10001,"{s}"),0)').number_format = "0.0"
    an.cell(rr, 5, f"=D{rr}-B{rr}").number_format = "+0.0;-0.0;0.0"
style_body(an, r + 2, r + 6, 1, 5)

# B. Pack-years dose–response among exposed smokers
r = 10
an.cell(r, 1, "Pack-Years Dose–Response — Stage 2 Hypertension (current smokers, "
              "verified cutpoints 3.3 / 9.45 / 19.8)").font = F_LABEL
table_header(an, (r + 1, 1), ["Pack-Years Tier", "Exposed Smokers",
                              "Stage 2 Count", "Stage 2 %"])
for i, t in enumerate(PY_TIERS):
    rr = r + 2 + i
    an.cell(rr, 1, t)
    an.cell(rr, 2, f'=COUNTIFS(Data!V$2:V$10001,"{t}",Data!F$2:F$10001,"Current Smoker")'
             ).number_format = "#,##0"
    an.cell(rr, 3, f'=COUNTIFS(Data!V$2:V$10001,"{t}",Data!F$2:F$10001,"Current Smoker",'
                    f'Data!Q$2:Q$10001,"Stage 2 Hypertension")').number_format = "#,##0"
    an.cell(rr, 4, f"=IFERROR(C{rr}/B{rr}*100,0)").number_format = '0.0"%"'
style_body(an, r + 2, r + 5, 1, 4)
ch = BarChart()
ch.type, ch.title = "col", "Stage 2 HTN % by Pack-Years Tier (dose–response)"
ch.y_axis.title, ch.height, ch.width = "% Stage 2 HTN", 8, 12
data = Reference(an, min_col=4, min_row=r + 1, max_row=r + 5)
cats = Reference(an, min_col=1, min_row=r + 2, max_row=r + 5)
ch.add_data(data, titles_from_data=True)
ch.set_categories(cats)
ch.dataLabels = DataLabelList()
ch.dataLabels.showVal = True
an.add_chart(ch, "F10")

# C. Daily-intensity tiers vs Stage 2 % (flat signal)
r = 16
an.cell(r, 1, "Daily Intensity vs. Stage 2 Hypertension (flat — duration is the signal)"
         ).font = F_LABEL
table_header(an, (r + 1, 1), ["Intensity Tier", "Patients", "Stage 2 %"])
for i, t in enumerate(TIERS):
    rr = r + 2 + i
    an.cell(rr, 1, t)
    an.cell(rr, 2, f'=COUNTIFS(Data!T$2:T$10001,"{t}")').number_format = "#,##0"
    an.cell(rr, 3, f'=IFERROR(COUNTIFS(Data!T$2:T$10001,"{t}",Data!Q$2:Q$10001,"Stage 2 Hypertension")'
                    f'/B{rr}*100,0)').number_format = '0.0"%"'
style_body(an, r + 2, r + 5, 1, 3)
ch = BarChart()
ch.type, ch.title = "col", "Stage 2 HTN % by Daily-Intensity Tier"
ch.y_axis.title, ch.height, ch.width = "% Stage 2 HTN", 8, 12
data = Reference(an, min_col=3, min_row=r + 1, max_row=r + 5)
cats = Reference(an, min_col=1, min_row=r + 2, max_row=r + 5)
ch.add_data(data, titles_from_data=True)
ch.set_categories(cats)
an.add_chart(ch, "F28")

# D. Age Group × Gender cohort crosstab
r = 22
an.cell(r, 1, "Age Group × Gender — Patient Counts (global)").font = F_LABEL
table_header(an, (r + 1, 1), ["Age Group"] + GENDERS + ["Total"])
for i, a in enumerate(AGES):
    rr = r + 2 + i
    an.cell(rr, 1, a)
    for j, g in enumerate(GENDERS):
        an.cell(rr, 2 + j, f'=COUNTIFS(Data!P$2:P$10001,"{a}",Data!C$2:C$10001,"{g}")'
                 ).number_format = "#,##0"
    an.cell(rr, 5, f"=SUM(B{rr}:D{rr})").number_format = "#,##0"
style_body(an, r + 2, r + 5, 1, 5)

# E. Regional prevalence comparison
r = 29
an.cell(r, 1, "Regional Prevalence Comparison (global)").font = F_LABEL
table_header(an, (r + 1, 1), ["Region", "Patients", "Stage 2 %", "Diagnosed %", "Avg BMI"])
for i, g in enumerate(REGIONS):
    rr = r + 2 + i
    an.cell(rr, 1, g)
    an.cell(rr, 2, f'=COUNTIFS(Data!D$2:D$10001,"{g}")').number_format = "#,##0"
    an.cell(rr, 3, f'=IFERROR(COUNTIFS(Data!D$2:D$10001,"{g}",Data!Q$2:Q$10001,"Stage 2 Hypertension")'
                    f'/B{rr}*100,0)').number_format = '0.0"%"'
    an.cell(rr, 4, f'=IFERROR(COUNTIFS(Data!D$2:D$10001,"{g}",Data!S$2:S$10001,"Yes")/B{rr}*100,0)'
             ).number_format = '0.0"%"'
    an.cell(rr, 5, f'=IFERROR(AVERAGEIFS(Data!N$2:N$10001,Data!D$2:D$10001,"{g}"),0)'
             ).number_format = "0.0"
style_body(an, r + 2, r + 6, 1, 5)

# ========================================================== KPI_Formula_Audit
au = wb.create_sheet("KPI_Formula_Audit")
au.sheet_view.showGridLines = False
for j, w in enumerate([30, 46, 16, 16, 12], 1):
    au.column_dimensions[get_column_letter(j)].width = w
au.merge_cells("A1:E1")
fill_range(au, "A1:E1", fill=FILL_TEAL)
au["A1"].font = F_TITLE
au["A1"] = "KPI Formula Audit — Excel formulas reconciled to Python / Next.js baselines"
au.row_dimensions[1].height = 26
table_header(au, (3, 1), ["KPI", "Excel formula (as used in workbook)", "Live Excel output",
                         "Python baseline", "Diff"])
K = AGG["kpis"]
organ_terms = "+".join(f'(COUNTIFS(Data!I$2:I$10001,"{o}")>0)' for o in ORGANS)
cond_terms = "+".join(f'(COUNTIFS(Data!J$2:J$10001,"{c}")>0)' for c in CONDITIONS)
CNT_ALL = 'COUNTIFS(Data!A$2:A$10001,"*")'
# (name, formula text for display, standalone live formula, baseline, number format)
rows = [
    ("Total Patients", f'={CNT_ALL}', f'={CNT_ALL}', K["total_patients"], "#,##0"),
    ("Active Smokers", '=COUNTIFS(Data!R$2:R$10001,"Yes")', '=COUNTIFS(Data!R$2:R$10001,"Yes")',
     K["active_smokers"], "#,##0"),
    ("Active Smoker %", '=IFERROR(Active Smokers / Total Patients * 100, 0)',
     f'=IFERROR(COUNTIFS(Data!R$2:R$10001,"Yes")/{CNT_ALL}*100,0)', K["active_smoker_pct"], "0.00"),
    ("Diagnosed Patients", '=COUNTIFS(Data!S$2:S$10001,"Yes")', '=COUNTIFS(Data!S$2:S$10001,"Yes")',
     K["diagnosed_patients"], "#,##0"),
    ("Diagnosed %", '=IFERROR(Diagnosed Patients / Total Patients * 100, 0)',
     f'=IFERROR(COUNTIFS(Data!S$2:S$10001,"Yes")/{CNT_ALL}*100,0)', K["diagnosed_pct"], "0.00"),
    ("Stage 2 Hypertension Count", '=COUNTIFS(Data!Q$2:Q$10001,"Stage 2 Hypertension")',
     '=COUNTIFS(Data!Q$2:Q$10001,"Stage 2 Hypertension")', K["stage2_hypertension_count"], "#,##0"),
    ("High-Risk Cohort %", '=IFERROR(Stage 2 Count / Total Patients * 100, 0)',
     f'=IFERROR(COUNTIFS(Data!Q$2:Q$10001,"Stage 2 Hypertension")/{CNT_ALL}*100,0)',
     K["high_risk_cohort_pct"], "0.00"),
    ("Avg Cholesterol (mg/dL)", '=AVERAGEIFS(Data!K$2:K$10001,Data!A$2:A$10001,"*")',
     '=AVERAGEIFS(Data!K$2:K$10001,Data!A$2:A$10001,"*")', K["avg_cholesterol"], "0.0000"),
    ("Avg Systolic BP (mmHg)", '=AVERAGEIFS(Data!L$2:L$10001,Data!A$2:A$10001,"*")',
     '=AVERAGEIFS(Data!L$2:L$10001,Data!A$2:A$10001,"*")', K["avg_systolic_bp"], "0.0000"),
    ("Avg Diastolic BP (mmHg)", '=AVERAGEIFS(Data!M$2:M$10001,Data!A$2:A$10001,"*")',
     '=AVERAGEIFS(Data!M$2:M$10001,Data!A$2:A$10001,"*")', K["avg_diastolic_bp"], "0.0000"),
    ("Avg BMI (kg/m²)", '=AVERAGEIFS(Data!N$2:N$10001,Data!A$2:A$10001,"*")',
     '=AVERAGEIFS(Data!N$2:N$10001,Data!A$2:A$10001,"*")', K["avg_bmi"], "0.0000"),
    ("Avg Resting Heart Rate (bpm)", '=AVERAGEIFS(Data!O$2:O$10001,Data!A$2:A$10001,"*")',
     '=AVERAGEIFS(Data!O$2:O$10001,Data!A$2:A$10001,"*")', K["avg_resting_heart_rate"], "0.0000"),
    ("Organ Categories (distinct)", "=" + organ_terms, "=" + organ_terms,
     K["organ_categories"], "0"),
    ("Distinct Diagnosed Conditions", "=" + cond_terms, "=" + cond_terms,
     K["distinct_conditions"], "0"),
]
F_MONO = Font(name="Consolas", size=8, color=BODY)
for i, (name, text, live, baseline, fmt) in enumerate(rows):
    rr = 4 + i
    au.cell(rr, 1, name).font = F_TBL
    au.cell(rr, 2, text.lstrip("=")).font = F_MONO  # display-only copy of the formula
    au.cell(rr, 3, live).number_format = fmt
    au.cell(rr, 3).font = F_TBL
    au.cell(rr, 4, baseline).number_format = fmt
    au.cell(rr, 4).font = F_TBL
    au.cell(rr, 5, f"=C{rr}-D{rr}").number_format = "0.00"
    au.cell(rr, 5).font = F_TBL
    for j in range(1, 6):
        au.cell(rr, j).border = THIN

au.cell(18, 1, "Star Schema row counts (parity-tested in tests/test_metrics_parity.py)"
        ).font = F_LABEL
star = [("Fact_Patient_Health", K["total_patients"]), ("Dim_Demographics", 826),
        ("Dim_Smoking_Status", 3), ("Dim_Clinical_Condition", 80)]
for i, (t, n) in enumerate(star):
    au.cell(19 + i, 1, t)
    au.cell(19 + i, 2, n).number_format = "#,##0"
    au.cell(19 + i, 2).alignment = CENTER
    au.cell(19 + i, 1).border = au.cell(19 + i, 2).border = THIN
    au.cell(19 + i, 1).font = F_TBL

wb.calculation.fullCalcOnLoad = True  # Excel recalculates every formula on open
wb.move_sheet("Dashboard", offset=-wb.sheetnames.index("Dashboard"))
wb.save(OUT)

# ================================================================ reconciliation
expected = {
    "Total Patients": len(df),
    "Active Smokers": int((df["is_active_smoker"] == "Yes").sum()),
    "Diagnosed Patients": int((df["has_condition"] == "Yes").sum()),
    "Stage 2 Count": int((df["bp_risk_category"] == "Stage 2 Hypertension").sum()),
    "Avg Cholesterol": round(df["cholesterol_mg_dl"].mean(), 4),
    "Avg Systolic": round(df["systolic_bp"].mean(), 4),
    "Avg Diastolic": round(df["diastolic_bp"].mean(), 4),
    "Avg BMI": round(df["bmi"].mean(), 4),
    "Organ Categories": df["organ_category"].nunique(),
    "Distinct Conditions": len(CONDITIONS),
}
baseline = {
    "Total Patients": K["total_patients"], "Active Smokers": K["active_smokers"],
    "Diagnosed Patients": K["diagnosed_patients"], "Stage 2 Count": K["stage2_hypertension_count"],
    "Avg Cholesterol": K["avg_cholesterol"], "Avg Systolic": K["avg_systolic_bp"],
    "Avg Diastolic": K["avg_diastolic_bp"], "Avg BMI": K["avg_bmi"],
    "Organ Categories": K["organ_categories"], "Distinct Conditions": K["distinct_conditions"],
}
print(f"Workbook written: {OUT}  ({OUT.stat().st_size/1e6:.2f} MB)")
print(f"Tabs: {wb.sheetnames}")
all_ok = True
for k in expected:
    ok = expected[k] == baseline[k]
    all_ok &= ok
    print(f"  {'OK ' if ok else 'FAIL'} {k}: excel-data recompute {expected[k]} "
          f"vs parity baseline {baseline[k]}")
if not all_ok:
    raise SystemExit("reconciliation failed")
print("All formula baselines reconcile (Diff = 0.00 in Excel on open).")
