# CLAUDE.md — Smoking and Health Analysis (SapphireIQ)

## 1. Project Identity & Objective
- **Project:** Smoking and Health Analysis — Management BI Dashboard, AI Clinical Analyst & Executive Report
- **Client / Context:** SapphireIQ Case Study
- **Dataset:** `data/raw/Smoking_Health_Analysis.csv` (10,000 patient records, 15 columns)
- **Environment:** macOS (Apple Silicon MacBook), Python 3.11+ (`.venv`), Node.js 20+, Next.js App Router, Netlify deployment.

## 2. Core Engineering Rules
1. **Inspect Before Coding:** Never guess column names or value encodings in `Smoking_Health_Analysis.csv`. Run `src/audit_and_clean.py` first to print exact column names, data types, unique categorical values, missing counts, and summary stats.
2. **Single Source of Truth:** All KPI definitions, DAX-equivalent buckets, and aggregated cross-tabs are computed deterministically in Python (`src/build_star_schema.py` -> `data/processed/dashboard_aggregates.json`) and verified via `pytest tests/test_metrics_parity.py` before rendering in Next.js or the PDF report.
3. **Zero Fabricated Metrics:** Never hardcode placeholder numbers in UI components, charts, or AI system prompts. Every KPI card, chart series, and AI Analyst response must derive directly from `dashboard_aggregates.json`.
4. **Power BI Complete Parity:** Although built in Next.js (no native Power BI Desktop on macOS), the dashboard must satisfy every Power BI deliverable:
   - Star Schema modeling (`Fact_Patient_Health` + 3 dimension tables)
   - DAX Calculated Columns (`Age Group`, `BP Risk Category`)
   - Core KPIs (`Total Patients`, `Active Smokers`, `Organ Categories`, `Diagnosed Conditions`, `Avg Cholesterol`, `Avg Blood Pressure`, `High-Risk Cohort %`)
   - Global cross-filtering slicers (`Smoking Status`, `Age Group`, `Gender`, `Organ Category`, `BP Risk Category`) with a single-click Reset button
   - Dedicated **Data Model & DAX** tab displaying the Star Schema relationships and exact DAX formulas.

## 3. DAX & Clinical Classification Rules
Implement identically in Python (`src/build_star_schema.py`) and TypeScript (`dashboard/src/lib/daxEngine.ts`):

- **Age Group (`Age_Group`):**
  - `18–29`: `Age >= 18 && Age <= 29`
  - `30–44`: `Age >= 30 && Age <= 44`
  - `45–59`: `Age >= 45 && Age <= 59`
  - `60+`: `Age >= 60`
  *(If dataset contains records under 18, classify into `<18` and log in audit report.)*

- **Blood Pressure Risk Category (`BP_Risk_Category` — ACC/AHA Guidelines):**
  - If dataset provides separate `Systolic_BP` and `Diastolic_BP`:
    - `Normal`: `Systolic < 120 && Diastolic < 80`
    - `Elevated`: `Systolic >= 120 && Systolic <= 129 && Diastolic < 80`
    - `Stage 1 Hypertension`: `(Systolic >= 130 && Systolic <= 139) || (Diastolic >= 80 && Diastolic <= 89)`
    - `Stage 2 Hypertension`: `Systolic >= 140 || Diastolic >= 90`
  - If dataset provides a single `Blood_Pressure` column (either string `"120/80"` or numeric systolic): parse both values if `"sys/dia"`, or map systolic thresholds (`<120` Normal, `120–129` Elevated, `130–139` Stage 1, `>=140` Stage 2) and document the exact column mapping in `CONTEXT.md`.

## 4. UI / UX & Visual Design Standards
- **Aesthetic:** Clean, high-contrast Clinical / Healthcare Executive BI theme:
  - Background canvas: `#F8FAFC` (Slate 50), Card surfaces: `#FFFFFF` with `1px solid #E2E8F0` borders
  - Primary Brand Accent: `#0F766E` (Clinical Teal 700)
  - Secondary / Info Accent: `#0284C7` (Sky 600)
  - Risk / Smoker Alert Semantic Palette: Normal `#16A34A`, Elevated `#D97706`, Stage 1 `#EA580C`, Stage 2 / Active Smoker `#DC2626`
  - Typography: `Inter` / `Plus Jakarta Sans` for UI & headings, `JetBrains Mono` for KPI numbers, tabular figures, and DAX formulas.
- **No Unnecessary Jargon:** Keep labels executive-friendly, clear, and scannable.

## 5. AI Clinical Analyst Integration (`NVIDIA NIM`)
- **Endpoint:** `dashboard/src/app/api/analyst/route.ts` (server-side only; never expose `NVIDIA_NIM_API_KEY` to the client).
- **Model:** `nvidia/nemotron-3.5-super-vl-120b-a12b` via `https://integrate.api.nvidia.com/v1/chat/completions`.
- **Context Grounding:** Pass the currently active slicer filters + filtered KPI & cohort summary JSON in the system prompt so answers cite exact numbers from the selected slice. Include graceful fallback error handling if API key is missing or rate-limited.

## 6. Build & Verification Commands
- Python setup: `python3 -m venv .venv && source .venv/bin/activate && pip install pandas numpy scipy matplotlib seaborn reportlab pytest jupyter`
- Data & report pipeline: `python src/audit_and_clean.py && python src/build_star_schema.py && python src/export_dashboard_json.py && pytest && python src/generate_pdf_report.py`
- Next.js dev & build: `cd dashboard && npm install && npm run build`
