import { Router } from "express";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "../db/index.js";

export const reviewsRouter = Router();

const IntakeSchema = z.object({
  vendor_name: z.string().min(1, "Vendor/Product name is required"),
  requester: z.string().min(1, "Review requester is required"),
  review_date: z.string().min(1, "Review date is required"),
  vendor_url: z.string().optional().nullable(),
  engagement_type: z.enum(["new_vendor", "renewal", "re_architecture", "incident_driven"]),
  data_classification: z.enum(["Public", "Internal", "Confidential", "Restricted"]),
  hosting_model: z.enum(["SaaS", "IaaS", "PaaS", "On-Prem", "Hybrid"]),
  regions: z.string().optional().nullable(),
  integration_type: z.string().optional().nullable(),
  scope_notes: z.string().optional().nullable(),
});

function rowToReview(row: any) {
  return {
    id: row.id,
    vendorName: row.vendor_name,
    requester: row.requester,
    reviewDate: row.review_date,
    vendorUrl: row.vendor_url,
    engagementType: row.engagement_type,
    dataClassification: row.data_classification,
    hostingModel: row.hosting_model,
    regions: row.regions,
    integrationType: row.integration_type,
    scopeNotes: row.scope_notes,
    status: row.status,
    overallStatus: row.overall_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// GET /api/reviews - list all reviews (most recent first)
reviewsRouter.get("/", (_req, res) => {
  const rows = db.prepare("SELECT * FROM reviews ORDER BY updated_at DESC").all();
  res.json(rows.map(rowToReview));
});

// GET /api/reviews/:id - fetch a single review
reviewsRouter.get("/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM reviews WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "Review not found" });
  res.json(rowToReview(row));
});

// POST /api/reviews - create a new review from the intake form (Step 1)
reviewsRouter.post("/", (req, res) => {
  const parsed = IntakeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
  }
  const data = parsed.data;
  const id = nanoid();
  db.prepare(
    `INSERT INTO reviews (
      id, vendor_name, requester, review_date, vendor_url, engagement_type,
      data_classification, hosting_model, regions, integration_type, scope_notes, status
    ) VALUES (@id, @vendor_name, @requester, @review_date, @vendor_url, @engagement_type,
      @data_classification, @hosting_model, @regions, @integration_type, @scope_notes, 'draft')`
  ).run({
    id,
    vendor_name: data.vendor_name,
    requester: data.requester,
    review_date: data.review_date,
    vendor_url: data.vendor_url || null,
    engagement_type: data.engagement_type,
    data_classification: data.data_classification,
    hosting_model: data.hosting_model,
    regions: data.regions || null,
    integration_type: data.integration_type || null,
    scope_notes: data.scope_notes || null,
  });
  const row = db.prepare("SELECT * FROM reviews WHERE id = ?").get(id);
  res.status(201).json(rowToReview(row));
});

// PATCH /api/reviews/:id - update intake fields (allow editing before/after analysis)
reviewsRouter.patch("/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM reviews WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Review not found" });

  const PartialSchema = IntakeSchema.partial().extend({
    status: z.enum(["draft", "in_review", "finalized"]).optional(),
  });
  const parsed = PartialSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
  }

  const fields = parsed.data;
  const columnMap: Record<string, string> = {
    vendor_name: "vendor_name",
    requester: "requester",
    review_date: "review_date",
    vendor_url: "vendor_url",
    engagement_type: "engagement_type",
    data_classification: "data_classification",
    hosting_model: "hosting_model",
    regions: "regions",
    integration_type: "integration_type",
    scope_notes: "scope_notes",
    status: "status",
  };

  const updates: string[] = [];
  const params: Record<string, any> = { id: req.params.id };
  for (const [key, column] of Object.entries(columnMap)) {
    if (key in fields) {
      updates.push(`${column} = @${key}`);
      params[key] = (fields as any)[key] ?? null;
    }
  }
  if (updates.length === 0) {
    return res.status(400).json({ error: "No valid fields to update" });
  }
  updates.push("updated_at = datetime('now')");
  db.prepare(`UPDATE reviews SET ${updates.join(", ")} WHERE id = @id`).run(params);

  const row = db.prepare("SELECT * FROM reviews WHERE id = ?").get(req.params.id);
  res.json(rowToReview(row));
});

// DELETE /api/reviews/:id - remove a review and cascade its related records
reviewsRouter.delete("/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM reviews WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Review not found" });
  db.prepare("DELETE FROM reviews WHERE id = ?").run(req.params.id);
  res.status(204).send();
});
