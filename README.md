<div align="center">

# 🩺 Smoking & Health Analysis — Clinical Executive BI Platform

**A full-stack clinical analytics case study: Power BI-grade BI dashboard, AI clinical assistant, and executive PDF reporting — built on a 10,000-patient smoking & health cohort.**

[![Live Dashboard](https://img.shields.io/badge/🔴_Live-Dashboard-0F766E?style=for-the-badge)](https://smoking-health-analysis.netlify.app)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js_16-App_Router-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![Verified by](https://img.shields.io/badge/Pytest-13%2F13_parity_tests-16A34A?style=flat-square)

</div>

> Prepared by **Priyanshu Sawant** — SapphireIQ case study.
> Every number in the dashboard, the AI assistant's answers, and the PDF report is derived from one parity-tested aggregation engine — **zero hardcoded metrics** anywhere in the UI.

---

## 🎯 What this is

A **dual-track executive analytics platform** for the SapphireIQ *Smoking & Health Analysis* dataset:

1. **Python data pipeline** — audits, cleans, models a Power BI **Star Schema**, and deterministically exports every KPI, chart series, and slicer slice to JSON.
2. **Next.js executive BI dashboard** — global cross-filtering slicers, 4 analytical views, and the **Data Model & DAX** library, with 100% mathematical parity to the Python/DAX rules.
3. **AI Clinical Assistant** (NVIDIA NIM) — answers *any* question about the dataset: any diagnosis date, month, region, category combination, or KPI — grounded exclusively in verified numbers, with a **1-click clinical PDF report** of any conversation.
4. **Executive PDF report** — 7-page publication-grade report with 300-DPI clinical charts and six management recommendations.

### 🔴 Headline KPIs — verified, all 4-decimal parity-tested

| Total Patients | Active Smokers | Diagnosed Prevalence | Avg Cholesterol | Avg BP | Stage 2 HTN (High-Risk) |
|:---:|:---:|:---:|:---:|:---:|:---:|
| **10,000** | **3,015** (30.15%) | **5,772** (57.72%) | **196.89** mg/dL | **123.2 / 77.4** mmHg | **2,447** (24.47%) |

## 📊 Top statistical findings

| # | Finding | Evidence |
|---|---------|----------|
| 1 | **Biomarker elevation, not diagnosis volume, is the smoking signal.** Current smokers carry significantly higher systolic BP (+4.0 mmHg), cholesterol (+8.1 mg/dL) and resting heart rate (+3.0 bpm) | ANOVA **p ≤ 2.3×10⁻²⁸**; Kruskal–Wallis confirms. Yet *any-condition* prevalence is flat across smoking groups (χ² p = 0.45) |
| 2 | **Cumulative exposure drives risk — duration, not daily intensity.** Stage 2 hypertension climbs **23.2% → 33.2%** across pack-years quartiles | χ² trend **p = 2.0×10⁻⁴**; years-smoking ρ = +0.09 (p = 2.1×10⁻⁷); cigarettes/day alone shows **no gradient** (ρ ≈ 0.00) |
| 3 | **The 60+ cohort is the risk epicenter.** Stage 2 hypertension rises 16.7% → 25.0% → **32.4%** by age band; **36.0%** among 60+ current smokers | 37% of population, **49% of all Stage 2 cases** |
| 4 | **Lungs carry the burden.** COPD (717 pts) is the #1 condition; 3 of the top 5 conditions are respiratory | Hypertension itself is uniform across organ systems (24.1–25.0%) |
| 5 | **Geography and gender are noise.** Region spread ≤ 1.4pp, gender ≤ 1.0pp | Both χ² n.s. |

## ⭐ Star Schema & DAX parity

```
                    ┌────────────────────┐
   Dim_Demographics │  Fact_Patient_Health │ Dim_Smoking_Status
   (826 rows)       │      (10,000 rows)   │ (3 rows)
   ── 1 ────────▶ * │  patient grain       │ * ◀──────── 1 ──
        age·gender  │  3 FKs + 7 measures  │  is_active_smoker
          ·region   └──────────┬─────────┘  intensity_tier
                               │ * ◀──────────── 1 ──
                 Dim_Clinical_Condition (80 rows)
                 organ × condition × bp_risk · has_condition
```

- **DAX calculated columns** `Age Group` (`18–29 / 30–44 / 45–59 / 60+`) and `BP Risk Category` (ACC/AHA: Normal / Elevated / Stage 1 / Stage 2) are implemented **identically in Python (`src/build_star_schema.py`), TypeScript (`dashboard/src/lib/daxEngine.ts`)** and displayed verbatim in the dashboard's DAX tab.
- **Core measures** — `Total Patients`, `Active Smokers`, `Active Smoker %`, `Organ Categories`, `Diagnosed Conditions`, `Avg Cholesterol`, `High-Risk Cohort %` — all computed by the same weighted-slice arithmetic in both engines and locked by 13 pytest parity tests.

## 🤖 AI Clinical Assistant

- **Model:** `nvidia/nemotron-3.5-super-vl-120b-a12b` via NVIDIA NIM (server-side only — the key never reaches the browser).
- **Grounding:** the `/api/analyst` route injects the live filtered-slice KPIs, the global 10,000-patient baseline, verified statistical findings, and **date grounding** (2,071 daily counts + 69 monthly stats with region splits). The assistant cites only exact verified numbers — never invented statistics.
- **Coverage:** any diagnosis date ("how many patients on 2022-03-15?"), any month/year, any region, any slicer combination, every listed KPI.
- **1-click PDF report:** `POST /api/analyst/report` (pdfkit) renders the full conversation + exact slicer/KPI context into a clean clinical PDF (teal header band, KPI tables, wrapped markdown Q&A, page footers + disclaimer).

## 🚀 Local setup

### 1 · Python pipeline (Python 3.12)

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install pandas numpy scipy matplotlib seaborn reportlab pytest jupyter
python src/audit_and_clean.py          # audit → data/processed/smoking_health_clean.csv
python src/build_star_schema.py        # star schema tables
python src/export_dashboard_json.py    # dashboard_aggregates.json (single source of truth)
pytest                                 # 13 parity & sync tests
python src/generate_pdf_report.py      # reports/Smoking_Health_Executive_Report.pdf
```

### 2 · Dashboard

```bash
cd dashboard && npm install
cp .env.example .env.local             # set NVIDIA_API_KEY (NVIDIA NIM)
npm run dev                            # http://localhost:3000
npm run build                          # production build
```

*(the embedded `dashboard/src/data/*.json` is kept byte-identical to `data/processed/` by a pytest sync check)*

## ☁️ Deploy on Netlify

The repo ships a ready `netlify.toml` (`base = "dashboard"`, `npm run build`, `.next` + `@netlify/plugin-nextjs`, `serverExternalPackages: ["pdfkit"]`).

| Environment variable | Purpose |
|---|---|
| `NVIDIA_API_KEY` `(or NVIDIA_NIM_API_KEY)` | NVIDIA NIM key for the AI Clinical Assistant |
| `NVIDIA_MODEL` `(or NVIDIA_NIM_MODEL)` | defaults to `nvidia/nemotron-3.5-super-vl-120b-a12b` |
| `NVIDIA_BASE_URL` | defaults to `https://integrate.api.nvidia.com/v1` |

## 📁 Repository map

```
├── src/                  audit_and_clean · build_star_schema · export_dashboard_json · generate_pdf_report
├── tests/                test_metrics_parity.py — 13 tests: rows, FKs, DAX buckets, 4-dp parity, data sync
├── data/{raw,processed}  10,000-row CSV · clean data · star schema · aggregates + statistical findings
├── notebooks/            01_eda — executed EDA: hypothesis tests, dose-response, 6 × 300-DPI figures
├── reports/              Executive PDF (7 pages) + figures/fig1–fig6
└── dashboard/            Next.js 16 BI dashboard + AI Clinical Assistant + PDF report route
```

---

<div align="center">
<i>Clinical Teal palette · #0F766E / #0284C7 · risk semantics #16A34A → #DC2626 · Inter + JetBrains Mono</i><br/>
<b>Prepared by Priyanshu Sawant</b> — SapphireIQ Smoking & Health Analysis case study
</div>
