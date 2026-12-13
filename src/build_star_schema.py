"""
Phase 1 — Build the Power BI Star Schema tables (Python).

Single source of truth for the DAX-equivalent bucket logic:
`src/export_dashboard_json.py` and `dashboard/src/lib/daxEngine.ts` must
re-implement these rules identically.

Outputs (data/processed/):
  fact_patient_health.csv
  dim_demographics.csv
  dim_smoking_status.csv
  dim_clinical_condition.csv
"""
from pathlib import Path
import sys

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audit_and_clean import ROOT  # noqa: E402

PROCESSED = ROOT / "data" / "processed"
SEPARATOR = "–"  # en dash, matches DAX labels exactly


# --------------------------------------------------------------------------
# DAX calculated-column rules (single source of truth — keep in sync with
# dashboard/src/lib/daxEngine.ts and the DAX strings in CONTEXT.md)
# --------------------------------------------------------------------------
def age_group(age: float) -> str:
    # Age Group = SWITCH(TRUE(), Age>=18 && Age<=29, "18–29", ... )
    if pd.isna(age):
        return "Unknown"
    if 18 <= age <= 29:
        return f"18{SEPARATOR}29"
    if 30 <= age <= 44:
        return f"30{SEPARATOR}44"
    if 45 <= age <= 59:
        return f"45{SEPARATOR}59"
    if age >= 60:
        return "60+"
    return "Under 18"


def bp_risk_category(sys_bp: float, dia_bp: float) -> str:
    # BP Risk Category = SWITCH(TRUE(), Sys>=140 || Dia>=90, "Stage 2 Hypertension", ...)
    if pd.isna(sys_bp) or pd.isna(dia_bp):
        return "Unknown"
    if sys_bp >= 140 or dia_bp >= 90:
        return "Stage 2 Hypertension"
    if 130 <= sys_bp <= 139 or 80 <= dia_bp <= 89:
        return "Stage 1 Hypertension"
    if 120 <= sys_bp <= 129 and dia_bp < 80:
        return "Elevated"
    return "Normal"


def is_active_smoker(status: str) -> bool:
    return status == "Current Smoker"


def intensity_tier(status: str) -> str:
    # Status-level intensity descriptor for Dim_Smoking_Status.
    if status == "Current Smoker":
        return "Current"
    if status == "Former Smoker":
        return "Former"
    return "None"


def cigarettes_intensity(cigs_per_day: float) -> str:
    # Per-patient DAX-style bucket on Cigarettes_Per_Day (fact measure).
    if cigs_per_day <= 0:
        return "Non-Smoker"
    if cigs_per_day <= 10:
        return "Light"
    if cigs_per_day <= 20:
        return "Moderate"
    return "Heavy"


def build_star_schema() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    PROCESSED.mkdir(parents=True, exist_ok=True)
    clean = pd.read_csv(PROCESSED / "smoking_health_clean.csv")

    clean["bp_risk_category"] = [
        bp_risk_category(s, d) for s, d in zip(clean["systolic_bp"], clean["diastolic_bp"])
    ]
    clean["smoking_intensity_tier"] = clean["cigarettes_per_day"].map(cigarettes_intensity)

    # ---- Dim_Demographics: unique (age, gender, region) ----
    demo = (
        clean[["age", "gender", "region"]]
        .drop_duplicates()
        .sort_values(["age", "region", "gender"])
        .reset_index(drop=True)
    )
    demo.insert(0, "demographic_key", demo.index + 1)
    demo.insert(1, "age_group", demo["age"].map(age_group))
    demo = demo[["demographic_key", "age", "age_group", "gender", "region"]]
    demo.to_csv(PROCESSED / "dim_demographics.csv", index=False)

    # ---- Dim_Smoking_Status: unique (smoking_status) ----
    smk = (
        clean[["smoking_status"]]
        .drop_duplicates()
        .sort_values("smoking_status")
        .reset_index(drop=True)
    )
    smk.insert(0, "smoking_key", smk.index + 1)
    smk["is_active_smoker"] = smk["smoking_status"].map(is_active_smoker)
    smk["intensity_tier"] = smk["smoking_status"].map(intensity_tier)
    smk.to_csv(PROCESSED / "dim_smoking_status.csv", index=False)

    # ---- Dim_Clinical_Condition: unique (organ_category, diagnosed_condition) ----
    cond = (
        clean[["organ_category", "diagnosed_condition", "bp_risk_category"]]
        .drop_duplicates()
        .sort_values(["organ_category", "diagnosed_condition"])
        .reset_index(drop=True)
    )
    cond.insert(0, "condition_key", cond.index + 1)
    cond.insert(3, "has_condition", cond["diagnosed_condition"] != "No Diagnosed Condition")
    cond.to_csv(PROCESSED / "dim_clinical_condition.csv", index=False)

    # ---- Fact_Patient_Health (patient grain) ----
    fact = clean.merge(demo, on=["age", "gender", "region"], how="left")
    fact = fact.merge(smk[["smoking_key", "smoking_status"]], on="smoking_status", how="left")
    fact = fact.merge(
        cond[["condition_key", "organ_category", "diagnosed_condition", "bp_risk_category"]],
        on=["organ_category", "diagnosed_condition", "bp_risk_category"],
        how="left",
    )
    fact = fact[
        [
            "patient_id",
            "demographic_key",
            "smoking_key",
            "condition_key",
            "diagnosis_date",
            "cigarettes_per_day",
            "years_smoking",
            "cholesterol_mg_dl",
            "systolic_bp",
            "diastolic_bp",
            "bmi",
            "resting_heart_rate",
            "bp_risk_category",
            "smoking_intensity_tier",
        ]
    ]
    fact.to_csv(PROCESSED / "fact_patient_health.csv", index=False)

    # ---- FK integrity guard ----
    assert fact["demographic_key"].isin(demo["demographic_key"]).all(), "Orphan demographic keys"
    assert fact["smoking_key"].isin(smk["smoking_key"]).all(), "Orphan smoking keys"
    assert fact["condition_key"].isin(cond["condition_key"]).all(), "Orphan condition keys"
    assert len(fact) == len(clean) == 10_000, "Row count mismatch in star schema"

    print(
        f"Star schema written to {PROCESSED}\n"
        f"  Fact_Patient_Health      {len(fact):>6} rows x {len(fact.columns)} cols\n"
        f"  Dim_Demographics         {len(demo):>6} rows\n"
        f"  Dim_Smoking_Status       {len(smk):>6} rows\n"
        f"  Dim_Clinical_Condition   {len(cond):>6} rows"
    )
    return fact, demo, smk, cond


if __name__ == "__main__":
    build_star_schema()
