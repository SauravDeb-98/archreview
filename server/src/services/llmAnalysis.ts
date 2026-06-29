import Anthropic from "@anthropic-ai/sdk";
import { buildAnalysisSystemPrompt, buildSummarizationSystemPrompt } from "../prompts/analysisPrompt.js";
import { RUBRIC_CATEGORIES, FindingStatus } from "../config/rubric.js";

const MODEL = "claude-sonnet-4-6";

// Rough chars-per-token heuristic for budgeting; conservative on purpose.
const SUMMARIZE_THRESHOLD_CHARS = 12_000; // docs longer than this get summarized first
const MAX_TOTAL_CONTEXT_CHARS = 150_000; // soft cap across all evidence sent to the main analysis call

function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Add it to your environment (see README) before running an analysis."
    );
  }
  return new Anthropic({ apiKey });
}

export interface EvidenceDocument {
  filename: string;
  category: string;
  text: string;
}

export interface QAEvidence {
  question: string;
  vendorResponse: string;
}

export interface WebsiteEvidence {
  url: string;
  title: string;
  content: string;
}

export interface IntakeEvidence {
  vendorName: string;
  engagementType: string;
  dataClassification: string;
  hostingModel: string;
  regions: string;
  integrationType: string;
  scopeNotes: string;
}

export interface RawFinding {
  category: string;
  finding_text: string;
  status: FindingStatus;
  pending_text: string;
  remediation_text: string;
  source_refs: string[];
}

export interface AnalysisResult {
  overall_status: string;
  overall_summary: string;
  findings: RawFinding[];
}

/** Summarizes a single oversized document down to its architecture-relevant facts. */
async function summarizeDocument(client: Anthropic, doc: EvidenceDocument): Promise<string> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1500,
    system: buildSummarizationSystemPrompt(),
    messages: [
      {
        role: "user",
        content: `Document filename: ${doc.filename}\nDocument category: ${doc.category}\n\n--- DOCUMENT CONTENT ---\n${doc.text}`,
      },
    ],
  });
  const block = response.content.find((b) => b.type === "text");
  return block && block.type === "text" ? block.text : "[Summarization produced no output]";
}

/**
 * Prepares evidence documents for the main analysis call: summarizes anything large,
 * passes small/clearly-relevant docs through in full. This keeps the main call's
 * context bounded even when an analyst uploads several lengthy PDFs.
 */
async function prepareDocumentEvidence(
  client: Anthropic,
  documents: EvidenceDocument[]
): Promise<string> {
  const sections: string[] = [];
  for (const doc of documents) {
    if (doc.text.length > SUMMARIZE_THRESHOLD_CHARS) {
      const summary = await summarizeDocument(client, doc);
      sections.push(
        `### Document: ${doc.filename} (category: ${doc.category}) — [SUMMARIZED, original was ${doc.text.length} chars]\n${summary}`
      );
    } else {
      sections.push(`### Document: ${doc.filename} (category: ${doc.category})\n${doc.text}`);
    }
  }
  let combined = sections.join("\n\n");
  if (combined.length > MAX_TOTAL_CONTEXT_CHARS) {
    combined = combined.slice(0, MAX_TOTAL_CONTEXT_CHARS) + "\n\n[... additional evidence truncated for context budget ...]";
  }
  return combined;
}

function buildUserMessage(
  intake: IntakeEvidence,
  documentEvidence: string,
  qaPairs: QAEvidence[],
  websiteEvidence: WebsiteEvidence[]
): string {
  const parts: string[] = [];

  parts.push("=== INTAKE FORM ===");
  parts.push(`Vendor/Product: ${intake.vendorName}`);
  parts.push(`Engagement type: ${intake.engagementType}`);
  parts.push(`Data classification involved: ${intake.dataClassification}`);
  parts.push(`Hosting model: ${intake.hostingModel}`);
  parts.push(`Deployment regions: ${intake.regions || "Not specified"}`);
  parts.push(`Integration type: ${intake.integrationType || "Not specified"}`);
  parts.push(`Scope notes: ${intake.scopeNotes || "None provided"}`);
  parts.push("");

  parts.push("=== UPLOADED DOCUMENTS (extracted/summarized text) ===");
  parts.push(documentEvidence || "No documents were uploaded.");
  parts.push("");

  parts.push("=== VENDOR QUESTIONNAIRE: QUESTION / RESPONSE PAIRS ===");
  if (qaPairs.length === 0) {
    parts.push("No questionnaire responses were provided.");
  } else {
    qaPairs.forEach((qa, i) => {
      parts.push(`Q${i + 1}: ${qa.question}`);
      parts.push(`A${i + 1}: ${qa.vendorResponse || "[No response provided]"}`);
    });
  }
  parts.push("");

  parts.push("=== VENDOR PUBLIC WEBSITE CONTENT (supplementary only — label as 'Sourced from public vendor website' in any finding using this) ===");
  if (websiteEvidence.length === 0) {
    parts.push("No vendor website was provided or fetch failed.");
  } else {
    websiteEvidence.forEach((page) => {
      parts.push(`--- Page: ${page.title} (${page.url}) ---`);
      parts.push(page.content);
    });
  }

  return parts.join("\n");
}

function tryExtractJson(raw: string): any {
  let cleaned = raw.trim();
  // Strip markdown fences defensively, even though the prompt asks for raw JSON.
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  return JSON.parse(cleaned);
}

/**
 * Runs the full architecture review analysis: summarizes oversized docs, assembles
 * all evidence into one user message, and calls Claude with the rubric-scoped
 * system prompt, requesting strict JSON output.
 */
export async function runArchitectureReview(
  intake: IntakeEvidence,
  documents: EvidenceDocument[],
  qaPairs: QAEvidence[],
  websiteEvidence: WebsiteEvidence[]
): Promise<AnalysisResult> {
  const client = getClient();
  const documentEvidence = await prepareDocumentEvidence(client, documents);
  const userMessage = buildUserMessage(intake, documentEvidence, qaPairs, websiteEvidence);

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 8000,
    system: buildAnalysisSystemPrompt(),
    messages: [{ role: "user", content: userMessage }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Analysis call returned no text content.");
  }

  let parsed: AnalysisResult;
  try {
    parsed = tryExtractJson(textBlock.text);
  } catch (err) {
    throw new Error(
      `Failed to parse analysis output as JSON. Raw response started with: ${textBlock.text.slice(0, 300)}`
    );
  }

  // Defensive normalization: ensure every rubric category has a finding entry, even
  // if the model dropped one — fill missing ones with "Insufficient Evidence" rather
  // than silently losing a category from the report.
  const byCategory = new Map(parsed.findings.map((f) => [f.category, f]));
  const normalizedFindings: RawFinding[] = RUBRIC_CATEGORIES.map((cat) => {
    const existing = byCategory.get(cat.title);
    if (existing) return existing;
    return {
      category: cat.title,
      finding_text: "Not addressed by the model output.",
      status: "Insufficient Evidence" as FindingStatus,
      pending_text: "This category was not returned by the analysis and requires manual review.",
      remediation_text: "Re-run the analysis or manually assess this category.",
      source_refs: [],
    };
  });

  return {
    overall_status: parsed.overall_status || "Insufficient Evidence",
    overall_summary: parsed.overall_summary || "",
    findings: normalizedFindings,
  };
}
