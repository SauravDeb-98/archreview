import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "../db/index.js";
import { parseQuestionnaireSpreadsheet, parseQuestionnaireFreeText } from "../services/questionnaireParser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.resolve(__dirname, "../../../uploads");

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => cb(null, `${nanoid()}${path.extname(file.originalname)}`),
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
});

export const questionnaireRouter = Router();

function rowToItem(row: any) {
  return {
    id: row.id,
    reviewId: row.review_id,
    question: row.question,
    vendorResponse: row.vendor_response,
    sourceDocumentId: row.source_document_id,
    sortOrder: row.sort_order,
  };
}

// GET /api/reviews/:reviewId/questionnaire - list parsed Q&A items
questionnaireRouter.get("/reviews/:reviewId/questionnaire", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM questionnaire_items WHERE review_id = ? ORDER BY sort_order ASC")
    .all(req.params.reviewId);
  res.json(rows.map(rowToItem));
});

function insertPairs(reviewId: string, pairs: { question: string; vendorResponse: string }[], sourceDocId: string | null) {
  const existingCount = (
    db.prepare("SELECT COUNT(*) as c FROM questionnaire_items WHERE review_id = ?").get(reviewId) as any
  ).c as number;

  const insert = db.prepare(
    `INSERT INTO questionnaire_items (id, review_id, question, vendor_response, source_document_id, sort_order)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const tx = db.transaction((items: typeof pairs) => {
    items.forEach((pair, i) => {
      insert.run(nanoid(), reviewId, pair.question, pair.vendorResponse, sourceDocId, existingCount + i);
    });
  });
  tx(pairs);
}

// POST /api/reviews/:reviewId/questionnaire/upload - upload questionnaire file (xlsx/csv with Q&A columns)
questionnaireRouter.post(
  "/reviews/:reviewId/questionnaire/upload",
  upload.single("file"),
  (req, res) => {
    const review = db.prepare("SELECT id FROM reviews WHERE id = ?").get(req.params.reviewId);
    if (!review) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: "Review not found" });
    }
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded (expected field name 'file')" });
    }

    try {
      const pairs = parseQuestionnaireSpreadsheet(req.file.path);
      if (pairs.length === 0) {
        fs.unlinkSync(req.file.path);
        return res.status(400).json({
          error: "Could not detect any question/response rows in this file. Try pasting the Q&A as text instead.",
        });
      }

      // Also register this as a Document so it shows up in the appendix/source list.
      const docId = nanoid();
      const fileType = path.extname(req.file.originalname).replace(".", "").toLowerCase();
      db.prepare(
        `INSERT INTO documents (id, review_id, filename, category, file_type, file_size, storage_path, parse_status)
         VALUES (?, ?, ?, 'vendor_questionnaire_responses', ?, ?, ?, 'ok')`
      ).run(docId, req.params.reviewId, req.file.originalname, fileType, req.file.size, req.file.path);

      insertPairs(req.params.reviewId, pairs, docId);

      const rows = db
        .prepare("SELECT * FROM questionnaire_items WHERE review_id = ? ORDER BY sort_order ASC")
        .all(req.params.reviewId);
      res.status(201).json({ added: pairs.length, items: rows.map(rowToItem) });
    } catch (err: any) {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      res.status(500).json({ error: err?.message || "Failed to parse questionnaire file" });
    }
  }
);

const PasteSchema = z.object({ text: z.string().min(1) });

// POST /api/reviews/:reviewId/questionnaire/paste - paste-in Q&A text
questionnaireRouter.post("/reviews/:reviewId/questionnaire/paste", (req, res) => {
  const review = db.prepare("SELECT id FROM reviews WHERE id = ?").get(req.params.reviewId);
  if (!review) return res.status(404).json({ error: "Review not found" });

  const parsed = PasteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
  }

  const pairs = parseQuestionnaireFreeText(parsed.data.text);
  if (pairs.length === 0) {
    return res.status(400).json({ error: "Could not detect any questions in the pasted text." });
  }
  insertPairs(req.params.reviewId, pairs, null);

  const rows = db
    .prepare("SELECT * FROM questionnaire_items WHERE review_id = ? ORDER BY sort_order ASC")
    .all(req.params.reviewId);
  res.status(201).json({ added: pairs.length, items: rows.map(rowToItem) });
});

const ItemUpdateSchema = z.object({
  question: z.string().min(1).optional(),
  vendor_response: z.string().optional(),
});

// PATCH /api/questionnaire/:id - edit a single Q&A item
questionnaireRouter.patch("/questionnaire/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM questionnaire_items WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Questionnaire item not found" });

  const parsed = ItemUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
  }

  const updates: string[] = [];
  const params: Record<string, any> = { id: req.params.id };
  if (parsed.data.question !== undefined) {
    updates.push("question = @question");
    params.question = parsed.data.question;
  }
  if (parsed.data.vendor_response !== undefined) {
    updates.push("vendor_response = @vendor_response");
    params.vendor_response = parsed.data.vendor_response;
  }
  if (updates.length === 0) return res.status(400).json({ error: "No valid fields to update" });

  db.prepare(`UPDATE questionnaire_items SET ${updates.join(", ")} WHERE id = @id`).run(params);
  const row = db.prepare("SELECT * FROM questionnaire_items WHERE id = ?").get(req.params.id);
  res.json(rowToItem(row));
});

// DELETE /api/questionnaire/:id - remove a Q&A item
questionnaireRouter.delete("/questionnaire/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM questionnaire_items WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Questionnaire item not found" });
  db.prepare("DELETE FROM questionnaire_items WHERE id = ?").run(req.params.id);
  res.status(204).send();
});
