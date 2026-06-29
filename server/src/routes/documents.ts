import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { nanoid } from "nanoid";
import { db } from "../db/index.js";
import { parseDocument, extToFileType } from "../services/documentParser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.resolve(__dirname, "../../../uploads");
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(["pdf", "docx", "xlsx", "csv", "xls"]);
const ALLOWED_CATEGORIES = new Set([
  "architecture_diagram",
  "data_flow_diagram",
  "vendor_questionnaire_blank",
  "vendor_questionnaire_responses",
  "network_infra_documentation",
  "other_supporting_evidence",
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${nanoid()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB per file
  fileFilter: (_req, file, cb) => {
    const ext = extToFileType(file.originalname);
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error(`Unsupported file type: .${ext}. Allowed: .pdf, .docx, .xlsx, .csv`));
      return;
    }
    cb(null, true);
  },
});

export const documentsRouter = Router();

function rowToDocument(row: any) {
  return {
    id: row.id,
    reviewId: row.review_id,
    filename: row.filename,
    category: row.category,
    fileType: row.file_type,
    fileSize: row.file_size,
    parseStatus: row.parse_status,
    parseError: row.parse_error,
    uploadedAt: row.uploaded_at,
  };
}

// GET /api/reviews/:reviewId/documents - list documents for a review
documentsRouter.get("/reviews/:reviewId/documents", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM documents WHERE review_id = ? ORDER BY uploaded_at ASC")
    .all(req.params.reviewId);
  res.json(rows.map(rowToDocument));
});

// POST /api/reviews/:reviewId/documents - upload + categorize + parse a file (Step 2)
documentsRouter.post("/reviews/:reviewId/documents", upload.single("file"), async (req, res) => {
  const review = db.prepare("SELECT id FROM reviews WHERE id = ?").get(req.params.reviewId);
  if (!review) {
    if (req.file) fs.unlinkSync(req.file.path);
    return res.status(404).json({ error: "Review not found" });
  }

  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded (expected field name 'file')" });
  }

  const category = req.body.category;
  if (!ALLOWED_CATEGORIES.has(category)) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({
      error: `Invalid category. Must be one of: ${Array.from(ALLOWED_CATEGORIES).join(", ")}`,
    });
  }

  const fileType = extToFileType(req.file.originalname);
  const id = nanoid();

  db.prepare(
    `INSERT INTO documents (id, review_id, filename, category, file_type, file_size, storage_path, parse_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
  ).run(id, req.params.reviewId, req.file.originalname, category, fileType, req.file.size, req.file.path);

  // Parse synchronously so the client gets immediate feedback on unreadable files
  // (e.g. scanned PDFs) rather than discovering it only at analysis time.
  try {
    const result = await parseDocument(req.file.path, fileType);
    const textRefPath = path.join(UPLOADS_DIR, `${id}.txt`);
    if (result.status === "ok") {
      fs.writeFileSync(textRefPath, result.text, "utf-8");
      db.prepare(
        "UPDATE documents SET parse_status = 'ok', parsed_text_ref = ?, parse_error = NULL WHERE id = ?"
      ).run(textRefPath, id);
    } else {
      db.prepare("UPDATE documents SET parse_status = ?, parse_error = ? WHERE id = ?").run(
        result.status,
        result.error || "Unknown parsing issue",
        id
      );
    }
  } catch (err: any) {
    db.prepare("UPDATE documents SET parse_status = 'error', parse_error = ? WHERE id = ?").run(
      err?.message || "Unexpected parsing failure",
      id
    );
  }

  const row = db.prepare("SELECT * FROM documents WHERE id = ?").get(id);
  res.status(201).json(rowToDocument(row));
});

// DELETE /api/documents/:id - remove an uploaded file and its DB record
documentsRouter.delete("/documents/:id", (req, res) => {
  const row: any = db.prepare("SELECT * FROM documents WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "Document not found" });

  if (fs.existsSync(row.storage_path)) fs.unlinkSync(row.storage_path);
  if (row.parsed_text_ref && fs.existsSync(row.parsed_text_ref)) fs.unlinkSync(row.parsed_text_ref);

  db.prepare("DELETE FROM documents WHERE id = ?").run(req.params.id);
  res.status(204).send();
});
