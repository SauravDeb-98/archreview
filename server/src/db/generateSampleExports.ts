import { db } from "./index.js";
import { buildReportData } from "../services/reportData.js";
import { generateDocxReport } from "../services/docxGenerator.js";
import { generatePdfReport } from "../services/pdfGenerator.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const reviewRow = db.prepare("SELECT id FROM reviews LIMIT 1").get() as any;
  if (!reviewRow) {
    console.error("No review found - run seed first");
    process.exit(1);
  }
  console.log("Building report for review:", reviewRow.id);
  const data = buildReportData(reviewRow.id);
  console.log("Report data assembled:", data.vendorName, "-", data.findings.length, "findings");

  const outputDir = path.resolve(__dirname, "../../sample-exports");
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const docxBuf = await generateDocxReport(data);
  const docxPath = path.join(outputDir, "ArchReview_CloudVault_Sample.docx");
  fs.writeFileSync(docxPath, docxBuf);
  console.log("DOCX written:", docxPath, `(${docxBuf.length} bytes)`);

  const pdfBuf = await generatePdfReport(data);
  const pdfPath = path.join(outputDir, "ArchReview_CloudVault_Sample.pdf");
  fs.writeFileSync(pdfPath, pdfBuf);
  console.log("PDF written:", pdfPath, `(${pdfBuf.length} bytes)`);
}

main().catch((e) => {
  console.error("Export generation failed:", e);
  process.exit(1);
});
