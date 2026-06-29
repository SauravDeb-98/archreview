import { Router } from "express";
import { RUBRIC_CATEGORIES, OUT_OF_SCOPE_TOPICS, FINDING_STATUSES } from "../config/rubric.js";

export const rubricRouter = Router();

// GET /api/rubric - expose the rubric config so the UI can render categories/scope
// without hardcoding them, mirroring the "config object, not code" requirement.
rubricRouter.get("/", (_req, res) => {
  res.json({
    categories: RUBRIC_CATEGORIES,
    outOfScopeTopics: OUT_OF_SCOPE_TOPICS,
    findingStatuses: FINDING_STATUSES,
  });
});
