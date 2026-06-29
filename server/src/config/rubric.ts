/**
 * The Architecture Review Rubric.
 *
 * This is the single source of truth for what ArchReview evaluates. It is intentionally
 * a plain data structure (not hardcoded into prompt strings scattered through the
 * codebase) so an admin can add/remove/edit categories later without touching the
 * LLM integration code — only this file needs to change, and `buildSystemPrompt()`
 * in `services/llmPrompt.ts` will pick up the new shape automatically.
 *
 * Each category's `guidingQuestions` are injected into the system prompt verbatim,
 * so keep them phrased as things the assessor actually wants answered.
 */

export interface RubricCategory {
  id: string;
  order: number;
  title: string;
  guidingQuestions: string[];
}

export const RUBRIC_CATEGORIES: RubricCategory[] = [
  {
    id: "architecture_overview",
    order: 1,
    title: "System/Solution Architecture Overview",
    guidingQuestions: [
      "Is there a documented architecture (diagram + narrative)?",
      "Are components, tiers, and trust boundaries identified?",
    ],
  },
  {
    id: "data_flow_architecture",
    order: 2,
    title: "Data Flow & Data Architecture",
    guidingQuestions: [
      "Are data flows documented (ingress/egress, internal flows)?",
      "Is data classification/handling at each flow stage identified?",
      "Is cross-border data flow / data residency noted?",
    ],
  },
  {
    id: "network_architecture",
    order: 3,
    title: "Network Architecture & Segmentation",
    guidingQuestions: [
      "Are network diagrams provided?",
      "Is there segmentation between environments (prod/non-prod), DMZ, internal zones?",
      "Are any components exposed to the public internet, and is that documented?",
    ],
  },
  {
    id: "integration_architecture",
    order: 4,
    title: "Integration & Interface Architecture",
    guidingQuestions: [
      "How does this integrate with our environment (API/SFTP/DB/webhook)?",
      "What authentication method is used for integration (OAuth, API key, mTLS, etc.)?",
      "Are interfaces documented with protocols/ports?",
    ],
  },
  {
    id: "identity_access_architecture",
    order: 5,
    title: "Identity & Access Architecture",
    guidingQuestions: [
      "What is the authentication architecture (SSO/IdP federation, MFA support)?",
      "Is role/privilege separation addressed at the architecture level?",
    ],
  },
  {
    id: "resilience_availability",
    order: 6,
    title: "Resilience & Availability Architecture",
    guidingQuestions: [
      "Is redundancy, failover, or multi-AZ/multi-region design described?",
      "Is backup/DR architecture referenced?",
    ],
  },
  {
    id: "hosting_infrastructure",
    order: 7,
    title: "Hosting & Infrastructure Architecture",
    guidingQuestions: [
      "Is the cloud/on-prem/hybrid model confirmed?",
      "Is the multi-tenancy model (shared vs. dedicated infrastructure) described?",
      "Are sub-processor/fourth-party infrastructure dependencies visible in the architecture?",
    ],
  },
  {
    id: "encryption_architecture",
    order: 8,
    title: "Encryption Architecture",
    guidingQuestions: [
      "Is encryption at rest depicted/described in the storage layers?",
      "Is encryption in transit depicted/described in the data flow?",
    ],
  },
];

/**
 * Topics the LLM must explicitly NOT assess, even when present in source material.
 * These are surfaced in the system prompt as hard exclusions.
 */
export const OUT_OF_SCOPE_TOPICS: string[] = [
  "Legal/contractual terms",
  "Pricing/commercial terms",
  "Detailed policy review (e.g., HR security policy text, full SOC 2 report opinion language) — only pull architecture-relevant facts FROM these documents if present, do not assess the policy itself",
  "Penetration test results interpretation — note existence of a pentest only, do not assess its findings",
  "General company background/financials",
];

export const FINDING_STATUSES = [
  "Compliant",
  "Partially Compliant",
  "Non-Compliant",
  "Not Applicable",
  "Insufficient Evidence",
] as const;

export type FindingStatus = (typeof FINDING_STATUSES)[number];

export function getRubricCategoryByTitle(title: string): RubricCategory | undefined {
  return RUBRIC_CATEGORIES.find((c) => c.title === title);
}
