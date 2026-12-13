/**
 * Types mirroring data/processed/dashboard_aggregates.json & statistical_findings.json
 * (schema guaranteed by tests/test_metrics_parity.py).
 */
export interface BreakdownRecord {
  smoking_status: string;
  age_group: string;
  gender: string;
  organ_category: string;
  bp_risk_category: string;
  region: string;
  diagnosed_condition: string;
  count: number;
  has_condition_count: number;
  cigarettes_per_day_sum: number;
  years_smoking_sum: number;
  cholesterol_mg_dl_sum: number;
  systolic_bp_sum: number;
  diastolic_bp_sum: number;
  bmi_sum: number;
  resting_heart_rate_sum: number;
}

export interface DashboardKpis {
  total_patients: number;
  active_smokers: number;
  active_smoker_pct: number;
  organ_categories: number;
  diagnosed_organ_categories: number;
  top_organ_category: string;
  distinct_conditions: number;
  diagnosed_patients: number;
  diagnosed_pct: number;
  avg_cholesterol: number;
  avg_systolic_bp: number;
  avg_diastolic_bp: number;
  avg_bmi: number;
  avg_resting_heart_rate: number;
  high_risk_cohort_pct: number;
  stage2_hypertension_count: number;
  top_diagnosed_condition: string;
}

export interface DaxFormula {
  name: string;
  type: string;
  formula: string;
}

export interface Aggregates {
  generated_at: string;
  source_file: string;
  clean_file: string;
  row_count: number;
  kpis: DashboardKpis;
  slicer_values: {
    smoking_status: string[];
    age_group: string[];
    gender: string[];
    organ_category: string[];
    bp_risk_category: string[];
  };
  breakdown: BreakdownRecord[];
  summaries: {
    overview: {
      smoking_vs_condition: {
        smoking_status: string; count: number; diagnosed_count: number; diagnosed_pct: number;
        avg_systolic_bp: number; avg_diastolic_bp: number; avg_cholesterol: number; avg_bmi: number;
      }[];
      bp_risk_by_age_group: { age_group: string; bp_risk_category: string; count: number }[];
      top_conditions: {
        diagnosed_condition: string; organ_category: string; count: number; active_smoker_pct: number;
      }[];
    };
    clinical_biomarkers: {
      biomarkers_by_smoking_status: {
        smoking_status: string; avg_resting_heart_rate: number; count: number; diagnosed_count: number;
        diagnosed_pct: number; avg_systolic_bp: number; avg_diastolic_bp: number;
        avg_cholesterol: number; avg_bmi: number;
      }[];
      organ_breakdown: {
        organ_category: string; stage2_pct: number; count: number; diagnosed_count: number;
        diagnosed_pct: number; avg_systolic_bp: number; avg_diastolic_bp: number;
        avg_cholesterol: number; avg_bmi: number;
      }[];
      smoking_intensity_tiers: { smoking_intensity_tier: string; count: number; avg_cholesterol: number; avg_systolic_bp: number; stage2_pct: number }[];
      organ_condition_matrix: {
        organ_category: string; diagnosed_condition: string; count: number;
        stage2_pct: number; active_smoker_pct: number; avg_systolic_bp: number; avg_cholesterol: number;
      }[];
    };
    demographics: {
      age_gender_smoking_crosstab: {
        age_group: string; gender: string; smoking_status: string; count: number;
        diagnosed_count: number; high_risk_count: number; high_risk_pct: number;
      }[];
      age_distribution: { age_group: string; count: number; avg_bmi: number; diagnosed_pct: number }[];
      date_summary: {
        daily_counts: Record<string, number>;
        monthly_stats: {
          month: string; patients: number; active_smokers: number;
          diagnosed_pct: number; stage2_pct: number; avg_systolic_bp: number;
          by_region: Record<string, number>;
        }[];
      };
    };
    data_model: {
      fact_table: string;
      dimensions: { table: string; key: string; columns: string[] }[];
      relationships: string[];
      dax_formulas: DaxFormula[];
    };
  };
}

export interface StatisticalFindings {
  anova_biomarkers: {
    biomarker: string; never: number; former: number; current: number;
    current_minus_never: number; F_stat: number; p_anova: number; p_kruskal: number; significant: boolean;
  }[];
  chi_square: { comparison: string; chi2: number; dof: number; p_value: number; significant: boolean }[];
  dose_response: {
    outcome: string; exposure: string; point_biserial_r: number; p_pb: number;
    spearman_rho: number; p_spearman: number;
  }[];
  pack_years_gradient: {
    outcome: string; q1_low: number; q2: number; q3: number; q4_high: number;
    q4_minus_q1: number; p_trend: number;
  }[];
  demographics: {
    age_group: string; gender: string; region: string; patients: number;
    stage2_pct: number; cond_pct: number; avg_pack_years: number;
  }[];
  age_summary: { age_group: string; patients: number; stage2_pct: number; cond_pct: number; avg_age: number }[];
  region_summary: { region: string; patients: number; stage2_pct: number; cond_pct: number }[];
  smoking_prevalence: {
    smoking_status: string; patients: number; diagnosed: number; stage2: number;
    prevalence_pct: number; stage2_pct: number;
  }[];
  pack_years_cutpoints: { q1_low: number; median: number; q3_high: number };
  n_pack_years_exposed: number;
}
