"""
Phase 1 — Export data/processed/dashboard_aggregates.json.

Deterministic aggregation from the star-schema tables. The Next.js dashboard
consumes ONLY this file for all KPI cards, chart series and slicer math —
no numbers are ever hardcoded in the UI.
"""
import json
from datetime import date
from pathlib import Path

import pandas as pd

sys_dir = Path(__file__).resolve().parent
import sys  # noqa: E402

sys.path.insert(0, str(sys_dir))
from audit_and_clean import ROOT  # noqa: E402
from build_star_schema import build_star_schema  # noqa: E402

PROCESSED = ROOT / "data" / "processed"
SENTINEL_CN = "No Diagnosed Condition"
SENTINEL_ORG = "No Recorded Organ Condition"

NUMERIC_MEASURES = ["cigarettes_per_day", "years_smoking", "cholesterol_mg_dl", "systolic_bp",
                    "diastolic_bp", "bmi", "resting_heart_rate"]
BREAKDOWN_KEYS = ["smoking_status", "age_group", "gender", "organ_category", "bp_risk_category",
                  "region", "diagnosed_condition"]


# The 4-decimal output format: sums/averages stored as float, counts as int
def r4(x):
    return round(float(x), 4)


def export_dashboard_json() -> dict:
    fact, demo, smk, cond = build_star_schema()

    # Re-attach dimensions for grouped aggregation
    f = fact.merge(
        cond[["condition_key", "organ_category", "diagnosed_condition"]],
        on="condition_key", how="left",
    )
    f = f.merge(demo, on="demographic_key", how="left")
    f = f.merge(smk.drop(columns="intensity_tier"), on="smoking_key", how="left")
    f["has_condition"] = f["diagnosed_condition"] != SENTINEL_CN

    n = len(f)

    # ---- Global KPIs ----
    active = int(f["is_active_smoker"].sum())
    diagnosed = int(f["has_condition"].sum())
    stage2 = f["bp_risk_category"] == "Stage 2 Hypertension"
    stage2_count = int(stage2.sum())
    diag_conds = f.loc[f["has_condition"], "diagnosed_condition"]
    organ_counts = f[~f["organ_category"].eq(SENTINEL_ORG)]["organ_category"].value_counts()
    top_organ = organ_counts.idxmax()
    top_condition = diag_conds.value_counts().idxmax()

    kpis = {
        "total_patients": n,
        "active_smokers": active,
        "active_smoker_pct": r4(active / n * 100),
        "organ_categories": int(f["organ_category"].nunique()),
        "diagnosed_organ_categories": int(f[~f["organ_category"].eq(SENTINEL_ORG)]["organ_category"].nunique()),
        "top_organ_category": top_organ,
        "distinct_conditions": int(f["diagnosed_condition"].nunique()) - 1,
        "diagnosed_patients": diagnosed,
        "diagnosed_pct": r4(diagnosed / n * 100),
        "avg_cholesterol": r4(f["cholesterol_mg_dl"].mean()),
        "avg_systolic_bp": r4(f["systolic_bp"].mean()),
        "avg_diastolic_bp": r4(f["diastolic_bp"].mean()),
        "avg_bmi": r4(f["bmi"].mean()),
        "avg_resting_heart_rate": r4(f["resting_heart_rate"].mean()),
        "high_risk_cohort_pct": r4(stage2_count / n * 100),  # Stage 2 Hypertension share
        "stage2_hypertension_count": stage2_count,
        "top_diagnosed_condition": top_condition,
    }

    # ---- Multi-dimensional breakdown (slicer engine source of truth) ----
    g = f.groupby(BREAKDOWN_KEYS)
    records = []
    for key, grp in g:
        rec = dict(zip(BREAKDOWN_KEYS, key if isinstance(key, tuple) else (key,)))
        rec["count"] = int(len(grp))
        rec["has_condition_count"] = int(grp["has_condition"].sum())
        for m in NUMERIC_MEASURES:
            rec[f"{m}_sum"] = r4(grp[m].sum())
        records.append(rec)
    records.sort(key=lambda r: tuple(str(r[k]) for k in BREAKDOWN_KEYS))

    # ---- Overview summaries ----
    def base_agg(grp):
        return {
            "count": int(len(grp)),
            "diagnosed_count": int(grp["has_condition"].sum()),
            "diagnosed_pct": r4(grp["has_condition"].mean() * 100),
            "avg_systolic_bp": r4(grp["systolic_bp"].mean()),
            "avg_diastolic_bp": r4(grp["diastolic_bp"].mean()),
            "avg_cholesterol": r4(grp["cholesterol_mg_dl"].mean()),
            "avg_bmi": r4(grp["bmi"].mean()),
        }

    smoking_vs_condition = [
        {"smoking_status": s, **base_agg(grp)}
        for s, grp in f.groupby("smoking_status")
    ]
    bp_by_age = [
        {"age_group": a, "bp_risk_category": b, "count": int(len(grp))}
        for (a, b), grp in f.groupby(["age_group", "bp_risk_category"])
    ]
    bp_order = ["Normal", "Elevated", "Stage 1 Hypertension", "Stage 2 Hypertension"]
    top_conditions = [
        {"diagnosed_condition": c, "organ_category": o, "count": int(len(grp)),
         "active_smoker_pct": r4(grp["is_active_smoker"].mean() * 100)}
        for (c, o), grp in f[f["has_condition"]].groupby(["diagnosed_condition", "organ_category"])
    ]
    top_conditions.sort(key=lambda x: -x["count"])

    # ---- Clinical Biomarkers summaries ----
    biomarkers_by_smoking = []
    for s, grp in f.groupby("smoking_status"):
        row = {"smoking_status": s, **base_agg(grp)}
        row["avg_resting_heart_rate"] = r4(grp["resting_heart_rate"].mean())
        biomarkers_by_smoking.append(row)
    organ_breakdown = []
    for o, grp in f.groupby("organ_category"):
        row = {"organ_category": o, **base_agg(grp)}
        row["stage2_pct"] = r4((grp["bp_risk_category"] == "Stage 2 Hypertension").mean() * 100)
        organ_breakdown.append(row)
    intensity_order = ["Non-Smoker", "Light", "Moderate", "Heavy"]
    intensity_breakdown = [
        {"smoking_intensity_tier": t, "count": int(len(grp)),
         "avg_cholesterol": r4(grp["cholesterol_mg_dl"].mean()),
         "avg_systolic_bp": r4(grp["systolic_bp"].mean()),
         "stage2_pct": r4((grp["bp_risk_category"] == "Stage 2 Hypertension").mean() * 100)}
        for t, grp in sorted(f.groupby("smoking_intensity_tier"),
                             key=lambda kv: intensity_order.index(kv[0]))
    ]
    organ_condition_matrix = [
        {"organ_category": o, "diagnosed_condition": c, "count": int(len(grp)),
         "stage2_pct": r4((grp["bp_risk_category"] == "Stage 2 Hypertension").mean() * 100),
         "active_smoker_pct": r4(grp["is_active_smoker"].mean() * 100),
         "avg_systolic_bp": r4(grp["systolic_bp"].mean()),
         "avg_cholesterol": r4(grp["cholesterol_mg_dl"].mean())}
        for (o, c), grp in f.groupby(["organ_category", "diagnosed_condition"])
    ]

    # ---- Demographics summaries ----
    demo_crosstab = [
        {"age_group": a, "gender": gg, "smoking_status": s, "count": int(len(grp)),
         "diagnosed_count": int(grp["has_condition"].sum()),
         "high_risk_count": int((grp["bp_risk_category"] == "Stage 2 Hypertension").sum()),
         "high_risk_pct": r4((grp["bp_risk_category"] == "Stage 2 Hypertension").mean() * 100)}
        for (a, gg, s), grp in f.groupby(["age_group", "gender", "smoking_status"])
    ]
    age_dist = [
        {"age_group": a, "count": int(len(grp)),
         "avg_bmi": r4(grp["bmi"].mean()),
         "diagnosed_pct": r4(grp["has_condition"].mean() * 100)}
        for a, grp in f.groupby("age_group")
    ]

    # ---- Date grounding: daily totals + monthly stats (any date/month/region questions) ----
    f["diagnosis_month"] = f["diagnosis_date"].str[:7]
    daily_counts = f.groupby("diagnosis_date").size().sort_index()
    monthly_stats = []
    for month, grp in f.groupby("diagnosis_month"):
        monthly_stats.append({
            "month": month, "patients": int(len(grp)),
            "active_smokers": int(grp["is_active_smoker"].sum()),
            "diagnosed_pct": r4(grp["has_condition"].mean() * 100),
            "stage2_pct": r4((grp["bp_risk_category"] == "Stage 2 Hypertension").mean() * 100),
            "avg_systolic_bp": r4(grp["systolic_bp"].mean()),
            "by_region": {r: int(n) for r, n in grp["region"].value_counts().items()},
        })
    date_summary = {
        "daily_counts": {d: int(n) for d, n in daily_counts.items()},
        "monthly_stats": monthly_stats,
    }

    # ---- Data Model & DAX summaries ----
    data_model = {
        "fact_table": "Fact_Patient_Health",
        "dimensions": [
            {"table": "Dim_Demographics", "key": "demographic_key",
             "columns": ["age", "age_group", "gender", "region"]},
            {"table": "Dim_Smoking_Status", "key": "smoking_key",
             "columns": ["smoking_status", "is_active_smoker", "intensity_tier"]},
            {"table": "Dim_Clinical_Condition", "key": "condition_key",
             "columns": ["organ_category", "diagnosed_condition", "has_condition", "bp_risk_category"]},
        ],
        "relationships": [
            "Fact_Patient_Health[demographic_key] -> Dim_Demographics[demographic_key] (1..*)",
            "Fact_Patient_Health[smoking_key] -> Dim_Smoking_Status[smoking_key] (1..*)",
            "Fact_Patient_Health[condition_key] -> Dim_Clinical_Condition[condition_key] (1..*)",
        ],
        "dax_formulas": DAX_FORMULAS,
    }

    payload = {
        "generated_at": date.today().isoformat(),
        "source_file": "data/raw/Smoking_Health_Analysis.csv",
        "clean_file": "data/processed/smoking_health_clean.csv",
        "row_count": n,
        "kpis": kpis,
        "slicer_values": {
            "smoking_status": sorted(f["smoking_status"].unique().tolist()),
            "age_group": sorted(demo["age_group"].unique().tolist()),
            "gender": sorted(f["gender"].unique().tolist()),
            "organ_category": sorted(f["organ_category"].unique().tolist()),
            "bp_risk_category": [b for b in bp_order if b in set(f["bp_risk_category"])],
        },
        "breakdown": records,
        "summaries": {
            "overview": {
                "smoking_vs_condition": smoking_vs_condition,
                "bp_risk_by_age_group": bp_by_age,
                "top_conditions": top_conditions[:10],
            },
            "clinical_biomarkers": {
                "biomarkers_by_smoking_status": biomarkers_by_smoking,
                "organ_breakdown": organ_breakdown,
                "smoking_intensity_tiers": intensity_breakdown,
                "organ_condition_matrix": organ_condition_matrix,
            },
            "demographics": {
                "age_gender_smoking_crosstab": demo_crosstab,
                "age_distribution": age_dist,
                "date_summary": date_summary,
            },
            "data_model": data_model,
        },
    }

    out = PROCESSED / "dashboard_aggregates.json"
    out.write_text(json.dumps(payload, indent=2))
    print(f"dashboard_aggregates.json written: {out} ({out.stat().st_size / 1024:.0f} KB, "
          f"{len(records)} breakdown records, {len(kpis)} KPIs)")
    return payload


DAX_FORMULAS = [
    {"name": "Age Group", "type": "Calculated Column", "formula": (
        'Age Group = SWITCH(TRUE(),\n'
        '    Fact_Patient_Health[Age] >= 18 && Fact_Patient_Health[Age] <= 29, "18–29",\n'
        '    Fact_Patient_Health[Age] >= 30 && Fact_Patient_Health[Age] <= 44, "30–44",\n'
        '    Fact_Patient_Health[Age] >= 45 && Fact_Patient_Health[Age] <= 59, "45–59",\n'
        '    Fact_Patient_Health[Age] >= 60, "60+",\n'
        '    "Under 18")')},
    {"name": "BP Risk Category", "type": "Calculated Column", "formula": (
        'BP Risk Category = SWITCH(TRUE(),\n'
        '    Fact_Patient_Health[Systolic_BP] >= 140 || Fact_Patient_Health[Diastolic_BP] >= 90, '
        '"Stage 2 Hypertension",\n'
        '    (Fact_Patient_Health[Systolic_BP] >= 130 && Fact_Patient_Health[Systolic_BP] <= 139) ||\n'
        '        (Fact_Patient_Health[Diastolic_BP] >= 80 && Fact_Patient_Health[Diastolic_BP] <= 89), '
        '"Stage 1 Hypertension",\n'
        '    Fact_Patient_Health[Systolic_BP] >= 120 && Fact_Patient_Health[Systolic_BP] <= 129 &&\n'
        '        Fact_Patient_Health[Diastolic_BP] < 80, "Elevated",\n'
        '    "Normal")')},
    {"name": "Total Patients", "type": "Measure", "formula": "Total Patients = COUNTROWS(Fact_Patient_Health)"},
    {"name": "Active Smokers", "type": "Measure", "formula": (
        'Active Smokers = CALCULATE(COUNTROWS(Fact_Patient_Health), '
        'Dim_Smoking_Status[Is_Active_Smoker] = TRUE())')},
    {"name": "Active Smoker %", "type": "Measure",
     "formula": 'Active Smoker % = DIVIDE([Active Smokers], [Total Patients], 0)'},
    {"name": "Organ Categories", "type": "Measure",
     "formula": "Organ Categories = DISTINCTCOUNT(Dim_Clinical_Condition[Organ_Category])"},
    {"name": "Diagnosed Conditions", "type": "Measure", "formula": (
        'Diagnosed Conditions = CALCULATE(COUNTROWS(Fact_Patient_Health), '
        'Dim_Clinical_Condition[Has_Condition] = TRUE())')},
    {"name": "Avg Cholesterol", "type": "Measure",
     "formula": "Avg Cholesterol = AVERAGE(Fact_Patient_Health[Cholesterol])"},
    {"name": "High-Risk Cohort %", "type": "Measure", "formula": (
        'High-Risk Cohort % = DIVIDE(CALCULATE(COUNTROWS(Fact_Patient_Health), '
        'Fact_Patient_Health[BP_Risk_Category] = "Stage 2 Hypertension"), [Total Patients], 0)')},
]


if __name__ == "__main__":
    export_dashboard_json()
