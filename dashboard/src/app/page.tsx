"use client";

import { useMemo, useState } from "react";
import AiAnalystDrawer from "@/components/AiAnalystDrawer";
import DataModelDaxTab from "@/components/DataModelDaxTab";
import DemographicsTab from "@/components/DemographicsTab";
import KpiStrip from "@/components/KpiStrip";
import OverviewTab from "@/components/OverviewTab";
import BiomarkersTab from "@/components/BiomarkersTab";
import Sidebar, { type View } from "@/components/Sidebar";
import SlicerBar, { SLICER_LABELS } from "@/components/SlicerBar";
import {
  AGE_ORDER, applySlicers, BP_ORDER, cohortStats, computeKpis, conditionCounts, distinctValues,
  EMPTY_SLICERS, groupBy, STATUS_COLORS, STATUS_ORDER, type SlicerKey, type Slicers,
} from "@/lib/daxEngine";
import type { Aggregates, StatisticalFindings } from "@/lib/types";
import aggregatesJson from "@/data/dashboard_aggregates.json";
import findingsJson from "@/data/statistical_findings.json";

const aggregates = aggregatesJson as unknown as Aggregates;
const findings = findingsJson as unknown as StatisticalFindings;

const REGIONS = ["Central", "East", "North", "South", "West"];

export default function Home() {
  const [view, setView] = useState<View>("overview");
  const [slicers, setSlicers] = useState<Slicers>(EMPTY_SLICERS);

  const filtered = useMemo(() => applySlicers(aggregates.breakdown, slicers), [slicers]);
  const kpis = useMemo(() => computeKpis(filtered), [filtered]);
  const [aiOpen, setAiOpen] = useState(false);

  // AI context highlights — every value computed from the filtered slice (parity engine)
  const aiHighlights = useMemo(() => {
    const top = conditionCounts(filtered)[0];
    const organTop = groupBy(filtered, "organ_category");
    const strongest = findings.anova_biomarkers
      .filter((a) => a.significant).sort((a, b) => a.p_anova - b.p_anova)[0];
    return [
      { label: "Top Diagnosed Condition", value: top ? `${top.condition} · ${top.count.toLocaleString()} patients` : "None in slice" },
      { label: "Largest Organ Cohort", value: organTop.length ? `${organTop.sort((a, b) => b[1].patients - a[1].patients)[0][0]} · ${Math.max(...organTop.map(([, s]) => s.patients)).toLocaleString()} patients` : "—",
      },
      { label: "Stage 2 Hypertension", value: `${kpis.stage2Count.toLocaleString()} patients (${kpis.highRiskPct.toFixed(1)}%)` },
      ...(strongest ? [{
        label: "Strongest Verified Biomarker Lift",
        value: `${strongest.biomarker} +${strongest.current_minus_never.toFixed(1)} in current smokers (p = ${strongest.p_anova.toExponential(1)})`,
      }] : []),
    ];
  }, [filtered, kpis.stage2Count, kpis.highRiskPct]);

  const globalKpis = useMemo(() => aggregates.kpis as unknown as Record<string, number>, []);

  const options: Record<SlicerKey, string[]> = {
    smoking_status: aggregates.slicer_values.smoking_status.sort((a, b) => STATUS_ORDER.indexOf(a) - STATUS_ORDER.indexOf(b)),
    age_group: aggregates.slicer_values.age_group.sort((a, b) => AGE_ORDER.indexOf(a) - AGE_ORDER.indexOf(b)),
    gender: aggregates.slicer_values.gender,
    organ_category: aggregates.slicer_values.organ_category,
    bp_risk_category: aggregates.slicer_values.bp_risk_category.sort((a, b) => BP_ORDER.indexOf(a) - BP_ORDER.indexOf(b)),
    region: distinctValues(aggregates.breakdown, "region").sort((a, b) => REGIONS.indexOf(a) - REGIONS.indexOf(b)),
  };

  const toggle = (key: SlicerKey, value: string) =>
    setSlicers((s) => ({
      ...s,
      [key]: s[key].includes(value) ? s[key].filter((v) => v !== value) : [...s[key], value],
    }));

  const filteredStats = cohortStats(filtered);

  return (
    <div className="flex min-h-screen">
      <Sidebar view={view} onViewChange={setView} onAskAI={() => setAiOpen(true)} datasetRows={aggregates.row_count} fieldCount={15} />
      <main className="min-w-0 flex-1">
        <SlicerBar
          options={options}
          slicers={slicers}
          onToggle={toggle}
          onReset={() => setSlicers(EMPTY_SLICERS)}
          totalCount={aggregates.row_count}
          filteredCount={filteredStats.patients}
        />

        <KpiStrip kpis={kpis} totalCount={aggregates.row_count} />

        <div className="px-5 pb-8">
          <div className="mb-3 flex items-baseline gap-3">
            <h1 className="text-lg font-semibold text-ink">{viewTitle(view)}</h1>
            <span className="font-mono text-[11px] tabular-nums text-muted">
              avg BP {filteredStats.avgSystolic.toFixed(1)}/{filteredStats.avgDiastolic.toFixed(1)} · avg chol{" "}
              {filteredStats.avgCholesterol.toFixed(1)} · Stage 2 {filteredStats.stage2Pct.toFixed(1)}%
            </span>
            {Object.keys(SLICER_LABELS).some((k) => slicers[k as SlicerKey].length) && (
              <span className="flex items-center gap-1.5 text-[10px] text-brand">
                {STATUS_ORDER.filter((s) => slicers.smoking_status.includes(s) || !slicers.smoking_status.length).map((s) => (
                  <span key={s} className="inline-block h-2 w-2 rounded-full" style={{ background: STATUS_COLORS[s] }} />
                ))}
                slicers active — all cards &amp; charts re-derived from the filtered slice
              </span>
            )}
          </div>
          <div className="h-px bg-line" />
          <div className="pt-4">
            {view === "overview" && <OverviewTab records={filtered} findings={findings} />}
            {view === "biomarkers" && <BiomarkersTab records={filtered} aggregates={aggregates} findings={findings} />}
            {view === "demographics" && <DemographicsTab records={filtered} />}
            {view === "model" && <DataModelDaxTab aggregates={aggregates} kpis={kpis} totalPatients={aggregates.row_count} />}
          </div>
        </div>
      </main>

      <AiAnalystDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        slicers={slicers}
        sliceKpis={kpis}
        highlights={aiHighlights}
        globalKpis={globalKpis}
        findings={findings}
        totalCount={aggregates.row_count}
        dateSummary={{
          dailyCounts: aggregates.summaries.demographics.date_summary.daily_counts,
          monthlyStats: aggregates.summaries.demographics.date_summary.monthly_stats,
        }}
      />
    </div>
  );
}

function viewTitle(view: View): string {
  switch (view) {
    case "overview": return "Overview";
    case "biomarkers": return "Clinical Biomarkers";
    case "demographics": return "Demographics & Regions";
    case "model": return "Data Model & DAX";
  }
}
