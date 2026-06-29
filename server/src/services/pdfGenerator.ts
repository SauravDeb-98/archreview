import PdfPrinter from "pdfmake";
import { ReportData, statusToColor } from "./reportData.js";

// pdfmake requires font descriptors; we use Helvetica (built-in to PDF).
const fonts = {
  Helvetica: {
    normal: "Helvetica",
    bold: "Helvetica-Bold",
    italics: "Helvetica-Oblique",
    bolditalics: "Helvetica-BoldOblique",
  },
};

function hexToRgb(hex: string): string {
  return `#${hex}`;
}

function statusColor(status: string) {
  const { bg, fg } = statusToColor(status);
  return { fillColor: hexToRgb(bg), color: hexToRgb(fg) };
}

export async function generatePdfReport(data: ReportData): Promise<Buffer> {
  const printer = new PdfPrinter(fonts);

  const pendingItems = data.findings.filter(
    (f) => f.pendingText && f.pendingText.trim().length > 0
  );
  const remediationItems = data.findings.filter(
    (f) => f.remediationText && f.remediationText.trim().length > 0
  );

  // Findings table body
  const findingsTableBody: any[][] = [
    [
      { text: "Area", style: "tableHeader" },
      { text: "Status", style: "tableHeader" },
      { text: "What Was Found", style: "tableHeader" },
      { text: "Pending", style: "tableHeader" },
      { text: "Remediation / Next Action", style: "tableHeader" },
    ],
  ];
  for (const f of data.findings) {
    const sc = statusColor(f.status);
    const findingContent: any[] = [{ text: f.findingText, fontSize: 8.5 }];
    if (f.sourceRefs.length > 0) {
      findingContent.push({
        text: `\nSources: ${f.sourceRefs.join("; ")}`,
        fontSize: 7.5,
        color: "#6B7280",
        italics: true,
      });
    }
    findingsTableBody.push([
      { text: f.category, bold: true, fontSize: 8.5 },
      { text: f.status, bold: true, fontSize: 8.5, ...sc },
      findingContent,
      {
        text: f.pendingText || "None noted",
        fontSize: 8.5,
        color: f.pendingText ? "#1F2937" : "#94A3B8",
      },
      {
        text: f.remediationText || "No further action needed",
        fontSize: 8.5,
        color: f.remediationText ? "#1F2937" : "#94A3B8",
      },
    ]);
  }

  // Documents appendix table body
  const docsTableBody: any[][] = [
    [
      { text: "Document", style: "tableHeader" },
      { text: "Category", style: "tableHeader" },
    ],
  ];
  for (const d of data.documents) {
    docsTableBody.push([
      { text: d.filename, fontSize: 9 },
      { text: d.category, fontSize: 9 },
    ]);
  }

  const overallSc = statusColor(data.overallStatus);

  const docDefinition: any = {
    pageSize: "LETTER",
    pageMargins: [54, 60, 54, 50],
    defaultStyle: { font: "Helvetica", fontSize: 10, lineHeight: 1.3 },
    header: (currentPage: number) => {
      if (currentPage === 1) return null;
      return {
        columns: [
          {
            text: "ArchReview — Architecture Review Report",
            fontSize: 7,
            color: "#6B7280",
            margin: [54, 20, 0, 0],
          },
          {
            text: data.vendorName,
            fontSize: 7,
            color: "#6B7280",
            bold: true,
            alignment: "right",
            margin: [0, 20, 54, 0],
          },
        ],
      };
    },
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          text: "Confidential — Internal Use Only",
          fontSize: 7,
          color: "#6B7280",
          margin: [54, 0, 0, 0],
        },
        {
          text: `Page ${currentPage} of ${pageCount}`,
          fontSize: 7,
          color: "#6B7280",
          alignment: "right",
          margin: [0, 0, 54, 0],
        },
      ],
    }),
    styles: {
      sectionTitle: {
        fontSize: 16,
        bold: true,
        color: "#1E3A5F",
        margin: [0, 0, 0, 10] as [number, number, number, number],
      },
      subTitle: {
        fontSize: 12,
        bold: true,
        color: "#2563EB",
        margin: [0, 12, 0, 6] as [number, number, number, number],
      },
      tableHeader: {
        fillColor: "#1E3A5F",
        color: "#FFFFFF",
        bold: true,
        fontSize: 8.5,
      },
    },
    content: [
      // ===== COVER PAGE =====
      { text: "", margin: [0, 120, 0, 0] as [number, number, number, number] },
      {
        text: "ARCHITECTURE REVIEW REPORT",
        fontSize: 26,
        bold: true,
        color: "#1E3A5F",
        alignment: "center",
      },
      {
        text: data.vendorName,
        fontSize: 20,
        bold: true,
        color: "#2563EB",
        alignment: "center",
        margin: [0, 8, 0, 40] as [number, number, number, number],
      },
      {
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
          paddingLeft: () => 8,
          paddingRight: () => 8,
          paddingTop: () => 6,
          paddingBottom: () => 6,
        },
        alignment: "center",
        table: {
          widths: [140, 200],
          body: [
            [
              { text: "Review Requester", fillColor: "#F1F5F9", bold: true },
              data.requester,
            ],
            [
              { text: "Review Date", fillColor: "#F1F5F9", bold: true },
              data.reviewDate,
            ],
            [
              { text: "Engagement Type", fillColor: "#F1F5F9", bold: true },
              data.engagementType,
            ],
            [
              { text: "Data Classification", fillColor: "#F1F5F9", bold: true },
              data.dataClassification,
            ],
            [
              { text: "Hosting Model", fillColor: "#F1F5F9", bold: true },
              data.hostingModel,
            ],
            [
              { text: "Overall Posture", fillColor: "#F1F5F9", bold: true },
              {
                text: data.overallStatus,
                bold: true,
                ...overallSc,
              },
            ],
          ],
        },
      },
      { text: "", pageBreak: "after" },

      // ===== EXECUTIVE SUMMARY =====
      { text: "Executive Summary", style: "sectionTitle" },
      {
        canvas: [
          { type: "line", x1: 0, y1: 0, x2: 504, y2: 0, lineWidth: 1.5, lineColor: "#1E3A5F" },
        ],
        margin: [0, 0, 0, 10] as [number, number, number, number],
      },
      {
        text: [
          { text: "Vendor/Product: ", bold: true },
          data.vendorName,
        ],
      },
      {
        text: [
          { text: "Scope of Review: ", bold: true },
          data.scopeNotes,
        ],
        margin: [0, 0, 0, 8] as [number, number, number, number],
      },
      {
        text: "This report reflects an architecture-focused review only. It does not constitute a full security, compliance, or legal assessment.",
        italics: true,
        color: "#6B7280",
        fontSize: 9,
        margin: [0, 0, 0, 12] as [number, number, number, number],
      },
      { text: "Integration & Hosting Context", style: "subTitle" },
      {
        ul: [
          `Hosting model: ${data.hostingModel}`,
          `Data classification involved: ${data.dataClassification}`,
          `Deployment regions: ${data.regions}`,
          `Integration type: ${data.integrationType}`,
          ...(data.vendorUrl
            ? [`Vendor website reviewed: ${data.vendorUrl}`]
            : []),
        ],
        fontSize: 9.5,
      },
      { text: "", pageBreak: "after" },

      // ===== FINDINGS =====
      { text: "Findings by Architecture Review Category", style: "sectionTitle" },
      {
        canvas: [
          { type: "line", x1: 0, y1: 0, x2: 504, y2: 0, lineWidth: 1.5, lineColor: "#1E3A5F" },
        ],
        margin: [0, 0, 0, 10] as [number, number, number, number],
      },
      {
        text: 'Each finding is evidence-based and cites its source. "Insufficient Evidence" means the rubric item was not addressed in the materials provided.',
        italics: true,
        color: "#6B7280",
        fontSize: 8.5,
        margin: [0, 0, 0, 10] as [number, number, number, number],
      },
      {
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
          paddingLeft: () => 5,
          paddingRight: () => 5,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
        table: {
          headerRows: 1,
          widths: [70, 58, "*", 95, 90],
          body: findingsTableBody,
          dontBreakRows: true,
        },
      },
      { text: "", pageBreak: "after" },

      // ===== PENDING ITEMS =====
      { text: "Pending Items", style: "sectionTitle" },
      {
        canvas: [
          { type: "line", x1: 0, y1: 0, x2: 504, y2: 0, lineWidth: 1.5, lineColor: "#1E3A5F" },
        ],
        margin: [0, 0, 0, 10] as [number, number, number, number],
      },
      ...(pendingItems.length > 0
        ? [
            {
              ul: pendingItems.map(
                (f) => ({
                  text: [
                    { text: `${f.category}: `, bold: true },
                    f.pendingText,
                  ],
                })
              ),
              fontSize: 9.5,
            },
          ]
        : [{ text: "No outstanding pending items.", color: "#94A3B8" }]),
      { text: "", margin: [0, 20, 0, 0] as [number, number, number, number] },

      // ===== REMEDIATION ROADMAP =====
      { text: "Remediation Roadmap", style: "sectionTitle" },
      {
        canvas: [
          { type: "line", x1: 0, y1: 0, x2: 504, y2: 0, lineWidth: 1.5, lineColor: "#1E3A5F" },
        ],
        margin: [0, 0, 0, 10] as [number, number, number, number],
      },
      ...(remediationItems.length > 0
        ? [
            {
              ul: remediationItems.map(
                (f) => ({
                  text: [
                    { text: `${f.category}: `, bold: true },
                    f.remediationText,
                  ],
                })
              ),
              fontSize: 9.5,
            },
          ]
        : [{ text: "No remediation actions required.", color: "#94A3B8" }]),
      { text: "", pageBreak: "after" },

      // ===== APPENDIX =====
      { text: "Appendix: Documents Reviewed", style: "sectionTitle" },
      {
        canvas: [
          { type: "line", x1: 0, y1: 0, x2: 504, y2: 0, lineWidth: 1.5, lineColor: "#1E3A5F" },
        ],
        margin: [0, 0, 0, 10] as [number, number, number, number],
      },
      ...(data.documents.length > 0
        ? [
            {
              layout: {
                hLineWidth: () => 0.5,
                vLineWidth: () => 0.5,
                hLineColor: () => "#CBD5E1",
                vLineColor: () => "#CBD5E1",
                paddingLeft: () => 6,
                paddingRight: () => 6,
                paddingTop: () => 4,
                paddingBottom: () => 4,
              },
              table: {
                headerRows: 1,
                widths: ["*", "*"],
                body: docsTableBody,
              },
            },
          ]
        : [{ text: "No documents were uploaded for this review.", color: "#94A3B8" }]),
      ...(data.websiteUrls.length > 0
        ? [
            { text: "Public Vendor Website Sources", style: "subTitle" },
            {
              ul: data.websiteUrls.map(
                (u) => `Sourced from public vendor website: ${u}`
              ),
              fontSize: 9.5,
            },
          ]
        : []),
    ],
  };

  return new Promise((resolve, reject) => {
    const doc = printer.createPdfKitDocument(docDefinition);
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
