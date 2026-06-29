import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Resolve a data directory — configurable via DATA_DIR env var so Render's
// persistent disk mount can be used, otherwise defaults to a local `data/` dir.
const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, "../../../data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, "archreview.sqlite3");

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

/**
 * Schema notes:
 * - `reviews` holds intake metadata (Step 1) and overall status.
 * - `documents` holds uploaded file metadata + extracted text reference (Step 2).
 * - `questionnaire_items` holds parsed Q&A pairs (Step 3).
 * - `findings` holds the rubric-scoped LLM output, editable by the assessor (Step 5/6).
 * - `website_extracts` holds supplementary content pulled from the vendor's public site (Step 4).
 *
 * No auth table yet (v1 is single-user), but every table is scoped by review_id so a
 * `user_id`/`owner_id` column could be added later to `reviews` without touching the
 * rest of the schema or the relationships between tables.
 */
export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      vendor_name TEXT NOT NULL,
      requester TEXT NOT NULL,
      review_date TEXT NOT NULL,
      vendor_url TEXT,
      engagement_type TEXT NOT NULL,
      data_classification TEXT NOT NULL,
      hosting_model TEXT NOT NULL,
      regions TEXT,
      integration_type TEXT,
      scope_notes TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      overall_status TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      category TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      parsed_text_ref TEXT,
      parse_status TEXT NOT NULL DEFAULT 'pending',
      parse_error TEXT,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS questionnaire_items (
      id TEXT PRIMARY KEY,
      review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      vendor_response TEXT,
      source_document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS website_extracts (
      id TEXT PRIMARY KEY,
      review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      title TEXT,
      content TEXT,
      fetch_status TEXT NOT NULL DEFAULT 'pending',
      fetch_error TEXT,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS findings (
      id TEXT PRIMARY KEY,
      review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      category_order INTEGER NOT NULL DEFAULT 0,
      finding_text TEXT NOT NULL,
      status TEXT NOT NULL,
      pending_text TEXT,
      remediation_text TEXT,
      source_refs TEXT NOT NULL DEFAULT '[]',
      is_user_edited INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_documents_review ON documents(review_id);
    CREATE INDEX IF NOT EXISTS idx_questionnaire_review ON questionnaire_items(review_id);
    CREATE INDEX IF NOT EXISTS idx_findings_review ON findings(review_id);
    CREATE INDEX IF NOT EXISTS idx_website_review ON website_extracts(review_id);
  `);
}

initSchema();
