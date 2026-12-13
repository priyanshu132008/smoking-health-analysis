# CONTEXT.md — Smoking and Health Analysis Project State

## 1. Dataset: Exact 15-Column Mapping (Phase 1 audit-verified)
Raw header → normalized column (values unchanged):
| # | Raw column | Normalized | Type / Notes |
|---|------------|------------|--------------|
| 1 | Patient_ID | `patient_id` | string, unique (PT00001…PT10000), 0 duplicates |
| 2 | Age | `age` | int 18–85 |
| 3 | Gender | `gender` | {Male 5042, Female 4769, Other 189} |
| 4 | Region | `region` | {North, South, East, West, Central} |
| 5 | Diagnosis_Date | `diagnosis_date` | date 2024-… |
| 6 | Smoking_Status | `smoking_status` | {Never Smoked 4263, Current Smoker 3015, Former Smoker 2722} |
| 7 | Cigarettes_Per_Day | `cigarettes_per_day` | float 0–45 |
| 8 | Years_Smoking | `years_smoking` | float 0–54 |
| 9 | Diagnosed_Organ | `organ_category` | {Lungs, Heart, Liver, Kidneys, No Recorded Organ Condition} |
| 10 | Health_Condition | `diagnosed_condition` | 16 values; "No Diagnosed Condition" = sentinel |
| 11 | Total_Cholesterol_mg_dL | `cholesterol_mg_dl` | 110–329 mg/dL |
| 12 | Systolic_BP_mmHg | `systolic_bp` | 85–186 mmHg (single mapped columns — both sys & dia present, so ACC/AHA full rule applies) |
| 13 | Diastolic_BP_mmHg | `diastolic_bp` | 50–124 mmHg |
| 14 | BMI | `bmi` | 16.0–45.8 |
| 15 | Resting_Heart_Rate_bpm | `resting_heart_rate` | 45–118 bpm |

Audit results (Phase 1): **0 missing values, 0 duplicate patient_ids, 0 out-of-range values**, no under-18 rows, organ–condition perfectly consistent (20 valid pairs).

### Phase 1 modeling decisions (documented)
- `Age_Group` lives in `Dim_Demographics` (keyed on age) — matches the DAX `Age Group` SWITCH rule exactly.
- `BP_Risk_Category` is computed on the fact per the DAX (`Fact_Patient_Health[Systolic_BP]...`) and is also carried as an attribute of `Dim_Clinical_Condition` (keyed on `organ_category × diagnosed_condition × bp_risk_category`) so the BP slicer filters through the star schema. `Has_Condition = diagnosed_condition != "No Diagnosed Condition"`.
- `Is_Active_Smoker = smoking_status == "Current Smoker"`. `Dim_Smoking_Status.Intensity_Tier` is the status-level descriptor (None/Former/Current); the per-patient cigarette-intensity bucket (Non-Smoker ≤0, Light 1–10, Moderate 11–20, Heavy 21+/day) lives on the fact as `smoking_intensity_tier`.
- Diagnosed Conditions KPI: distinct conditions = 15 (16 minus sentinel); diagnosed patients & prevalence use `Has_Condition`.
- **High-Risk Cohort % := share of "Stage 2 Hypertension" patients** (ACC/AHA systolic ≥140 or diastolic ≥90).

### Phase 2 artifacts (2026-12-13)
- `notebooks/01_eda_star_schema_and_dax.ipynb` — executed with saved outputs (`jupyter nbconvert --execute --inplace`, 0 errors). Runs ANOVA/Kruskal–Wallis, χ² tests, pack-years dose–response, demographic splits; saves 6 × 300-DPI figures to `reports/figures/` (fig1–fig6) + `data/processed/statistical_findings.json`.
- `src/generate_pdf_report.py` — builds `reports/Smoking_Health_Executive_Report.pdf` (7 pages, verified page-by-page; zero hardcoded metrics — reads `dashboard_aggregates.json`, `statistical_findings.json`, `audit_report.json`).

### Phase 3 artifacts (2026-12-13)
- `dashboard/` — Next.js 16 App Router (TypeScript, Tailwind v4, ESLint, Turbopack) + `recharts` + `lucide-react`. `npm run build` & `npm run lint` clean (0 errors, 0 warnings).
- Embedded data: `dashboard/src/data/dashboard_aggregates.json` & `statistical_findings.json` — kept byte-identical to `data/processed/` by the new pytest sync check (`test_embedded_dashboard_data_in_sync`).
- Breakdown upgraded to 7 slicer dimensions `(smoking_status, age_group, gender, organ_category, bp_risk_category, region, diagnosed_condition)` — 5,339 records; the Region slicer now recalculates all KPIs with full parity. `clinical_biomarkers.organ_condition_matrix` added for the Biomarkers tab.
- `dashboard/src/lib/daxEngine.ts` — deterministic client-side cross-filtering (verified 4-dp identical to Python for global + filtered slices); `types.ts` mirrors both JSON schemas.
- Tabs: Overview (smoking vs prevalence + verified p-value callout, ACC/AHA 100%-stacked BP by age, top conditions, organ breakdown), Clinical Biomarkers (5 significance-badged biomarker cards, pack-years dose–response, organ×condition matrix), Demographics & Regions (age×gender×status table with >30% risk highlight, regional comparison), Data Model & DAX (SVG star schema with cardinalities, searchable/copyable 9-formula DAX library with live slicer-evaluated values).
- Global slicer bar: 6 multi-select slicers, active pills, "Showing X of 10,000" counter, Reset All Slicers. Sidebar: 4-view nav, dataset badge, Ask-AI button (Phase 4).

### Phase 4 artifacts (2026-12-13)
- `dashboard/src/app/api/analyst/route.ts` — server-side NVIDIA NIM proxy (`/api/analyst`), model `nvidia/nemotron-3.5-super-vl-120b-a12b` (env-overridable). Strict-grounding system prompt (verified slice/global KPIs + statistical findings only); graceful 400/502/503 JSON errors w/ 60s timeout. Keys read from `NVIDIA_API_KEY` / `NVIDIA_MODEL` / `NVIDIA_BASE_URL` (fallbacks: `NVIDIA_NIM_*`).
- `dashboard/.env.local` (real key, `gitignored` via existing `.env*` rule) + placeholder `dashboard/.env.example`.
- `AiAnalystDrawer.tsx` — slide-over (max-w-lg): live Active-Context banner (slicer pills or "All 10,000 Patients · Unfiltered" + Patients / Active-Smoker% / AvgBP / Stage2% tiles), 4 quick-prompt chips, multi-turn history, skeleton loading, error banner with key-setup instructions, Clear Chat, and **Download Report** (server-rendered clinical PDF via `POST /api/analyst/report`, pdfkit). Renamed to **"Clinical Assistant"** (no SapphireIQ branding) per Phase 4 review.
- Wired via Sidebar `Ask AI Clinical Analyst` → `page.tsx` state; context body includes computed slice KPIs + AI highlights (top condition, largest organ cohort, Stage 2 counts, strongest ANOVA lift).
- Live-verified: real POST → HTTP 200 with grounded answer (cited 34.8% slice vs 24.47% baseline + pack-years p); empty/invalid bodies → 400 JSON.
- Full-dataset Q&A upgrade: `aggregates.summaries.demographics.date_summary` added (2,071 daily counts + 69 monthly stats with region splits) and passed to `/api/analyst` as DAILY_COUNTS / MONTHLY_STATS — the assistant answers any diagnosis date, month/year, region, category, or KPI exclusively from verified numbers (live-tested: per-day + per-month + top-region answers exact).
- `POST /api/analyst/report` (pdfkit): clean clinical PDF of the conversation — teal header band with slicer context, slice-KPI + baseline KPI tables, key highlights, markdown-rendered Q&A (bold/bullets/headings wrapped via custom word-wrap flow), page footer + disclaimer. Live-tested: 1 page, zero orphan pages, no clipping.
- Phase 3 review fixes applied: Sidebar "Prepared by Priyanshu Sawant"; organ-chart sentinel label "No Organ"; dose-response subtitle rounded 1-dp; intensity chart now plots Stage 2 HTN % (added `stage2_pct` to `smoking_intensity_tiers` in the export, ordered Non-Smoker→Heavy); star-schema `1 → *` badge no longer overlaps row counts; filter-direction label on solid pill; DAX blocks `whitespace-pre-wrap break-words`.
- ⚠ Security note: the real NVIDIA key is also stored in plaintext in `CONTEXT.md` (user's own file) — rotate if this repo is ever shared.

## 1. Background & Precedent
This is the third analytics deliverable for **SapphireIQ**, following:
1. **Amazon India Sales Analytics** (Next.js interactive BI dashboard)
2. **BlinkIT Grocery Sales Analysis** (`blinkit-grocery-sales-analysis`: Python EDA + Star Schema + 7-page executive PDF + Next.js Netlify dashboard with NVIDIA NIM AI Analyst)

This repository replicates that exact proven dual-track architecture for the **Smoking and Health Analysis** PDF brief.

## 2. PDF Requirements Checklist
- [x] **Dataset Audited:** `data/raw/Smoking_Health_Analysis.csv` (10,000 rows, 15 columns) audited for nulls, duplicates, ranges, and exact column headers.
- [x] **Star Schema Built:**
  - `Fact_Patient_Health` (patient-level measures & foreign keys)
  - `Dim_Demographics` (`Age`, `Age_Group`, `Gender`, and demographic attributes)
  - `Dim_Smoking_Status` (`Smoking_Status`, smoker flag, smoking intensity/duration if present)
  - `Dim_Clinical_Condition` (`Organ_Category`, `Diagnosed_Condition`, risk severity)
- [ ] **DAX Calculated Columns:**
  - `Age Group` (`18–29`, `30–44`, `45–59`, `60+`)
  - `BP Risk Category` (`Normal`, `Elevated`, `Stage 1 Hypertension`, `Stage 2 Hypertension`)
- [ ] **Executive KPIs:**
  - Total Patients
  - Active Smokers (count & % share)
  - Organ Categories (distinct count & top impacted organ)
  - Diagnosed Conditions (distinct count, affected patient count & prevalence %)
  - Mean Cholesterol & Mean Blood Pressure
- [x] **Interactive Dashboard Visualizations & Slicers:**
  - Global Slicers: Smoking Status, Age Group, Gender, Organ Category, BP Risk Category
  - Tab 1 (`Overview`): KPI strip, Smoking Status vs. Condition Prevalence, BP Risk Distribution by Age Group, Top Diagnosed Conditions
  - Tab 2 (`Clinical Biomarkers`): Cholesterol & Blood Pressure comparison (Smokers vs. Non-Smokers / Former Smokers), Organ Category risk breakdown
  - Tab 3 (`Demographics`): Age Group × Gender × Smoking Status cross-tab & high-risk cohort table
  - Tab 4 (`Data Model & DAX`): Visual Star Schema diagram + exact Power BI DAX formulas mapped to live metrics
- [x] **AI Clinical Analyst:** NVIDIA NIM (`nvidia/nemotron-3.5-super-vl-120b-a12b`) drawer reacting to active slicers.
- [x] **Executive PDF Report:** `reports/Smoking_Health_Executive_Report.pdf` (7 pages) with executive summary, methodology, statistical findings, embedded charts, and clinical/management recommendations.
- [ ] **Deployed on Netlify:** Live Next.js App Router deployment via `netlify.toml`.

## 3. Reference DAX Formulas (For Tab 4 & Python Parity)
```dax
// Calculated Column: Age Group
Age Group =
SWITCH(
    TRUE(),
    Fact_Patient_Health[Age] >= 18 && Fact_Patient_Health[Age] <= 29, "18–29",
    Fact_Patient_Health[Age] >= 30 && Fact_Patient_Health[Age] <= 44, "30–44",
    Fact_Patient_Health[Age] >= 45 && Fact_Patient_Health[Age] <= 59, "45–59",
    Fact_Patient_Health[Age] >= 60, "60+",
    "Under 18"
)

// Calculated Column: BP Risk Category
BP Risk Category =
SWITCH(
    TRUE(),
    Fact_Patient_Health[Systolic_BP] >= 140 || Fact_Patient_Health[Diastolic_BP] >= 90, "Stage 2 Hypertension",
    (Fact_Patient_Health[Systolic_BP] >= 130 && Fact_Patient_Health[Systolic_BP] <= 139) ||
        (Fact_Patient_Health[Diastolic_BP] >= 80 && Fact_Patient_Health[Diastolic_BP] <= 89), "Stage 1 Hypertension",
    Fact_Patient_Health[Systolic_BP] >= 120 && Fact_Patient_Health[Systolic_BP] <= 129 &&
        Fact_Patient_Health[Diastolic_BP] < 80, "Elevated",
    "Normal"
)

// Core Measures
Total Patients = COUNTROWS(Fact_Patient_Health)
Active Smokers = CALCULATE(COUNTROWS(Fact_Patient_Health), Dim_Smoking_Status[Is_Active_Smoker] = TRUE())
Active Smoker % = DIVIDE([Active Smokers], [Total Patients], 0)
Organ Categories = DISTINCTCOUNT(Dim_Clinical_Condition[Organ_Category])
Diagnosed Conditions = CALCULATE(COUNTROWS(Fact_Patient_Health), Dim_Clinical_Condition[Has_Condition] = TRUE())
Avg Cholesterol = AVERAGE(Fact_Patient_Health[Cholesterol])
4. Phase Progress Tracker
[x] Phase 1: Raw CSV audit, Star Schema tables & dashboard_aggregates.json (2026-12-13)
[x] Phase 2: EDA Jupyter Notebook & Executive PDF Report (2026-12-13)
[x] Phase 3: Next.js BI Dashboard with global slicers & 4 tabs (2026-12-13)
[x] Phase 4: NVIDIA NIM AI Clinical Analyst route & drawer (2026-12-13)
[ ] Phase 5: Pytest parity check & Netlify deployment
---

## 5. Additional Config Files Needed (`netlify.toml` & `.env.example`)

Save these two files in the root so Netlify builds the `dashboard/` subdirectory cleanly and keeps your NVIDIA NIM key secure:

**`netlify.toml`**
```toml
[build]
  base = "dashboard"
  command = "npm run build"
  publish = ".next"

[[plugins]]
  package = "@netlify/plugin-nextjs"
.env.example
# NVIDIA NIM API Key for the AI Clinical Analyst (/api/analyst) - use this 
NVIDIA_API_KEY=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
NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1
NVIDIA_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
