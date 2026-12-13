"use client";

import {
  Activity, BrainCircuit, Database, LayoutDashboard, Stethoscope, Users,
} from "lucide-react";

export type View = "overview" | "biomarkers" | "demographics" | "model";

const NAV: { id: View; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "biomarkers", label: "Clinical Biomarkers", icon: Stethoscope },
  { id: "demographics", label: "Demographics & Regions", icon: Users },
  { id: "model", label: "Data Model & DAX", icon: Database },
];

export default function Sidebar({
  view, onViewChange, onAskAI, datasetRows, fieldCount,
}: {
  view: View;
  onViewChange: (v: View) => void;
  onAskAI: () => void;
  datasetRows: number;
  fieldCount: number;
}) {

  return (
    <aside className="flex h-screen w-[248px] shrink-0 flex-col border-r border-line bg-card px-4 py-5">
      <div className="mb-6 flex items-center gap-2.5 px-1">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-white">
          <Activity className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold">SapphireIQ</div>
          <div className="text-[11px] text-muted">Smoking &amp; Health BI</div>
          <div className="mt-0.5 text-[10px] italic text-muted">Prepared by Priyanshu Sawant</div>
        </div>
      </div>

      <div className="mb-4 inline-flex items-center gap-1.5 self-start rounded-full bg-canvas px-2.5 py-1 text-[11px] font-medium text-slate-body ring-1 ring-line">
        <Users className="h-3 w-3" />
        {datasetRows.toLocaleString()} Patients · {fieldCount} Fields
      </div>

      <nav className="flex flex-col gap-1">
        {NAV.map((n) => (
          <button
            key={n.id}
            onClick={() => onViewChange(n.id)}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors ${
              view === n.id
                ? "bg-brand text-white"
                : "text-slate-body hover:bg-canvas hover:text-ink"
            }`}
          >
            <n.icon className="h-4 w-4" />
            {n.label}
          </button>
        ))}
      </nav>

      <div className="mt-auto">
        <button
          onClick={onAskAI}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-brand to-sky px-3 py-2.5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
        >
          <BrainCircuit className="h-4 w-4" />
          Ask Clinical Assistant
        </button>
        <p className="mt-2 text-center text-[10px] text-muted">NVIDIA NIM · answers date, region & KPI questions</p>
      </div>
    </aside>
  );
}
