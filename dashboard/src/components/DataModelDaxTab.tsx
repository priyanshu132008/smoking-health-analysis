"use client";

import { Check, Copy, GitBranch, Search } from "lucide-react";
import { useMemo, useState } from "react";
import ChartCard from "./ChartCard";
import type { FilteredKpis } from "@/lib/daxEngine";
import type { Aggregates } from "@/lib/types";

/** Live evaluated value per DAX measure over the current filtered slice. */
function liveValue(name: string, kpis: FilteredKpis, totalPatients: number): string {
  switch (name) {
    case "Total Patients": return kpis.totalPatients.toLocaleString();
    case "Active Smokers": return kpis.activeSmokers.toLocaleString();
    case "Active Smoker %": return `${kpis.activeSmokerPct.toFixed(2)}%`;
    case "Organ Categories": return String(kpis.organCategories);
    case "Diagnosed Conditions": return kpis.diagnosedPatients.toLocaleString();
    case "Avg Cholesterol": return kpis.avgCholesterol.toFixed(2);
    case "High-Risk Cohort %": return `${kpis.highRiskPct.toFixed(2)}%`;
    case "Age Group": return `${kpis.totalPatients.toLocaleString()} rows bucketed`;
    case "BP Risk Category": return `${kpis.stage2Count.toLocaleString()} Stage 2 / ${totalPatients.toLocaleString()}`;
    default: return "—";
  }
}

export default function DataModelDaxTab({
  aggregates, kpis, totalPatients,
}: {
  aggregates: Aggregates;
  kpis: FilteredKpis;
  totalPatients: number;
}) {
  const dm = aggregates.summaries.data_model;
  const dims = dm.dimensions;
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const formulas = dm.dax_formulas.filter(
    (d) => d.name.toLowerCase().includes(query.toLowerCase()) ||
           d.formula.toLowerCase().includes(query.toLowerCase()));

  const copy = async (name: string, formula: string) => {
    try {
      await navigator.clipboard.writeText(formula);
      setCopied(name);
      setTimeout(() => setCopied(null), 1500);
    } catch { /* clipboard unavailable */ }
  };

  // Star-schema positions (SVG 820 x 330): fact center, 3 dims around
  const DIM_BOXES = useMemo(() => [
    { x: 40, y: 30, name: dims[0]?.table ?? "Dim_Demographics", rows: 826, cols: dims[0]?.columns.join(", ") ?? "" },
    { x: 40, y: 240, name: dims[1]?.table ?? "Dim_Smoking_Status", rows: 3, cols: dims[1]?.columns.join(", ") ?? "" },
    { x: 560, y: 30, name: dims[2]?.table ?? "Dim_Clinical_Condition", rows: 80, cols: dims[2]?.columns.join(", ") ?? "" },
  ], [dims]);

  return (
    <div className="flex flex-col gap-4">
      <ChartCard
        title="Star Schema Architecture"
        subtitle={`${dm.fact_table} (${totalPatients.toLocaleString()} rows, patient grain) — single-direction 1→* filters`}
      >
        <div className="overflow-x-auto">
          <svg viewBox="0 0 820 330" className="min-w-[720px]">
            <defs>
              <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
                <path d="M0,0 L8,3 L0,6" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
              </marker>
            </defs>
            {DIM_BOXES.map((d) => (
              <line key={`l-${d.name}`} x1={d.x + (d.x < 300 ? 220 : 0)} y1={d.y + 30}
                x2={410} y2={165} stroke="#94A3B8" strokeWidth={1.4} markerEnd="url(#arrow)" />
            ))}
            {DIM_BOXES.map((d) => (
              <g key={d.name}>
                <rect x={d.x} y={d.y} width="220" height="74" rx="10" fill="#F8FAFC" stroke="#E2E8F0" />
                <rect x={d.x} y={d.y} width="220" height="26" rx="10" fill="#0F766E" />
                <rect x={d.x} y={d.y + 16} width="220" height="10" fill="#0F766E" />
                <text x={d.x + 110} y={d.y + 18} textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="700" fontFamily="var(--font-inter)">
                  {d.name}
                </text>
                <text x={d.x + 10} y={d.y + 42} fontSize="10" fill="#334155" fontFamily="var(--font-jetbrains)">
                  {d.rows.toLocaleString()} rows
                </text>
                <text x={d.x + 10} y={d.y + 58} fontSize="9" fill="#64748B" fontFamily="var(--font-jetbrains)">
                  {d.cols.length > 40 ? `${d.cols.slice(0, 40)}…` : d.cols}
                </text>
                <text x={d.x + 168} y={d.y + 42} fontSize="9.5" fill="#0284C7" fontWeight="700" textAnchor="end">
                  1 → *
                </text>
              </g>
            ))}
            <g>
              <rect x="330" y="130" width="260" height="74" rx="10" fill="#0F172A" />
              <text x="460" y="152" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700" fontFamily="var(--font-inter)">
                Fact_Patient_Health
              </text>
              <text x="460" y="172" textAnchor="middle" fill="#7DD3FC" fontSize="10" fontFamily="var(--font-jetbrains)">
                {totalPatients.toLocaleString()} rows
              </text>
              <text x="460" y="192" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="var(--font-jetbrains)">
                3 FK keys + 7 numeric measures
              </text>
            </g>
            <rect x="264" y="228" width="292" height="21" rx="10.5" fill="#F8FAFC" />
            <text x="410" y="242" textAnchor="middle" fill="#334155" fontSize="10" fontWeight="500">
              Filter direction: Dim → Fact (single, one-way cross-filter)
            </text>
          </svg>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {dm.relationships.map((r) => (
            <span key={r} className="flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-[10px] text-slate-body ring-1 ring-line">
              <GitBranch className="h-3 w-3 text-sky" /> {r}
            </span>
          ))}
        </div>
      </ChartCard>

      <ChartCard
        title="DAX Formula Library"
        subtitle={`${dm.dax_formulas.length} calculated columns & measures — live-evaluated over the current slicer selection`}
      >
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2">
          <Search className="h-3.5 w-3.5 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search formulas…"
            className="w-full bg-transparent text-xs outline-none"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {formulas.map((d) => (
            <div key={d.name} className="rounded-xl border border-line bg-canvas p-3">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-ink">{d.name}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                    d.type === "Measure" ? "bg-sky/10 text-sky" : "bg-brand/10 text-brand"
                  }`}>
                    {d.type}
                  </span>
                </div>
                <button
                  onClick={() => copy(d.name, d.formula)}
                  className="flex items-center gap-1 text-[10px] text-muted hover:text-brand"
                >
                  {copied === d.name ? <Check className="h-3 w-3 text-brand" /> : <Copy className="h-3 w-3" />}
                  {copied === d.name ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="whitespace-pre-wrap break-words rounded-lg bg-white p-2.5 text-[10px] leading-[1.5] text-slate-body ring-1 ring-line font-mono">
                {d.formula}
              </pre>
              <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-muted">
                Live value:{" "}
                <span className="font-mono font-semibold tabular-nums text-brand">
                  {liveValue(d.name, kpis, totalPatients)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </ChartCard>
    </div>
  );
}
