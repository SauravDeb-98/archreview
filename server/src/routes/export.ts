import { Router } from "express";
import { buildReportData } from "../services/reportData.js";
import { generateDocxReport } from "../services/docxGenerator.js";
import { generatePdfReport } from "../services/pdfGenerator.js";

export const exportRouter = Router();

function safeFilenameSegment(name: string): string {
  return name.replace(/[^a-z0-9\-_]+/gi, "_").slice(0, 60);
}

// GET /api/reviews/:reviewId/export/pdf - download the report as PDF (Step 7)
exportRouter.get("/reviews/:reviewId/export/pdf", async (req, res) => {
  try {
    const data = buildReportData(req.params.reviewId);
    const buffer = await generatePdfReport(data);
    const filename = `ArchReview_${safeFilenameSegment(data.vendorName)}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err: any) {
    if (err?.message === "Review not found") {
      return res.status(404).json({ error: "Review not found" });
    }
    res.status(500).json({ error: err?.message || "Failed to generate PDF report" });
  }
});

// GET /api/reviews/:reviewId/export/docx - download the report as Word (Step 7)
exportRouter.get("/reviews/:reviewId/export/docx", async (req, res) => {
  try {
    const data = buildReportData(req.params.reviewId);
    const buffer = await generateDocxReport(data);
    const filename = `ArchReview_${safeFilenameSegment(data.vendorName)}.docx`;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err: any) {
    if (err?.message === "Review not found") {
      return res.status(404).json({ error: "Review not found" });
    }
    res.status(500).json({ error: err?.message || "Failed to generate Word report" });
  }
});
