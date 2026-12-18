import { jsPDF } from "jspdf";
import type { ReportDocument } from "@/lib/stationMergeReport";

const M = 14;
const LINE = 4.4;

/** Rendert den Abschlussbericht als A4-PDF: je Abschnitt eine Tabelle, mit Seitenumbruch und Seitenzahlen. */
export function mergeReportPdf(doc: ReportDocument, footer: string): Blob {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const width = pageW - 2 * M;
  let y = M + 4;

  const ensure = (h: number) => { if (y + h > pageH - 16) { pdf.addPage(); y = M + 4; } };

  pdf.setFont("helvetica", "bold").setFontSize(16).setTextColor(20, 40, 70);
  pdf.text(doc.title, M, y);
  y += 7;
  pdf.setFont("helvetica", "normal").setFontSize(10).setTextColor(80, 80, 80);
  for (const line of pdf.splitTextToSize(doc.subtitle, width) as string[]) { pdf.text(line, M, y); y += 5; }
  y += 2;

  doc.sections.forEach((section, index) => {
    const cols = section.columns.length;
    const first = cols <= 2 ? 0.38 : cols === 3 ? 0.34 : cols === 4 ? 0.4 : 0.24;
    const widths = section.columns.map((_, i) => (i === 0 ? width * first : (width * (1 - first)) / (cols - 1)));
    const drawRow = (cells: string[], header: boolean, stripe: boolean) => {
      pdf.setFont("helvetica", header ? "bold" : "normal").setFontSize(8.5);
      const wrapped = cells.map((c, i) => pdf.splitTextToSize(c, widths[i] - 3) as string[]);
      const h = Math.max(...wrapped.map((w) => w.length)) * LINE + 2.4;
      ensure(h);
      if (header) { pdf.setFillColor(20, 40, 70); pdf.rect(M, y, width, h, "F"); pdf.setTextColor(255, 255, 255); }
      else {
        if (stripe) { pdf.setFillColor(244, 246, 249); pdf.rect(M, y, width, h, "F"); }
        pdf.setTextColor(30, 30, 30);
      }
      let x = M;
      wrapped.forEach((lines, i) => {
        lines.forEach((l, li) => pdf.text(l, x + 1.5, y + 4 + li * LINE));
        x += widths[i];
      });
      y += h;
    };

    if (index > 0) {
      ensure(22);
      y += 5;
      pdf.setFont("helvetica", "bold").setFontSize(11).setTextColor(20, 40, 70);
      pdf.text(section.title, M, y);
      y += 3;
    }
    drawRow(section.columns, true, false);
    if (section.rows.length === 0) drawRow(section.columns.map((_, i) => (i === 0 ? "—" : "")), false, false);
    section.rows.forEach((row, i) => drawRow(row, false, i % 2 === 1));
  });

  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setFont("helvetica", "normal").setFontSize(8).setTextColor(120, 120, 120);
    pdf.text(footer, M, pageH - 8);
    pdf.text(`${p} / ${pages}`, pageW - M, pageH - 8, { align: "right" });
  }
  return pdf.output("blob");
}
