import "dotenv/config";
import express from "express";
import cors from "cors";
import { reviewsRouter } from "./routes/reviews.js";
import { documentsRouter } from "./routes/documents.js";
import { questionnaireRouter } from "./routes/questionnaire.js";
import { websiteRouter } from "./routes/website.js";
import { analysisRouter } from "./routes/analysis.js";
import { findingsRouter } from "./routes/findings.js";
import { exportRouter } from "./routes/export.js";
import { rubricRouter } from "./routes/rubric.js";
import "./db/index.js"; // ensures schema is initialized on boot

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 4000;

app.use(cors());
app.use(express.json({ limit: "5mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", anthropicKeyConfigured: !!process.env.ANTHROPIC_API_KEY });
});

app.use("/api/rubric", rubricRouter);
app.use("/api/reviews", reviewsRouter);
// These routers use nested paths like /reviews/:reviewId/documents, mounted at /api
// rather than /api/reviews, so each router's own path prefixes apply correctly.
app.use("/api", documentsRouter);
app.use("/api", questionnaireRouter);
app.use("/api", websiteRouter);
app.use("/api", analysisRouter);
app.use("/api", findingsRouter);
app.use("/api", exportRouter);

// In production, serve the built React frontend from Express so we only need
// a single Render web service instead of a separate static site.
import path from "path";
import { fileURLToPath } from "url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, "../../client/dist");
import fs from "fs";
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // SPA fallback: any non-API request that doesn't match a static file gets index.html
  app.get("*", (_req, res) => {
    res.sendFile("index.html", { root: clientDist });
  });
  console.log(`Serving frontend from ${clientDist}`);
}

// Centralized error handler — catches multer file-size/type errors and anything
// that slipped past individual route try/catch blocks, so the API always returns
// JSON instead of crashing the process or returning an HTML stack trace.
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(err?.status || 500).json({ error: err?.message || "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`ArchReview server listening on http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn(
      "WARNING: ANTHROPIC_API_KEY is not set. The /analyze endpoint will fail until you set it in server/.env"
    );
  }
});
