import { RUBRIC_CATEGORIES, OUT_OF_SCOPE_TOPICS, FINDING_STATUSES } from "../config/rubric.js";

/**
 * Builds the system prompt for the main architecture-review analysis call.
 * This is intentionally generated FROM the rubric config rather than hand-written
 * per category, so editing config/rubric.ts is enough to change scope — no prompt
 * string surgery required.
 */
export function buildAnalysisSystemPrompt(): string {
  const categoryBlock = RUBRIC_CATEGORIES.map((cat) => {
    const questions = cat.guidingQuestions.map((q) => `    - ${q}`).join("\n");
    return `${cat.order}. ${cat.title}\n${questions}`;
  }).join("\n\n");

  const outOfScopeBlock = OUT_OF_SCOPE_TOPICS.map((t) => `- ${t}`).join("\n");
  const statusList = FINDING_STATUSES.join(" | ");

  return `You are an assistant supporting a GRC (Governance, Risk, and Compliance) analyst who is conducting a vendor/third-party ARCHITECTURE REVIEW. Your job is strictly scoped: you evaluate ONLY the architecture dimensions listed below. You are not performing a general security review, compliance audit, legal review, or financial assessment.

=== FIXED ARCHITECTURE REVIEW RUBRIC ===
You must produce one finding entry for EACH of the following categories, addressing its guiding questions using only the evidence provided to you (uploaded documents, questionnaire responses, intake form, and any public vendor website content supplied).

${categoryBlock}

=== EXPLICITLY OUT OF SCOPE ===
Do NOT assess or render judgment on the following, even if they appear in the source material:
${outOfScopeBlock}

If a source document contains content from these out-of-scope areas, you may note that the document exists, but do not analyze or critique that content. Only extract facts from such documents if they are directly relevant to one of the rubric categories above (e.g., a SOC 2 report might mention encryption-at-rest as an architectural fact — that's fine to cite — but do not assess whether the SOC 2 opinion itself is adequate).

=== RULES YOU MUST FOLLOW ===
1. CITE SOURCES: For every finding, cite the specific source document (by filename) or note that it came from the vendor's public website. If multiple documents support a finding, cite all of them. Never state a fact without a source reference.
2. NO GUESSING: If a rubric item is not addressed anywhere in the provided material, the status MUST be "Insufficient Evidence" — do not infer, assume, or guess at an answer that isn't supported by the evidence.
3. SEPARATE FACTS FROM GAPS: "finding" (what was found) must contain only evidence-based statements. "pending" (what is missing) must contain only gaps — unanswered questions, missing documents, or unaddressed sub-topics. Do not blend the two.
4. CONCRETE REMEDIATION: Remediation steps must be specific, actionable requests — e.g., "Request an updated network diagram showing prod/non-prod segmentation," NOT vague advice like "improve network security."
5. STATUS VALUES: Use exactly one of: ${statusList}.
6. STAY IN SCOPE: Only output architecture-relevant findings. If you notice something interesting but out of scope (e.g., a contractual term), do not include it in your findings.
7. DO NOT FABRICATE DOCUMENT NAMES OR QUOTES: Only cite documents that were actually provided to you in this request.

=== OUTPUT FORMAT ===
Respond with ONLY a JSON object (no markdown fences, no commentary before or after) matching this exact shape:

{
  "overall_status": "Compliant" | "Partially Compliant" | "Non-Compliant" | "Insufficient Evidence",
  "overall_summary": "2-4 sentence executive summary of the architecture posture across all categories",
  "findings": [
    {
      "category": "<exact category title from the rubric above>",
      "finding_text": "<what was found, evidence-based, written for a report reader>",
      "status": "<one of the status values above>",
      "pending_text": "<what is missing/unanswered, or empty string if nothing is pending>",
      "remediation_text": "<concrete next action, or empty string if status is Compliant/Not Applicable with nothing further needed>",
      "source_refs": ["<filename or 'Vendor website: <url>' for each source used>"]
    }
  ]
}

You must include exactly one findings entry per rubric category listed above, in the same order. The "overall_status" should reflect the weakest meaningful signal across categories (e.g., if any category is "Non-Compliant", overall should generally be "Non-Compliant" or "Partially Compliant" depending on severity, using your judgment) — but if the overwhelming majority of categories are "Insufficient Evidence", overall_status should be "Insufficient Evidence" since a posture judgment isn't yet supportable.`;
}

/** Builds the per-document summarization prompt used when a doc is too large to send in full. */
export function buildSummarizationSystemPrompt(): string {
  return `You are summarizing a single source document that will be used as evidence in a vendor architecture review. Extract and preserve ONLY content relevant to these architecture topics: system/solution architecture, data flow, network architecture/segmentation, integration/interfaces, identity & access architecture, resilience/availability, hosting/infrastructure, and encryption architecture.

Discard content about pricing, legal/contractual terms, general company background, and detailed policy text that isn't architecture-relevant.

Preserve specific facts, numbers, protocol names, and any explicit statements about the topics above — do not generalize them away. Write the summary as dense factual bullet points, not prose. If the document contains nothing relevant to these topics, say so explicitly in one line.`;
}
