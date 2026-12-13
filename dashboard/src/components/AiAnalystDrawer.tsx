"use client";

import { BrainCircuit, FileDown, RotateCcw, Send, Trash2, X, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FilteredKpis, Slicers } from "@/lib/daxEngine";
import type { StatisticalFindings } from "@/lib/types";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "Summarize key clinical risks in the current slicer selection",
  "Why does Stage 2 Hypertension rise with pack-years but not daily cigarettes?",
  "Which age and organ cohorts require priority screening?",
  "Compare active smokers vs. never smokers on biomarkers and diagnoses",
];

const SLICER_LABELS: Record<string, string> = {
  smoking_status: "Smoking", age_group: "Age", gender: "Gender",
  organ_category: "Organ", bp_risk_category: "BP Risk", region: "Region",
};

export default function AiAnalystDrawer({
  open, onClose, slicers, sliceKpis, highlights, globalKpis, findings, totalCount,
  dateSummary,
}: {
  open: boolean;
  onClose: () => void;
  slicers: Slicers;
  sliceKpis: FilteredKpis;
  highlights: { label: string; value: string }[];
  globalKpis: Record<string, number>;
  findings: StatisticalFindings;
  totalCount: number;
  dateSummary: { dailyCounts: Record<string, number>; monthlyStats: unknown[] };
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const activeSlicers = (Object.keys(SLICER_LABELS) as (keyof Slicers)[])
    .flatMap((k) => slicers[k].map((v) => ({ key: k, value: v })));

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next,
          activeSlicers: slicers,
          sliceKpis: {
            total_patients: sliceKpis.totalPatients,
            active_smokers: sliceKpis.activeSmokers,
            active_smoker_pct: +sliceKpis.activeSmokerPct.toFixed(2),
            diagnosed_patients: sliceKpis.diagnosedPatients,
            diagnosed_pct: +sliceKpis.diagnosedPct.toFixed(2),
            avg_cholesterol: +sliceKpis.avgCholesterol.toFixed(2),
            avg_systolic_bp: +sliceKpis.avgSystolic.toFixed(2),
            avg_diastolic_bp: +sliceKpis.avgDiastolic.toFixed(2),
            avg_bmi: +sliceKpis.avgBmi.toFixed(2),
            stage2_hypertension_count: sliceKpis.stage2Count,
            high_risk_cohort_pct: +sliceKpis.highRiskPct.toFixed(2),
            organ_categories: sliceKpis.organCategories,
            avg_resting_heart_rate: +sliceKpis.avgRestingHr.toFixed(2),
          },
          sliceHighlights: highlights,
          globalKpis,
          statisticalFindings: findings,
          dailyCounts: dateSummary.dailyCounts,
          monthlyStats: dateSummary.monthlyStats,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "The assistant could not respond. Please retry.");
      } else {
        setMessages([...next, { role: "assistant", content: data.content }]);
      }
    } catch {
      setError("Network error reaching the assistant. Please retry.");
    } finally {
      setBusy(false);
    }
  };

  const downloadReport = async () => {
    if (!messages.some((m) => m.role === "assistant")) return;
    setReportBusy(true);
    try {
      const res = await fetch("/api/analyst/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generatedAt: new Date().toISOString().slice(0, 10),
          slicers: slicers,
          sliceKpis: [
            { label: "Patients", value: sliceKpis.totalPatients.toLocaleString() },
            { label: "Active Smokers", value: `${sliceKpis.activeSmokers.toLocaleString()} (${sliceKpis.activeSmokerPct.toFixed(2)}%)` },
            { label: "Diagnosed", value: `${sliceKpis.diagnosedPatients.toLocaleString()} (${sliceKpis.diagnosedPct.toFixed(2)}%)` },
            { label: "Avg Cholesterol", value: `${sliceKpis.avgCholesterol.toFixed(1)} mg/dL` },
            { label: "Avg BP", value: `${sliceKpis.avgSystolic.toFixed(1)}/${sliceKpis.avgDiastolic.toFixed(1)} mmHg` },
            { label: "Avg BMI", value: sliceKpis.avgBmi.toFixed(1) },
            { label: "Stage 2 HTN", value: `${sliceKpis.stage2Count.toLocaleString()} (${sliceKpis.highRiskPct.toFixed(2)}%)` },
            { label: "Avg Resting HR", value: `${sliceKpis.avgRestingHr.toFixed(1)} bpm` },
          ],
          globalKpis: [
            { label: "Total Patients", value: globalKpis.total_patients?.toLocaleString() ?? "—" },
            { label: "Active Smokers", value: `${globalKpis.active_smokers?.toLocaleString() ?? "—"} (${globalKpis.active_smoker_pct ?? "—"}%)` },
            { label: "Diagnosed", value: `${globalKpis.diagnosed_patients?.toLocaleString() ?? "—"} (${globalKpis.diagnosed_pct ?? "—"}%)` },
            { label: "Stage 2 HTN", value: `${globalKpis.stage2_hypertension_count?.toLocaleString() ?? "—"} (${globalKpis.high_risk_cohort_pct ?? "—"}%)` },
            { label: "Avg Cholesterol", value: globalKpis.avg_cholesterol ? `${globalKpis.avg_cholesterol} mg/dL` : "—" },
            { label: "Avg BP", value: globalKpis.avg_systolic_bp ? `${globalKpis.avg_systolic_bp}/${globalKpis.avg_diastolic_bp} mmHg` : "—" },
          ],
          highlights,
          messages,
        }),
      });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Clinical_Assistant_Report_${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not generate the PDF report. Please retry.");
    } finally {
      setReportBusy(false);
    }
  };

  if (!open) return null;

  const kpiBanner = [
    { label: "Patients", value: sliceKpis.totalPatients.toLocaleString() },
    { label: "Active Smokers", value: `${sliceKpis.activeSmokerPct.toFixed(1)}%` },
    { label: "Avg BP", value: `${sliceKpis.avgSystolic.toFixed(0)}/${sliceKpis.avgDiastolic.toFixed(0)}` },
    { label: "Stage 2 HTN", value: `${sliceKpis.highRiskPct.toFixed(1)}%` },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]" onClick={onClose} />

      <aside className="relative flex h-full w-full max-w-lg flex-col border-l border-line bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
              <BrainCircuit className="h-4.5 w-4.5" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold">Clinical Assistant</div>
              <div className="text-[10px] text-muted">NVIDIA NIM · answers anything in the 10,000-patient dataset</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {messages.some((m) => m.role === "assistant") && (
              <button
                onClick={downloadReport}
                disabled={reportBusy}
                className="flex items-center gap-1 rounded-lg bg-brand px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
              >
                <FileDown className="h-3.5 w-3.5" />
                {reportBusy ? "Generating…" : "Download Report"}
              </button>
            )}
            {messages.length > 0 && (
              <button
                onClick={() => { setMessages([]); setError(null); }}
                className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] text-muted hover:bg-canvas hover:text-risk-s2"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear Chat
              </button>
            )}
            <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-canvas hover:text-ink">
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Active context banner */}
        <div className="border-b border-line bg-canvas px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {activeSlicers.length === 0 ? (
              <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-[10px] font-semibold text-brand">
                All {totalCount.toLocaleString()} Patients · Unfiltered
              </span>
            ) : (
              activeSlicers.map((p) => (
                <span key={`${p.key}|${p.value}`} className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand">
                  {SLICER_LABELS[p.key]}: {p.value}
                </span>
              ))
            )}
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {kpiBanner.map((k) => (
              <div key={k.label} className="rounded-lg bg-card px-2 py-1.5 ring-1 ring-line">
                <div className="font-mono text-[13px] font-semibold tabular-nums text-brand">{k.value}</div>
                <div className="text-[9px] text-muted">{k.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Transcript */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
          {messages.length === 0 && !busy && (
            <div className="flex h-full flex-col">
              <p className="text-xs text-muted">
                Ask anything — any diagnosis date, month, region, category or KPI. Answers cite only parity-verified numbers from the 10,000-patient dataset.
              </p>
              <div className="mt-3 flex flex-col gap-2">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => send(p)}
                    className="flex items-start gap-2 rounded-xl border border-line bg-canvas px-3 py-2.5 text-left text-xs text-slate-body transition-colors hover:border-brand hover:text-brand"
                  >
                    <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-3">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "ml-auto bg-brand text-white"
                    : "mr-auto bg-canvas text-slate-body ring-1 ring-line"
                }`}
              >
                {m.content}
              </div>
            ))}
            {busy && (
              <div className="mr-auto flex w-24 flex-col gap-1.5 rounded-2xl bg-canvas px-3.5 py-3 ring-1 ring-line">
                <div className="h-1.5 w-16 animate-pulse rounded bg-line" />
                <div className="h-1.5 w-14 animate-pulse rounded bg-line" />
                <div className="h-1.5 w-16 animate-pulse rounded bg-line" />
              </div>
            )}
          </div>
        </div>

        {/* Error banner */}
        {error && (
          <div className="mx-4 mb-2 rounded-xl border border-risk-s2/30 bg-risk-s2/5 px-3 py-2 text-[11px] text-risk-s2">
            {error}
            {error.includes("missing_api_key") && (
              <span className="mt-1 block text-[10px] text-muted">
                Run: <code className="font-mono">cp dashboard/.env.example dashboard/.env.local</code>, set{" "}
                <code className="font-mono">NVIDIA_API_KEY</code>, then restart the dev server.
              </span>
            )}
          </div>
        )}

        {/* Composer */}
        <div className="border-t border-line px-4 py-3">
          <form
            onSubmit={(e) => { e.preventDefault(); send(input); }}
            className="flex items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2 focus-within:border-brand"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={busy ? "Analyzing current slice…" : "Ask the clinical analyst…"}
              disabled={busy}
              className="w-full bg-transparent text-xs outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white disabled:opacity-40"
            >
              {busy ? <RotateCcw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
