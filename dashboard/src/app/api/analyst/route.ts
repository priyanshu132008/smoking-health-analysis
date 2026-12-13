/**
 * POST /api/analyst — SapphireIQ AI Clinical Analyst (server-side only).
 * NVIDIA NIM chat-completions proxy; never exposes the API key to the client.
 */
import { NextResponse } from "next/server";

const BASE_URL = process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1";
const MODEL = process.env.NVIDIA_MODEL || process.env.NVIDIA_NIM_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b";
const TIMEOUT_MS = 60_000;
const MAX_MESSAGES = 20;

interface AnalystBody {
  messages?: { role: "user" | "assistant"; content: string }[];
  activeSlicers?: Record<string, string[]>;
  sliceKpis?: Record<string, number>;
  sliceHighlights?: { label: string; value: string }[];
  globalKpis?: Record<string, number>;
  statisticalFindings?: unknown;
  dailyCounts?: Record<string, number>;
  monthlyStats?: unknown[];
}

function systemPrompt(b: AnalystBody): string {
  const slicers = b.activeSlicers ?? {};
  const active = Object.entries(slicers).filter(([, v]) => v.length);
  const sliceFilter = active.length
    ? `The user has ACTIVE SLICERS applied: ${JSON.stringify(Object.fromEntries(active))}. Explicitly note when you are describing the filtered slice, and compare against the global 10,000-patient baseline where useful.`
    : "No slicers are active — the user is looking at the FULL 10,000-patient cohort (unfiltered).";

  return [
    "You are the Clinical Assistant for the Smoking & Health Analysis dataset (10,000 patients × 15 fields: Patient, Age, Gender, Region, Diagnosis Date, Smoking Status, Cigarettes/Day, Years Smoking, Organ Category, Diagnosed Condition, Cholesterol, Systolic/Diastolic BP, BMI, Resting Heart Rate).",
    "You are embedded in an executive BI dashboard used by clinical and management stakeholders.",
    "",
    "COVERAGE RULE: you can answer ANY question about this dataset — any diagnosis date (daily patient counts), any month or year, any region, any category combination (smoking status, age group, gender, organ category, BP risk category, diagnosed condition), and every listed KPI. Use the DAILY_COUNTS and MONTHLY_STATS sections to answer date questions exactly, and the SLICE/ORGAN/DEMOGRAPHIC sections for category questions.",
    "",
    "GROUNDING RULES (strict):",
    "1. Cite ONLY exact numbers taken from the VERIFIED CONTEXT below (sliceKpis, sliceHighlights, globalKpis, statisticalFindings, DAILY_COUNTS, MONTHLY_STATS). Never invent, extrapolate, or approximate statistics.",
    "2. All numbers in the context are computed by a parity-tested aggregation engine (weighted by patient counts) — trust them over your prior knowledge.",
    "3. If a question cannot be answered from the context, say so and answer qualitatively WITHOUT numbers, or suggest which slicers the user could apply.",
    "",
    `SLICER STATE: ${sliceFilter}`,
    "",
    "VERIFIED CONTEXT (authoritative — use only these numbers):",
    `CURRENT_SLICE_KPIS = ${JSON.stringify(b.sliceKpis ?? {})}`,
    `CURRENT_SLICE_HIGHLIGHTS = ${JSON.stringify(b.sliceHighlights ?? [])}`,
    `GLOBAL_BASELINE_KPIS = ${JSON.stringify(b.globalKpis ?? {})}`,
    "STATISTICAL_FINDINGS (hypothesis tests, dose-response, demographics) = ",
    `${typeof b.statisticalFindings === "string" ? b.statisticalFindings : JSON.stringify(b.statisticalFindings ?? {})}`,
    "DATE_GROUNDING.DAILY_COUNTS (diagnosis date -> patients admitted that day) = ",
    `${JSON.stringify(b.dailyCounts ?? {})}`,
    "DATE_GROUNDING.MONTHLY_STATS (per diagnosis month: patients, active smokers, diagnosed%, stage2%, avg systolic, by region) = ",
    `${JSON.stringify(b.monthlyStats ?? {})}`,
    "",
    "RESPONSE STYLE: concise executive-clinical briefing. Bold the key numbers. Use short sections or bullets. Always end with 1-3 actionable clinical / healthcare-management takeaways.",
  ].join("\n");
}

export async function POST(req: Request) {
  const apiKey = process.env.NVIDIA_API_KEY || process.env.NVIDIA_NIM_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "missing_api_key",
        message:
          "AI Analyst not configured. Copy dashboard/.env.example to dashboard/.env.local and set NVIDIA_API_KEY (NVIDIA NIM).",
      },
      { status: 503 },
    );
  }

  let body: AnalystBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request", message: "Invalid JSON body." }, { status: 400 });
  }

  const history = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_MESSAGES);
  if (!history.length) {
    return NextResponse.json({ error: "bad_request", message: "messages[] is empty." }, { status: 400 });
  }

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const upstream = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      signal: abort.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "system", content: systemPrompt(body) }, ...history],
        temperature: 0.4,
        top_p: 0.9,
        max_tokens: 1024,
      }),
    });

    if (upstream.status === 429) {
      return NextResponse.json(
        { error: "rate_limited", message: "NVIDIA NIM is rate-limiting right now. Wait a few seconds and retry." },
        { status: 503 },
      );
    }
    if (!upstream.ok) {
      return NextResponse.json(
        { error: "upstream_error", message: `NVIDIA NIM returned ${upstream.status}. Retrying may help.` },
        { status: 502 },
      );
    }

    const data = (await upstream.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return NextResponse.json(
        { error: "empty_response", message: "The model returned no content. Please retry." },
        { status: 502 },
      );
    }
    return NextResponse.json({ role: "assistant", content });
  } catch (err) {
    const aborted = err instanceof Error && err.name === "AbortError";
    return NextResponse.json(
      {
        error: aborted ? "timeout" : "network_error",
        message: aborted
          ? "The analyst request timed out (60s). Try a narrower question or retry."
          : "Could not reach NVIDIA NIM. Check your connection and retry.",
      },
      { status: 502 },
    );
  } finally {
    clearTimeout(timer);
  }
}
