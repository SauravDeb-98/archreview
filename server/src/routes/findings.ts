import { Router } from "express";
import { z } from "zod";
import { db } from "../db/index.js";
import { FINDING_STATUSES } from "../config/rubric.js";

export const findingsRouter = Router();

function rowToFinding(row: any) {
  return {
    id: row.id,
    reviewId: row.review_id,
    category: row.category,
    categoryOrder: row.category_order,
    findingText: row.finding_text,
    status: row.status,
    pendingText: row.pending_text,
    remediationText: row.remediation_text,
    sourceRefs: JSON.parse(row.source_refs || "[]"),
    isUserEdited: !!row.is_user_edited,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// GET /api/reviews/:reviewId/findings - list findings for the review output screen (Step 6)
findingsRouter.get("/reviews/:reviewId/findings", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM findings WHERE review_id = ? ORDER BY category_order ASC")
    .all(req.params.reviewId);
  res.json(rows.map(rowToFinding));
});

const FindingUpdateSchema = z.object({
  finding_text: z.string().optional(),
  status: z.enum(FINDING_STATUSES).optional(),
  pending_text: z.string().optional(),
  remediation_text: z.string().optional(),
});

// PATCH /api/findings/:id - the assessor edits/overrides an AI-generated finding.
// This is the critical "assessor always has final say" requirement — findings are
// never read-only. Any edit here sets is_user_edited so the export/report can
// visually flag assessor-modified rows if desired.
findingsRouter.patch("/findings/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM findings WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Finding not found" });

  const parsed = FindingUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
  }

  const columnMap: Record<string, string> = {
    finding_text: "finding_text",
    status: "status",
    pending_text: "pending_text",
    remediation_text: "remediation_text",
  };

  const updates: string[] = [];
  const params: Record<string, any> = { id: req.params.id };
  for (const [key, column] of Object.entries(columnMap)) {
    if (key in parsed.data) {
      updates.push(`${column} = @${key}`);
      params[key] = (parsed.data as any)[key];
    }
  }
  if (updates.length === 0) return res.status(400).json({ error: "No valid fields to update" });

  updates.push("is_user_edited = 1");
  updates.push("updated_at = datetime('now')");
  db.prepare(`UPDATE findings SET ${updates.join(", ")} WHERE id = @id`).run(params);

  const row = db.prepare("SELECT * FROM findings WHERE id = ?").get(req.params.id);
  res.json(rowToFinding(row));
});

// PATCH /api/reviews/:reviewId/findings/finalize - mark the review as finalized
findingsRouter.patch("/reviews/:reviewId/finalize", (req, res) => {
  const review = db.prepare("SELECT id FROM reviews WHERE id = ?").get(req.params.reviewId);
  if (!review) return res.status(404).json({ error: "Review not found" });
  db.prepare("UPDATE reviews SET status = 'finalized', updated_at = datetime('now') WHERE id = ?").run(
    req.params.reviewId
  );
  res.json({ status: "finalized" });
});
