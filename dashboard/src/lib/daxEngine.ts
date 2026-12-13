/**
 * daxEngine.ts — deterministic client-side cross-filtering over the
 * multi-dimensional breakdown slice array (Python parity source:
 * src/export_dashboard_json.py; rules verified by tests/test_metrics_parity.py).
 *
 * Every value the UI renders is derived from these functions — never hardcoded.
 */
import type { BreakdownRecord } from "./types";

export const BP_ORDER = ["Normal", "Elevated", "Stage 1 Hypertension", "Stage 2 Hypertension"];
export const STATUS_ORDER = ["Never Smoked", "Former Smoker", "Current Smoker"];
export const AGE_ORDER = ["18–29", "30–44", "45–59", "60+"];
export const STATUS_COLORS: Record<string, string> = {
  "Never Smoked": "#0F766E", "Former Smoker": "#0284C7", "Current Smoker": "#DC2626",
};
export const SENTINEL_CONDITION = "No Diagnosed Condition";
export const SENTINEL_ORGAN = "No Recorded Organ Condition";

export type SlicerKey =
  | "smoking_status" | "age_group" | "gender"
  | "organ_category" | "bp_risk_category" | "region";

export type Slicers = Record<SlicerKey, string[]>;

export const EMPTY_SLICERS: Slicers = {
  smoking_status: [], age_group: [], gender: [],
  organ_category: [], bp_risk_category: [], region: [],
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Filter the 5,339-record slice array by any slicer combination (multi-select each). */
export function applySlicers(records: BreakdownRecord[], s: Slicers): BreakdownRecord[] {
  return records.filter(
    (r) =>
      (!s.smoking_status.length || s.smoking_status.includes(r.smoking_status)) &&
      (!s.age_group.length || s.age_group.includes(r.age_group)) &&
      (!s.gender.length || s.gender.includes(r.gender)) &&
      (!s.organ_category.length || s.organ_category.includes(r.organ_category)) &&
      (!s.bp_risk_category.length || s.bp_risk_category.includes(r.bp_risk_category)) &&
      (!s.region.length || s.region.includes(r.region)),
  );
}

/** Distinct option values present in the slice array (Region has no slicer_values entry in JSON). */
export function distinctValues(records: BreakdownRecord[], key: keyof BreakdownRecord): string[] {
  return [...new Set(records.map((r) => r[key] as string))].sort();
}

export interface FilteredKpis {
  totalPatients: number;
  activeSmokers: number;
  activeSmokerPct: number;
  organCategories: number;
  distinctConditions: number;
  diagnosedPatients: number;
  diagnosedPct: number;
  avgCholesterol: number;
  avgSystolic: number;
  avgDiastolic: number;
  avgBmi: number;
  avgRestingHr: number;
  stage2Count: number;
  highRiskPct: number;
}

/** recharts v3 formatter adapter — normalizes ValueType payloads to numbers. */
export const valueFormatter =
  (fn: (n: number) => string) =>
  ((v: unknown) => fn(Number(v))) as never;

/** Core KPI measures — DAX equivalents over the filtered fact slice. */
export function computeKpis(records: BreakdownRecord[]): FilteredKpis {
  const n = sum(records.map((r) => r.count));
  const avg = (m: keyof BreakdownRecord) => (n ? sum(records.map((r) => r[m] as number)) / n : 0);
  const active = sum(records.filter((r) => r.smoking_status === "Current Smoker").map((r) => r.count));
  const stage2 = sum(records.filter((r) => r.bp_risk_category === "Stage 2 Hypertension").map((r) => r.count));
  return {
    totalPatients: n,
    activeSmokers: active,
    activeSmokerPct: (active / n) * 100,
    organCategories: new Set(records.map((r) => r.organ_category)).size,
    distinctConditions: new Set(
      records.map((r) => r.diagnosed_condition).filter((c) => c !== SENTINEL_CONDITION)).size,
    diagnosedPatients: sum(records.map((r) => r.has_condition_count)),
    diagnosedPct: (sum(records.map((r) => r.has_condition_count)) / n) * 100,
    avgCholesterol: avg("cholesterol_mg_dl_sum"),
    avgSystolic: avg("systolic_bp_sum"),
    avgDiastolic: avg("diastolic_bp_sum"),
    avgBmi: avg("bmi_sum"),
    avgRestingHr: avg("resting_heart_rate_sum"),
    stage2Count: stage2,
    highRiskPct: (stage2 / n) * 100,
  };
}

export interface CohortStats {
  patients: number;
  diagnosed: number;
  diagnosedPct: number;
  stage2: number;
  stage2Pct: number;
  avgCholesterol: number;
  avgSystolic: number;
  avgDiastolic: number;
  avgBmi: number;
  avgRestingHr: number;
}

export function cohortStats(records: BreakdownRecord[]): CohortStats {
  const n = sum(records.map((r) => r.count));
  const avg = (m: keyof BreakdownRecord) =>
    n ? sum(records.map((r) => r[m] as number)) / n : 0;
  const diagnosed = sum(records.map((r) => r.has_condition_count));
  const stage2 = records.filter((r) => r.bp_risk_category === "Stage 2 Hypertension");
  const s2n = sum(stage2.map((r) => r.count));
  return {
    patients: n,
    diagnosed,
    diagnosedPct: n ? (diagnosed / n) * 100 : 0,
    stage2: s2n,
    stage2Pct: n ? (s2n / n) * 100 : 0,
    avgCholesterol: avg("cholesterol_mg_dl_sum"),
    avgSystolic: avg("systolic_bp_sum"),
    avgDiastolic: avg("diastolic_bp_sum"),
    avgBmi: avg("bmi_sum"),
    avgRestingHr: avg("resting_heart_rate_sum"),
  };
}

/** Grouped cohort stats by one record key, ordered by a canonical order list. */
export function groupBy(records: BreakdownRecord[], key: keyof BreakdownRecord, order?: string[]): [string, CohortStats][] {
  const buckets = new Map<string, BreakdownRecord[]>();
  for (const r of records) {
    const k = r[key] as string;
    (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(r);
  }
  const keys = [...new Set(records.map((r) => r[key] as string))];
  keys.sort((a, b) => {
    if (order) return order.indexOf(a) - order.indexOf(b);
    return a.localeCompare(b);
  });
  return keys.map((k) => [k, cohortStats(buckets.get(k) ?? [])]);
}

/** bp_risk_category counts for one bucket of records (100%-stacked BP charts). */
export function bpDistribution(records: BreakdownRecord[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const bp of BP_ORDER) out[bp] = 0;
  for (const r of records) out[r.bp_risk_category] = (out[r.bp_risk_category] ?? 0) + r.count;
  return out;
}

/** BP-risk mix per age group, faceted by smoking status: {status: {age: {bp: count}}} */
export function bpByAgePerStatus(records: BreakdownRecord[]) {
  const out: Record<string, Record<string, Record<string, number>>> = {};
  for (const s of STATUS_ORDER) {
    out[s] = {};
    for (const a of AGE_ORDER) {
      out[s][a] = bpDistribution(records.filter(
        (r) => r.smoking_status === s && r.age_group === a));
    }
  }
  return out;
}

/** Age Group × Gender × Smoking-Status cohort table with Stage 2 rates. */
export function ageGenderStatusTable(records: BreakdownRecord[]) {
  const rows: { age_group: string; gender: string; smoking_status: string; stats: CohortStats }[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    const k = `${r.age_group}|${r.gender}|${r.smoking_status}`;
    if (seen.has(k)) continue;
    seen.add(k);
    rows.push({
      age_group: r.age_group,
      gender: r.gender,
      smoking_status: r.smoking_status,
      stats: cohortStats(records.filter(
        (x) => x.age_group === r.age_group && x.gender === r.gender && x.smoking_status === r.smoking_status)),
    });
  }
  rows.sort((a, b) =>
    AGE_ORDER.indexOf(a.age_group) - AGE_ORDER.indexOf(b.age_group) ||
    a.gender.localeCompare(b.gender) ||
    STATUS_ORDER.indexOf(a.smoking_status) - STATUS_ORDER.indexOf(b.smoking_status));
  return rows;
}

/** Diagnosed-condition top list from the slice array (filter-respecting). */
export function conditionCounts(records: BreakdownRecord[]) {
  const by = new Map<string, { condition: string; organ: string; count: number; activeSmokers: number }>();
  for (const r of records) {
    if (r.diagnosed_condition === SENTINEL_CONDITION) continue;
    const cur = by.get(r.diagnosed_condition) ?? { condition: r.diagnosed_condition, organ: r.organ_category, count: 0, activeSmokers: 0 };
    cur.count += r.has_condition_count;
    if (r.smoking_status === "Current Smoker") cur.activeSmokers += r.has_condition_count;
    by.set(r.diagnosed_condition, cur);
  }
  return [...by.values()].sort((a, b) => b.count - a.count);
}
