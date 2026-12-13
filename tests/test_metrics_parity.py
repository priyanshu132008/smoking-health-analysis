"""
Phase 1 — Metric parity tests.

Verifies:
  1. Row counts: 10,000 everywhere (raw audit, clean CSV, star schema).
  2. Star Schema FK integrity: zero orphan foreign keys.
  3. DAX bucket rules (Age Group, BP Risk Category) match ACC/AHA + age rules.
  4. dashboard_aggregates.json sums/means match smoking_health_clean.csv to 4 decimals.
"""
import json
import sys
from pathlib import Path

import pandas as pd
import pytest

SRC = Path(__file__).resolve().parent.parent / "src"
sys.path.insert(0, str(SRC))

from audit_and_clean import COLUMN_MAP, ROOT  # noqa: E402
from build_star_schema import age_group, bp_risk_category  # noqa: E402

PROCESSED = ROOT / "data" / "processed"
MEASURES = ["cigarettes_per_day", "years_smoking", "cholesterol_mg_dl", "systolic_bp",
            "diastolic_bp", "bmi", "resting_heart_rate"]


@pytest.fixture(scope="module")
def clean() -> pd.DataFrame:
    return pd.read_csv(PROCESSED / "smoking_health_clean.csv")


@pytest.fixture(scope="module")
def star() -> dict[str, pd.DataFrame]:
    return {
        name: pd.read_csv(PROCESSED / f"{name}.csv")
        for name in ["fact_patient_health", "dim_demographics",
                     "dim_smoking_status", "dim_clinical_condition"]
    }


@pytest.fixture(scope="module")
def aggregates() -> dict:
    return json.loads((PROCESSED / "dashboard_aggregates.json").read_text())


# ---------------------------------------------------------------- 1. row counts
def test_row_counts_10000(clean, star, aggregates):
    raw = pd.read_csv(ROOT / "data" / "raw" / "Smoking_Health_Analysis.csv")
    assert len(raw) == 10_000
    assert len(clean) == 10_000
    assert len(star["fact_patient_health"]) == 10_000
    assert len(star["dim_demographics"]) == clean.groupby(["age", "gender", "region"]).ngroups
    assert clean["patient_id"].nunique() == 10_000
    assert aggregates["row_count"] == 10_000
    assert sum(r["count"] for r in aggregates["breakdown"]) == 10_000


def test_unique_dim_rows(star):
    # Each dimension key is unique (true dimension tables, not duplicates of the fact)
    for name, key in [("dim_demographics", "demographic_key"),
                      ("dim_smoking_status", "smoking_key"),
                      ("dim_clinical_condition", "condition_key")]:
        assert star[name][key].is_unique, f"{name}.{key} not unique"


# ------------------------------------------------------------- 2. FK integrity
def test_foreign_keys_join_clean(star):
    fact = star["fact_patient_health"]
    assert fact["demographic_key"].isin(
        star["dim_demographics"]["demographic_key"]).all(), "orphan demographic_key"
    assert fact["smoking_key"].isin(
        star["dim_smoking_status"]["smoking_key"]).all(), "orphan smoking_key"
    assert fact["condition_key"].isin(
        star["dim_clinical_condition"]["condition_key"]).all(), "orphan condition_key"
    # every dim key is used (no dead dim rows)
    assert set(star["dim_demographics"]["demographic_key"]) == set(fact["demographic_key"])
    assert set(star["dim_smoking_status"]["smoking_key"]) == set(fact["smoking_key"])
    assert set(star["dim_clinical_condition"]["condition_key"]) == set(fact["condition_key"])


def test_no_null_fks_or_measures(star):
    fact = star["fact_patient_health"]
    required = ["patient_id", "demographic_key", "smoking_key", "condition_key"] + MEASURES
    assert not fact[required].isna().any().any(), "nulls in fact PK/FK/measure columns"


# ------------------------------------------------------- 3. DAX bucket parity
def test_age_group_boundaries():
    exp = {18: "18–29", 22: "18–29", 29: "18–29", 30: "30–44", 44: "30–44",
           45: "45–59", 59: "45–59", 60: "60+", 85: "60+"}
    for age, want in exp.items():
        assert age_group(age) == want, f"age {age}: expected {want}"
    # this dataset contains no under-18 records; rule still defined
    assert age_group(10) == "Under 18"
    assert age_group(17.5) == "Under 18"


def test_bp_risk_category_rules():
    cases = [
        (119, 79, "Normal"),
        (120, 79, "Elevated"),
        (129, 79, "Elevated"),
        (119, 80, "Stage 1 Hypertension"),      # dia in 80–89 wins over sys<120
        (129, 89, "Stage 1 Hypertension"),
        (130, 79, "Stage 1 Hypertension"),
        (139, 79, "Stage 1 Hypertension"),
        (140, 79, "Stage 2 Hypertension"),
        (186, 90, "Stage 2 Hypertension"),
        (100, 90, "Stage 2 Hypertension"),      # dia >= 90 alone
        (100, 124, "Stage 2 Hypertension"),
        (85, 50, "Normal"),
    ]
    for s, d, want in cases:
        assert bp_risk_category(s, d) == want, f"({s},{d}): expected {want}"


def test_fact_bucket_column_matches_rules(star):
    fact = star["fact_patient_health"]
    recomputed = [bp_risk_category(s, d)
                  for s, d in zip(fact["systolic_bp"], fact["diastolic_bp"])]
    assert (fact["bp_risk_category"] == recomputed).all()
    # smoking dim flag
    smk = star["dim_smoking_status"]
    assert (smk["is_active_smoker"] == (smk["smoking_status"] == "Current Smoker")).all()
    # fact smoke intensity tiers coherent
    f = fact
    assert (f.loc[f["cigarettes_per_day"] <= 10, "smoking_intensity_tier"]
             .isin(["Non-Smoker", "Light"])).all()
    assert (f.loc[(f["cigarettes_per_day"] > 10) & (f["cigarettes_per_day"] <= 20),
                  "smoking_intensity_tier"] == "Moderate").all()
    assert (f.loc[f["cigarettes_per_day"] > 20, "smoking_intensity_tier"] == "Heavy").all()


def test_demographics_dim_age_groups(star):
    demo = star["dim_demographics"]
    recomputed = demo["age"].map(age_group)
    assert (demo["age_group"] == recomputed).all()


# --------------------------------------------------- 4. aggregates parity (4dp)
def test_kpis_match_clean_csv(clean, aggregates):
    n = len(clean)
    active = int((clean["smoking_status"] == "Current Smoker").sum())
    diagnosed = int((clean["diagnosed_condition"] != "No Diagnosed Condition").sum())
    stage2 = int(((clean["systolic_bp"] >= 140) | (clean["diastolic_bp"] >= 90)).sum())

    k = aggregates["kpis"]
    assert k["total_patients"] == n
    assert k["active_smokers"] == active
    assert k["active_smoker_pct"] == round(active / n * 100, 4)
    assert k["diagnosed_patients"] == diagnosed
    assert k["diagnosed_pct"] == round(diagnosed / n * 100, 4)
    assert k["high_risk_cohort_pct"] == round(stage2 / n * 100, 4)
    for kpi, col in [("avg_cholesterol", "cholesterol_mg_dl"),
                     ("avg_systolic_bp", "systolic_bp"),
                     ("avg_diastolic_bp", "diastolic_bp"),
                     ("avg_bmi", "bmi"),
                     ("avg_resting_heart_rate", "resting_heart_rate")]:
        assert k[kpi] == round(clean[col].mean(), 4), f"{kpi} mismatch"


def test_breakdown_matches_clean_csv(clean, aggregates):
    """Recompute the multi-dim breakdown from the clean CSV and compare to the JSON exactly."""
    for key, col in [("smoking_status", "smoking_status"), ("gender", "gender"),
                     ("organ_category", "organ_category")]:
        assert key in COLUMN_MAP.values()
        assert set(r[key] for r in aggregates["breakdown"]) <= set(clean[col].unique())
    assert set(r["bp_risk_category"] for r in aggregates["breakdown"]) <= {
        "Normal", "Elevated", "Stage 1 Hypertension", "Stage 2 Hypertension"}

    recomputed = {}
    for key, grp in clean.assign(
        age_group=clean["age"].map(age_group),
        bp_risk_category=[bp_risk_category(s, d)
                          for s, d in zip(clean["systolic_bp"], clean["diastolic_bp"])]).groupby(
        ["smoking_status", "age_group", "gender", "organ_category", "bp_risk_category", "region",
         "diagnosed_condition"]):
        k = tuple(key)
        recomputed[k] = {
            "count": len(grp),
            **{f"{m}_sum": round(grp[m].sum(), 4) for m in MEASURES},
        }

    assert len(recomputed) == len(aggregates["breakdown"]), "breakdown group count mismatch"
    for rec in aggregates["breakdown"]:
        k = (rec["smoking_status"], rec["age_group"], rec["gender"],
             rec["organ_category"], rec["bp_risk_category"], rec["region"],
             rec["diagnosed_condition"])
        exp = recomputed[k]
        assert rec["count"] == exp["count"], f"count mismatch for {k}"
        for m in MEASURES:
            assert rec[f"{m}_sum"] == exp[f"{m}_sum"], f"sum({m}) mismatch for {k}"


def test_summary_tables_match_clean_csv(clean, aggregates):
    s = aggregates["summaries"]
    # smoking vs condition prevalence
    for row in s["overview"]["smoking_vs_condition"]:
        grp = clean[clean["smoking_status"] == row["smoking_status"]]
        assert row["count"] == len(grp)
        assert row["diagnosed_count"] == int(
            (grp["diagnosed_condition"] != "No Diagnosed Condition").sum())
        assert row["diagnosed_pct"] == round(row["diagnosed_count"] / len(grp) * 100, 4)
    # age × gender × smoking crosstab
    for row in s["demographics"]["age_gender_smoking_crosstab"]:
        grp = clean[(clean["age"].map(age_group) == row["age_group"])
                    & (clean["gender"] == row["gender"])
                    & (clean["smoking_status"] == row["smoking_status"])]
        assert row["count"] == len(grp)
    assert sum(r["count"] for r in s["demographics"]["age_gender_smoking_crosstab"]) == 10_000


def test_embedded_dashboard_data_in_sync(aggregates):
    """The Next.js frontend consumes dashboard/src/data/*.json — must match the
    parity-tested source files exactly (Phase 3 Netlify self-containment)."""
    embedded_dir = ROOT / "dashboard" / "src" / "data"
    assert (embedded_dir / "dashboard_aggregates.json").exists(), "embed aggregates copy missing"
    assert (embedded_dir / "statistical_findings.json").exists(), "embed findings copy missing"
    assert json.loads((embedded_dir / "dashboard_aggregates.json").read_text()) == aggregates
    src_findings = json.loads((PROCESSED / "statistical_findings.json").read_text())
    assert json.loads((embedded_dir / "statistical_findings.json").read_text()) == src_findings


def test_breakdown_sum_fields_present(aggregates):
    """Frontend derives Avg = sum/count per slicer slice — sums must exist."""
    for rec in aggregates["breakdown"][:100]:
        for m in MEASURES:
            assert f"{m}_sum" in rec, f"missing {m}_sum in breakdown record"
