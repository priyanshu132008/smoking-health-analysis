"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ChartCard from "./ChartCard";
import {
  AGE_ORDER, bpDistribution, conditionCounts, groupBy, STATUS_COLORS, STATUS_ORDER, valueFormatter,
} from "@/lib/daxEngine";
import type { BreakdownRecord, StatisticalFindings } from "@/lib/types";

const INK = "#334155";
const GRID = "#E2E8F0";
const BP_COLORS: Record<string, string> = {
  Normal: "#16A34A", Elevated: "#D97706", "Stage 1 Hypertension": "#EA580C", "Stage 2 Hypertension": "#DC2626",
};

function fmtPct(x: number) {
  return `${x.toFixed(1)}%`;
}

export default function OverviewTab({
  records, findings,
}: {
  records: BreakdownRecord[];
  findings: StatisticalFindings;
}) {
  const byStatus = groupBy(records, "smoking_status", STATUS_ORDER);
  const byAge = groupBy(records, "age_group", AGE_ORDER);
  const topConditions = conditionCounts(records).slice(0, 10);
  const byOrgan = groupBy(records, "organ_category");

  const sig = findings.anova_biomarkers.filter((a) => a.significant)
    .sort((a, b) => a.p_anova - b.p_anova);
  const chi = findings.chi_square.find(
    (c) => c.comparison === "Smoking Status × Diagnosed Condition (binary)");

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard
          title="Smoking Status vs. Diagnosed-Condition Prevalence"
          subtitle="Share of patients with any diagnosed condition, by smoking group (filtered slice)"
        >
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={byStatus.map(([s, st]) => ({ status: s, prevalence: st.diagnosedPct, patients: st.patients }))}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="status" tick={{ fontSize: 11, fill: INK }} tickFormatter={(v: string) => v.replace(" Smoked", "").replace("Current", "Current")} />
              <YAxis tick={{ fontSize: 11, fill: INK }} tickFormatter={(v: number) => `${v}%`} domain={[0, 70]} />
              <Tooltip
                formatter={valueFormatter((v) => `${v.toFixed(1)}%`)}
                contentStyle={{ fontSize: 11, borderRadius: 8, border: `1px solid ${GRID}` }}
              />
              <Bar dataKey="prevalence" name="prevalence" radius={[4, 4, 0, 0]} barSize={56}>
                {byStatus.map(([s]) => (
                  <Cell key={s} fill={STATUS_COLORS[s]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Biomarker Lift in Current Smokers — statistically verified"
          subtitle={`χ² across smoking groups vs any diagnosis: p = ${(chi?.p_value ?? 0).toFixed(2)} (n.s.) — the signal is in the ACC/AHA biomarkers, not the diagnosis flag`}
        >
          <div className="flex flex-col gap-2">
            {sig.slice(0, 4).map((a) => (
              <div key={a.biomarker} className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2">
                <span className="text-xs font-medium text-slate-body">{a.biomarker}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold tabular-nums text-risk-s2">
                    +{a.current_minus_never.toFixed(1)} <span className="text-[10px] text-muted">vs never</span>
                  </span>
                  <span className="rounded-full bg-risk-s2/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-risk-s2">
                    p = {a.p_anova.toExponential(1)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </ChartCard>
      </div>

      <ChartCard
        title="ACC/AHA BP Risk Distribution across Age Groups"
        subtitle="100% stacked; Normal → Elevated → Stage 1 → Stage 2 (filtered slice)"
      >
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={byAge.map(([a, st]) => {
            const bp = bpDistribution(records.filter((r) => r.age_group === a));
            const n = st.patients || 1;
            return {
              age: a,
              Normal: (bp.Normal / n) * 100,
              Elevated: (bp.Elevated / n) * 100,
              "Stage 1": (bp["Stage 1 Hypertension"] / n) * 100,
              "Stage 2": (bp["Stage 2 Hypertension"] / n) * 100,
            };
          })}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="age" tick={{ fontSize: 11, fill: INK }} />
            <YAxis tick={{ fontSize: 11, fill: INK }} tickFormatter={(v: number) => `${v}%`} domain={[0, 100]} />
            <Tooltip
              formatter={valueFormatter((v) => `${v.toFixed(1)}%`)}
              contentStyle={{ fontSize: 11, borderRadius: 8, border: `1px solid ${GRID}` }}
            />
            <Bar dataKey="Normal" stackId="bp" fill={BP_COLORS.Normal} />
            <Bar dataKey="Elevated" stackId="bp" fill={BP_COLORS.Elevated} />
            <Bar dataKey="Stage 1" stackId="bp" fill={BP_COLORS["Stage 1 Hypertension"]} />
            <Bar dataKey="Stage 2" stackId="bp" fill={BP_COLORS["Stage 2 Hypertension"]} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        <div className="mt-2 flex flex-wrap gap-3">
          {Object.entries(BP_COLORS).map(([k, c]) => (
            <span key={k} className="flex items-center gap-1.5 text-[10px] text-muted">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c }} />
              {k === "Normal" ? "Normal" : k === "Elevated" ? "Elevated" : k === "Stage 1 Hypertension" ? "Stage 1" : "Stage 2"}
            </span>
          ))}
        </div>
      </ChartCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard title="Top Diagnosed Conditions" subtitle="Patient burden of diagnosed conditions (excl. sentinel · filtered slice)">
          <ResponsiveContainer width="100%" height={Math.max(200, topConditions.length * 26)}>
            <BarChart data={topConditions.map((c) => ({ condition: c.condition, patients: c.count }))} layout="vertical">
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 10, fill: INK }} />
              <YAxis type="category" dataKey="condition" width={150} tick={{ fontSize: 10.5, fill: INK }} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8, border: `1px solid ${GRID}` }} />
              <Bar dataKey="patients" fill="#0284C7" radius={[0, 4, 4, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Organ Category Breakdown" subtitle="Patients & Stage 2 hypertension rate by organ system (two scales, two charts)">
          <div className="grid grid-cols-1 md:grid-cols-2">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={byOrgan.map(([o, st]) => ({ organ: o.replace("No Recorded Organ Condition", "No Organ"), patients: st.patients }))} margin={{ bottom: 4 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="organ" tick={{ fontSize: 9, fill: INK }} interval={0} tickMargin={4} />
                <YAxis tick={{ fontSize: 10, fill: INK }} />
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8, border: `1px solid ${GRID}` }} />
                <Bar dataKey="patients" name="Patients" fill="#0F766E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={byOrgan.map(([o, st]) => ({ organ: o.replace("No Recorded Organ Condition", "No Organ"), stage2: st.stage2Pct }))} margin={{ bottom: 4 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="organ" tick={{ fontSize: 9, fill: INK }} interval={0} tickMargin={4} />
                <YAxis tick={{ fontSize: 10, fill: INK }} tickFormatter={(v: number) => `${v.toFixed(0)}%`} />
                <Tooltip formatter={valueFormatter((v) => fmtPct(v))} contentStyle={{ fontSize: 11, borderRadius: 8, border: `1px solid ${GRID}` }} />
                <Bar dataKey="stage2" name="Stage 2 HTN %" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
