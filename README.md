# Smoking and Health Analysis Dashboard

**Student:** Priyanshu Sawant | **Tool used:** Next.js (Interactive Web BI Dashboard with Star Schema & DAX Parity), Python / Pandas & Jupyter, NVIDIA NIM Clinical Assistant, Excel (formula-linked companion workbook)

**Live Interactive Dashboard:** https://smoking-health-analysis.netlify.app

> **Why this Power BI-spec dashboard is a live Next.js app:** Power BI Desktop has no native macOS build, so the full Power BI deliverable is implemented as a live web BI application — a true Star Schema model (fact + 3 dimensions), a verbatim DAX calculated-column & measure library, global cross-filtering slicers with one-click Reset, and a dedicated Data Model & DAX tab. Every KPI, chart series, and Clinical Assistant answer is computed from one parity-tested aggregation engine (`dashboard_aggregates.json`), locked by 13 pytest tests to 4-decimal equality between the Python and TypeScript engines — zero hardcoded metrics anywhere.

## Repository Structure

```
├── README.md
├── data/raw/Smoking_Health_Analysis.csv        # untouched source (10,000 rows × 15 columns)
├── data/processed/                             # Star Schema CSVs + parity-tested JSON
│   ├── smoking_health_clean.csv                #   audited & normalized dataset
│   ├── fact_patient_health.csv                 #   Fact_Patient_Health (10,000 rows)
│   ├── dim_demographics.csv                    #   Dim_Demographics (826 rows)
│   ├── dim_smoking_status.csv                  #   Dim_Smoking_Status (3 rows)
│   ├── dim_clinical_condition.csv              #   Dim_Clinical_Condition (80 rows)
│   ├── dashboard_aggregates.json               #   single source of truth for all KPIs
│   ├── statistical_findings.json               #   all p-values cited below
│   └── audit_report.json                       #   data-quality audit evidence
├── dashboard/                                  # Next.js BI dashboard + Clinical Assistant
│   └── Smoking_Health_Dashboard.xlsx           #   formula-linked Excel companion workbook
├── screenshots/dashboard.png                   # full-page Overview capture (1440px)
├── screenshots/dashboard.pdf                   # all 4 tabs, one per page
├── notebooks/01_eda_star_schema_and_dax.ipynb  # EDA, Star Schema & DAX walkthrough
├── reports/Smoking_Health_Executive_Report.pdf # 7-page executive analytical report
└── tests/test_metrics_parity.py               # 13/13 parity & sync tests
```

## 1. Project overview

This project quantifies how smoking exposure — intensity, duration, and cumulative pack-years — associates with hypertension risk, cardiovascular biomarkers (blood pressure, cholesterol, BMI, resting heart rate), and organ-specific condition burden across a 10,000-patient cohort. The audience is clinical and healthcare management: the dashboard, statistical findings, and executive report are built to support screening-prioritization and resource-allocation decisions, not individual diagnosis.

## 2. Dataset

`data/raw/Smoking_Health_Analysis.csv` — **10,000 rows × 15 columns**, one record per patient, with a synthetic diagnosis-date range of **2021-01-01 → 2026-09-30**. The 15 columns, exactly as delivered:

`Patient_ID`, `Age`, `Gender`, `Region`, `Diagnosis_Date`, `Smoking_Status`, `Cigarettes_Per_Day`, `Years_Smoking`, `Diagnosed_Organ`, `Health_Condition`, `Total_Cholesterol_mg_dL`, `Systolic_BP_mmHg`, `Diastolic_BP_mmHg`, `BMI`, `Resting_Heart_Rate_bpm`

How the brief's requirements map onto the dashboard's four tabs:

| Brief requirement | Where it is delivered |
|---|---|
| Core KPIs (patients, smokers, conditions, averages, high-risk %) | **Overview** — 7 linked KPI cards, recomputed for the active slicer slice |
| Age Groups | Derived column `Age Group` (18–29 / 30–44 / 45–59 / 60+) — slicer + all tabs |
| BP Risk Categories (ACC/AHA) | Derived column `BP Risk Category` — Overview 100% stacked chart by Age Group + slicer |
| Organ & condition analysis | **Overview** — Top Conditions + Organ Category breakdown; **Clinical Biomarkers** — organ × condition matrix |
| Demographics & regional analysis | **Demographics & Regions** — Age × Gender × Smoking crosstab, regional matrix, date trends |
| Biomarkers by smoking status | **Clinical Biomarkers** — BP, cholesterol, BMI, RHR lift by smoking status + intensity tiers |
| Star Schema & DAX | **Data Model & DAX** — full schema diagram, row counts, and the verbatim 9-formula DAX library |

## 3. Data preparation

Every check below is evidenced in `data/processed/audit_report.json`, produced by `src/audit_and_clean.py` before any aggregation runs:

- **Missing values:** 0 across all 15 columns (10,000 rows × 15 columns, verified before and after cleaning).
- **Duplicates:** 0 duplicate `patient_id` values, 0 fully duplicate rows.
- **Out-of-range values:** 0 — every clinical column was checked against plausible ranges (Age 18–100: observed 18–85; Cigarettes/Day 0–100: observed 0–45; Years Smoking 0–80: observed 0–54; Cholesterol 100–400 mg/dL: observed 110–329; Systolic BP 70–250 mmHg: observed 85–186; Diastolic BP 40–150 mmHg: observed 50–124; BMI 10–60: observed 16.0–45.8; Resting HR 30–200 bpm: observed 45–118).
- **Date preservation:** the synthetic `Diagnosis_Date` range 2021-01-01 → 2026-09-30 is preserved exactly; consistency checks also confirmed 0 never-smokers with cigarette counts and 0 records under age 18.
- **Column normalization:** `Patient_ID → patient_id`, `Diagnosed_Organ → organ_category`, `Health_Condition → diagnosed_condition`, `Total_Cholesterol_mg_dL → cholesterol_mg_dl`, etc. (full mapping in `audit_report.json`), written to `data/processed/smoking_health_clean.csv`.
- **Star Schema modeling** (`src/build_star_schema.py`): `Fact_Patient_Health` (10,000 rows, patient grain: 3 FKs + 7 measures) related 1-many to `Dim_Demographics` (826 rows: age · age_group · gender · region), `Dim_Smoking_Status` (3 rows: status · is_active_smoker · intensity_tier), and `Dim_Clinical_Condition` (80 rows: organ × condition × bp_risk · has_condition). FK integrity (zero orphans, no dead dimension rows) is asserted by pytest.
- **Derived DAX-equivalent fields:** `Age Group`, `BP Risk Category` (ACC/AHA), `Is_Active_Smoker` (Current Smoker), `Has_Condition`, smoking-intensity tiers (Non-Smoker / Light ≤10 / Moderate 11–20 / Heavy >20 cigarettes per day), and pack-years (cigarettes_per_day ÷ 20 × years_smoking) with quartile cutpoints 3.3 / 9.45 / 19.8.
- **Sentinel handling:** 4,228 patients carry `Health_Condition = "No Diagnosed Condition"` and are grouped under the organ sentinel `No Recorded Organ Condition`. These are excluded from diagnosed-condition counts and averages of condition prevalence, but never dropped — the cohort denominator stays 10,000. The dataset has exactly **15 distinct diagnosed conditions**, or **16 distinct `Health_Condition` values including the "No Diagnosed Condition" sentinel**.

## 4. KPI definitions

All formulas are implemented identically in Python (`src/build_star_schema.py`) and TypeScript (`dashboard/src/lib/daxEngine.ts`), displayed verbatim in the dashboard's Data Model & DAX tab, and recomputed for the active slicer slice. Global (unfiltered) values, verified by `pytest`:

| KPI | DAX | Plain English | Global value |
|---|---|---|---|
| Age Group | `Age Group = SWITCH(TRUE(), [Age] >= 18 && [Age] <= 29, "18–29", [Age] >= 30 && [Age] <= 44, "30–44", [Age] >= 45 && [Age] <= 59, "45–59", [Age] >= 60, "60+", "Under 18")` | Buckets each patient's age into one of four clinical bands (rule defined for under-18; this dataset contains none) | 18–29: 1,774 · 30–44: 2,213 · 45–59: 2,279 · 60+: 3,734 |
| BP Risk Category | `BP Risk Category = SWITCH(TRUE(), [Systolic_BP] >= 140 \|\| [Diastolic_BP] >= 90, "Stage 2 Hypertension", ([Systolic_BP] >= 130 && [Systolic_BP] <= 139) \|\| ([Diastolic_BP] >= 80 && [Diastolic_BP] <= 89), "Stage 1 Hypertension", [Systolic_BP] >= 120 && [Systolic_BP] <= 129 && [Diastolic_BP] < 80, "Elevated", "Normal")` | ACC/AHA classification: Normal <120 and <80; Elevated 120–129 and <80; Stage 1 130–139 sys or 80–89 dia; Stage 2 ≥140 sys or ≥90 dia | 2,447 patients (24.47%) in Stage 2 |
| Total Patients | `Total Patients = COUNTROWS(Fact_Patient_Health)` | Row count of the fact table for the current slice | **10,000** |
| Active Smokers | `Active Smokers = CALCULATE(COUNTROWS(Fact_Patient_Health), Dim_Smoking_Status[Is_Active_Smoker] = TRUE())` | Patients whose smoking status is "Current Smoker" | **3,015** |
| Active Smoker % | `Active Smoker % = DIVIDE([Active Smokers], [Total Patients], 0)` | Share of the current slice that actively smokes | **30.15%** |
| Organ Categories | `Organ Categories = DISTINCTCOUNT(Dim_Clinical_Condition[Organ_Category])` | Distinct organ systems in the current slice — 4 diagnosed organs (Heart, Lungs, Liver, Kidneys) plus the "No Recorded Organ Condition" sentinel | **5** (4 with a recorded organ condition) |
| Diagnosed Conditions | `Diagnosed Conditions = CALCULATE(COUNTROWS(Fact_Patient_Health), Dim_Clinical_Condition[Has_Condition] = TRUE())` | Patients with any diagnosed condition, excluding the "No Diagnosed Condition" sentinel | **5,772 patients (57.72%)** across **15 distinct conditions** (16 values including the sentinel) |
| Avg Cholesterol | `Avg Cholesterol = AVERAGE(Fact_Patient_Health[Cholesterol])` | Mean total cholesterol (mg/dL) in the current slice | **196.89 mg/dL** |
| Avg Systolic BP / Avg Diastolic BP | `Avg Systolic BP = AVERAGE(Fact_Patient_Health[Systolic_BP])`, `Avg Diastolic BP = AVERAGE(Fact_Patient_Health[Diastolic_BP])` | Mean systolic / diastolic blood pressure (mmHg) | **123.20 / 77.43 mmHg** |
| Avg BMI | `Avg BMI = AVERAGE(Fact_Patient_Health[BMI])` | Mean body-mass index (kg/m²) | **26.53 kg/m²** |
| High-Risk Cohort % | `High-Risk Cohort % = DIVIDE(CALCULATE(COUNTROWS(Fact_Patient_Health), Fact_Patient_Health[BP_Risk_Category] = "Stage 2 Hypertension"), [Total Patients], 0)` | Share of the slice in Stage 2 hypertension (≥140 sys or ≥90 dia) — the high-risk cohort | **24.47%** (2,447 patients) |

## 5. Dashboard preview

![Dashboard Overview](screenshots/dashboard.png)

- **[Live Interactive Dashboard](https://smoking-health-analysis.netlify.app)** — try the slicers, tabs, and the Clinical Assistant
- [Download All-Tabs Dashboard PDF](screenshots/dashboard.pdf) — all 4 tabs rendered at full desktop width, one tab per page
- [Executive Analytical Report PDF](reports/Smoking_Health_Executive_Report.pdf) — the separate 7-page analytical report with 300-DPI clinical charts and management recommendations

Other tabs:

| Clinical Biomarkers | Demographics & Regions | Data Model & DAX |
|:---:|:---:|:---:|
| [![Clinical Biomarkers](screenshots/tab_biomarkers.png)](screenshots/tab_biomarkers.png) | [![Demographics & Regions](screenshots/tab_demographics.png)](screenshots/tab_demographics.png) | [![Data Model & DAX](screenshots/tab_data_model_dax.png)](screenshots/tab_data_model_dax.png) |

<img src="brag-output/brag.gif" alt="22-second walkthrough: verified KPI dashboard, global cross-filtering, Clinical Assistant and 1-click clinical PDF report" width="100%"/>

## 6. Key findings

All numbers and p-values below come from `statistical_findings.json` and `dashboard_aggregates.json`, both locked by the parity tests.

1. **Smoking shows up in biomarkers, not in raw diagnosis volume.** Current smokers carry significantly higher systolic BP (+4.03 mmHg, ANOVA F = 71.9, p = 1.0×10⁻³¹), total cholesterol (+8.10 mg/dL, p = 2.3×10⁻²⁸), and resting heart rate (+2.96 bpm, p = 1.6×10⁻³²) versus never-smokers — Kruskal–Wallis confirms each (p ≤ 6.7×10⁻²⁸). Yet *any-diagnosis* prevalence is statistically flat across smoking groups: 58.41% (never) vs 57.45% (current), χ²(2) = 1.60, p = 0.45. *Operationally:* binary "has a condition" flags will miss smoking risk — screening must track biomarker values, not diagnosis counts.
2. **Cumulative exposure (pack-years) drives risk; daily intensity does not.** Stage 2 hypertension climbs monotonically across pack-years quartiles: **23.2% → 26.4% → 27.5% → 33.2%** (trend p = 2.0×10⁻⁴), and years-of-smoking alone correlates with Stage 2 (ρ = +0.09, p = 2.1×10⁻⁷). Cigarettes per day alone shows no gradient at all (ρ = 0.003, p = 0.87). *Operationally:* how long someone has smoked predicts hypertension far better than how much they smoke per day — intake questionnaires should capture duration and pack-years.
3. **Age is the primary risk driver, amplified by smoking.** The 60+ cohort is 37.3% of the population (3,734 patients) but 49.5% of all Stage 2 hypertension cases (1,211 of 2,447; Age Group × BP Risk χ² p = 9.4×10⁻⁵⁶). Stage 2 prevalence rises 16.7% → 16.7% → 25.0% → 32.4% across the four age bands, peaking at **36.0% among 60+ current smokers** (vs 27.5% for current smokers overall). *Operationally:* screening and cessation capacity should be weighted toward the 60+ cohort first.
4. **Lungs carry the condition burden; hypertension is organ-agnostic.** COPD is the single most common condition (717 patients), and 3 of the top 5 conditions are respiratory (COPD 717, Reduced Lung Function 689, Asthma 550); Lungs is the largest organ category (2,792 patients, 70.1% diagnosed prevalence). Stage 2 hypertension, by contrast, is uniform across organ systems (24.1%–25.0%). *Operationally:* build respiratory-specific pathways, but treat BP screening as a universal, all-clinic program.
5. **Region and gender are noise for targeting.** Stage 2 hypertension varies by only 1.4pp across regions (East 23.54% to West 24.93%) and 1.0pp across genders (Other 23.81% to Male 24.81%); Region × Smoking Status (χ² p = 0.65) and Gender × Smoking Status (χ² p = 0.11) are both non-significant. *Operationally:* demographic/geographic targeting buys almost nothing here — allocate by age band, pack-years, and biomarker values instead.

## 7. Recommendations

1. **Tier hypertension screening by pack-years, not cigarettes per day.** Enroll ever-smokers above the top pack-years quartile (>19.8 pack-years) into an intensive BP-protocol track: that quartile carries 33.2% Stage 2 hypertension vs 23.2% in the lowest quartile (trend p = 2.0×10⁻⁴). *(Finding 2)*
2. **Make the 60+ cohort the default priority segment.** It is 37.3% of the population but 49.5% of all Stage 2 cases, reaching 36.0% Stage 2 prevalence among current smokers — allocate annual BP + lipid screening capacity proportionally. *(Finding 3)*
3. **Run universal BP screening across every clinic and organ pathway.** Stage 2 hypertension is uniform across organ systems (24.1%–25.0%) and regions (≤1.4pp spread), so measurement should be universal at every visit, with intervention triggered by systolic/diastolic thresholds rather than demographic targeting. *(Findings 4–5)*
4. **Lead prevention with cessation-timing interventions.** Duration of smoking drives risk (years-smoking ρ = +0.09, p = 2.1×10⁻⁷) while daily intensity is flat — earlier-cessation messaging delivers more risk reduction per dollar than volume-reduction messaging. *(Finding 2)*
5. **Stand up organ-specific respiratory care pathways.** COPD alone affects 717 patients and 3 of the top 5 conditions are lung-related — pair spirometry screening with the hypertension protocol for every current smoker aged 45+. *(Finding 4)*

## 8. How to use the dashboard

Open the [live dashboard](https://smoking-health-analysis.netlify.app) (or run it locally below).

- **Six cross-filtering slicers** apply globally across every chart and KPI card: **Smoking Status** (Never Smoked / Former Smoker / Current Smoker), **Age Group** (18–29 / 30–44 / 45–59 / 60+), **Gender** (Female / Male / Other), **Organ Category** (Heart / Lungs / Liver / Kidneys / No Recorded Organ Condition), **BP Risk Category** (Normal / Elevated / Stage 1 / Stage 2 Hypertension), and **Region** (North / South / East / West / Central). Selecting values filters all 7 KPI cards and every chart on the active tab; active filter counts show on each slicer chip, and the **Reset** button clears every slicer in a single click.
- **Four tabs:** **Overview** (KPI cards, smoking vs condition prevalence, biomarker lift, 100% stacked BP risk by age group, top conditions, organ breakdown), **Clinical Biomarkers** (BP / cholesterol / BMI / RHR by smoking status, intensity tiers, organ × condition matrix), **Demographics & Regions** (age × gender × smoking crosstab, regional matrices, diagnosis-date trends), and **Data Model & DAX** (the Star Schema diagram, table row counts, relationships, and the full verbatim DAX formula library with live evaluated values).
- **Clinical Assistant** (NVIDIA NIM, server-side only): ask any question about the dataset — diagnosis dates, months, regions, slicer combinations, or KPIs — and every answer is grounded in the verified aggregates and statistical findings, with a **one-click PDF report download** of the full conversation and its exact slicer/KPI context. Assistant answers are analytics summaries, not medical advice.

- **Formula-linked Excel companion** (`dashboard/Smoking_Health_Dashboard.xlsx`): the same dashboard as a working Excel workbook, built by `src/build_excel_dashboard.py`. The **Dashboard** tab has six data-validation dropdowns mirroring the web slicers (Smoking Status, Age Group, Gender, Organ Category, BP Risk Category, Region), the same 7 KPI cards, and 5 native Excel charts — every value recalculates live from the **Data** tab (all 10,000 rows + derived Age Group / BP Risk / pack-years helper columns) using only classic formulas (`COUNTIFS`/`AVERAGEIFS`/`IFERROR`/`TEXT`). The **Biomarkers & Demographics** tab carries the pivot-style matrices, and **KPI_Formula_Audit** reconciles every Excel formula to the parity-tested Python baselines (Diff = 0.00).

**Local setup:**

```bash
# Python pipeline (3.11+): audit → star schema → aggregates → tests → executive report
python3 -m venv .venv && source .venv/bin/activate
pip install pandas numpy scipy matplotlib seaborn reportlab pytest jupyter
python src/audit_and_clean.py && python src/build_star_schema.py && python src/export_dashboard_json.py
pytest                                     # 13/13 parity & sync tests
python src/generate_pdf_report.py

# Dashboard (Node 20+)
cd dashboard && npm install
cp .env.example .env.local                  # set NVIDIA_API_KEY (NVIDIA NIM); optional NVIDIA_BASE_URL / NVIDIA_MODEL
npm run dev                                # http://localhost:3000
npm run build                              # production build (deployed to Netlify)
```

The `NVIDIA_API_KEY` lives only in `.env.local` / Netlify environment variables and is used server-side in `dashboard/src/app/api/analyst/route.ts` — it is never exposed to the browser and never committed. The Clinical Assistant works with graceful fallback if no key is configured.

## 9. Limitations

1. **Cross-sectional, not causal:** each patient is a single snapshot, so all findings are associations — smoking cannot be shown to *cause* the observed biomarker or condition differences, and reverse causation is possible.
2. **One synthetic record per patient:** there are no longitudinal multi-visit labs, repeated BP readings, or follow-up cholesterol panels, so trajectories over time cannot be analyzed.
3. **Clinical Assistant outputs are analytics summaries, not medical advice:** every number it cites is drawn from the verified aggregates, but clinical decisions require qualified clinicians.
