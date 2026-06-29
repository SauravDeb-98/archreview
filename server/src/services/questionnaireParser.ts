import XLSX from "xlsx";

export interface ParsedQAPair {
  question: string;
  vendorResponse: string;
}

const QUESTION_HEADER_HINTS = ["question", "control", "item", "requirement", "topic"];
const RESPONSE_HEADER_HINTS = ["response", "answer", "vendor response", "comment", "notes"];

function scoreHeader(cell: string, hints: string[]): number {
  const lc = cell.toLowerCase();
  return hints.some((h) => lc.includes(h)) ? 1 : 0;
}

/**
 * Heuristic column detection: scans the header row (or first non-empty row) for the
 * columns that look most like "question" and "response". Falls back to columns 0/1
 * if nothing matches, which covers the common two-column questionnaire layout.
 */
function detectColumns(headerRow: string[]): { qCol: number; aCol: number } {
  let qCol = 0;
  let aCol = 1;
  let bestQ = 0;
  let bestA = 0;
  headerRow.forEach((cell, idx) => {
    const qScore = scoreHeader(cell, QUESTION_HEADER_HINTS);
    const aScore = scoreHeader(cell, RESPONSE_HEADER_HINTS);
    if (qScore > bestQ) {
      bestQ = qScore;
      qCol = idx;
    }
    if (aScore > bestA) {
      bestA = aScore;
      aCol = idx;
    }
  });
  if (qCol === aCol) aCol = qCol + 1;
  return { qCol, aCol };
}

/**
 * Parses a questionnaire spreadsheet (xlsx/csv) into Question/Response pairs.
 * Works for the common "single file has both columns" case described in the spec.
 * Skips rows where the question cell is blank (handles section headers / spacer rows).
 */
export function parseQuestionnaireSpreadsheet(filePath: string): ParsedQAPair[] {
  const workbook = XLSX.readFile(filePath);
  const pairs: ParsedQAPair[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false });
    if (rows.length === 0) continue;

    const headerRow = rows[0].map((c) => (c === undefined || c === null ? "" : String(c)));
    const { qCol, aCol } = detectColumns(headerRow);

    // If row 0 itself looks like real data rather than a header (no hint matched at all),
    // include it; otherwise treat it as the header and skip it.
    const headerLooksLikeData =
      scoreHeader(headerRow[qCol] || "", QUESTION_HEADER_HINTS) === 0 &&
      scoreHeader(headerRow[aCol] || "", RESPONSE_HEADER_HINTS) === 0;
    const startIdx = headerLooksLikeData ? 0 : 1;

    for (let i = startIdx; i < rows.length; i++) {
      const row = rows[i];
      const question = row[qCol] !== undefined && row[qCol] !== null ? String(row[qCol]).trim() : "";
      const response = row[aCol] !== undefined && row[aCol] !== null ? String(row[aCol]).trim() : "";
      if (!question) continue;
      pairs.push({ question, vendorResponse: response });
    }
  }

  return pairs;
}

/**
 * Parses freeform pasted text into Q&A pairs. Supports a simple "Q: ... A: ..." or
 * "Question / Answer" line-pair convention; falls back to treating each non-empty
 * line as its own question with no response if no pattern is detected.
 */
export function parseQuestionnaireFreeText(text: string): ParsedQAPair[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const pairs: ParsedQAPair[] = [];
  const qaPattern = /^(Q|Question)\s*[:\-.]\s*(.+)/i;
  const aPattern = /^(A|Answer|Response)\s*[:\-.]\s*(.+)/i;

  let pendingQuestion: string | null = null;
  for (const line of lines) {
    const qMatch = line.match(qaPattern);
    const aMatch = line.match(aPattern);
    if (qMatch) {
      if (pendingQuestion) pairs.push({ question: pendingQuestion, vendorResponse: "" });
      pendingQuestion = qMatch[2].trim();
    } else if (aMatch && pendingQuestion) {
      pairs.push({ question: pendingQuestion, vendorResponse: aMatch[2].trim() });
      pendingQuestion = null;
    } else if (pendingQuestion) {
      // Continuation line of an answer/question without an explicit label
      pendingQuestion = pendingQuestion; // no-op, kept for clarity
      pairs.push({ question: pendingQuestion, vendorResponse: line.trim() });
      pendingQuestion = null;
    } else {
      pendingQuestion = line;
    }
  }
  if (pendingQuestion) pairs.push({ question: pendingQuestion, vendorResponse: "" });

  return pairs;
}
