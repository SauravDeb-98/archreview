import { db } from "../db/index.js";

export interface ReportFinding {
  category: string;
  findingText: string;
  status: string;
  pendingText: string;
  remediationText: string;
  sourceRefs: string[];
  isUserEdited: boolean;
}

export interface ReportDocument {
  filename: string;
  category: string;
  parseStatus: string;
}

export interface ReportData {
  vendorName: string;
  requester: string;
  reviewDate: string;
  vendorUrl: string | null;
  engagementType: string;
  dataClassification: string;
  hostingModel: string;
  regions: string;
  integrationType: string;
  scopeNotes: string;
  overallStatus: string;
  status: string;
  generatedAt: string;
  findings: ReportFinding[];
  documents: ReportDocument[];
  websiteUrls: string[];
}

const ENGAGEMENT_TYPE_LABELS: Record<string, string> = {
  new_vendor: "New Vendor",
  renewal: "Renewal",
  re_architecture: "Re-Architecture",
  incident_driven: "Incident-Driven",
};

const CATEGORY_LABELS: Record<string, string> = {
  architecture_diagram: "Architecture Diagram / Design Document",
  data_flow_diagram: "Data Flow Diagram",
  vendor_questionnaire_blank: "Vendor Questionnaire (Blank)",
  vendor_questionnaire_responses: "Vendor Questionnaire Responses",
  network_infra_documentation: "Network/Infra Documentation",
  other_supporting_evidence: "Other Supporting Evidence",
};

export function documentCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] || category;
}

/** Assembles everything needed to render a report (PDF or DOCX) for a given review. */
export function buildReportData(reviewId: string): ReportData {
  const review: any = db.prepare("SELECT * FROM reviews WHERE id = ?").get(reviewId);
  if (!review) throw new Error("Review not found");

  const findingRows: any[] = db
    .prepare("SELECT * FROM findings WHERE review_id = ? ORDER BY category_order ASC")
    .all(reviewId);

  const documentRows: any[] = db
    .prepare("SELECT filename, category, parse_status FROM documents WHERE review_id = ? ORDER BY uploaded_at ASC")
    .all(reviewId);

  const websiteRows: any[] = db
    .prepare("SELECT DISTINCT url FROM website_extracts WHERE review_id = ? AND fetch_status = 'ok'")
    .all(reviewId);

  return {
    vendorName: review.vendor_name,
    requester: review.requester,
    reviewDate: review.review_date,
    vendorUrl: review.vendor_url,
    engagementType: ENGAGEMENT_TYPE_LABELS[review.engagement_type] || review.engagement_type,
    dataClassification: review.data_classification,
    hostingModel: review.hosting_model,
    regions: review.regions || "Not specified",
    integrationType: review.integration_type || "Not specified",
    scopeNotes: review.scope_notes || "None provided",
    overallStatus: review.overall_status || "Insufficient Evidence",
    status: review.status,
    generatedAt: new Date().toISOString(),
    findings: findingRows.map((r) => ({
      category: r.category,
      findingText: r.finding_text,
      status: r.status,
      pendingText: r.pending_text || "",
      remediationText: r.remediation_text || "",
      sourceRefs: JSON.parse(r.source_refs || "[]"),
      isUserEdited: !!r.is_user_edited,
    })),
    documents: documentRows.map((r) => ({
      filename: r.filename,
      category: documentCategoryLabel(r.category),
      parseStatus: r.parse_status,
    })),
    websiteUrls: websiteRows.map((r) => r.url),
  };
}

export function statusToColor(status: string): { bg: string; fg: string } {
  switch (status) {
    case "Compliant":
      return { bg: "1E7B34", fg: "FFFFFF" }; // green
    case "Partially Compliant":
      return { bg: "B8860B", fg: "FFFFFF" }; // amber
    case "Non-Compliant":
      return { bg: "B02A2A", fg: "FFFFFF" }; // red
    case "Not Applicable":
      return { bg: "6B7280", fg: "FFFFFF" }; // gray
    default:
      return { bg: "4B5563", fg: "FFFFFF" }; // dark gray - Insufficient Evidence
  }
}
