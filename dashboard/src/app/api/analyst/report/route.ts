/**
 * POST /api/analyst/report — renders a clean clinical PDF report of an
 * AI Clinical Assistant conversation + the exact slicer/KPI context it used.
 * Server-side via pdfkit; the API key never appears in this payload.
 */
import PDFDocument from "pdfkit";
import { NextResponse } from "next/server";

const TEAL = "#0F766E";
const INK = "#0F172A";
const SLATE = "#334155";
const MUTED = "#64748B";
const LINE = "#E2E8F0";

const PAGE_L = 72;
const PAGE_R = 523;
const PAGE_B = 790;

interface ReportBody {
  generatedAt?: string;
  slicers?: Record<string, string[]>;
  sliceKpis?: { label: string; value: string }[];
  globalKpis?: { label: string; value: string }[];
  highlights?: { label: string; value: string }[];
  messages?: { role: "user" | "assistant"; content: string }[];
}

// ---- minimal markdown renderer for pdfkit (## heads, -, 1., **bold**, *italic*) ----
interface Run { text: string; bold?: boolean; italic?: boolean }

function inlineRuns(src: string): Run[] {
  const runs: Run[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*\n]+)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    if (m.index > last) runs.push({ text: src.slice(last, m.index) });
    if (m[1] !== undefined) runs.push({ text: m[1], bold: true });
    else runs.push({ text: m[2], italic: true });
    last = m.index + m[0].length;
  }
  if (last < src.length) runs.push({ text: src.slice(last) });
  return runs;
}

class Flow {
  doc: PDFKit.PDFDocument;
  constructor(doc: PDFKit.PDFDocument) {
    this.doc = doc;
  }

  ensure(h: number) {
    if (this.doc.y + h > PAGE_B) this.doc.addPage();
  }

  spacing(h: number) {
    this.doc.y += h;
    this.ensure(20);
  }

  /** Word-wrapped rich text: bold runs render bold+teal, flow returns to next line. */
  rich(runs: Run[], x: number, width: number, size: number, color: string) {
    const doc = this.doc;
    const lineH = size * 1.5;
    const words = runs.flatMap((r) =>
      r.text.split(/\s+/).filter(Boolean).map((t) => ({ t, bold: r.bold, italic: r.italic })));
    let cx = x;
    let y = doc.y;
    for (const w of words) {
      doc.font(w.bold ? "Helvetica-Bold" : w.italic ? "Helvetica-Oblique" : "Helvetica").fontSize(size);
      const wWidth = doc.widthOfString(`${w.t} `);
      if (cx + wWidth > x + width && cx > x) {
        cx = x;
        y += lineH;
        if (y + lineH > PAGE_B) { doc.addPage(); y = 72; }
      }
      doc.fillColor(w.bold ? TEAL : color).font(w.bold ? "Helvetica-Bold" : w.italic ? "Helvetica-Oblique" : "Helvetica")
        .text(`${w.t} `, cx, y, { lineBreak: false });
      cx += wWidth;
    }
    doc.font("Helvetica").fontSize(size).fillColor(color);
    doc.y = y + lineH;
  }

  heading(text: string, size = 11.5) {
    this.ensure(size * 2.5);
    this.doc.font("Helvetica-Bold").fontSize(size).fillColor(TEAL)
      .text(text, PAGE_L, this.doc.y + 2, { width: PAGE_R - PAGE_L });
    this.doc.y += size * 1.6;
  }

  bullet(runs: Run[]) {
    this.ensure(18);
    const y = this.doc.y;
    this.doc.font("Helvetica-Bold").fontSize(9.6).fillColor(TEAL).text("•", PAGE_L, y + 2);
    this.doc.y = y;
    this.rich(runs, PAGE_L + 14, PAGE_R - PAGE_L - 14, 9.6, SLATE);
  }
}

function sectionHeader(flow: Flow, title: string) {
  flow.spacing(10);
  flow.doc.font("Helvetica-Bold").fontSize(12.5).fillColor(INK)
    .text(title, PAGE_L, flow.doc.y);
  flow.doc.y += 18;
  flow.doc.moveTo(PAGE_L, flow.doc.y).lineTo(PAGE_R, flow.doc.y)
    .lineWidth(1).strokeColor(TEAL).stroke();
  flow.doc.y += 12;
}

function kvTable(flow: Flow, rows: { label: string; value: string }[], cols: number) {
  if (!rows.length) return;
  const colW = (PAGE_R - PAGE_L) / cols;
  for (let i = 0; i < rows.length; i += cols) {
    const slice = rows.slice(i, i + cols);
    flow.ensure(40);
    const y = flow.doc.y;
    slice.forEach((r, j) => {
      const x = PAGE_L + j * colW;
      const doc = flow.doc;
      doc.font("Helvetica").fontSize(6.8).fillColor(MUTED)
        .text(r.label.toUpperCase(), x, y + 2, { width: colW - 10 });
      doc.font("Helvetica-Bold").fontSize(11).fillColor(TEAL)
        .text(r.value, x, y + 15, { width: colW - 10 });
    });
    flow.doc.moveTo(PAGE_L, y + 34).lineTo(PAGE_R, y + 34)
      .lineWidth(0.5).strokeColor(LINE).stroke();
    flow.doc.y = y + 42;
  }
}

function qAndA(flow: Flow, messages: ReportBody["messages"]) {
  for (const m of messages ?? []) {
    const content = m.content.trim();
    if (!content) continue;
    if (m.role === "user") {
      const textH = flow.doc.heightOfString(content, { width: 420 }) + 30;
      flow.ensure(textH + 8);
      const y = flow.doc.y;
      flow.doc.roundedRect(PAGE_L, y, PAGE_R - PAGE_L, textH, 6)
        .fillAndStroke("#F0FDFA", TEAL);
      flow.doc.fillColor(TEAL).font("Helvetica-Bold").fontSize(7.5)
        .text("QUESTION", PAGE_L + 12, y + 8);
      flow.doc.fillColor(INK).font("Helvetica").fontSize(9.6)
        .text(content, PAGE_L + 12, y + 22, { width: 420 });
      flow.doc.y = y + textH + 14;
      flow.ensure(24);
    } else {
      for (const raw of content.split("\n")) {
        const line = raw.replace(/\s+$/, "").trim();
        if (!line) { flow.spacing(4); continue; }
        if (/^#{1,6}\s/.test(line)) {
          flow.heading(line.replace(/^#{1,6}\s/, ""));
          continue;
        }
        if (/^[-*]\s/.test(line) || /^\d+\.\s/.test(line)) {
          flow.bullet(inlineRuns(line.replace(/^([-*]|\d+\.)\s+/, "")));
          continue;
        }
        flow.ensure(18);
        flow.rich(inlineRuns(line), PAGE_L, PAGE_R - PAGE_L, 9.6, SLATE);
        flow.spacing(2);
      }
      flow.spacing(8);
    }
  }
}

export async function POST(req: Request) {
  let body: ReportBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request", message: "Invalid JSON body." }, { status: 400 });
  }
  const msgs = (body.messages ?? []).filter((m) => m.content?.trim());
  if (!msgs.some((m) => m.role === "assistant")) {
    return NextResponse.json(
      { error: "bad_request", message: "No assistant answer to include in the report." },
      { status: 400 },
    );
  }

  const doc = new PDFDocument({
    size: "A4", layout: "portrait",
    margins: { top: 72, bottom: 0, left: 72, right: 72 },
    bufferPages: true,
  });
  const flow = new Flow(doc);
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  const applied = (Object.entries(body.slicers ?? {}).filter(([, v]) => v.length))
    .map(([k, v]) => `${k}: ${v.join(", ")}`);
  const contextLine = applied.length
    ? `Filtered slice — ${applied.join("  ·  ")}`
    : "Full 10,000-patient cohort · Unfiltered";

  // Header band (page 1)
  doc.rect(0, 0, 595.28, 92).fill(TEAL);
  doc.font("Helvetica-Bold").fontSize(17).fillColor("#FFFFFF")
    .text("Clinical Assistant — Analysis Report", 72, 30);
  doc.font("Helvetica").fontSize(8.5).fillColor("#99F6E4")
    .text(`Smoking & Health Cohort (10,000 patients) · ${body.generatedAt ?? new Date().toISOString().slice(0, 10)}`, 72, 52)
    .text(contextLine.length > 110 ? `${contextLine.slice(0, 110)}…` : contextLine, 72, 66, { width: 450 });
  doc.y = 110;

  sectionHeader(flow, "Filtered Slice KPIs (parity-verified)");
  kvTable(flow, body.sliceKpis ?? [], 4);
  sectionHeader(flow, "Global Cohort Baseline");
  kvTable(flow, body.globalKpis ?? [], 4);
  if (body.highlights?.length) {
    sectionHeader(flow, "Key Context Highlights");
    for (const h of body.highlights) {
      flow.ensure(16);
      flow.rich([{ text: `${h.label}:`, bold: true }, { text: ` ${h.value}` }], PAGE_L, PAGE_R - PAGE_L, 9, SLATE);
      flow.spacing(2);
    }
  }
  sectionHeader(flow, "Clinical Q&A");
  qAndA(flow, msgs);

  // Footer on every page
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.font("Helvetica").fontSize(6.5).fillColor(MUTED)
      .text("All figures derived from the parity-tested aggregates engine (10,000 patients). For internal case-study use; not medical advice.", PAGE_L, 800, { width: PAGE_R - PAGE_L, align: "center" });
    doc.font("Helvetica").fontSize(7.5).fillColor(MUTED)
      .text(`Clinical Assistant Report · Page ${i + 1} of ${range.count}`, PAGE_L, 814, { width: PAGE_R - PAGE_L, align: "center" });
  }

  doc.end();
  const pdf = await done;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Clinical_Assistant_Report_${new Date().toISOString().slice(0, 10)}.pdf"`,
    },
  });
}
