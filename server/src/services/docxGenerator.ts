import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  Header,
  Footer,
  AlignmentType,
  LevelFormat,
  HeadingLevel,
  BorderStyle,
  WidthType,
  ShadingType,
  VerticalAlign,
  PageNumber,
  PageBreak,
  TabStopType,
  TabStopPosition,
} from "docx";
import { ReportData, statusToColor } from "./reportData.js";

const PAGE_WIDTH_DXA = 12240; // US Letter
const PAGE_HEIGHT_DXA = 15840;
const MARGIN_DXA = 1080; // 0.75"
const CONTENT_WIDTH_DXA = PAGE_WIDTH_DXA - MARGIN_DXA * 2;

const border = { style: BorderStyle.SINGLE, size: 2, color: "CBD5E1" };
const cellBorders = { top: border, bottom: border, left: border, right: border };

function headerRow(labels: string[], widths: number[]): TableRow {
  return new TableRow({
    tableHeader: true,
    children: labels.map(
      (label, i) =>
        new TableCell({
          borders: cellBorders,
          width: { size: widths[i], type: WidthType.DXA },
          shading: { fill: "1E3A5F", type: ShadingType.CLEAR },
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          children: [
            new Paragraph({
              children: [new TextRun({ text: label, bold: true, color: "FFFFFF", size: 20 })],
            }),
          ],
        })
    ),
  });
}

function bodyCell(text: string, width: number, opts: { shading?: any; color?: string; bold?: boolean } = {}): TableCell {
  const lines = text.split("\n").filter((l) => l.length > 0);
  const paragraphs =
    lines.length > 0
      ? lines.map(
          (line) =>
            new Paragraph({
              children: [new TextRun({ text: line, size: 20, color: opts.color, bold: opts.bold })],
              spacing: { after: 60 },
            })
        )
      : [new Paragraph({ children: [new TextRun({ text: "—", size: 20, color: "94A3B8" })] })];

  return new TableCell({
    borders: cellBorders,
    width: { size: width, type: WidthType.DXA },
    shading: opts.shading,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    verticalAlign: VerticalAlign.CENTER,
    children: paragraphs,
  });
}

function sectionHeading(text: string): Paragraph {
  return new Paragraph({ text, heading: HeadingLevel.HEADING_1 });
}

function subHeading(text: string): Paragraph {
  return new Paragraph({ text, heading: HeadingLevel.HEADING_2 });
}

function bullet(text: string): Paragraph {
  return new Paragraph({
    numbering: { reference: "bullets", level: 0 },
    children: [new TextRun({ text, size: 21 })],
  });
}

export async function generateDocxReport(data: ReportData): Promise<Buffer> {
  const findingsTableWidths = [
    Math.round(CONTENT_WIDTH_DXA * 0.16), // Area
    Math.round(CONTENT_WIDTH_DXA * 0.13), // Status
    Math.round(CONTENT_WIDTH_DXA * 0.32), // What was found
    Math.round(CONTENT_WIDTH_DXA * 0.21), // Pending
    Math.round(CONTENT_WIDTH_DXA * 0.18), // Remediation
  ];
  // Ensure widths sum exactly to content width (rounding safety)
  const widthSum = findingsTableWidths.reduce((a, b) => a + b, 0);
  findingsTableWidths[findingsTableWidths.length - 1] += CONTENT_WIDTH_DXA - widthSum;

  const findingsRows: TableRow[] = [
    headerRow(["Area", "Status", "What Was Found", "Pending", "Remediation / Next Action"], findingsTableWidths),
  ];

  for (const finding of data.findings) {
    const { bg, fg } = statusToColor(finding.status);
    const sourceLine =
      finding.sourceRefs.length > 0 ? `\n\nSources: ${finding.sourceRefs.join("; ")}` : "";
    findingsRows.push(
      new TableRow({
        children: [
          bodyCell(finding.category, findingsTableWidths[0], { bold: true }),
          bodyCell(finding.status, findingsTableWidths[1], {
            shading: { fill: bg, type: ShadingType.CLEAR },
            color: fg,
            bold: true,
          }),
          bodyCell(finding.findingText + sourceLine, findingsTableWidths[2]),
          bodyCell(finding.pendingText || "None noted", findingsTableWidths[3]),
          bodyCell(finding.remediationText || "No further action needed", findingsTableWidths[4]),
        ],
      })
    );
  }

  // Pending items roll-up (flattened across categories where pendingText is non-empty)
  const pendingItems = data.findings.filter((f) => f.pendingText && f.pendingText.trim().length > 0);

  // Appendix: documents reviewed
  const apxWidths = [Math.round(CONTENT_WIDTH_DXA * 0.6), Math.round(CONTENT_WIDTH_DXA * 0.4)];
  apxWidths[1] += CONTENT_WIDTH_DXA - (apxWidths[0] + apxWidths[1]);
  const apxRows: TableRow[] = [headerRow(["Document", "Category"], apxWidths)];
  for (const doc of data.documents) {
    apxRows.push(
      new TableRow({
        children: [bodyCell(doc.filename, apxWidths[0]), bodyCell(doc.category, apxWidths[1])],
      })
    );
  }

  const overallColor = statusToColor(data.overallStatus);

  const coverRows: [string, string][] = [
    ["Review Requester", data.requester],
    ["Review Date", data.reviewDate],
    ["Engagement Type", data.engagementType],
    ["Data Classification", data.dataClassification],
    ["Hosting Model", data.hostingModel],
    ["Overall Posture", data.overallStatus],
  ];

  const doc = new Document({
    styles: {
      default: { document: { run: { font: "Arial", size: 22, color: "1F2937" } } },
      paragraphStyles: [
        {
          id: "Heading1",
          name: "Heading 1",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { size: 30, bold: true, font: "Arial", color: "1E3A5F" },
          paragraph: {
            spacing: { before: 320, after: 200 },
            outlineLevel: 0,
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "1E3A5F", space: 4 } },
          },
        },
        {
          id: "Heading2",
          name: "Heading 2",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { size: 25, bold: true, font: "Arial", color: "2563EB" },
          paragraph: { spacing: { before: 220, after: 140 }, outlineLevel: 1 },
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: "bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_WIDTH_DXA, height: PAGE_HEIGHT_DXA },
            margin: { top: MARGIN_DXA, right: MARGIN_DXA, bottom: MARGIN_DXA, left: MARGIN_DXA },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
                children: [
                  new TextRun({ text: "ArchReview — Architecture Review Report", size: 16, color: "6B7280" }),
                  new TextRun({ text: "\t" }),
                  new TextRun({ text: data.vendorName, size: 16, color: "6B7280", bold: true }),
                ],
                border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1", space: 4 } },
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
                children: [
                  new TextRun({ text: "Confidential — Internal Use Only", size: 16, color: "6B7280" }),
                  new TextRun({ text: "\t" }),
                  new TextRun({ text: "Page ", size: 16, color: "6B7280" }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "6B7280" }),
                  new TextRun({ text: " of ", size: 16, color: "6B7280" }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: "6B7280" }),
                ],
              }),
            ],
          }),
        },
        children: [
          // ===== Cover page =====
          new Paragraph({ text: "", spacing: { after: 1200 } }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: "ARCHITECTURE REVIEW REPORT", bold: true, size: 44, color: "1E3A5F" })],
            spacing: { after: 240 },
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: data.vendorName, bold: true, size: 36, color: "2563EB" })],
            spacing: { after: 600 },
          }),
          new Table({
            width: { size: 6000, type: WidthType.DXA },
            alignment: AlignmentType.CENTER,
            columnWidths: [2400, 3600],
            rows: coverRows.map(
              ([label, value]) =>
                new TableRow({
                  children: [
                    new TableCell({
                      width: { size: 2400, type: WidthType.DXA },
                      borders: cellBorders,
                      margins: { top: 80, bottom: 80, left: 120, right: 120 },
                      shading: { fill: "F1F5F9", type: ShadingType.CLEAR },
                      children: [new Paragraph({ children: [new TextRun({ text: label, bold: true, size: 20 })] })],
                    }),
                    new TableCell({
                      width: { size: 3600, type: WidthType.DXA },
                      borders: cellBorders,
                      margins: { top: 80, bottom: 80, left: 120, right: 120 },
                      shading:
                        label === "Overall Posture"
                          ? { fill: overallColor.bg, type: ShadingType.CLEAR }
                          : undefined,
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({
                              text: value,
                              size: 20,
                              bold: label === "Overall Posture",
                              color: label === "Overall Posture" ? overallColor.fg : undefined,
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                })
            ),
          }),
          new Paragraph({ children: [new PageBreak()] }),

          // ===== Executive Summary =====
          sectionHeading("Executive Summary"),
          new Paragraph({
            children: [new TextRun({ text: `Vendor/Product: `, bold: true }), new TextRun({ text: data.vendorName })],
          }),
          new Paragraph({
            children: [new TextRun({ text: `Scope of Review: `, bold: true }), new TextRun({ text: data.scopeNotes })],
            spacing: { after: 160 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "This report reflects an architecture-focused review only. It does not constitute a full security, compliance, or legal assessment. Findings are scoped strictly to system architecture, data flow, network architecture, integration/interface design, identity & access architecture, resilience, hosting/infrastructure, and encryption architecture.",
                italics: true,
                color: "6B7280",
                size: 19,
              }),
            ],
            spacing: { after: 200 },
          }),
          subHeading("Integration & Hosting Context"),
          bullet(`Hosting model: ${data.hostingModel}`),
          bullet(`Data classification involved: ${data.dataClassification}`),
          bullet(`Deployment regions: ${data.regions}`),
          bullet(`Integration type: ${data.integrationType}`),
          ...(data.vendorUrl ? [bullet(`Vendor website reviewed: ${data.vendorUrl}`)] : []),

          new Paragraph({ children: [new PageBreak()] }),

          // ===== Findings by Category =====
          sectionHeading("Findings by Architecture Review Category"),
          new Paragraph({
            children: [
              new TextRun({
                text: "Each finding below is evidence-based and cites its source document(s). Items marked \u201cInsufficient Evidence\u201d indicate the rubric question was not addressed anywhere in the materials provided, not that the vendor's architecture is deficient.",
                italics: true,
                color: "6B7280",
                size: 19,
              }),
            ],
            spacing: { after: 200 },
          }),
          new Table({
            width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
            columnWidths: findingsTableWidths,
            rows: findingsRows,
          }),

          new Paragraph({ children: [new PageBreak()] }),

          // ===== Pending Items =====
          sectionHeading("Pending Items"),
          ...(pendingItems.length > 0
            ? pendingItems.map((f) => bullet(`${f.category}: ${f.pendingText}`))
            : [new Paragraph({ children: [new TextRun({ text: "No outstanding pending items were identified." })] })]),

          new Paragraph({ text: "", spacing: { after: 200 } }),

          // ===== Remediation Roadmap =====
          sectionHeading("Remediation Roadmap"),
          ...data.findings
            .filter((f) => f.remediationText && f.remediationText.trim().length > 0)
            .map((f) => bullet(`${f.category}: ${f.remediationText}`)),

          new Paragraph({ children: [new PageBreak()] }),

          // ===== Appendix =====
          sectionHeading("Appendix: Documents Reviewed"),
          data.documents.length > 0
            ? new Table({ width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA }, columnWidths: apxWidths, rows: apxRows })
            : new Paragraph({ children: [new TextRun({ text: "No documents were uploaded for this review." })] }),
          ...(data.websiteUrls.length > 0
            ? [
                subHeading("Public Vendor Website Sources"),
                ...data.websiteUrls.map((u) => bullet(`Sourced from public vendor website: ${u}`)),
              ]
            : []),
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
