/**
 * Seed script: creates one complete sample review ("CloudVault Storage Platform")
 * with an intake form, an architecture overview document (generated as a real
 * .docx so the upload/parse pipeline gets exercised), a vendor questionnaire CSV,
 * and a set of findings as if an analysis had already been run — so the app has
 * something to look at immediately after `npm run seed`, without requiring an
 * ANTHROPIC_API_KEY just to see the UI.
 *
 * Run with: npm run seed (from /server)
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { nanoid } from "nanoid";
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";
import { db } from "./index.js";
import { parseDocument } from "../services/documentParser.js";
import { parseQuestionnaireSpreadsheet } from "../services/questionnaireParser.js";
import { RUBRIC_CATEGORIES } from "../config/rubric.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.resolve(__dirname, "../../../uploads");
const SEED_ASSETS_DIR = path.resolve(__dirname, "../../seed-assets");

if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

async function buildArchitectureDocx(): Promise<string> {
  const sourceText = fs.readFileSync(
    path.join(SEED_ASSETS_DIR, "architecture_overview_source.txt"),
    "utf-8"
  );

  const lines = sourceText.split("\n");
  const children: Paragraph[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      children.push(new Paragraph({ text: "" }));
      continue;
    }
    const sectionHeadingMatch = /^\d+\.\s+[A-Z][A-Z &]+$/.test(trimmed);
    if (sectionHeadingMatch) {
      children.push(new Paragraph({ text: trimmed, heading: HeadingLevel.HEADING_1 }));
    } else if (trimmed === "CloudVault Storage Platform — Architecture Overview") {
      children.push(new Paragraph({ text: trimmed, heading: HeadingLevel.TITLE }));
    } else {
      children.push(new Paragraph({ children: [new TextRun({ text: trimmed })] }));
    }
  }

  const doc = new Document({ sections: [{ children }] });
  const buffer = await Packer.toBuffer(doc);

  const filename = `${nanoid()}.docx`;
  const fullPath = path.join(UPLOADS_DIR, filename);
  fs.writeFileSync(fullPath, buffer);
  return fullPath;
}

async function seed() {
  console.log("Seeding ArchReview with sample data...");

  // --- Wipe any prior seed run's data for a clean re-seed ---
  db.exec("DELETE FROM findings; DELETE FROM questionnaire_items; DELETE FROM documents; DELETE FROM website_extracts; DELETE FROM reviews;");

  // --- 1. Create the review (Step 1 intake) ---
  const reviewId = nanoid();
  db.prepare(
    `INSERT INTO reviews (
      id, vendor_name, requester, review_date, vendor_url, engagement_type,
      data_classification, hosting_model, regions, integration_type, scope_notes, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    reviewId,
    "CloudVault Storage Platform",
    "Jordan Lee (Business Owner, Document Management)",
    new Date().toISOString().slice(0, 10),
    null,
    "new_vendor",
    "Confidential",
    "SaaS",
    "us-east-1, eu-west-1",
    "API, SFTP",
    "Architecture review covers the document storage/collaboration platform being evaluated to replace our internal file share for the Finance and Legal departments. In scope: API integration to our document intake pipeline, data flow for uploaded contracts, and identity federation with our Okta tenant. Out of scope: end-user training and UI/UX.",
    "draft"
  );

  // --- 2. Upload architecture document (Step 2) ---
  const docxPath = await buildArchitectureDocx();
  const docxStat = fs.statSync(docxPath);
  const archDocId = nanoid();
  const archParseResult = await parseDocument(docxPath, "docx");
  const archTextRef = path.join(UPLOADS_DIR, `${archDocId}.txt`);
  fs.writeFileSync(archTextRef, archParseResult.text, "utf-8");

  db.prepare(
    `INSERT INTO documents (id, review_id, filename, category, file_type, file_size, storage_path, parsed_text_ref, parse_status)
     VALUES (?, ?, ?, 'architecture_diagram', 'docx', ?, ?, ?, 'ok')`
  ).run(archDocId, reviewId, "CloudVault_Architecture_Overview.docx", docxStat.size, docxPath, archTextRef);

  // --- 3. Upload + parse vendor questionnaire CSV (Step 3) ---
  const csvSourcePath = path.join(SEED_ASSETS_DIR, "vendor_questionnaire.csv");
  const csvDestFilename = `${nanoid()}.csv`;
  const csvDestPath = path.join(UPLOADS_DIR, csvDestFilename);
  fs.copyFileSync(csvSourcePath, csvDestPath);
  const csvStat = fs.statSync(csvDestPath);

  const qDocId = nanoid();
  db.prepare(
    `INSERT INTO documents (id, review_id, filename, category, file_type, file_size, storage_path, parse_status)
     VALUES (?, ?, ?, 'vendor_questionnaire_responses', 'csv', ?, ?, 'ok')`
  ).run(qDocId, reviewId, "CloudVault_Security_Questionnaire.csv", csvStat.size, csvDestPath);

  const pairs = parseQuestionnaireSpreadsheet(csvDestPath);
  const insertQ = db.prepare(
    `INSERT INTO questionnaire_items (id, review_id, question, vendor_response, source_document_id, sort_order)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  pairs.forEach((pair, i) => {
    insertQ.run(nanoid(), reviewId, pair.question, pair.vendorResponse, qDocId, i);
  });

  // --- 4. Pre-populate findings as if analysis had already run, so the review ---
  //         output screen (Step 6) has something to show without an API call. ---
  const sampleFindings: Record<
    string,
    { finding: string; status: string; pending: string; remediation: string; sources: string[] }
  > = {
    architecture_overview: {
      finding:
        "A documented architecture overview was provided covering presentation, application, and data tiers, with trust boundaries explicitly identified at the public-internet/ALB boundary and between the application and data tiers (per CloudVault_Architecture_Overview.docx, Section 1).",
      status: "Compliant",
      pending: "",
      remediation: "",
      sources: ["CloudVault_Architecture_Overview.docx"],
    },
    data_flow_architecture: {
      finding:
        "Data flow for document upload is described end-to-end (web app \u2192 API Gateway \u2192 S3 + Postgres metadata write), and data residency is addressed: customer data stays in the region selected at account creation, with backups remaining within the same AWS partition (per CloudVault_Architecture_Overview.docx, Section 2).",
      status: "Compliant",
      pending: "",
      remediation: "",
      sources: ["CloudVault_Architecture_Overview.docx"],
    },
    network_architecture: {
      finding:
        "Production and staging are isolated in fully separate AWS accounts. Public subnets host only the load balancer and NAT gateways; application containers and the database run in private subnets with no direct internet route (per CloudVault_Architecture_Overview.docx, Section 3 and questionnaire response).",
      status: "Compliant",
      pending: "",
      remediation: "",
      sources: ["CloudVault_Architecture_Overview.docx", "CloudVault_Security_Questionnaire.csv"],
    },
    integration_architecture: {
      finding:
        "Primary integration is a documented REST API using OAuth 2.0 client credentials grant with short-lived (15 min) RS256-signed JWTs. An SFTP gateway is also available for bulk ingestion, and webhooks use HMAC-SHA256 signing (per CloudVault_Architecture_Overview.docx, Section 4).",
      status: "Compliant",
      pending: "Protocol/port-level documentation for the SFTP gateway (beyond 'SFTP is available') was not provided.",
      remediation: "Request a network/interface specification sheet detailing the SFTP gateway's port, allowed cipher suites, and IP allowlisting options.",
      sources: ["CloudVault_Architecture_Overview.docx"],
    },
    identity_access_architecture: {
      finding:
        "SAML 2.0 and OIDC federation are supported and tested against Okta, Azure AD, and Google Workspace, which directly covers our Okta integration requirement. MFA is supported via TOTP for native login. Application-level roles (Owner, Editor, Viewer, Admin) are enforced at the API layer (per CloudVault_Architecture_Overview.docx, Section 5 and questionnaire response).",
      status: "Compliant",
      pending: "",
      remediation: "",
      sources: ["CloudVault_Architecture_Overview.docx", "CloudVault_Security_Questionnaire.csv"],
    },
    resilience_availability: {
      finding:
        "Multi-AZ database failover (under 60 seconds) and a minimum of 3 Fargate tasks across 3 AZs are documented. However, the vendor explicitly states no multi-region failover/DR architecture exists today for a full regional outage, and backups are not replicated cross-region (per CloudVault_Architecture_Overview.docx, Section 6 and questionnaire response).",
      status: "Partially Compliant",
      pending: "No multi-region disaster recovery architecture exists for a full regional outage scenario.",
      remediation: "Request the vendor's roadmap timeline for multi-region DR, and assess whether single-region resilience is acceptable given our data classification (Confidential) and business continuity requirements.",
      sources: ["CloudVault_Architecture_Overview.docx", "CloudVault_Security_Questionnaire.csv"],
    },
    hosting_infrastructure: {
      finding:
        "Fully cloud-hosted on AWS with no on-premises components. Multi-tenant by default at compute and database layers, with row-level security and S3 prefix isolation for tenant separation; dedicated RDS is available at additional cost for Enterprise. Sub-processors are limited to AWS, Twilio (MFA SMS only), and SendGrid (transactional email only) (per CloudVault_Architecture_Overview.docx, Section 7 and questionnaire response).",
      status: "Compliant",
      pending: "Confirmation of which tier (Standard vs. Enterprise) we would be purchasing, since dedicated RDS isolation is an Enterprise-only add-on.",
      remediation: "Confirm with the business owner and vendor sales contact which pricing tier applies, and whether dedicated database isolation is in scope for this engagement.",
      sources: ["CloudVault_Architecture_Overview.docx", "CloudVault_Security_Questionnaire.csv"],
    },
    encryption_architecture: {
      finding:
        "TLS 1.2+ is enforced on all public endpoints and internal service mesh traffic. S3 uses SSE-KMS and RDS storage encryption is enabled via AWS KMS. Customer-managed (BYOK) keys are available only on the Enterprise tier (per CloudVault_Architecture_Overview.docx, Section 8 and questionnaire response).",
      status: "Compliant",
      pending: "If BYOK is a hard requirement for Confidential data per internal policy, confirm Enterprise tier is the one being purchased.",
      remediation: "Cross-check internal data classification policy to confirm whether BYOK is mandatory for Confidential-classified data, and if so, confirm Enterprise tier procurement.",
      sources: ["CloudVault_Architecture_Overview.docx", "CloudVault_Security_Questionnaire.csv"],
    },
  };

  const insertFinding = db.prepare(
    `INSERT INTO findings (id, review_id, category, category_order, finding_text, status, pending_text, remediation_text, source_refs, is_user_edited)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  );
  for (const cat of RUBRIC_CATEGORIES) {
    const sample = sampleFindings[cat.id];
    if (!sample) continue;
    insertFinding.run(
      nanoid(),
      reviewId,
      cat.title,
      cat.order,
      sample.finding,
      sample.status,
      sample.pending,
      sample.remediation,
      JSON.stringify(sample.sources)
    );
  }

  // Overall status: weakest signal among the seeded findings is "Partially Compliant" (resilience).
  db.prepare("UPDATE reviews SET status = 'in_review', overall_status = ? WHERE id = ?").run(
    "Partially Compliant",
    reviewId
  );

  console.log(`Seed complete. Review ID: ${reviewId}`);
  console.log(`Vendor: CloudVault Storage Platform`);
  console.log(`Open the app and you should see this review pre-populated with findings.`);
  console.log(`(Run an actual analysis again any time via the UI once ANTHROPIC_API_KEY is set, to regenerate findings from scratch.)`);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
