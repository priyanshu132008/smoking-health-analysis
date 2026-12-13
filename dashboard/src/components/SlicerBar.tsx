"use client";

import { ChevronDown, Filter, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import type { SlicerKey, Slicers } from "@/lib/daxEngine";

export const SLICER_LABELS: Record<SlicerKey, string> = {
  smoking_status: "Smoking Status",
  age_group: "Age Group",
  gender: "Gender",
  organ_category: "Organ Category",
  bp_risk_category: "BP Risk Category",
  region: "Region",
};

export default function SlicerBar({
  options, slicers, onToggle, onReset, totalCount, filteredCount,
}: {
  options: Record<SlicerKey, string[]>;
  slicers: Slicers;
  onToggle: (key: SlicerKey, value: string) => void;
  onReset: () => void;
  totalCount: number;
  filteredCount: number;
}) {
  const [open, setOpen] = useState<SlicerKey | null>(null);
  const activeCount = Object.values(slicers).flat().length;
  const activePills = (Object.keys(SLICER_LABELS) as SlicerKey[])
    .flatMap((k) => slicers[k].map((v) => ({ key: k, value: v })));

  return (
    <div className="border-b border-line bg-card px-5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Filter className="h-3.5 w-3.5 text-muted" />
        {(Object.keys(SLICER_LABELS) as SlicerKey[]).map((k) => (
          <div key={k} className="relative">
            <button
              onClick={() => setOpen(open === k ? null : k)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                slicers[k].length ? "border-brand bg-brand/5 text-brand" : "border-line text-slate-body hover:border-muted"
              }`}
            >
              {SLICER_LABELS[k]}
              {slicers[k].length > 0 && <span className="font-mono text-[10px]">{slicers[k].length}</span>}
              <ChevronDown className="h-3 w-3" />
            </button>
            {open === k && (
              <div className="absolute left-0 z-30 mt-1 max-h-72 w-56 overflow-auto rounded-xl border border-line bg-card p-1.5 shadow-lg">
                {options[k].map((v) => {
                  const checked = slicers[k].includes(v);
                  return (
                    <label
                      key={v}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-body hover:bg-canvas"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggle(k, v)}
                        className="h-3.5 w-3.5 accent-[#0F766E]"
                      />
                      {v}
                      {checked && <X className="ml-auto h-3 w-3 text-brand" />}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        <button
          onClick={onReset}
          disabled={activeCount === 0}
          className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-slate-body transition-colors hover:border-risk-s2 hover:text-risk-s2 disabled:opacity-40 disabled:hover:border-line disabled:hover:text-slate-body"
        >
          <RotateCcw className="h-3 w-3" /> Reset All Slicers
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs tabular-nums text-slate-body">
          Showing <span className="font-semibold text-brand">{filteredCount.toLocaleString()}</span> of{" "}
          {totalCount.toLocaleString()} patients
        </span>
        {activePills.map((p) => (
          <button
            key={`${p.key}|${p.value}`}
            onClick={() => onToggle(p.key, p.value)}
            className="flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand"
          >
            {SLICER_LABELS[p.key]}: {p.value}
            <X className="h-2.5 w-2.5" />
          </button>
        ))}
      </div>
    </div>
  );
}
