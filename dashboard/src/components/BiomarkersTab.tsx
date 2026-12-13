"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ChartCard from "./ChartCard";
import { cohortStats, STATUS_COLORS, STATUS_ORDER, valueFormatter } from "@/lib/daxEngine";
import type { Aggregates, BreakdownRecord, StatisticalFindings } from "@/lib/types";

const INK = "#334155";
const GRID = "#E2E8F0";

const BIOMARKERS = [
  { key: "avgSystolic", label: "Systolic BP", unit: "mmHg", anovaMatch: "Systolic" },
  { key: "avgDiastolic", label: "Diastolic BP", unit: "mmHg", anovaMatch: "Diastolic" },
  { key: "avgCholesterol", label: "Total Cholesterol", unit: "mg/dL", anovaMatch: "Cholesterol" },
  { key: "avgBmi", label: "BMI", unit: "kg/m²", anovaMatch: "BMI" },
  { key: "avgRestingHr", label: "Resting Heart Rate", unit: "bpm", anovaMatch: "Heart Rate" },
] as const;

export default function BiomarkersTab({
  records, aggregates, findings,
}: {
  records: BreakdownRecord[];
  aggregates: Aggregates;
  findings: StatisticalFindings;
}) {
  const byStatus = STATUS_ORDER.map((s) => {
    const rec = records.filter((r) => r.smoking_status === s);
    return [s, cohortStats(rec)] as const;
  });

  const anovaBy = new Map(findings.anova_biomarkers.map((a) => [a.biomarker, a]));
  const getAnova = (match: string) =>
    [...anovaBy.values()].find((a) => a.biomarker.includes(match));

  const grad = findings.pack_years_gradient.find((g) => g.outcome === "Stage 2 Hypertension")!;
  const doseRows = [
    { q: "Q1 low (≤3.3)", stage2: grad.q1_low },
    { q: "Q2 (≤9.5)", stage2: grad.q2 },
    { q: "Q3 (≤19.8)", stage2: grad.q3 },
    { q: "Q4 high (>19.8)", stage2: grad.q4_high },
  ];
  const intensity = aggregates.summaries.clinical_biomarkers.smoking_intensity_tiers;
  const matrix = aggregates.summaries.clinical_biomarkers.organ_condition_matrix;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
        {BIOMARKERS.map((b) => {
          const a = getAnova(b.anovaMatch);
          return (
            <div key={b.key} className="rounded-xl border border-line bg-card p-3.5">
              <div className="mb-2 flex items-start justify-between">
                <div>
                  <div className="text-xs font-semibold text-ink">{b.label}</div>
                  <div className="text-[10px] text-muted">{b.unit}</div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold ${
                    a?.significant ? "bg-risk-s2/10 text-risk-s2" : "bg-line text-muted"
                  }`}
                >
                  {a?.significant ? "p < 0.001" : "n.s."}
                </span>
              </div>
              <div className="flex gap-2.5">
                {byStatus.map(([s, st]) => (
                  <div key={s} className="flex items-end gap-0.5">
                    <div className="flex flex-col items-center gap-1">
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-ink">
                        {st[b.key].toFixed(1)}
                      </span>
                      <div
                        className="w-5 rounded-t"
                        style={{
                          height: `${8 + (st[b.key] / Math.max(...byStatus.map(([, x]) => x[b.key]))) * 52}px`,
                          background: STATUS_COLORS[s],
                          opacity: s === "Current Smoker" && a?.significant ? 1 : 0.55,
                        }}
                      />
                      <span className="text-[8px] text-muted">{s.split(" ")[0]}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard
          title="Pack-Years Dose–Response — Stage 2 Hypertension"
          subtitle={`Cumulative exposure quartiles among ${findings.n_pack_years_exposed.toLocaleString()} exposed smokers: ${grad.q1_low.toFixed(1)}% → ${grad.q4_high.toFixed(1)}% (χ² trend p = ${grad.p_trend.toExponential(1)})`}
        >
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={doseRows}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="q" tick={{ fontSize: 10, fill: INK }} />
              <YAxis tick={{ fontSize: 11, fill: INK }} tickFormatter={(v: number) => `${v}%`} domain={[15, 40]} />
              <Tooltip formatter={valueFormatter((v) => `${v.toFixed(1)}%`)} contentStyle={{ fontSize: 11, borderRadius: 8, border: `1px solid ${GRID}` }} />
              <Line type="monotone" dataKey="stage2" name="Stage 2 HTN" stroke="#DC2626" strokeWidth={2.5} dot={{ r: 5, fill: "#DC2626" }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Daily Intensity Is Flat — duration is the signal"
          subtitle="Stage 2 HTN rate by cigarettes/day intensity tier (Spearman ρ ≈ 0 for intensity vs. ρ = +0.09 for years)"
        >
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={intensity.map((t) => ({ tier: t.smoking_intensity_tier, stage2: t.stage2_pct }))}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="tier" tick={{ fontSize: 10, fill: INK }} type="category" />
              <YAxis tick={{ fontSize: 11, fill: INK }} domain={[0, 32]} tickFormatter={(v: number) => `${v}%`} />
              <Tooltip formatter={valueFormatter((v) => `${v.toFixed(1)}%`)} contentStyle={{ fontSize: 11, borderRadius: 8, border: `1px solid ${GRID}` }} />
              <Bar dataKey="stage2" name="Stage 2 HTN %" fill="#0284C7" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <ChartCard
        title="Organ Category × Diagnosed Condition — Risk Matrix"
        subtitle="Patient burden with Stage 2 hypertension & active-smoker concentration per condition (global slices apply to Organ Category)"
      >
        <div className="max-h-[420px] overflow-auto rounded-lg border border-line">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-canvas text-[10px] uppercase tracking-wide text-muted">
              <tr className="[&>th]:border-b [&>th]:border-line [&>th]:px-3 [&>th]:py-2">
                <th>Organ</th>
                <th>Diagnosed Condition</th>
                <th className="text-right">Patients</th>
                <th className="text-right">Stage 2 HTN</th>
                <th className="text-right">Active Smokers</th>
                <th className="text-right">Avg SBP</th>
                <th className="text-right">Avg Chol.</th>
              </tr>
            </thead>
            <tbody>
              {matrix.map((m, i) => (
                <tr key={i} className="[&>td]:border-b [&>td]:border-line/60 [&>td]:px-3 [&>td]:py-2 text-slate-body odd:bg-canvas/50">
                  <td className="font-medium text-ink">{m.organ_category}</td>
                  <td>{m.diagnosed_condition}</td>
                  <td className="text-right font-mono tabular-nums">{m.count.toLocaleString()}</td>
                  <td className={`text-right font-mono tabular-nums ${m.stage2_pct > 28 ? "font-bold text-risk-s2" : m.stage2_pct > 25 ? "text-risk-s1" : ""}`}>
                    {m.stage2_pct.toFixed(1)}%
                  </td>
                  <td className="text-right font-mono tabular-nums">{m.active_smoker_pct.toFixed(1)}%</td>
                  <td className="text-right font-mono tabular-nums">{m.avg_systolic_bp.toFixed(1)}</td>
                  <td className="text-right font-mono tabular-nums">{m.avg_cholesterol.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
}
