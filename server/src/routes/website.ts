import { Router } from "express";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "../db/index.js";
import { fetchVendorWebsite } from "../services/websiteFetcher.js";

export const websiteRouter = Router();

function rowToExtract(row: any) {
  return {
    id: row.id,
    reviewId: row.review_id,
    url: row.url,
    title: row.title,
    fetchStatus: row.fetch_status,
    fetchError: row.fetch_error,
    fetchedAt: row.fetched_at,
  };
}

// GET /api/reviews/:reviewId/website - list fetched website extracts
websiteRouter.get("/reviews/:reviewId/website", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM website_extracts WHERE review_id = ? ORDER BY fetched_at ASC")
    .all(req.params.reviewId);
  res.json(rows.map(rowToExtract));
});

const FetchSchema = z.object({ url: z.string().min(1) });

// POST /api/reviews/:reviewId/website/fetch - fetch + 1-level crawl of vendor site (Step 4)
websiteRouter.post("/reviews/:reviewId/website/fetch", async (req, res) => {
  const review = db.prepare("SELECT id FROM reviews WHERE id = ?").get(req.params.reviewId);
  if (!review) return res.status(404).json({ error: "Review not found" });

  const parsed = FetchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "A vendor website URL is required" });
  }

  // Clear any prior fetch results for this review so re-running doesn't duplicate pages.
  db.prepare("DELETE FROM website_extracts WHERE review_id = ?").run(req.params.reviewId);

  const result = await fetchVendorWebsite(parsed.data.url);

  const insert = db.prepare(
    `INSERT INTO website_extracts (id, review_id, url, title, content, fetch_status)
     VALUES (?, ?, ?, ?, ?, 'ok')`
  );
  for (const page of result.pages) {
    insert.run(nanoid(), req.params.reviewId, page.url, page.title, page.content);
  }
  if (result.pages.length === 0 && result.errors.length > 0) {
    db.prepare(
      `INSERT INTO website_extracts (id, review_id, url, fetch_status, fetch_error)
       VALUES (?, ?, ?, 'error', ?)`
    ).run(nanoid(), req.params.reviewId, parsed.data.url, result.errors.join("; "));
  }

  // Persist the URL on the review's intake record too, for convenience/display.
  db.prepare("UPDATE reviews SET vendor_url = ?, updated_at = datetime('now') WHERE id = ?").run(
    parsed.data.url,
    req.params.reviewId
  );

  const rows = db
    .prepare("SELECT * FROM website_extracts WHERE review_id = ? ORDER BY fetched_at ASC")
    .all(req.params.reviewId);
  res.json({ pagesFetched: result.pages.length, errors: result.errors, extracts: rows.map(rowToExtract) });
});
