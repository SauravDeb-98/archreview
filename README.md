# ArchReview — Architecture Review Platform

A local-first tool for GRC analysts to conduct structured architecture reviews of vendors and third-party products. Upload documents, parse vendor questionnaires, optionally crawl vendor websites, and run a rubric-scoped analysis powered by Claude to produce evidence-based findings with PDF and Word export.

## What It Does

1. **Intake Questionnaire** — Capture structured metadata about the review (vendor name, hosting model, data classification, integration type, scope notes, etc.)
2. **Document Upload** — Upload `.pdf`, `.docx`, `.xlsx`, `.csv` files categorized as architecture diagrams, data flow docs, vendor questionnaires, network documentation, etc. All parsing happens server-side.
3. **Vendor Questionnaire Parsing** — Upload a questionnaire spreadsheet (auto-detects Q&A columns) or paste freeform Q&A text. Edit parsed pairs inline.
4. **Vendor Website Fetch** — Optionally crawl the vendor's public site (+ 1 level of linked security/trust/architecture pages) for supplementary evidence.
5. **Run Architecture Review** — Claude analyzes all evidence against a fixed 8-category rubric (architecture overview, data flow, network segmentation, integration, identity & access, resilience, hosting/infra, encryption). Only architecture-relevant findings are produced — legal, pricing, and general compliance content is explicitly excluded.
6. **Review & Edit Findings** — View findings on-screen with status badges (Compliant / Partially Compliant / Non-Compliant / Not Applicable / Insufficient Evidence). Edit any finding inline — the assessor always has final say.
7. **Export** — Download as PDF (paginated, with headers/footers/confidentiality notice) or as a real `.docx` (proper styles, headings, tables — editable in Word).

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React + TypeScript, Tailwind CSS, Vite |
| Backend | Node.js + Express (TypeScript) |
| Database | SQLite (via better-sqlite3) |
| File parsing | pdf-parse, mammoth, SheetJS (xlsx) |
| LLM | Anthropic Claude API (server-side only) |
| PDF export | pdfmake |
| DOCX export | docx (npm) |

## Prerequisites

- **Node.js 18+** (tested on 22)
- **npm 9+**
- An **Anthropic API key** (for the analysis step; the rest of the app works without one)

## Quick Start

```bash
# 1. Clone/unzip and enter the project
cd archreview

# 2. Install all dependencies
cd server && npm install && cd ..
cd client && npm install && cd ..

# 3. Configure the API key
cp server/.env.example server/.env
# Edit server/.env and add your ANTHROPIC_API_KEY

# 4. Seed sample data (optional but recommended — creates a pre-populated review)
cd server && npm run seed && cd ..

# 5. Start the backend (runs on port 4000)
cd server && npm run dev &

# 6. Start the frontend (runs on port 5173, proxies /api to backend)
cd client && npm run dev
```

Open **http://localhost:5173** in your browser.

If you ran the seed script, you'll see a "CloudVault Storage Platform" review with 8 pre-populated findings ready to view, edit, and export. To re-run the LLM analysis from scratch (requires an API key), navigate into the review and click "Re-analyze" → "Run Analysis".

## Project Structure

```
archreview/
├── server/                        # Express + TypeScript backend
│   ├── src/
│   │   ├── index.ts               # Server entrypoint
│   │   ├── config/rubric.ts       # Architecture review rubric (editable config)
│   │   ├── db/index.ts            # SQLite schema + connection
│   │   ├── db/seed.ts             # Sample data seeder
│   │   ├── prompts/analysisPrompt.ts  # LLM system prompt builder
│   │   ├── routes/                # Express route handlers
│   │   │   ├── reviews.ts         # CRUD for intake form
│   │   │   ├── documents.ts       # File upload + parsing
│   │   │   ├── questionnaire.ts   # Q&A upload/paste/edit
│   │   │   ├── website.ts         # Vendor website fetch
│   │   │   ├── analysis.ts        # Run LLM analysis
│   │   │   ├── findings.ts        # View/edit findings
│   │   │   └── export.ts          # PDF + DOCX download
│   │   └── services/
│   │       ├── documentParser.ts   # PDF/DOCX/XLSX/CSV parsing
│   │       ├── questionnaireParser.ts # Q&A column detection
│   │       ├── websiteFetcher.ts   # Site crawl + text extraction
│   │       ├── llmAnalysis.ts      # Claude API orchestration
│   │       ├── reportData.ts       # Shared report data assembly
│   │       ├── pdfGenerator.ts     # pdfmake-based PDF export
│   │       └── docxGenerator.ts    # docx-js Word export
│   ├── seed-assets/               # Sample documents for seeding
│   ├── sample-exports/            # Pre-generated sample PDF + DOCX
│   └── .env.example               # Environment variable template
├── client/                        # React + Vite frontend
│   └── src/
│       ├── App.tsx                # Router setup
│       ├── pages/Home.tsx         # Review list + create
│       ├── pages/ReviewWizard.tsx # Steps 2-5 (upload, Q&A, website, analyze)
│       └── pages/ReviewResults.tsx # Step 6 (findings, editing, export)
├── data/                          # SQLite database (auto-created)
└── uploads/                       # Uploaded files (auto-created)
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | For analysis | Your Claude API key. Not needed to browse the UI, upload files, or export reports — only for running the AI analysis (Step 5). |
| `PORT` | No | Backend port, defaults to `4000` |

## Editing the Rubric

The 8 architecture review categories, their guiding questions, and the out-of-scope topics are all defined in `server/src/config/rubric.ts` as a plain data structure. To add, remove, or edit categories:

1. Edit the `RUBRIC_CATEGORIES` array in `rubric.ts`
2. Restart the server
3. The LLM system prompt, findings storage, and both export templates will automatically pick up the changes — no other code changes needed.

## Authentication

v1 is a single-user local tool with no auth. The data model is structured so a `user_id` column could be added to the `reviews` table later without restructuring the database or the API.

## Confidentiality

All exports include the footer: **"Confidential — Internal Use Only"**

## Sample Exports

Pre-generated sample reports from the seed data are in `server/sample-exports/`:
- `ArchReview_CloudVault_Sample.pdf` — 6-page PDF with cover, executive summary, findings table, pending items, remediation roadmap, and appendix
- `ArchReview_CloudVault_Sample.docx` — Matching Word document with proper styles/headings

## License

Internal tool — not published.
