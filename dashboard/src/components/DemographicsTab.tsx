"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ChartCard from "./ChartCard";
import { ageGenderStatusTable, groupBy, STATUS_COLORS, valueFormatter } from "@/lib/daxEngine";
import type { BreakdownRecord } from "@/lib/types";

const INK = "#334155";
const GRID = "#E2E8F0";

export default function DemographicsTab({ records }: { records: BreakdownRecord[] }) {
  const table = ageGenderStatusTable(records);
  const byRegion = groupBy(records.filter((r) => r.region !== ""), "region");
  const peak = table.length ? table.reduce((a, b) => (b.stats.stage2Pct > a.stats.stage2Pct ? b : a)) : null;

  return (
    <div className="flex flex-col gap-4">
      <ChartCard
        title="Age Group × Gender × Smoking Status — Cohort Breakdown"
        subtitle={peak ? `Peak exposure: ${peak.age_group} ${peak.gender} ${peak.smoking_status} at ${peak.stats.stage2Pct.toFixed(1)}% Stage 2 hypertension (rows >30% highlighted)` : ""}
      >
        <div className="max-h-[480px] overflow-auto rounded-lg border border-line">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-canvas text-[10px] uppercase tracking-wide text-muted">
              <tr className="[&>th]:border-b [&>th]:border-line [&>th]:px-3 [&>th]:py-2">
                <th>Age Group</th>
                <th>Gender</th>
                <th>Smoking Status</th>
                <th className="text-right">Patients</th>
                <th className="text-right">Diagnosed %</th>
                <th className="text-right">Stage 2 HTN %</th>
                <th className="w-40">Risk</th>
              </tr>
            </thead>
            <tbody>
              {table.map((row) => {
                const hot = row.stats.stage2Pct > 30;
                const warm = !hot && row.stats.stage2Pct > 25;
                return (
                  <tr
                    key={`${row.age_group}|${row.gender}|${row.smoking_status}`}
                    className={`[&>td]:border-b [&>td]:border-line/60 [&>td]:px-3 [&>td]:py-2 ${
                      hot ? "bg-risk-s2/5" : warm ? "bg-risk-elevated/5" : ""
                    }`}
                  >
                    <td className="font-medium text-ink">{row.age_group}</td>
                    <td>{row.gender}</td>
                    <td>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium"
                        style={{ background: `${STATUS_COLORS[row.smoking_status]}18`, color: STATUS_COLORS[row.smoking_status] }}
                      >
                        {row.smoking_status}
                      </span>
                    </td>
                    <td className="text-right font-mono tabular-nums">{row.stats.patients.toLocaleString()}</td>
                    <td className="text-right font-mono tabular-nums">{row.stats.diagnosedPct.toFixed(1)}%</td>
                    <td className={`text-right font-mono font-semibold tabular-nums ${hot ? "text-risk-s2" : warm ? "text-risk-elevated" : "text-slate-body"}`}>
                      {row.stats.stage2Pct.toFixed(1)}%
                    </td>
                    <td>
                      <div className="h-1.5 w-full rounded-full bg-line">
                        <div
                          className="h-1.5 rounded-full"
                          style={{
                            width: `${Math.min(100, row.stats.stage2Pct * 2.5)}%`,
                            background: hot ? "#DC2626" : warm ? "#D97706" : "#0F766E",
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <ChartCard
        title="Regional Prevalence Comparison"
        subtitle="Stage 2 hypertension rate & diagnosed-condition rate per region (filtered slice)"
      >
        <div className="grid grid-cols-1 md:grid-cols-2">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={byRegion.map(([r, st]) => ({ region: r, stage2: st.stage2Pct }))}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="region" tick={{ fontSize: 11, fill: INK }} />
              <YAxis tick={{ fontSize: 11, fill: INK }} domain={[15, 30]} tickFormatter={(v: number) => `${v}%`} />
              <Tooltip formatter={valueFormatter((v) => `${v.toFixed(1)}%`)} contentStyle={{ fontSize: 11, borderRadius: 8, border: `1px solid ${GRID}` }} />
              <Bar dataKey="stage2" name="Stage 2 HTN %" radius={[4, 4, 0, 0]} barSize={38}>
                {byRegion.map(([r, st]) => (
                  <Cell
                    key={r}
                    fill={st.stage2Pct === Math.max(...byRegion.map(([, x]) => x.stage2Pct)) ? "#DC2626" : "#0F766E"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={byRegion.map(([r, st]) => ({ region: r, diagnosed: st.diagnosedPct }))}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="region" tick={{ fontSize: 11, fill: INK }} />
              <YAxis tick={{ fontSize: 11, fill: INK }} domain={[50, 62]} tickFormatter={(v: number) => `${v}%`} />
              <Tooltip formatter={valueFormatter((v) => `${v.toFixed(1)}%`)} contentStyle={{ fontSize: 11, borderRadius: 8, border: `1px solid ${GRID}` }} />
              <Bar dataKey="diagnosed" name="Diagnosed %" fill="#0284C7" radius={[4, 4, 0, 0]} barSize={38} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
    </div>
  );
}
