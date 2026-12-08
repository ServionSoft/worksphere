import { jsPDF } from "jspdf";
import type { ScopeVersion } from "@/lib/api/workspace-api";
import { formatCurrency } from "@/lib/format";

type ProposalPdfOptions = {
  version: ScopeVersion;
  projectName?: string;
  clientName?: string;
  agencyName?: string;
  /** Include internal developer budgets (staff only). */
  includeInternalBudgets?: boolean;
};

function money(amount: number, currency: string) {
  try {
    return formatCurrency(amount, currency);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function safeFilename(name: string) {
  return name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 80);
}

/**
 * Build and download a client proposal PDF (browser-side).
 */
export function downloadProposalPdf(opts: ProposalPdfOptions) {
  const {
    version,
    projectName,
    clientName,
    agencyName,
    includeInternalBudgets = false,
  } = opts;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxW = pageW - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed <= pageH - margin) return;
    doc.addPage();
    y = margin;
  };

  const writeWrapped = (
    text: string,
    fontSize: number,
    style: "normal" | "bold" = "normal",
    color: [number, number, number] = [30, 30, 30]
  ) => {
    const body = (text || "—").trim() || "—";
    doc.setFont("helvetica", style);
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(body, maxW) as string[];
    const lineH = fontSize * 1.35;
    ensureSpace(lines.length * lineH + 4);
    for (const line of lines) {
      doc.text(line, margin, y);
      y += lineH;
    }
  };

  const gap = (n = 10) => {
    y += n;
  };

  const section = (label: string, body: string) => {
    ensureSpace(36);
    writeWrapped(label, 10, "bold", [100, 100, 110]);
    gap(4);
    writeWrapped(body, 11, "normal");
    gap(14);
  };

  // Header
  writeWrapped(agencyName || "WorkSphere", 9, "normal", [120, 120, 130]);
  gap(6);
  writeWrapped(version.title || "Client proposal", 18, "bold", [20, 20, 25]);
  gap(4);
  const meta = [
    projectName ? `Project: ${projectName}` : null,
    clientName ? `Client: ${clientName}` : null,
    `Version ${version.versionNumber}`,
    `Status: ${version.status.replace(/_/g, " ")}`,
  ]
    .filter(Boolean)
    .join("  ·  ");
  writeWrapped(meta, 10, "normal", [90, 90, 100]);
  gap(8);
  doc.setDrawColor(220, 220, 225);
  doc.line(margin, y, pageW - margin, y);
  gap(16);

  section("Objectives", version.objectives);
  section("Structured scope", version.structuredScope);

  if (version.deliverables?.length) {
    section("Deliverables", version.deliverables.map((d) => `• ${d}`).join("\n"));
  }

  section("Payment terms", version.paymentTerms);
  section("Timeline", version.timelineSummary);

  writeWrapped(
    `Total · ${money(version.totalClientPrice, version.currency)}`,
    12,
    "bold",
    [20, 20, 25]
  );
  gap(16);

  writeWrapped("Milestones", 12, "bold", [20, 20, 25]);
  gap(8);

  const milestones = [...(version.milestones ?? [])].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );

  for (let i = 0; i < milestones.length; i++) {
    const m = milestones[i];
    ensureSpace(80);
    writeWrapped(`${i + 1}. ${m.title}`, 11, "bold");
    gap(3);
    if (m.description?.trim()) {
      writeWrapped(m.description, 10);
      gap(3);
    }
    if (m.deliverables?.length) {
      writeWrapped(
        m.deliverables.map((d) => `• ${d}`).join("\n"),
        10,
        "normal",
        [70, 70, 80]
      );
      gap(3);
    }
    if (m.acceptanceCriteria?.trim()) {
      writeWrapped(`Acceptance: ${m.acceptanceCriteria}`, 9, "normal", [70, 70, 80]);
      gap(3);
    }
    const priceLine = [
      money(m.clientPrice, m.currency || version.currency),
      m.estimatedDays != null ? `${m.estimatedDays} days` : null,
      includeInternalBudgets && m.developerBudget != null
        ? `internal ${money(m.developerBudget, m.currency || version.currency)}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
    writeWrapped(priceLine, 10, "bold", [40, 40, 50]);
    gap(14);
  }

  // Footer page numbers
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 150);
    doc.text(
      `Page ${p} of ${pages}`,
      pageW / 2,
      pageH - 24,
      { align: "center" }
    );
  }

  const base =
    safeFilename(version.title || projectName || "proposal") || "proposal";
  doc.save(`${base}-v${version.versionNumber}.pdf`);
}
