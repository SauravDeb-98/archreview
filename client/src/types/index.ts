export interface Review {
  id: string;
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
  status: "draft" | "in_review" | "finalized";
  overallStatus: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Document {
  id: string;
  reviewId: string;
  filename: string;
  category: string;
  fileType: string;
  fileSize: number;
  parseStatus: "ok" | "empty" | "error" | "pending";
  parseError: string | null;
  uploadedAt: string;
}

export interface QuestionnaireItem {
  id: string;
  reviewId: string;
  question: string;
  vendorResponse: string;
  sourceDocumentId: string | null;
  sortOrder: number;
}

export interface Finding {
  id: string;
  category: string;
  findingText: string;
  status: string;
  pendingText: string;
  remediationText: string;
  sourceRefs: string[];
  isUserEdited: boolean;
}

export interface AnalysisResult {
  overallStatus: string;
  overallSummary: string;
  unreadableDocuments: { filename: string; parse_error: string }[];
  findings: Finding[];
}

export interface WebsiteExtract {
  id: string;
  reviewId: string;
  url: string;
  title: string;
  fetchStatus: string;
  fetchError: string | null;
  fetchedAt: string;
}

export const ENGAGEMENT_TYPES = [
  { value: "new_vendor", label: "New Vendor" },
  { value: "renewal", label: "Renewal" },
  { value: "re_architecture", label: "Re-Architecture" },
  { value: "incident_driven", label: "Incident-Driven" },
];

export const DATA_CLASSIFICATIONS = ["Public", "Internal", "Confidential", "Restricted"];
export const HOSTING_MODELS = ["SaaS", "IaaS", "PaaS", "On-Prem", "Hybrid"];
export const INTEGRATION_TYPES = ["API", "SFTP", "Direct DB Connection", "Webhook", "None", "Other"];

export const DOCUMENT_CATEGORIES = [
  { value: "architecture_diagram", label: "Architecture Diagram / Design Document" },
  { value: "data_flow_diagram", label: "Data Flow Diagram" },
  { value: "vendor_questionnaire_blank", label: "Vendor Questionnaire (Blank)" },
  { value: "vendor_questionnaire_responses", label: "Vendor Questionnaire Responses" },
  { value: "network_infra_documentation", label: "Network/Infra Documentation" },
  { value: "other_supporting_evidence", label: "Other Supporting Evidence" },
];

export const FINDING_STATUSES = [
  "Compliant",
  "Partially Compliant",
  "Non-Compliant",
  "Not Applicable",
  "Insufficient Evidence",
];
