"use client";

import { Cigarette, Gauge, HeartPulse, TrendingUp, Users, Wind } from "lucide-react";
import type { FilteredKpis } from "@/lib/daxEngine";

const fmt = (x: number, d = 1) => x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

export default function KpiStrip({ kpis, totalCount }: { kpis: FilteredKpis; totalCount: number }) {
  const cards: {
    label: string; value: string; sub?: string; danger?: boolean; icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { label: "Total Patients", value: kpis.totalPatients.toLocaleString(), icon: Users, sub: `of ${totalCount.toLocaleString()} in cohort` },
    { label: "Active Smokers", value: kpis.activeSmokers.toLocaleString(), sub: `${fmt(kpis.activeSmokerPct)}% of current slice`, danger: true, icon: Cigarette },
    { label: "Diagnosed Patients", value: kpis.diagnosedPatients.toLocaleString(), sub: `${fmt(kpis.diagnosedPct)}% prevalence`, icon: HeartPulse },
    { label: "Organ Categories", value: String(kpis.organCategories), sub: `${kpis.distinctConditions} distinct conditions`, icon: Wind },
    { label: "Avg Cholesterol", value: fmt(kpis.avgCholesterol), sub: "mg/dL", icon: Gauge },
    { label: "Avg Blood Pressure", value: `${fmt(kpis.avgSystolic)}/${fmt(kpis.avgDiastolic)}`, sub: "systolic/diastolic mmHg", icon: HeartPulse },
    { label: "High-Risk Cohort %", value: `${fmt(kpis.highRiskPct)}%`, sub: `${kpis.stage2Count.toLocaleString()} Stage 2 Hypertension`, danger: true, icon: TrendingUp },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 px-5 py-4 md:grid-cols-4 xl:grid-cols-7">
      {cards.map((c) => (
        <div key={c.label} className="rounded-xl border border-line bg-card p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <c.icon className={`h-4 w-4 ${c.danger ? "text-risk-s2" : "text-brand"}`} />
            {c.danger && <span className="rounded-full bg-risk-s2/10 px-1.5 py-0.5 text-[9px] font-semibold text-risk-s2">HIGH RISK</span>}
          </div>
          <div className={`font-mono text-xl font-semibold tabular-nums ${c.danger ? "text-risk-s2" : "text-brand"}`}>
            {c.value}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-body">{c.label}</div>
          {c.sub && <div className="text-[10px] text-muted">{c.sub}</div>}
        </div>
      ))}
    </div>
  );
}
