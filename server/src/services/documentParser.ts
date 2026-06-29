import fs from "fs";
import path from "path";
// pdf-parse's default export does its own debug-mode file probe on import in some
// versions; importing the lib entrypoint directly avoids that footgun.
// @ts-ignore - no bundled types
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";
import XLSX from "xlsx";

export interface ParseResult {
  text: string;
  status: "ok" | "empty" | "error";
  error?: string;
}

const MAX_EXTRACTED_CHARS = 400_000; // guardrail so one giant doc can't blow the context budget

function truncate(text: string): string {
  if (text.length <= MAX_EXTRACTED_CHARS) return text;
  return (
    text.slice(0, MAX_EXTRACTED_CHARS) +
    "\n\n[... content truncated for length; document exceeds processing limit ...]"
  );
}

async function parsePdf(filePath: string): Promise<ParseResult> {
  try {
    const buffer = fs.readFileSync(filePath);
    const result = await pdfParse(buffer);
    const text = (result.text || "").trim();
    if (!text) {
      return {
        text: "",
        status: "empty",
        error: "No extractable text found (likely a scanned/image-only PDF). Manual review required.",
      };
    }
    return { text: truncate(text), status: "ok" };
  } catch (err: any) {
    return { text: "", status: "error", error: err?.message || "Failed to parse PDF" };
  }
}

async function parseDocx(filePath: string): Promise<ParseResult> {
  try {
    const result = await mammoth.extractRawText({ path: filePath });
    const text = (result.value || "").trim();
    if (!text) {
      return { text: "", status: "empty", error: "No extractable text found in document." };
    }
    return { text: truncate(text), status: "ok" };
  } catch (err: any) {
    return { text: "", status: "error", error: err?.message || "Failed to parse DOCX" };
  }
}

/** Renders each sheet as a Markdown-ish table so question/answer columns stay aligned for the LLM. */
async function parseSpreadsheet(filePath: string): Promise<ParseResult> {
  try {
    const workbook = XLSX.readFile(filePath);
    const chunks: string[] = [];
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false });
      if (rows.length === 0) continue;
      chunks.push(`### Sheet: ${sheetName}`);
      for (const row of rows) {
        const cells = row.map((c) => (c === undefined || c === null ? "" : String(c).trim()));
        chunks.push(cells.join(" | "));
      }
    }
    const text = chunks.join("\n").trim();
    if (!text) {
      return { text: "", status: "empty", error: "Spreadsheet contained no readable rows." };
    }
    return { text: truncate(text), status: "ok" };
  } catch (err: any) {
    return { text: "", status: "error", error: err?.message || "Failed to parse spreadsheet" };
  }
}

export async function parseDocument(filePath: string, fileType: string): Promise<ParseResult> {
  const ext = fileType.toLowerCase();
  if (ext === "pdf") return parsePdf(filePath);
  if (ext === "docx") return parseDocx(filePath);
  if (ext === "xlsx" || ext === "csv" || ext === "xls") return parseSpreadsheet(filePath);
  return { text: "", status: "error", error: `Unsupported file type: ${ext}` };
}

export function extToFileType(filename: string): string {
  return path.extname(filename).replace(".", "").toLowerCase();
}
