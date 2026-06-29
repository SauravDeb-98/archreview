import { Router } from "express";
import fs from "fs";
import { nanoid } from "nanoid";
import { db } from "../db/index.js";
import { runArchitectureReview, EvidenceDocument, QAEvidence, WebsiteEvidence } from "../services/llmAnalysis.js";
import { RUBRIC_CATEGORIES } from "../config/rubric.js";

export const analysisRouter = Router();

const ENGAGEMENT_TYPE_LABELS: Record<string, string> = {
  new_vendor: "New Vendor",
  renewal: "Renewal",
  re_architecture: "Re-Architecture",
  incident_driven: "Incident-Driven",
};

// POST /api/reviews/:reviewId/analyze - run the rubric-scoped LLM analysis (Step 5)
analysisRouter.post("/reviews/:reviewId/analyze", async (req, res) => {
  const review: any = db.prepare("SELECT * FROM reviews WHERE id = ?").get(req.params.reviewId);
  if (!review) return res.status(404).json({ error: "Review not found" });

  // Gather evidence: parsed documents, questionnaire Q&A, website extracts.
  const documentRows: any[] = db
    .prepare("SELECT * FROM documents WHERE review_id = ? AND parse_status = 'ok'")
    .all(req.params.reviewId);

  const documents: EvidenceDocument[] = documentRows
    .filter((d) => d.parsed_text_ref && fs.existsSync(d.parsed_text_ref))
    .map((d) => ({
      filename: d.filename,
      category: d.category,
      text: fs.readFileSync(d.parsed_text_ref, "utf-8"),
    }));

  const unreadableDocs: any[] = db
    .prepare("SELECT filename, parse_error FROM documents WHERE review_id = ? AND parse_status != 'ok'")
    .all(req.params.reviewId);

  const qaRows: any[] = db
    .prepare("SELECT question, vendor_response FROM questionnaire_items WHERE review_id = ? ORDER BY sort_order ASC")
    .all(req.params.reviewId);
  const qaPairs: QAEvidence[] = qaRows.map((r) => ({ question: r.question, vendorResponse: r.vendor_response || "" }));

  const websiteRows: any[] = db
    .prepare("SELECT url, title, content FROM website_extracts WHERE review_id = ? AND fetch_status = 'ok'")
    .all(req.params.reviewId);
  const websiteEvidence: WebsiteEvidence[] = websiteRows.map((r) => ({
    url: r.url,
    title: r.title || r.url,
    content: r.content || "",
  }));

  if (documents.length === 0 && qaPairs.length === 0 && websiteEvidence.length === 0) {
    return res.status(400).json({
      error:
        "No usable evidence found for this review. Upload at least one parseable document, questionnaire response, or vendor website before running analysis.",
    });
  }

  try {
    const result = await runArchitectureReview(
      {
        vendorName: review.vendor_name,
        engagementType: ENGAGEMENT_TYPE_LABELS[review.engagement_type] || review.engagement_type,
        dataClassification: review.data_classification,
        hostingModel: review.hosting_model,
        regions: review.regions || "",
        integrationType: review.integration_type || "",
        scopeNotes: review.scope_notes || "",
      },
      documents,
      qaPairs,
      websiteEvidence
    );

    // Replace any prior findings for this review (re-running analysis starts fresh;
    // any user edits made before a re-run are intentionally overwritten since the
    // assessor explicitly asked to re-analyze).
    db.prepare("DELETE FROM findings WHERE review_id = ?").run(req.params.reviewId);

    const insert = db.prepare(
      `INSERT INTO findings (
        id, review_id, category, category_order, finding_text, status,
        pending_text, remediation_text, source_refs, is_user_edited
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    );
    const tx = db.transaction(() => {
      for (const finding of result.findings) {
        const categoryConfig = RUBRIC_CATEGORIES.find((c) => c.title === finding.category);
        insert.run(
          nanoid(),
          req.params.reviewId,
          finding.category,
          categoryConfig?.order ?? 999,
          finding.finding_text,
          finding.status,
          finding.pending_text || "",
          finding.remediation_text || "",
          JSON.stringify(finding.source_refs || [])
        );
      }
      db.prepare(
        "UPDATE reviews SET status = 'in_review', overall_status = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(result.overall_status, req.params.reviewId);
    });
    tx();

    const findingRows = db
      .prepare("SELECT * FROM findings WHERE review_id = ? ORDER BY category_order ASC")
      .all(req.params.reviewId);

    res.json({
      overallStatus: result.overall_status,
      overallSummary: result.overall_summary,
      unreadableDocuments: unreadableDocs,
      findings: findingRows.map((r: any) => ({
        id: r.id,
        category: r.category,
        findingText: r.finding_text,
        status: r.status,
        pendingText: r.pending_text,
        remediationText: r.remediation_text,
        sourceRefs: JSON.parse(r.source_refs),
        isUserEdited: !!r.is_user_edited,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Analysis failed" });
  }
});
