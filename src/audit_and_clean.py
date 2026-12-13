"""
Phase 1 — Audit & clean Smoking_Health_Analysis.csv.

- Inspect: exact columns, dtypes, missing/duplicate counts, unique categorical values.
- Normalize column names (snake_case, canonical) while preserving original values.
- Validate clinical ranges.
- Output: data/processed/smoking_health_clean.csv + data/processed/audit_report.json
"""
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw" / "Smoking_Health_Analysis.csv"
OUT_DIR = ROOT / "data" / "processed"

# Canonical column mapping: raw column -> normalized column
COLUMN_MAP = {
    "Patient_ID": "patient_id",
    "Age": "age",
    "Gender": "gender",
    "Region": "region",
    "Diagnosis_Date": "diagnosis_date",
    "Smoking_Status": "smoking_status",
    "Cigarettes_Per_Day": "cigarettes_per_day",
    "Years_Smoking": "years_smoking",
    "Diagnosed_Organ": "organ_category",
    "Health_Condition": "diagnosed_condition",
    "Total_Cholesterol_mg_dL": "cholesterol_mg_dl",
    "Systolic_BP_mmHg": "systolic_bp",
    "Diastolic_BP_mmHg": "diastolic_bp",
    "BMI": "bmi",
    "Resting_Heart_Rate_bpm": "resting_heart_rate",
}

NUMERIC = {
    "age": (18, 100),
    "cigarettes_per_day": (0, 100),
    "years_smoking": (0, 80),
    "cholesterol_mg_dl": (100, 400),
    "systolic_bp": (70, 250),
    "diastolic_bp": (40, 150),
    "bmi": (10, 60),
    "resting_heart_rate": (30, 200),
}

CATEGORICAL = ["gender", "region", "smoking_status", "organ_category", "diagnosed_condition"]


def audit_and_clean() -> tuple[pd.DataFrame, dict]:
    df = pd.read_csv(RAW)

    # --- Audit: originals ---
    raw_cols = list(df.columns)
    assert raw_cols == list(COLUMN_MAP), f"Unexpected columns: {raw_cols}"
    audit = {
        "source_file": str(RAW),
        "row_count": int(len(df)),
        "column_count": len(raw_cols),
        "columns_raw_to_normalized": COLUMN_MAP,
        "missing_before": {c: int(df[c].isna().sum()) for c in raw_cols},
        "duplicate_patient_ids": int(df["Patient_ID"].duplicated().sum()),
        "fully_duplicate_rows": int(df.duplicated().sum()),
    }

    # --- Normalize columns ---
    df = df.rename(columns=COLUMN_MAP)

    audit["unique_categorical_values"] = {
        c: {str(v): int(n) for v, n in df[c].value_counts().items()} for c in CATEGORICAL
    }
    audit["numeric_summary"] = {
        c: {
            "min": float(df[c].min()),
            "max": float(df[c].max()),
            "mean": float(df[c].mean()),
            "median": float(df[c].median()),
        }
        for c in NUMERIC
    }

    # Types
    df["diagnosis_date"] = pd.to_datetime(df["diagnosis_date"], errors="coerce")
    df["patient_id"] = df["patient_id"].astype(str).str.strip()
    for c in NUMERIC:
        df[c] = pd.to_numeric(df[c], errors="raise")
    for c in CATEGORICAL + ["smoking_status"]:
        df[c] = df[c].astype(str).str.strip()

    # Missing / duplicate validation after normalization
    missing = {c: int(df[c].isna().sum()) for c in df.columns}
    assert sum(missing.values()) == 0, f"Missing values found: {missing}"
    assert df["patient_id"].duplicated().sum() == 0, "Duplicate patient_ids found"

    # --- Range validation (flag, do not drop; counts must be zero for this dataset) ---
    out_of_range = {}
    for col, (lo, hi) in NUMERIC.items():
        bad = df[(df[col] < lo) | (df[col] > hi)]
        out_of_range[col] = {
            "rule": f"{lo}–{hi}",
            "count": int(len(bad)),
            "example_ids": bad["patient_id"].head(5).tolist(),
        }
    audit["out_of_range"] = out_of_range

    # Consistency rules
    both_na_cigs = df[(df["smoking_status"] == "Never Smoked") & (df["cigarettes_per_day"] > 0)]
    audit["consistency"] = {
        "never_smoker_with_cigarettes": int(len(both_na_cigs)),
        "age_below_18": int((df["age"] < 18).sum()),
    }
    total_bad = sum(v["count"] for v in out_of_range.values())
    assert total_bad == 0, f"{total_bad} out-of-range values — inspect before proceeding"

    # --- Output ---
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "smoking_health_clean.csv"
    clean = df.copy()
    clean["diagnosis_date"] = clean["diagnosis_date"].dt.strftime("%Y-%m-%d")
    clean.to_csv(out_path, index=False)
    audit["output_file"] = str(out_path)

    with open(OUT_DIR / "audit_report.json", "w") as f:
        json.dump(audit, f, indent=2)

    # --- Console summary ---
    print("=" * 64)
    print("AUDIT SUMMARY — Smoking_Health_Analysis.csv")
    print("=" * 64)
    print(f"Rows: {audit['row_count']:,}   Columns: {audit['column_count']}")
    print(f"Duplicate patient_ids: {audit['duplicate_patient_ids']}")
    print(f"Fully duplicate rows: {audit['fully_duplicate_rows']}")
    print(f"Missing values (any column): {sum(audit['missing_before'].values())}")
    print("\nNormalized columns:")
    for r, n in COLUMN_MAP.items():
        print(f"  {r:<28} -> {n}")
    print("\nOut-of-range values per column:")
    for col, v in out_of_range.items():
        print(f"  {col:<20} rule {v['rule']:<10} violations: {v['count']}")
    print(f"\nNever smokers with cigarettes/day > 0: {audit['consistency']['never_smoker_with_cigarettes']}")
    print(f"Patients under 18: {audit['consistency']['age_below_18']}")
    print("\nUnique categorical values:")
    for c in CATEGORICAL:
        print(f"  {c}: {list(audit['unique_categorical_values'][c])}")
    print(f"\nClean file written: {out_path}")
    print("=" * 64)
    return df, audit


if __name__ == "__main__":
    audit_and_clean()
